import { useEffect, useMemo, useRef } from 'react'
import { boardWidthForScene, layoutNotes } from '../lib/layout'
import { useStore } from '../store'

/**
 * 只负责借用浏览器的原生滚动/触摸惯性；真正的钉板和纸条仍由 WebGL 绘制。
 */
export default function BoardScroller() {
  const ref = useRef()
  const notes = useStore((s) => s.notes)
  const viewMode = useStore((s) => s.viewMode)
  const sceneSize = useStore((s) => s.sceneSize)
  const boardScroll = useStore((s) => s.boardScroll)
  const setBoardScroll = useStore((s) => s.setBoardScroll)
  const boardWidth = boardWidthForScene(sceneSize.width)
  const layout = useMemo(
    () => layoutNotes(notes, boardWidth, sceneSize.height - 1.3),
    [notes, boardWidth, sceneSize.height],
  )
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
