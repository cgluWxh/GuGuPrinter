import * as THREE from 'three'
import {
  CANVAS_W, PRINT_PX, MARGIN_PX, PX_PER_CM,
  LINE_PX, FONT_PX, PAD_TOP_PX, PAD_BOT_PX, DASH_PX,
} from './config'

const FONT = `${FONT_PX}px "SF Mono", "Sarasa Mono SC", Menlo, Consolas, "PingFang SC", monospace`
const INK = '#2b2b33'
const PAPER = '#f7f4ec'

let canvas = null, ctx = null, tex = null

function ensure(h) {
  if (!canvas) {
    canvas = document.createElement('canvas')
    ctx = canvas.getContext('2d', { willReadFrequently: true })
  }
  const want = Math.max(800, Math.ceil(h / 400) * 400)   // 按 400px 块分配
  if (canvas.width !== CANVAS_W || canvas.height !== want) {
    canvas.width = CANVAS_W
    canvas.height = want
    if (tex) tex.dispose(), (tex = null)
  }
  if (!tex) {
    tex = new THREE.CanvasTexture(canvas)
    tex.magFilter = THREE.NearestFilter          // 保住抖动的像素颗粒感
    tex.minFilter = THREE.LinearMipmapLinearFilter
    tex.anisotropy = 8
    tex.colorSpace = THREE.SRGBColorSpace
  }
  return { canvas, ctx, tex }
}

/** 贪心按像素宽换行, 中英文混排通用 */
function wrap(ctx, text) {
  ctx.font = FONT
  const lines = []
  for (const para of text.split('\n')) {
    if (!para) { lines.push(''); continue }
    let cur = ''
    for (const ch of para) {
      if (ctx.measureText(cur + ch).width > PRINT_PX) { lines.push(cur); cur = ch }
      else cur += ch
    }
    lines.push(cur)
  }
  return lines
}

/** 1-bit 有序抖动 (Bayer 8x8) + 热敏机的浓淡不均 */
const BAYER = (() => {
  const m = [[0, 32, 8, 40, 2, 34, 10, 42], [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38], [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41], [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37], [63, 31, 55, 23, 61, 29, 53, 21]]
  return m.flat().map((v) => (v + 0.5) / 64)
})()

function dither(ctx, h) {
  const img = ctx.getImageData(0, 0, CANVAS_W, h)
  const d = img.data
  for (let y = 0; y < h; y++) {
    // 逐行浓淡: 模拟热敏头受热不均
    const bias = 0.045 * Math.sin(y * 0.7) + 0.02 * Math.sin(y * 0.13)
    for (let x = 0; x < CANVAS_W; x++) {
      const i = (y * CANVAS_W + x) * 4
      const lum = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255
      const on = lum < BAYER[(y & 7) * 8 + (x & 7)] - bias
      d[i] = on ? 43 : 247; d[i + 1] = on ? 43 : 244; d[i + 2] = on ? 51 : 236
    }
  }
  ctx.putImageData(img, 0, 0)
}

/** 顶部锯齿撕口 */
function serrate(ctx) {
  ctx.fillStyle = PAPER
  ctx.beginPath()
  ctx.moveTo(0, 0)
  for (let x = 0; x <= CANVAS_W; x += 16) ctx.lineTo(x + 8, (x / 16) % 2 ? 0 : DASH_PX)
  ctx.lineTo(CANVAS_W, 0)
  ctx.closePath()
  ctx.fill()
}

/**
 * 把文本渲成热敏纸贴图。
 * @returns {{tex, paperLen, contentLen, lines}} 长度单位 cm
 */
export function renderThermal(text) {
  const probe = (canvas ? ctx : document.createElement('canvas').getContext('2d'))
  const lines = wrap(probe, text || '')
  const contentPx = PAD_TOP_PX + DASH_PX + lines.length * LINE_PX + PAD_BOT_PX
  const { ctx: c, tex: t, canvas: cv } = ensure(contentPx)

  c.fillStyle = PAPER
  c.fillRect(0, 0, cv.width, cv.height)
  c.font = FONT
  c.fillStyle = INK
  c.textBaseline = 'top'
  let y = PAD_TOP_PX + DASH_PX
  for (const ln of lines) {
    if (ln) c.fillText(ln, MARGIN_PX, y)
    y += LINE_PX
  }
  dither(c, Math.min(cv.height, contentPx + LINE_PX))
  serrate(c)
  t.needsUpdate = true

  return {
    tex: t,
    paperLen: cv.height / PX_PER_CM,
    contentLen: contentPx / PX_PER_CM,
    lines: lines.length,
  }
}

/** 钉上时把当前画布快照成独立贴图, 让 live canvas 能复用 */
export function snapshot() {
  const c2 = document.createElement('canvas')
  c2.width = canvas.width; c2.height = canvas.height
  c2.getContext('2d').drawImage(canvas, 0, 0)
  const t = new THREE.CanvasTexture(c2)
  t.magFilter = THREE.NearestFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.anisotropy = 8
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
