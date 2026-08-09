import { measureCaret, renderThermal, snapshot } from './lib/thermal'
import { defaultPaperText, useStore } from './store'
import { PAPER_W, PX_PER_CM, READ_WINDOW, STEP_MM, STEPS_PER_SEC } from './lib/config'
import { startFeed, stopFeed, endFeed, tear, FINISH_DUR } from './lib/audio'

// 每帧变化的可变状态。刻意放在 React 之外, 避免 60fps 重渲染。
export const live = {
  fed: 0,          // 已送出的纸长 cm —— 唯一的驱动量
  target: 0,       // 送纸目标
  straighten: 0,   // 0=自然卷曲 1=拉平
  paperLen: 10,    // 贴图对应的纸长 cm
  contentLen: 0,   // 有内容的那段长度 cm
  tex: null,
  follow: true,    // 跟随最新一行; 手动滚动后关闭
  wheelMoving: false, // 滚轮进出纸走连续动画，不模拟步进电机
  acc: 0,          // 步进累加器
  moveT: 0,        // 最后一拍「飞向板子」的进度
  pinStageT: 0,    // 当前钉纸子阶段的进度（秒）
  pinScrollFrom: 0, // 撕断时钉板原本的滚动位置（px）
  curve: null,     // Strip 本帧算好的中心线, 给 DOM 输入光标复用
  caret: { x: 0, s: 0 }, // 输入光标: 横向位置、距纸张顶部的弧长 (cm)
  caretRevealAt: Infinity, // 首轮打印完成后再晚一拍显示光标
  inputFocused: false, // DOM 输入宿主的真实焦点状态，决定纸面光标是否可见
  pendingId: null, // 本次撕纸从占位到正式纸条共用同一 id，避免倾角跳变
  needsPaperHead: false, // 仅贴纸完成后置位，回打印模式时消费一次
  scene: {
    printerPos: [-13, -8.5, 6],
    slotWorld: [-13, -5, 8.5],
    boardOrigin: [24, 9, 0], // 钉板顶部中心（已包含滚动位移）
    boardWidth: 30,
  },
}

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const PIN_SCROLL_DUR = 0.5
const PIN_STRAIGHTEN_DUR = 0.45
const PIN_VIEW_DUR = 0.45
const PIN_FLY_DUR = 0.55

let feeding = false   // 走纸电机当前是否在响, 只在一进一出的边界切换
let startupPrint = true           // 页面启动后的第一次打印, 快到结尾要放 finish
let finishDone = false            // 第一次打印的 finish 只放一次

function setCaretResult(caret) {
  live.caret.x = caret.xPx / PX_PER_CM - PAPER_W / 2
  live.caret.s = caret.yPx / PX_PER_CM
}

export function syncCaret(text, caretIndex = text.length) {
  setCaretResult(measureCaret(text, caretIndex))
}

export function syncText(text, caretIndex = text.length) {
  const previousContentLen = live.contentLen
  const r = renderThermal(text, caretIndex)
  live.tex = r.tex
  live.paperLen = r.paperLen
  live.contentLen = r.contentLen
  setCaretResult(r.caret)
  live.wheelMoving = false
  if (live.follow) {
    live.target = Math.min(r.paperLen, r.contentLen)
  } else {
    // 手动把纸滚到中间后，编辑导致纸长变化时只走新增/减少的长度。
    // 这样视窗相对纸尾的位置保持不变，不会突然跳到整张纸的末端。
    const delta = r.contentLen - previousContentLen
    const min = Math.min(r.contentLen, READ_WINDOW * 0.55)
    live.target = Math.max(min, Math.min(r.contentLen, live.target + delta))
  }
  if (live.fed > live.paperLen) live.fed = live.paperLen
}

/** 滚轮: 前后拖动纸条, 往回滚就是把纸缩回打印机 */
export function scroll(dy) {
  live.follow = false
  live.wheelMoving = true
  if (feeding) { stopFeed(); feeding = false }
  const state = useStore.getState()
  // 滚轮只是手动查看纸面，不属于打印状态，避免触发机身抖动和指示灯闪烁。
  if (state.phase === 'printing') state.setPhase('idle')
  const min = Math.min(live.contentLen, READ_WINDOW * 0.55)
  // 纹理会为画布和纸尾预留空白，但手动滚轮不能把没有内容的部分拉出来。
  live.target = Math.max(min, Math.min(live.contentLen, live.target + dy * 0.02))
}

export function follow() {
  live.follow = true
  live.wheelMoving = false
  live.target = Math.min(live.paperLen, live.contentLen)
}

/** 点击打印机回到打印模式的当下，才创建并打印新纸头。 */
export function printPaperHead() {
  if (!live.needsPaperHead) return
  live.needsPaperHead = false
  const state = useStore.getState()
  const text = state.draft || defaultPaperText(state.notes)
  state.setText(text)
  live.follow = true
  syncText(text)
}

/** 点击纸条 / 按钮: 先把整张吐完, 再撕下拉平钉上 */
export function pin() {
  const s = useStore.getState()
  if (!s.started || s.phase === 'ejecting' || s.phase === 'pinning') return
  if (!s.text.trim()) return          // 空白纸不许钉(点纸条会绕过按钮的 disabled)
  live.pendingId = Date.now()
  live.follow = true
  live.wheelMoving = false
  live.target = live.contentLen
  s.setPhase('ejecting')
}

function commit() {
  const s = useStore.getState()
  s.commitNote({
    id: live.pendingId,
    text: s.text,
    tex: snapshot(),
    len: live.contentLen,
    paperLen: live.paperLen,
  })
  live.straighten = 0
  live.moveT = 0
  live.pinStageT = 0
  live.follow = true
  live.pendingId = null
  // 撕完只保留空白纸头；回到打印模式时才现场创建日期时间内容。
  syncText('')
  live.fed = live.target
  live.needsPaperHead = true
}

function clearURLParams() {
  const url = new URL(window.location.href)
  if (!url.search) return
  url.search = ''
  window.history.replaceState(window.history.state, '', url)
}

function beginShift(st) {
  live.pinStageT = 0
  st.setBoardScroll(0)
  st.setViewMode('board')
  st.setPinStage('shifting')
}

function beginPinning(st) {
  live.pinStageT = 0
  live.pinScrollFrom = st.boardScroll
  live.straighten = 0
  live.moveT = 0
  st.setPhase('pinning')
  // 即使钉板已经在顶部也要经过这个阶段，因为纸条仍需完成展平。
  st.setPinStage('scrolling')
}

/** 每帧推进。返回本帧是否在送纸, 供机身抖动用。 */
export function advance(dt) {
  const st = useStore.getState()
  const phase = st.phase
  let stepping = false
  if (!st.started) return { stepping, phase }   // 开机前一动不动

  if (phase === 'pinning') {
    live.pinStageT += dt
    if (st.pinStage === 'scrolling') {
      // 撕断后同时展平纸条、让钉板回到顶部；二者都完成前不切 view mode。
      const scrollT = smoothstep(0, PIN_SCROLL_DUR, live.pinStageT)
      const straightenT = smoothstep(0, PIN_STRAIGHTEN_DUR, live.pinStageT)
      st.setBoardScroll(live.pinScrollFrom * (1 - scrollT))
      live.straighten = straightenT
      const scrollDone = live.pinScrollFrom <= 0.5 || live.pinStageT >= PIN_SCROLL_DUR
      const straightenDone = live.pinStageT >= PIN_STRAIGHTEN_DUR
      if (scrollDone && straightenDone) beginShift(st)
    } else if (st.pinStage === 'shifting') {
      // 腾位现在是瞬时的；这一拍只留给钉板和打印机完成模式切换。
      live.straighten = 1
      const t = Math.min(1, live.pinStageT / PIN_VIEW_DUR)
      if (t >= 1) {
        live.pinStageT = 0
        st.setPinStage('flying')
      }
    } else if (st.pinStage === 'flying') {
      // 空位已经腾好，最后才把纸条贴上去。
      live.straighten = 1
      live.moveT = smoothstep(0, PIN_FLY_DUR, live.pinStageT)
      if (live.pinStageT >= PIN_FLY_DUR) commit()
    }
    return { stepping, phase }
  }

  const diff = live.target - live.fed
  if (diff > 0.008) {
    if (live.wheelMoving) {
      // 滚轮只是查看已有纸面：连续、静音地进出纸。
      live.fed += diff * Math.min(1, dt * 9)
    } else {
      // 真正的打印仍保留步进运动；是否有声由打印请求显式决定。
      stepping = true
      live.acc += dt * STEPS_PER_SEC
      const step = STEP_MM / 10
      while (live.acc >= 1 && live.fed < live.target) {
        live.acc -= 1
        live.fed = Math.min(live.target, live.fed + step)
      }
    }
    if (phase === 'idle' && !live.wheelMoving) st.setPhase('printing')

    // 页面启动后的第一次打印: 剩余时间不够 finish 的长度时掐掉 running 放 finish
    const remainSec = (live.target - live.fed) / (STEPS_PER_SEC * STEP_MM / 10)
    if (!live.wheelMoving && startupPrint && !finishDone && remainSec <= FINISH_DUR) {
      finishDone = true
      endFeed()
    } else if (!live.wheelMoving && (!startupPrint || !finishDone) && !feeding) {
      startFeed()
      feeding = true
    } else if (live.wheelMoving && feeding) {
      stopFeed()
      feeding = false
    }
  } else if (diff < -0.008) {
    // 所有退纸都平滑且静音，包括删除内容造成的回纸。
    if (feeding) { stopFeed(); feeding = false }
    live.fed += diff * Math.min(1, dt * 9)
  } else {
    if (feeding) { stopFeed(); feeding = false }
    live.fed = live.target
    live.wheelMoving = false
    if (phase === 'printing') {
      st.setPhase('idle')
      if (startupPrint) {
        startupPrint = false                  // 第一次打印结束, 之后都正常循环 running
        live.caretRevealAt = performance.now() + 350
      }
    }
    if (phase === 'ejecting') {
      clearURLParams()
      beginPinning(st)
      tear()
    }
  }
  return { stepping, phase }
}
