import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { makeRibbon, updateRibbon } from '../lib/ribbon'
import { integrate } from '../lib/curve'
import { gradientMap } from '../lib/toon'
import { SLOT_WORLD } from '../lib/config'
import { live, advance, pin } from '../live'
import { useStore } from '../store'
import { noteAnchor } from '../lib/layout'

export default function Strip() {
  const geo = useMemo(() => makeRibbon(900), [])
  const grad = useMemo(() => gradientMap(0.8, 3), [])
  const grp = useRef()
  const front = useRef()
  const cache = useRef({})

  useFrame((_, dt) => {
    advance(Math.min(0.05, dt))
    const st = useStore.getState()

    // 钉上过程: 曲率归零的同时挪到板子上的目标位置
    if (st.phase === 'pinning') {
      const a = noteAnchor(st.notes.length, live.contentLen)
      // 用 moveT 而不是 pinT: 位移刻意落后于绷直, 详见 live.js 里的说明
      const t = live.moveT
      grp.current.position.set(
        THREE.MathUtils.lerp(SLOT_WORLD[0], a.pos[0], t),
        THREE.MathUtils.lerp(SLOT_WORLD[1], a.pos[1], t),
        THREE.MathUtils.lerp(SLOT_WORLD[2], a.pos[2], t),
      )
      grp.current.rotation.z = a.tilt * t
    } else {
      grp.current.position.set(...SLOT_WORLD)
      grp.current.rotation.z = 0
    }

    if (live.fed < 0.05 || !live.tex) { geo.setDrawRange(0, 0); return }
    const c = integrate(live.fed, live.straighten, cache.current)
    cache.current = c
    updateRibbon(geo, c, live.fed, live.paperLen)
    if (front.current.material.map !== live.tex) {
      front.current.material.map = live.tex
      front.current.material.needsUpdate = true
    }
  })

  return (
    <group ref={grp} position={SLOT_WORLD} onClick={pin}>
      {/* 正面: 印着内容 */}
      <mesh ref={front} geometry={geo} castShadow>
        <meshToonMaterial gradientMap={grad} side={THREE.FrontSide} />
      </mesh>
      {/* 背面: 素纸, 不镜像文字 */}
      <mesh geometry={geo}>
        <meshToonMaterial color="#ece7dc" gradientMap={grad} side={THREE.BackSide} />
      </mesh>
    </group>
  )
}
