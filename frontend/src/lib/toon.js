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
