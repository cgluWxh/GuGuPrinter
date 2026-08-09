import { create } from 'zustand'
import { setMuted } from './lib/audio'
import { renderThermal, snapshot } from './lib/thermal'

const searchParams = new URL(window.location.href).searchParams
export const HAS_URL_TEXT = searchParams.has('t') && !!searchParams.get('t').trim()
const STORAGE_KEY = 'gyh-printer:papers:v1'
const MUTED_STORAGE_KEY = 'gyh-printer:muted'
const TUTORIAL_PLACEHOLDER = 'Placeholder'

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
    }]
  })
}

const restoredNotes = restoreNotes(saved?.notes)
export const INITIAL = HAS_URL_TEXT
  ? searchParams.get('t')
  : (restoredNotes.length ? newPaperText() : TUTORIAL_PLACEHOLDER)

function persist(draft, notes) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      draft,
      notes: notes.map(({ id, text }) => ({ id, text })),
    }))
  } catch {
    // Safari 私密模式或存储配额不足时保持应用可用。
  }
}

// 只放离散状态; 每帧变化的动画量在 live.js 里, 不进 React。
export const useStore = create((set) => ({
  text: INITIAL,
  phase: 'idle',        // idle | printing | ejecting | pinning
  pinStage: null,       // scrolling | shifting | flying
  notes: restoredNotes, // 已钉上的纸条（纹理由持久化文字重新生成）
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
  toggleMuted: () => set((s) => {
    const muted = !s.muted
    setMuted(muted)
    persistMuted(muted)
    return { muted }
  }),
  setText: (text) => set((s) => {
    persist(text, s.notes)
    return { text }
  }),
  setPhase: (phase) => set({ phase }),
  setPinStage: (pinStage) => set({ pinStage }),
  setViewMode: (viewMode) => set({ viewMode }),
  setBoardScroll: (boardScroll) => set({ boardScroll }),
  setSceneSize: (sceneSize) => set({ sceneSize }),
  commitNote: (n) => set((s) => {
    const notes = [...s.notes, n]
    persist('', notes)
    return { notes, text: '', phase: 'idle', pinStage: null }
  }),
  removeNote: (id) => set((s) => {
    const notes = s.notes.filter((note) => note.id !== id)
    persist(s.text, notes)
    return { notes }
  }),
}))
