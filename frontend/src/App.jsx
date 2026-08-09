import { useEffect } from 'react'
import Stage from './components/Stage'
import Panel from './components/Panel'
import Splash from './components/Splash'
import { scroll } from './live'
import { useStore } from './store'
import { focusInputProxy } from './lib/inputProxy'
import BoardScroller from './components/BoardScroller'
import StorageTransfer from './components/StorageTransfer'

export default function App() {
  const started = useStore((s) => s.started)
  const sharedTextStatus = useStore((s) => s.sharedTextStatus)
  const sharedTextError = useStore((s) => s.sharedTextError)
  const loadSharedText = useStore((s) => s.loadSharedText)

  useEffect(() => {
    if (sharedTextStatus === 'pending') loadSharedText()
  }, [loadSharedText, sharedTextStatus])

  const loadingSharedText = sharedTextStatus === 'pending' || sharedTextStatus === 'loading'
  return (
    <div
      className="app"
      onWheel={(e) => {
        if (useStore.getState().viewMode === 'print') scroll(e.deltaY)
      }}
      onPointerDown={(e) => {
        if (started && e.target.tagName === 'CANVAS' && useStore.getState().viewMode === 'print') {
          focusInputProxy()
        }
      }}
    >
      <StorageTransfer />
      <Stage />
      {started ? (
        <>
          <BoardScroller />
          <Panel />
        </>
      ) : (
        <Splash />
      )}
      <div className="portrait-blocker" role="alert">
        咕咕机只能在横屏时使用哦！如果你在使用手机，换成电脑试试吧！
      </div>
      {(loadingSharedText || sharedTextStatus === 'error') && (
        <div className="text-loader" role="alert" aria-live="polite">
          {loadingSharedText ? (
            <>
              <span className="text-loader-spinner" aria-hidden="true" />
              <span>正在加载咕咕纸条…</span>
            </>
          ) : (
            <>
              <span>{sharedTextError}</span>
              <button type="button" onClick={loadSharedText}>重试</button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
