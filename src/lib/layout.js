// 钉在板子上的纸条排布。
// 纸条几何是从原点「向上」长的(和出纸方向一致), 所以锚点 = 纸条底边中心。
// 但视觉上希望所有纸条顶边齐平, 于是底边位置要按长度反推。
const COLS = [-2, 4.5, 11]
const TOP_Y = 8.5

const hash = (i) => {
  const v = Math.sin(i * 12.9898) * 43758.5453
  return v - Math.floor(v)
}

export function noteAnchor(i, len) {
  const col = i % COLS.length
  const row = Math.floor(i / COLS.length)
  const r = hash(i)
  return {
    pos: [
      COLS[col] + (r - 0.5) * 0.8 + row * 0.9,
      TOP_Y - row * 0.7 - len,
      0.4 + row * 0.06,
    ],
    tilt: (r - 0.5) * 0.11,   // 轻微歪斜, 手贴的感觉
  }
}
