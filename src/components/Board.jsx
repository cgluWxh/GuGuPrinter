import { useMemo } from 'react'
import { corkTexture, gradientMap } from '../lib/toon'

const W = 62, H = 36, CX = -4, CY = -2

export default function Board() {
  const cork = useMemo(() => corkTexture(), [])
  const grad = useMemo(() => gradientMap(0.6, 4), [])
  const frame = '#a9743f'
  const bars = [
    [CX, CY + H / 2, W + 2.4, 1.6],
    [CX, CY - H / 2, W + 2.4, 1.6],
    [CX - W / 2, CY, 1.6, H + 1.6],
    [CX + W / 2, CY, 1.6, H + 1.6],
  ]
  return (
    <group>
      <mesh position={[CX, CY, 0]} receiveShadow>
        <planeGeometry args={[W, H]} />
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
