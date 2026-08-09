import { useEffect, useMemo, useRef } from 'react'
import { boardWidthForScene, layoutNotes } from '../lib/layout'
import { useStore } from '../store'
import { live } from '../live'

/**
 * 只负责借用浏览器的原生滚动/触摸惯性；真正的钉板和纸条仍由 WebGL 绘制。
 */
export default function BoardScroller() {
  const ref = useRef()
  const notes = useStore((s) => s.notes)
  const phase = useStore((s) => s.phase)
  const pinStage = useStore((s) => s.pinStage)
  const viewMode = useStore((s) => s.viewMode)
  const sceneSize = useStore((s) => s.sceneSize)
  const boardScroll = useStore((s) => s.boardScroll)
  const setBoardScroll = useStore((s) => s.setBoardScroll)
  const boardWidth = boardWidthForScene(sceneSize.width)
  const layout = useMemo(() => {
    const visualNotes = [...notes].reverse()
    if (phase === 'pinning' && pinStage !== 'scrolling') {
      visualNotes.unshift({ id: live.pendingId, len: live.contentLen })
    }
    return layoutNotes(visualNotes, boardWidth, sceneSize.height - 1.3)
  }, [notes, phase, pinStage, boardWidth, sceneSize.height])
  const contentHeight = Math.max(
    sceneSize.pixelHeight,
    layout.height / sceneSize.height * sceneSize.pixelHeight + 24,
  )

  useEffect(() => {
    if (viewMode === 'board' && ref.current && Math.abs(ref.current.scrollTop - boardScroll) > 1) {
      ref.current.scrollTop = boardScroll
    }
  }, [viewMode, boardScroll])

  if (viewMode !== 'board') return null
  return (
    <div
      ref={ref}
      className="board-scroll"
      onScroll={(e) => setBoardScroll(e.currentTarget.scrollTop)}
      aria-label="钉板"
    >
      <div style={{ height: contentHeight }} />
    </div>
  )
}
