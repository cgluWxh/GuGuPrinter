import runningUrl from '../assets/running_loop.mp3'
import finishUrl from '../assets/finish.mp3'

let ac = null
let muted = false
let buffers = null        // { running, finish } 解码好的 AudioBuffer
let loading = null        // 正在进行的解码 promise
let encoded = null        // 页面打开时预取的原始音频数据
let preloading = null
let feedVol = 1.8           // 录音本身很轻(peak~0.013), 需要补增益
let finishVol = 12
let feedGain = null       // 非空 = 电机在响
let feedSrcs = []
let feedToken = 0         // startFeed 是异步的; 停纸时会 +1, 让等待解码的 startFeed 作废
let finishGain = null     // 非空 = finish 正在播

/** finish.mp3 的有效时长 (分析: 文件 624ms, 20-610ms 有声)。到打印结束前这么早就要切换。 */
export const FINISH_DUR = 0.62

/**
 * 必须在真实用户手势(click/keydown)的同步调用栈里跑一次, 浏览器才允许出声。
 * 所以开场那个弹窗的唯一职责就是拿到这一次点击。
 * 即使用户选了静音也要 unlock —— 这样之后点喇叭开声不用再要一次手势。
 */
export function unlock() {
  try {
    const a = ensure()
    if (a.state === 'suspended') a.resume()
    loadBuffers()   // 顺手在这里开解码, 手势内发起 fetch
    // 播一个零音量的空 buffer, iOS Safari 认这个才算真解锁
    const s = a.createBufferSource()
    s.buffer = a.createBuffer(1, 1, a.sampleRate)
    s.connect(a.destination)
    s.start(0)
    return a.state
  } catch { return 'failed' }
}

export function setMuted(m) {
  muted = m
  const a = ensure()
  if (feedGain) feedGain.gain.setTargetAtTime(m ? 0 : feedVol, a.currentTime, 0.02)
  if (finishGain) finishGain.gain.setTargetAtTime(m ? 0 : finishVol, a.currentTime, 0.02)
}

function ensure() {
  if (ac) return ac
  ac = new (window.AudioContext || window.webkitAudioContext)()
  return ac
}

export async function preloadAudio() {
  if (encoded) return encoded
  if (preloading) return preloading
  preloading = Promise.all([
    fetch(runningUrl).then(r => {
      if (!r.ok) throw new Error(`Failed to preload ${runningUrl}`)
      return r.arrayBuffer()
    }),
    fetch(finishUrl).then(r => {
      if (!r.ok) throw new Error(`Failed to preload ${finishUrl}`)
      return r.arrayBuffer()
    }),
  ]).then(([running, finish]) => (encoded = { running, finish }))
  try { return await preloading } finally { preloading = null }
}

async function loadBuffers() {
  if (buffers) return buffers
  if (loading) return loading
  const a = ensure()
  loading = preloadAudio()
    .then(({ running, finish }) =>
      Promise.all([a.decodeAudioData(running), a.decodeAudioData(finish)]),
    )
    .then(([running, finish]) => (buffers = { running, finish }))
  try { return await loading } finally { loading = null }
}

/** 正常走纸: 循环播放 running.mp3, 播到 stopFeed 为止 */
export async function startFeed(vol = feedVol) {
  try {
    const a = ensure()
    if (a.state === 'suspended') a.resume()
    if (feedGain) return          // 已经在响, 别叠第二层
    feedVol = vol
    const token = ++feedToken
    const { running } = await loadBuffers()
    if (token !== feedToken) return   // 等待期间被 stopFeed/endFeed 掐掉了, 别出声
    const a2 = ensure()
    const t0 = a2.currentTime

    feedGain = a2.createGain()
    feedGain.gain.value = 0
    feedGain.gain.setTargetAtTime(muted ? 0 : feedVol, t0, 0.03)
    feedGain.connect(a2.destination)

    const src = a2.createBufferSource()
    src.buffer = running
    src.loop = true
    src.connect(feedGain)
    src.start(t0)
    feedSrcs = [src]
  } catch { /* 静默失败 */ }
}

/** 停走纸: 快速淡出, 再拆掉整条链路 */
export function stopFeed() {
  feedToken++
  const g = feedGain
  if (!g) return
  const a = ensure()
  const t = a.currentTime
  feedGain = null
  g.gain.cancelScheduledValues(t)
  g.gain.setTargetAtTime(0, t, 0.03)
  for (const src of feedSrcs) {
    try { src.stop(t + 0.4) } catch {}
  }
  feedSrcs = []
  setTimeout(() => { try { g.disconnect() } catch {} }, 500)
}

/** 打印即将完成: 掐掉 running, 播一次 finish.mp3 */
export async function endFeed(vol = finishVol) {
  try {
    feedToken++   // 掐掉 running 的同时, 作废还没开始的 startFeed
    const a = ensure()
    if (a.state === 'suspended') a.resume()
    finishVol = vol
    const { finish } = await loadBuffers()
    const a2 = ensure()
    const t0 = a2.currentTime

    if (feedGain) {
      const g = feedGain
      feedGain = null
      g.gain.cancelScheduledValues(t0)
      g.gain.setTargetAtTime(0, t0, 0.02)
      for (const src of feedSrcs) {
        try { src.stop(t0 + 0.3) } catch {}
      }
      feedSrcs = []
      setTimeout(() => { try { g.disconnect() } catch {} }, 400)
    }
    if (finishGain) return       // finish 已在播, 别叠

    const src = a2.createBufferSource()
    src.buffer = finish
    const g = a2.createGain()
    g.gain.value = 0
    g.gain.setTargetAtTime(muted ? 0 : finishVol, t0, 0.01)
    src.connect(g).connect(a2.destination)
    src.start(t0)
    finishGain = g
    src.onended = () => {
      try { g.disconnect() } catch {}
      if (finishGain === g) finishGain = null
    }
  } catch { /* 静默失败 */ }
}

function noiseBuf(dur) {
  const a = ac
  const n = Math.floor(dur * a.sampleRate)
  const buf = a.createBuffer(1, n, a.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
  return buf
}

/** 撕纸声: 一段高频白噪声, 短促收尾 */
export function tear() {
  if (muted) return
  try {
    const a = ensure()
    if (a.state === 'suspended') a.resume()
    const dur = 0.4
    const t0 = a.currentTime

    const s = a.createBufferSource()
    s.buffer = noiseBuf(dur)

    const hp = a.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 1500

    const bp = a.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 3200
    bp.Q.value = 0.7

    const g = a.createGain()
    g.gain.setValueAtTime(0.001, t0)
    g.gain.linearRampToValueAtTime(1, t0 + 0.02)
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur)

    const o = a.createGain()
    o.gain.value = 0.3

    s.connect(hp).connect(bp).connect(g).connect(o).connect(a.destination)
    s.start(t0)
    s.stop(t0 + dur)
  } catch { /* 静默失败 */ }
}
