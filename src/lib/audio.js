let ac = null, noise = null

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

function ensure() {
  if (ac) return ac
  ac = new (window.AudioContext || window.webkitAudioContext)()
  const n = ac.sampleRate * 0.05
  noise = ac.createBuffer(1, n, ac.sampleRate)
  const d = noise.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3)
  return ac
}

/** 步进电机一步的 chi 声 */
export function click(vol = 0.16) {
  try {
    const a = ensure()
    if (a.state === 'suspended') a.resume()
    const s = a.createBufferSource()
    s.buffer = noise
    s.playbackRate.value = 0.85 + Math.random() * 0.3
    const bp = a.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 1900 + Math.random() * 900
    bp.Q.value = 1.4
    const g = a.createGain()
    g.gain.value = vol * (0.8 + Math.random() * 0.4)
    s.connect(bp).connect(g).connect(a.destination)
    s.start()
  } catch { /* 静默失败 */ }
}

/** 撕纸声: 一串密集噪声 */
export function tear() {
  for (let i = 0; i < 14; i++) setTimeout(() => click(0.1 + i * 0.012), i * 16)
}
