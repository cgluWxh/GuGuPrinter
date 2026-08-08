import { measureCaret, renderThermal, snapshot } from './lib/thermal'
import { useStore } from './store'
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
  acc: 0,          // 步进累加器
  pinT: 0,         // 钉上动画总进度
  moveT: 0,        // 其中「飞向板子」那一拍的进度, 刻意落后于绷直
  curve: null,     // Strip 本帧算好的中心线, 给 DOM 输入光标复用
  caret: { x: 0, s: 0 }, // 输入光标: 横向位置、距纸张顶部的弧长 (cm)
  caretRevealAt: Infinity, // 首轮打印完成后再晚一拍显示光标
  inputFocused: false, // DOM 输入宿主的真实焦点状态，决定纸面光标是否可见
  pendingId: null, // 本次撕纸从占位到正式纸条共用同一 id，避免倾角跳变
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
  const r = renderThermal(text, caretIndex)
  live.tex = r.tex
  live.paperLen = r.paperLen
  live.contentLen = r.contentLen
  setCaretResult(r.caret)
  if (live.follow) live.target = Math.min(r.paperLen, r.contentLen)
  if (live.fed > live.paperLen) live.fed = live.paperLen
}

/** 滚轮: 前后拖动纸条, 往回滚就是把纸缩回打印机 */
export function scroll(dy) {
  live.follow = false
  const min = Math.min(live.contentLen, READ_WINDOW * 0.55)
  live.target = Math.max(min, Math.min(live.paperLen, live.target + dy * 0.02))
}

export function follow() {
  live.follow = true
  live.target = Math.min(live.paperLen, live.contentLen)
}

/** 点击纸条 / 按钮: 先把整张吐完, 再撕下拉平钉上 */
export function pin() {
  const s = useStore.getState()
  if (!s.started || s.phase === 'ejecting' || s.phase === 'pinning') return
  if (!s.text.trim()) return          // 空白纸不许钉(点纸条会绕过按钮的 disabled)
  live.pendingId = Date.now()
  live.follow = true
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
  live.pinT = 0
  live.moveT = 0
  live.follow = true
  live.pendingId = null
  // 直接同步到空白状态并让 fed 追平 target: 撕完立刻只留一小截白纸头,
  // 不要在撕纸声后面再跟一段"吐白纸"的步进声。
  syncText('')
  live.fed = live.target
}

/** 每帧推进。返回本帧是否在送纸, 供机身抖动用。 */
export function advance(dt) {
  const st = useStore.getState()
  const phase = st.phase
  let stepping = false
  if (!st.started) return { stepping, phase }   // 开机前一动不动

  if (phase === 'pinning') {
    live.pinT = Math.min(1, live.pinT + dt / 0.8)
    // 分两拍, 顺序不能反: 先在出纸口原地绷直, 再飞向板子。
    // 折弯还在的时候纸最远能朝后伸 2*FOLD_R, 正好够到板面 —— 所以那一段里
    // 绝不能同时让整组往板子挪, 不然纸尖会插进软木板被裁掉。
    // 这个先后顺序也正是手上的动作: 先拽直, 再按上去。
    live.straighten = smoothstep(0, 0.5, live.pinT)
    live.moveT = smoothstep(0.45, 1, live.pinT)
    if (live.pinT >= 1) commit()
    return { stepping, phase }
  }

  const diff = live.target - live.fed
  if (diff > 0.008) {
    // 前进: 量化成步进电机的离散步, 整段时间电机持续嗡鸣
    stepping = true
    live.acc += dt * STEPS_PER_SEC
    const step = STEP_MM / 10
    while (live.acc >= 1 && live.fed < live.target) {
      live.acc -= 1
      live.fed = Math.min(live.target, live.fed + step)
    }
    if (phase === 'idle') st.setPhase('printing')

    // 页面启动后的第一次打印: 剩余时间不够 finish 的长度时掐掉 running 放 finish
    const remainSec = (live.target - live.fed) / (STEPS_PER_SEC * STEP_MM / 10)
    if (startupPrint && !finishDone && remainSec <= FINISH_DUR) {
      finishDone = true
      endFeed()
    } else if ((!startupPrint || !finishDone) && !feeding) {
      startFeed()
      feeding = true
    }
  } else if (diff < -0.008) {
    // 回退: 平滑收纸, 不出声
    if (feeding) { stopFeed(); feeding = false }
    live.fed += diff * Math.min(1, dt * 9)
  } else {
    if (feeding) { stopFeed(); feeding = false }
    live.fed = live.target
    if (phase === 'printing') {
      st.setPhase('idle')
      if (startupPrint) {
        startupPrint = false                  // 第一次打印结束, 之后都正常循环 running
        live.caretRevealAt = performance.now() + 350
      }
    }
    if (phase === 'ejecting') {
      st.setPhase('pinning')
      tear()
    }
  }
  return { stepping, phase }
}
