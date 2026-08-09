import { useEffect, useLayoutEffect, useRef } from 'react'
import { useStore } from '../store'
import { syncCaret, syncText, follow, live } from '../live'
import { registerInputProxy } from '../lib/inputProxy'

export default function Panel() {
  const { text, setTextFromInput, phase, notes, started, viewMode, muted } = useStore()
  const input = useRef(null)
  // 输入法组字期间不重渲纸条: 拼音/候选还没定下来, 送纸和抖动会跟着乱跳。
  const composing = useRef(false)
  // Safari 的 229 只描述当前按键, 不能拿它锁住整个 composition 生命周期。
  const imeKeyDown = useRef(false)
  const hasCompositionEvents = useRef(false)
  const debug = new URLSearchParams(window.location.search).get('debugPanel') === '1'
  const busy = phase === 'ejecting' || phase === 'pinning'
  const inputDisabled = busy || viewMode === 'board'

  useLayoutEffect(() => {
    registerInputProxy(input.current)
    const end = input.current.value.length
    input.current.setSelectionRange(end, end)
    input.current.focus({ preventScroll: true })
    syncText(input.current.value, end)
    return () => registerInputProxy(null)
  }, [])

  useEffect(() => {
    if (inputDisabled) input.current?.blur()
    else if (started) {
      const id = requestAnimationFrame(() => {
        const el = input.current
        if (!el) return
        const end = el.value.length
        el.setSelectionRange(end, end)
        el.focus({ preventScroll: true })
        syncCaret(el.value, end)
      })
      return () => cancelAnimationFrame(id)
    }
  }, [inputDisabled, started])

  useEffect(() => {
    const refocusWhenVisible = () => {
      if (document.visibilityState !== 'visible' || inputDisabled || !started) return
      requestAnimationFrame(() => input.current?.focus({ preventScroll: true }))
    }
    document.addEventListener('visibilitychange', refocusWhenVisible)
    return () => document.removeEventListener('visibilitychange', refocusWhenVisible)
  }, [inputDisabled, started])

  const onKeyDown = (e) => {
    // Safari 在 IME 接管当前按键时给 229。这里只记这一键；长期状态只由
    // compositionstart/end 管，否则选词后的回车也可能把 composing 永久卡成 true。
    imeKeyDown.current = e.keyCode === 229 || e.nativeEvent.isComposing === true
  }

  const onKeyUp = () => {
    imeKeyDown.current = false
  }

  const onCompositionEnd = (e) => {
    composing.current = false
    imeKeyDown.current = false
    const caret = e.currentTarget.selectionEnd
    setTextFromInput(e.currentTarget.value) // 组字结束, 拿最终结果补一次
    follow()
    syncText(e.currentTarget.value, caret)
  }

  const onChange = (e) => {
    // 受控输入必须每次都更新 value, 否则输入法拿不到正确的上下文;
    // 只是组字期间不去动纸条(上面那个 effect 会跳过)。
    const caret = e.currentTarget.selectionEnd
    setTextFromInput(e.currentTarget.value)
    const inputType = e.nativeEvent.inputType || ''
    // Safari 选词后按回车时, keydown 仍可能是 229，但 input 已经明确是换行。
    // 这时必须立即提交，并顺手清掉可能滞留的 composition 状态。
    const committedLineBreak = inputType === 'insertLineBreak' || inputType === 'insertParagraph'
    if (committedLineBreak) {
      composing.current = false
      imeKeyDown.current = false
    }
    const nativeComposing = e.nativeEvent.isComposing === true
      || inputType === 'insertCompositionText'
    // 229 只在完全收不到 composition 事件的旧 IME 上作为单键兜底。一旦浏览器已经
    // 发过 compositionstart/end（Safari 会发），end 之后即使下一键仍是 229 也不能阻塞提交。
    const keyOnlyFallback = imeKeyDown.current && !hasCompositionEvents.current
    if (committedLineBreak || (!nativeComposing && !composing.current && !keyOnlyFallback)) {
      follow()
      syncText(e.currentTarget.value, caret)
    }
  }

  const onSelect = (e) => {
    if (!composing.current) syncCaret(e.currentTarget.value, e.currentTarget.selectionEnd)
  }

  return (
    <div className="panel" data-debug={debug}>
      <div className="row panel-ui">
        <span className="dot" data-on={phase === 'printing' || busy} data-muted={muted} />
        <strong>咕咕机</strong>
        <span className="meta">{live.contentLen.toFixed(1)} cm · {notes.length} 张已钉</span>
      </div>
      <textarea
        ref={input}
        className="input-proxy"
        data-debug={debug}
        value={text}
        disabled={inputDisabled}
        spellCheck={false}
        placeholder="在这里打字, 纸条会一行行印出来…"
        onChange={onChange}
        onSelect={onSelect}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onFocus={() => { live.inputFocused = true }}
        onBlur={() => { live.inputFocused = false }}
        onCompositionStart={() => {
          hasCompositionEvents.current = true
          composing.current = true
        }}
        onCompositionEnd={onCompositionEnd}
      />
    </div>
  )
}
