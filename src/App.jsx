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
    </div>
  )
}
