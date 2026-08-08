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

const hash = (i) => {
  const v = Math.sin(i * 12.9898) * 43758.5453
  return v - Math.floor(v)
}

/**
 * 响应式顺序瀑布流。纸条依次进入当前最短列；同高时自然优先左列。
 * 坐标相对钉板的「顶部中心」，Y 向上，因此文档向下是负数。
 */
export function layoutNotes(notes, boardWidth, minHeight = 0) {
  const innerWidth = Math.max(PAPER_W, boardWidth - BOARD_PAD_X * 2)
  const columns = Math.max(1, Math.floor((innerWidth + BOARD_GAP) / (PAPER_W + BOARD_GAP)))
  const usedWidth = columns * PAPER_W + (columns - 1) * BOARD_GAP
  const left = -usedWidth / 2 + PAPER_W / 2
  const heights = Array(columns).fill(0)
  const anchors = notes.map((note, i) => {
    let column = 0
    for (let c = 1; c < columns; c++) {
      if (heights[c] < heights[column] - 0.0001) column = c
    }
    const r = hash(i)
    const top = BOARD_PAD_TOP + heights[column]
    const anchor = {
      pos: [
        left + column * (PAPER_W + BOARD_GAP) + (r - 0.5) * 0.18,
        -top - note.len,
        0.48 + (i % 7) * 0.012,
      ],
      tilt: (r - 0.5) * 0.075,
      column,
    }
    heights[column] += note.len + BOARD_GAP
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
