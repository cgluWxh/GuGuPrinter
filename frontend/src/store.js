import { create } from 'zustand'
import { setMuted } from './lib/audio'
import { renderThermal, snapshot } from './lib/thermal'
import { assignNoteColumns, nextNoteColumn } from './lib/layout'

const searchParams = new URL(window.location.href).searchParams
export const SHARED_TEXT_ID = searchParams.get('t')?.trim() || ''
const STORAGE_KEY = 'GuGuPrinter:papers:v1'
const DRAFT_STORAGE_KEY = 'GuGuPrinter:draft'
const MUTED_STORAGE_KEY = 'GuGuPrinter:muted'
const TUTORIAL_PLACEHOLDER = `咕咕机 v1.0
By cgluWxh

这是一份礼物。

或许是因为我初中的时候挺喜欢玩我的咕咕机？
那是一台小小的但挺有意思的热敏打印机，但确实挺可爱的。
于是做了一个网页版的咕咕机，
或许能在人们之间互相传递信息的时候给一点仪式感和乐趣？
又或许，可以在人们想要记录内容的时候多些仪式感和乐趣。

我不知道，但
如果你看到这个，希望你享受这个（？

使用说明：
直接在纸条上打字。使用鼠标滚轮或触摸板可以滚动纸条。
滚动到纸的底部会有一根虚线，点击它来撕下并贴到板上。
点击钉子可以展开纸条菜单，复制链接来把这张纸条分享给人们。
页面左上角可以进行数据的导入导出操作。

留一张纸条给自己，也留给你想留给的人们吧。

⬇️点击虚线撕下并贴到板上⬇️`

export function newPaperText(date = new Date()) {
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((value) => String(value).padStart(2, '0'))
    .join(':')
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日\n${time}\n\n`
}

function readSaved() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    return value && typeof value === 'object' ? value : null
  } catch {
    return null
  }
}

function readMuted() {
  try {
    return localStorage.getItem(MUTED_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

function persistMuted(muted) {
  try {
    localStorage.setItem(MUTED_STORAGE_KEY, String(muted))
  } catch {
    // 存储不可用时仅让偏好在本次页面生命周期内生效。
  }
}

const saved = readSaved()

function readDraft() {
  try {
    const draft = localStorage.getItem(DRAFT_STORAGE_KEY)
    if (draft !== null) return draft
    // 兼容旧版把 draft 放在纸条对象里的数据；迁移后只存纯字符串。
    if (typeof saved?.draft === 'string') {
      localStorage.setItem(DRAFT_STORAGE_KEY, saved.draft)
      return saved.draft
    }
  } catch {
    // 存储不可用时按无草稿处理。
  }
  return ''
}

function persistDraft(draft) {
  try {
    localStorage.setItem(DRAFT_STORAGE_KEY, draft)
  } catch {
    // Safari 私密模式或存储配额不足时保持应用可用。
  }
}

function removeDraft() {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEY)
  } catch {
    // 存储不可用时仍清理内存状态。
  }
}

function restoreNotes(items) {
  if (!Array.isArray(items)) return []
  return items.flatMap((item, index) => {
    if (!item || typeof item.text !== 'string' || !item.text.trim()) return []
    const rendered = renderThermal(item.text)
    return [{
      id: item.id ?? `saved-${index}`,
      text: item.text,
      tex: snapshot(),
      len: rendered.contentLen,
      paperLen: rendered.paperLen,
      column: Number.isInteger(item.column) && item.column >= 0 ? item.column : null,
    }]
  })
}

const restoredNotes = restoreNotes(saved?.notes)
const restoredLayoutColumns = Number.isInteger(saved?.layoutColumns) && saved.layoutColumns > 0
  ? saved.layoutColumns
  : null
const restoredDraft = readDraft()

export function defaultPaperText(notes = restoredNotes) {
  return notes.length ? newPaperText() : TUTORIAL_PLACEHOLDER
}

export const INITIAL = restoredDraft || defaultPaperText()

function persistNotes(notes, layoutColumns) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      layoutColumns,
      notes: notes.map(({ id, text, column }) => ({ id, text, column })),
    }))
  } catch {
    // Safari 私密模式或存储配额不足时保持应用可用。
  }
}

// 旧版本的 draft 与 notes 共用一个对象；加载后立即收敛到新的独立键格式。
if (saved && Object.prototype.hasOwnProperty.call(saved, 'draft')) {
  persistNotes(restoredNotes, restoredLayoutColumns)
}

// 只放离散状态; 每帧变化的动画量在 live.js 里, 不进 React。
export const useStore = create((set, get) => ({
  text: INITIAL,
  draft: restoredDraft,
  preserveDraftOnCommit: false,
  sharedTextStatus: SHARED_TEXT_ID ? 'pending' : 'none', // pending | loading | ready | error | none
  sharedTextError: '',
  phase: 'idle',        // idle | printing | ejecting | pinning
  pinStage: null,       // scrolling | shifting | flying
  notes: restoredNotes, // 已钉上的纸条（纹理由持久化文字重新生成）
  layoutColumns: restoredLayoutColumns,
  viewMode: 'print',    // print | board
  boardScroll: 0,       // 原生滚动层的 scrollTop(px)
  sceneSize: { width: 40.2, height: 23.4, pixelWidth: innerWidth, pixelHeight: innerHeight },
  muted: readMuted(),
  started: false,       // 开场弹窗点过之后才开始送纸(顺便解锁 audio)
  start: (muted) => {
    setMuted(muted)
    persistMuted(muted)
    set({ started: true, muted })
  },
  loadSharedText: async () => {
    if (!SHARED_TEXT_ID || get().sharedTextStatus === 'loading') return
    set({ sharedTextStatus: 'loading', sharedTextError: '' })
    try {
      const response = await fetch(`/api/fetch-text?id=${encodeURIComponent(SHARED_TEXT_ID)}`)
      if (!response.ok) throw new Error(response.status === 404 ? '没有找到这张咕咕纸条' : '加载失败')
      const data = await response.json()
      if (typeof data.text !== 'string') throw new Error('纸条内容无效')
      set({
        text: data.text,
        preserveDraftOnCommit: true,
        sharedTextStatus: 'ready',
        sharedTextError: '',
      })
    } catch (error) {
      set({
        sharedTextStatus: 'error',
        sharedTextError: error instanceof Error ? error.message : '加载失败',
      })
    }
  },
  toggleMuted: () => set((s) => {
    const muted = !s.muted
    setMuted(muted)
    persistMuted(muted)
    return { muted }
  }),
  setText: (text) => set({ text }),
  setTextFromInput: (text) => set(() => {
    persistDraft(text)
    return { text, draft: text }
  }),
  discardDraft: () => set((s) => {
    removeDraft()
    return { draft: '', text: defaultPaperText(s.notes) }
  }),
  setPhase: (phase) => set({ phase }),
  setPinStage: (pinStage) => set({ pinStage }),
  setViewMode: (viewMode) => set({ viewMode }),
  setBoardScroll: (boardScroll) => set({ boardScroll }),
  setSceneSize: (sceneSize) => set({ sceneSize }),
  ensureLayoutColumns: (columns) => set((s) => {
    const columnsChanged = s.layoutColumns !== columns
    const hasInvalidColumn = s.notes.some((note) => (
      !Number.isInteger(note.column) || note.column < 0 || note.column >= columns
    ))
    if (!columnsChanged && !hasInvalidColumn) return s
    const notes = assignNoteColumns(s.notes, columns)
    persistNotes(notes, columns)
    return { notes, layoutColumns: columns }
  }),
  commitNote: (n) => set((s) => {
    const columns = s.layoutColumns || 1
    const note = {
      ...n,
      column: Number.isInteger(n.column) ? n.column : nextNoteColumn(s.notes, columns),
    }
    const notes = [...s.notes, note]
    persistNotes(notes, columns)
    if (!s.preserveDraftOnCommit) removeDraft()
    return {
      notes,
      text: '',
      draft: s.preserveDraftOnCommit ? s.draft : '',
      preserveDraftOnCommit: false,
      phase: 'idle',
      pinStage: null,
    }
  }),
  removeNote: (id) => set((s) => {
    const notes = s.notes.filter((note) => note.id !== id)
    persistNotes(notes, s.layoutColumns)
    return { notes }
  }),
}))
