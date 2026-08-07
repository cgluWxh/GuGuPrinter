import { create } from 'zustand'
import { setMuted } from './lib/audio'

const currentURL = window.location.href
const searchParams = new URL(currentURL).searchParams
export const HAS_URL_TEXT = searchParams.has('t') && !!searchParams.get('t').trim()
export const INITIAL = searchParams.get('t') || '2026.08.06  周四\n\n买牛奶和咖啡豆\n\n2026.08.06  周四\n\n买牛奶和咖啡豆\n\n2026.08.06  周四\n\n买牛奶和咖啡豆\n\n2026.08.06  周四\n\n买牛奶和咖啡豆\n\n2026.08.06  周四\n\n买牛奶和咖啡豆\n\n2026.08.06  周四\n\n买牛奶和咖啡豆\n\n2026.08.06  周四\n\n买牛奶和咖啡豆\n\n2026.08.06  周四\n\n买牛奶和咖啡豆\n\n2026.08.06  周四\n\n买牛奶和咖啡豆\n\n2026.08.06  周四\n\n买牛奶和咖啡豆\n\n2026.08.06  周四\n\n买牛奶和咖啡豆\n\n2026.08.06  周四\n\n买牛奶和咖啡豆\n\n2026.08.06  周四\n\n买牛奶和咖啡豆\n\n'

// 只放离散状态; 每帧变化的动画量在 live.js 里, 不进 React。
export const useStore = create((set) => ({
  text: INITIAL,
  phase: 'idle',        // idle | printing | ejecting | pinning
  notes: [],            // 已钉上的纸条
  muted: false,
  started: false,       // 开场弹窗点过之后才开始送纸(顺便解锁 audio)
  start: (muted) => { setMuted(muted); set({ started: true, muted }) },
  setText: (text) => set({ text }),
  setPhase: (phase) => set({ phase }),
  addNote: (n) => set((s) => ({ notes: [...s.notes, n] })),
  clearNotes: () => set({ notes: [] }),
  toggleMute: () => set((s) => { const m = !s.muted; setMuted(m); return { muted: m } }),
}))
