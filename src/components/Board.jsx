import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { corkTexture, gradientMap } from '../lib/toon'
import { boardWidthForScene, layoutNotes } from '../lib/layout'
import { live } from '../live'
import { useStore } from '../store'

export default function Board() {
  const group = useRef()
  const notes = useStore((s) => s.notes)
  const sceneSize = useStore((s) => s.sceneSize)
  const setViewMode = useStore((s) => s.setViewMode)
  const width = boardWidthForScene(sceneSize.width)
  const layout = useMemo(
    () => layoutNotes(notes, width, sceneSize.height - 1.3),
    [notes, width, sceneSize.height],
  )
  const height = layout.height
  const cork = useMemo(() => corkTexture(), [])
  const grad = useMemo(() => gradientMap(0.6, 4), [])
  const frame = '#a9743f'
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
        if (useStore.getState().viewMode !== 'print') return
        e.stopPropagation()
        setViewMode('board')
      }}
    >
      <mesh position={[0, -height / 2, 0]} receiveShadow>
        <planeGeometry args={[width, height]} />
        <meshToonMaterial map={cork} gradientMap={grad} />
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
