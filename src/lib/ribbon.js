import * as THREE from 'three'
import { PAPER_W } from './config'

const HW = PAPER_W / 2

/** 预分配一条 ribbon 的 BufferGeometry。maxSeg 是最大段数。 */
export function makeRibbon(maxSeg = 900) {
  const g = new THREE.BufferGeometry()
  const nv = (maxSeg + 1) * 2
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nv * 2), 2))
  const idx = new Uint32Array(maxSeg * 6)
  g.setIndex(new THREE.BufferAttribute(idx, 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100)
  return g
}

/**
 * 把中心线 + 切线写进 ribbon 顶点。
 * 宽度轴恒为世界 X, 法向 = X × T, 因为 T 永远在 YZ 平面内所以严格正交。
 * UV.y 映射内容坐标: 距出纸口 d 处的纸对应内容位置 s = fed - d。
 * @param paperLen 整卷纸(=贴图)的总长 cm, 用于 UV 归一化
 */
export function updateRibbon(geo, curve, fed, paperLen) {
  const { pts, tans, n } = curve
  const pos = geo.attributes.position.array
  const nor = geo.attributes.normal.array
  const uv = geo.attributes.uv.array
  const idx = geo.index.array
  const ds = n > 1 ? fed / (n - 1) : 0

  for (let i = 0; i < n; i++) {
    const px = pts[i * 3], py = pts[i * 3 + 1], pz = pts[i * 3 + 2]
    const ty = tans[i * 3 + 1], tz = tans[i * 3 + 2]
    // n = X × T, X=(1,0,0), T=(0,ty,tz)。θ=0 时 T=(0,1,0) -> n=(0,0,1) 朝相机。
    const nx = 0, ny = -tz, nz = ty
    const v = 1 - (fed - i * ds) / paperLen
    const a = i * 2, b = a + 1
    pos[a * 3] = px - HW; pos[a * 3 + 1] = py; pos[a * 3 + 2] = pz
    pos[b * 3] = px + HW; pos[b * 3 + 1] = py; pos[b * 3 + 2] = pz
    nor[a * 3] = nx; nor[a * 3 + 1] = ny; nor[a * 3 + 2] = nz
    nor[b * 3] = nx; nor[b * 3 + 1] = ny; nor[b * 3 + 2] = nz
    uv[a * 2] = 0; uv[a * 2 + 1] = v
    uv[b * 2] = 1; uv[b * 2 + 1] = v
  }
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2, o = i * 6
    // 绕序与上面的法向一致: 正面朝 +z
    idx[o] = a; idx[o + 1] = a + 1; idx[o + 2] = a + 2
    idx[o + 3] = a + 1; idx[o + 4] = a + 3; idx[o + 5] = a + 2
  }
  geo.setDrawRange(0, Math.max(0, (n - 1) * 6))
  geo.attributes.position.needsUpdate = true
  geo.attributes.normal.needsUpdate = true
  geo.attributes.uv.needsUpdate = true
  geo.index.needsUpdate = true
}
