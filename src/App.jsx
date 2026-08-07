import Stage from './components/Stage'
import Panel from './components/Panel'
import Splash from './components/Splash'
import { scroll } from './live'
import { useStore } from './store'

export default function App() {
  const started = useStore((s) => s.started)
  return (
    <div className="app" onWheel={(e) => scroll(e.deltaY)}>
      <Stage />
      {started ? (
        <>
          <Panel />
        </>
      ) : (
        <Splash />
      )}
    </div>
  )
}
