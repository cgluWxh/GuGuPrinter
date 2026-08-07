import * as THREE from 'three'

/** 阶梯渐变贴图, 卡通分层的来源。floor=最暗档亮度, steps=档数 */
export function gradientMap(floor = 0.5, steps = 4) {
  const d = new Uint8Array(steps)
  for (let i = 0; i < steps; i++) {
    d[i] = Math.round(255 * (floor + (1 - floor) * (i / (steps - 1))))
  }
  const t = new THREE.DataTexture(d, steps, 1, THREE.RedFormat)
  t.magFilter = THREE.NearestFilter
  t.minFilter = THREE.NearestFilter
  t.needsUpdate = true
  return t
}

/** 程序化软木板贴图 */
export function corkTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const x = c.getContext('2d')
  x.fillStyle = '#d9ab74'
  x.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 9000; i++) {
    const r = 1 + Math.random() * 3.2
    const l = Math.random()
    x.fillStyle = l > 0.55
      ? `rgba(180,131,84,${0.1 + Math.random() * 0.28})`
      : `rgba(240,206,159,${0.08 + Math.random() * 0.2})`
    x.beginPath()
    x.ellipse(Math.random() * 512, Math.random() * 512, r, r * (0.6 + Math.random() * 0.8),
      Math.random() * 3.14, 0, 6.284)
    x.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(3, 2)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
