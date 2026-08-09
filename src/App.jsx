import Stage from './components/Stage'
import Panel from './components/Panel'
import Splash from './components/Splash'
import { scroll } from './live'
import { useStore } from './store'
import { focusInputProxy } from './lib/inputProxy'
import BoardScroller from './components/BoardScroller'

export default function App() {
  const started = useStore((s) => s.started)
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
    </div>
  )
}
