import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { gradientMap } from '../lib/toon'
import { boardWidthForScene, layoutNotes } from '../lib/layout'
import { live } from '../live'
import { useStore } from '../store'

export default function Board() {
  const group = useRef()
  const notes = useStore((s) => s.notes)
  const phase = useStore((s) => s.phase)
  const pinStage = useStore((s) => s.pinStage)
  const sceneSize = useStore((s) => s.sceneSize)
  const setViewMode = useStore((s) => s.setViewMode)
  const width = boardWidthForScene(sceneSize.width)
  const layout = useMemo(() => {
    const visualNotes = [...notes].reverse()
    if (phase === 'pinning' && pinStage !== 'scrolling') {
      visualNotes.unshift({ id: live.pendingId, len: live.contentLen })
    }
    return layoutNotes(visualNotes, width, sceneSize.height - 1.3)
  }, [notes, phase, pinStage, width, sceneSize.height])
  const height = layout.height
  const grad = useMemo(() => gradientMap(0.6, 4), [])
  const frame = '#3a4a52'
  const background = '#E8E3DB'

  const bars = [
    [0, 0, width + 2.4, 1.15],
    [0, -height, width + 2.4, 1.15],
    [-width / 2, -height / 2, 1.15, height + 1.15],
    [width / 2, -height / 2, 1.15, height + 1.15],
  ]
  useFrame(() => {
    group.current?.position.set(...live.scene.boardOrigin)
  })
  return (
    <group
      ref={group}
      onClick={(e) => {
        const state = useStore.getState()
        if (state.viewMode !== 'print'
          || state.phase === 'ejecting'
          || state.phase === 'pinning') return
        e.stopPropagation()
        setViewMode('board')
      }}
    >
      <mesh position={[0, -height / 2, 0]} receiveShadow>
        <planeGeometry args={[width, height]} />
        <meshToonMaterial color={background} gradientMap={grad} />
      </mesh>
      {bars.map(([x, y, w, h], i) => (
        <mesh key={i} position={[x, y, 0.35]} castShadow receiveShadow>
          <boxGeometry args={[w, h, 1.1]} />
          <meshToonMaterial color={frame} gradientMap={grad} />
        </mesh>
      ))}
    </group>
  )
}
