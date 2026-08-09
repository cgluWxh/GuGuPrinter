import { PAPER_W } from './config'

export const BOARD_GAP = 0.9
export const BOARD_PAD_X = 1.15
export const BOARD_PAD_TOP = 1.65
export const BOARD_PAD_BOTTOM = 1.3
export const BOARD_VIEW_RATIO = 0.9
export const PRINTER_VIEW_RATIO = 1 - BOARD_VIEW_RATIO

export function boardWidthForScene(sceneWidth) {
  const edgePad = Math.max(0.65, Math.min(1.15, sceneWidth * 0.025))
  return Math.max(8, sceneWidth * BOARD_VIEW_RATIO - edgePad * 2)
}

const hash = (value) => {
  const text = String(value)
  let seed = 0
  for (let i = 0; i < text.length; i++) seed = (seed * 31 + text.charCodeAt(i)) | 0
  const v = Math.sin(seed * 12.9898) * 43758.5453
  return v - Math.floor(v)
}

/**
 * 纸条绕底边旋转，顶端的横向位移会随纸长增长。将位移限制在本列一半的
 * 间隙内，避免长纸条仅因倾斜就伸进相邻列；短纸条仍保留原来的随机角度。
 */
function safeTilt(rawTilt, len, horizontalJitter) {
  const safetyMargin = 0.08
  const availableShift = Math.max(
    0,
    BOARD_GAP / 2 - Math.abs(horizontalJitter) - safetyMargin,
  )
  const maxTilt = Math.asin(Math.min(1, availableShift / Math.max(len, 0.001)))
  return Math.sign(rawTilt) * Math.min(Math.abs(rawTilt), maxTilt)
}

export function columnCountForBoardWidth(boardWidth) {
  const innerWidth = Math.max(PAPER_W, boardWidth - BOARD_PAD_X * 2)
  return Math.max(1, Math.floor((innerWidth + BOARD_GAP) / (PAPER_W + BOARD_GAP)))
}

/**
 * 顶部插入式瀑布流。输入按「新到旧」排列，但分列时从旧到新模拟：
 * 每张新纸选择当时最短的列，再插入该列顶部。这样新增纸只会下推一个列，
 * 而刷新后由同一份数据重算仍能得到完全相同的位置。
 * 坐标相对钉板的「顶部中心」，Y 向上，因此文档向下是负数。
 */
export function layoutNotes(notes, boardWidth, minHeight = 0) {
  const columns = columnCountForBoardWidth(boardWidth)
  const usedWidth = columns * PAPER_W + (columns - 1) * BOARD_GAP
  const left = -usedWidth / 2 + PAPER_W / 2
  const heights = Array(columns).fill(0)
  const assignedColumns = Array(notes.length).fill(0)

  // 从最旧一张开始还原每次插入时的最短列选择。
  for (let i = notes.length - 1; i >= 0; i--) {
    let column = 0
    for (let c = 1; c < columns; c++) {
      if (heights[c] < heights[column] - 0.0001) column = c
    }
    assignedColumns[i] = column
    heights[column] += notes[i].len + BOARD_GAP
  }

  // 再从新到旧排每列的纵向位置，所以新纸自然位于该列顶部。
  const offsets = Array(columns).fill(0)
  const anchors = notes.map((note, i) => {
    const column = assignedColumns[i]
    const r = hash(note.id ?? i)
    const top = BOARD_PAD_TOP + offsets[column]
    const horizontalJitter = (r - 0.5) * 0.18
    const rawTilt = (r - 0.5) * 0.075
    const anchor = {
      pos: [
        left + column * (PAPER_W + BOARD_GAP) + horizontalJitter,
        -top - note.len,
        0.48 + r * 0.07,
      ],
      tilt: safeTilt(rawTilt, note.len, horizontalJitter),
      column,
    }
    offsets[column] += note.len + BOARD_GAP
    return anchor
  })
  const contentHeight = BOARD_PAD_TOP
    + Math.max(0, ...heights.map((h) => Math.max(0, h - BOARD_GAP)))
    + BOARD_PAD_BOTTOM
  return {
    anchors,
    columns,
    height: Math.max(minHeight, contentHeight),
  }
}
