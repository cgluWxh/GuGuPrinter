import { useEffect, useRef } from 'react'
import { useStore } from '../store'
import { syncText, pin, follow, live } from '../live'

export default function Panel() {
  const { text, setText, phase, muted, toggleMute, notes, clearNotes, started } = useStore()
  // 输入法组字期间不重渲纸条: 拼音/候选还没定下来, 送纸和抖动会跟着乱跳。
  const composing = useRef(false)

  // 打字即打印。开机后才开始送纸; 组字中途跳过, 等 compositionend 再补。
  useEffect(() => {
    if (!started || composing.current) return
    syncText(text)
  }, [text, started])

  const onKeyDown = (e) => {
    // 229 是输入法吃掉按键时的占位 keyCode。有些 IME 不发 compositionstart, 靠它兜底。
    if (e.keyCode === 229 || e.nativeEvent.isComposing) composing.current = true
    else composing.current = false        // 普通按键顺手清掉可能残留的标记
  }

  const onCompositionEnd = (e) => {
    composing.current = false
    setText(e.target.value)               // 组字结束, 拿最终结果补一次
    follow()
    syncText(e.target.value)
  }

  const onChange = (e) => {
    // 受控输入必须每次都更新 value, 否则输入法拿不到正确的上下文;
    // 只是组字期间不去动纸条(上面那个 effect 会跳过)。
    setText(e.target.value)
    if (!e.nativeEvent.isComposing && !composing.current) follow()
  }

  const busy = phase === 'ejecting' || phase === 'pinning'
  return (
    <div className="panel">
      <div className="row">
        <span className="dot" data-on={phase === 'printing' || busy} />
        <strong>咕咕机</strong>
        <span className="meta">{live.contentLen.toFixed(1)} cm · {notes.length} 张已钉</span>
      </div>
      <textarea
        value={text}
        autoFocus
        spellCheck={false}
        placeholder="在这里打字, 纸条会一行行印出来…"
        onChange={onChange}
        onKeyDown={onKeyDown}
        onCompositionStart={() => { composing.current = true }}
        onCompositionEnd={onCompositionEnd}
      />
      <div className="row">
        <button onClick={pin} disabled={busy || !text.trim()}>撕下并钉上</button>
        <button className="ghost" onClick={() => setText('')} disabled={busy}>清空</button>
        <button className="ghost" onClick={toggleMute}>{muted ? '🔇' : '🔊'}</button>
        {notes.length > 0 && <button className="ghost" onClick={clearNotes}>清板</button>}
      </div>
    </div>
  )
}
