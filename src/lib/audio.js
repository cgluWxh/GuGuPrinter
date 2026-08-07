import { STEPS_PER_SEC } from './config'

let ac = null
let muted = false
let feedVol = 0.24
let feedGain = null   // 非空 = 电机在响
let feedSrcs = []

/**
 * 必须在真实用户手势(click/keydown)的同步调用栈里跑一次, 浏览器才允许出声。
 * 所以开场那个弹窗的唯一职责就是拿到这一次点击。
 * 即使用户选了静音也要 unlock —— 这样之后点喇叭开声不用再要一次手势。
 */
export function unlock() {
  try {
    const a = ensure()
    if (a.state === 'suspended') a.resume()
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
  if (feedGain) {
    const a = ensure()
    feedGain.gain.setTargetAtTime(m ? 0 : feedVol, a.currentTime, 0.02)
  }
}

function ensure() {
  if (ac) return ac
  ac = new (window.AudioContext || window.webkitAudioContext)()
  return ac
}

function noiseBuf(dur) {
  const a = ac
  const n = Math.floor(dur * a.sampleRate)
  const buf = a.createBuffer(1, n, a.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
  return buf
}

/** 走纸噪声: 把步进电机的"一格一格"节奏烤进 buffer, 循环出来就是颗粒感的 rattle */
function feedNoiseBuf(loopSec = 0.5, stepHz = STEPS_PER_SEC) {
  const a = ac
  const n = Math.floor(loopSec * a.sampleRate)
  const steps = Math.max(1, Math.round(loopSec * stepHz))
  const per = n / steps
  const buf = a.createBuffer(1, n, a.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) {
    const inStep = (i % per) / per          // 0..1, 每步内
    const env = Math.pow(1 - inStep, 3)     // 每步一下短促的衰减脉冲
    d[i] = (Math.random() * 2 - 1) * env
  }
  return buf
}

/** 走纸: 电机持续嗡鸣 + 纸张摩擦底噪, 循环播到 stopFeed 为止 */
export function startFeed(vol = feedVol) {
  try {
    const a = ensure()
    if (a.state === 'suspended') a.resume()
    if (feedGain) return          // 已经在响, 别叠第二层
    feedVol = vol
    const t0 = a.currentTime

    feedGain = a.createGain()
    feedGain.gain.value = 0
    feedGain.gain.setTargetAtTime(muted ? 0 : feedVol, t0, 0.05)
    feedGain.connect(a.destination)

    // 电机本体: 中频锯齿波走低通, 作打底, 别太突出 (纯正弦感就是汽笛)
    const osc = a.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.value = 240 + Math.random() * 40
    const oscLp = a.createBiquadFilter()
    oscLp.type = 'lowpass'
    oscLp.frequency.value = 900
    oscLp.Q.value = 0.7
    const oscG = a.createGain()
    oscG.gain.value = 0.3
    osc.connect(oscLp).connect(oscG).connect(feedGain)

    // 轻微抖动, 模拟电机负载的呼吸感; 幅度压小, 别再像汽笛那样甩
    const lfo = a.createOscillator()
    lfo.frequency.value = 13 + Math.random() * 3
    const lfoG = a.createGain()
    lfoG.gain.value = 2
    lfo.connect(lfoG).connect(osc.frequency)

    // 一层倍频泛音, 让电机更"满"
    const osc2 = a.createOscillator()
    osc2.type = 'triangle'
    osc2.frequency.value = osc.frequency.value * 2
    const osc2G = a.createGain()
    osc2G.gain.value = 0.12
    osc2.connect(oscLp).connect(osc2G).connect(feedGain)

    // 颗粒感的主角: 步进节奏的噪声 rattle, 一闪一闪地咬
    const ns = a.createBufferSource()
    ns.buffer = feedNoiseBuf()
    ns.loop = true
    const nsLp = a.createBiquadFilter()
    nsLp.type = 'lowpass'
    nsLp.frequency.value = 1400
    const nsG = a.createGain()
    nsG.gain.value = 0.8
    ns.connect(nsLp).connect(nsG).connect(feedGain)

    for (const src of [osc, lfo, osc2, ns]) {
      src.start(t0)
      feedSrcs.push(src)
    }
  } catch { /* 静默失败 */ }
}

/** 停走纸: 快速淡出, 再拆掉整条链路 */
export function stopFeed() {
  const g = feedGain
  if (!g) return
  const a = ensure()
  const t = a.currentTime
  feedGain = null
  g.gain.cancelScheduledValues(t)
  g.gain.setTargetAtTime(0, t, 0.035)
  for (const src of feedSrcs) {
    try { src.stop(t + 0.6) } catch {}
  }
  feedSrcs = []
  setTimeout(() => { try { g.disconnect() } catch {} }, 700)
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
