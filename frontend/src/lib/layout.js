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

function shortestColumn(heights) {
  let column = 0
  for (let c = 1; c < heights.length; c++) {
    if (heights[c] < heights[column] - 0.0001) column = c
  }
  return column
}

/**
 * 在列数发生变化时重新分列。输入按「旧到新」排列，保持原来的规则：
 * 新纸进入当时最短的一列。列号是布局结果，会由调用方持久化。
 */
export function assignNoteColumns(notes, columns) {
  const heights = Array(columns).fill(0)
  return notes.map((note) => {
    const column = shortestColumn(heights)
    heights[column] += note.len + BOARD_GAP
    return { ...note, column }
  })
}

/** 给一张即将钉上的新纸选择当前最短列。 */
export function nextNoteColumn(notes, columns) {
  const heights = Array(columns).fill(0)
  for (const note of notes) {
    if (Number.isInteger(note.column) && note.column >= 0 && note.column < columns) {
      heights[note.column] += note.len + BOARD_GAP
    }
  }
  return shortestColumn(heights)
}

/**
 * 顶部插入式瀑布流。输入按「新到旧」排列，已经保存的列号保持不变；
 * 尚未保存列号的纸（正常情况下只有正在飞来的新纸）选择当前最短列。
 * 因此删除只会让同列纸条补位，不会触发其他列重新分配。
 * 坐标相对钉板的「顶部中心」，Y 向上，因此文档向下是负数。
 */
export function layoutNotes(notes, boardWidth, minHeight = 0) {
  const columns = columnCountForBoardWidth(boardWidth)
  const usedWidth = columns * PAPER_W + (columns - 1) * BOARD_GAP
  const left = -usedWidth / 2 + PAPER_W / 2
  const heights = Array(columns).fill(0)
  const assignedColumns = Array(notes.length).fill(-1)

  // 从旧到新累计高度；持久化列优先，飞入中的临时纸才动态选择最短列。
  for (let i = notes.length - 1; i >= 0; i--) {
    const savedColumn = notes[i].column
    const column = Number.isInteger(savedColumn) && savedColumn >= 0 && savedColumn < columns
      ? savedColumn
      : shortestColumn(heights)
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
