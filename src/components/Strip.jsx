import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { makeRibbon, updateRibbon } from '../lib/ribbon'
import { integrate } from '../lib/curve'
import { gradientMap } from '../lib/toon'
import { PAPER_W, PX_PER_CM } from '../lib/config'
import { live, advance, pin, syncCaret } from '../live'
import { useStore } from '../store'
import { layoutNotes } from '../lib/layout'
import { caretIndexAtPoint } from '../lib/thermal'
import { selectInputProxy } from '../lib/inputProxy'

const TEAR_FROM_SLOT = 0.4
const TEAR_DASHES = 12

function sampleCurve(c, distance) {
  const d = Math.max(0, Math.min(c.len, distance))
  const u = c.n > 1 ? d / c.len * (c.n - 1) : 0
  const i0 = Math.max(0, Math.min(c.n - 1, Math.floor(u)))
  const i1 = Math.min(c.n - 1, i0 + 1)
  const t = u - i0
  return {
    x: THREE.MathUtils.lerp(c.pts[i0 * 3], c.pts[i1 * 3], t),
    y: THREE.MathUtils.lerp(c.pts[i0 * 3 + 1], c.pts[i1 * 3 + 1], t),
    z: THREE.MathUtils.lerp(c.pts[i0 * 3 + 2], c.pts[i1 * 3 + 2], t),
    ty: THREE.MathUtils.lerp(c.tans[i0 * 3 + 1], c.tans[i1 * 3 + 1], t),
    tz: THREE.MathUtils.lerp(c.tans[i0 * 3 + 2], c.tans[i1 * 3 + 2], t),
  }
}

export default function Strip() {
  const geo = useMemo(() => makeRibbon(900), [])
  const grad = useMemo(() => gradientMap(0.8, 3), [])
  const grp = useRef()
  const front = useRef()
  const caret = useRef()
  const tearGuide = useRef()
  const cache = useRef({})
  const lastFed = useRef(live.fed)
  const tearRevealAt = useRef(Infinity)

  const placeCaret = (e) => {
    e.stopPropagation()
    const st = useStore.getState()
    if (!e.uv || st.phase === 'ejecting' || st.phase === 'pinning') return
    const xPx = e.uv.x * PAPER_W * PX_PER_CM
    const sPx = (1 - e.uv.y) * live.paperLen * PX_PER_CM
    const index = caretIndexAtPoint(st.text, xPx, sPx)
    if (selectInputProxy(index)) {
      live.inputFocused = true
      syncCaret(st.text, index)
      live.caretRevealAt = Math.min(live.caretRevealAt, performance.now())
    }
  }

  useFrame((_, dt) => {
    advance(Math.min(0.05, dt))
    const st = useStore.getState()
    const now = performance.now()
    if (Math.abs(live.fed - lastFed.current) > 0.0001) {
      lastFed.current = live.fed
      tearRevealAt.current = now + 300
    }

    // 钉上过程: 曲率归零的同时挪到板子上的目标位置
    if (st.phase === 'pinning') {
      const pending = [
        { id: live.pendingId, len: live.contentLen },
        ...st.notes.slice().reverse(),
      ]
      const a = layoutNotes(pending, live.scene.boardWidth).anchors[0]
      const target = [
        live.scene.boardOrigin[0] + a.pos[0],
        live.scene.boardOrigin[1] + a.pos[1],
        live.scene.boardOrigin[2] + a.pos[2],
      ]
      // 只有最后的 flying 阶段才位移；滚动和腾位期间纸仍跟着出纸口。
      const t = live.moveT
      grp.current.position.set(
        THREE.MathUtils.lerp(live.scene.slotWorld[0], target[0], t),
        THREE.MathUtils.lerp(live.scene.slotWorld[1], target[1], t),
        THREE.MathUtils.lerp(live.scene.slotWorld[2], target[2], t),
      )
      grp.current.rotation.z = a.tilt * t
    } else {
      grp.current.position.set(...live.scene.slotWorld)
      grp.current.rotation.z = 0
    }

    if (live.fed < 0.05 || !live.tex) {
      geo.setDrawRange(0, 0)
      if (caret.current) caret.current.visible = false
      if (tearGuide.current) tearGuide.current.visible = false
      return
    }
    const c = integrate(live.fed, live.straighten, cache.current)
    cache.current = c
    live.curve = c
    updateRibbon(geo, c, live.fed, live.paperLen)
    if (caret.current) {
      const caretExposed = live.fed >= live.caret.s
      const cursorD = Math.min(live.fed, live.fed - live.caret.s + 0.22)
      const p = sampleCurve(c, cursorD)
      caret.current.position.set(p.x + live.caret.x, p.y - p.tz * 0.035, p.z + p.ty * 0.035)
      caret.current.rotation.x = Math.atan2(p.tz, p.ty)
      caret.current.visible = st.started && st.phase !== 'ejecting' && st.phase !== 'pinning'
        && caretExposed
        && live.inputFocused
        && performance.now() >= live.caretRevealAt
        && Math.floor(performance.now() / 520) % 2 === 0
    }
    if (tearGuide.current) {
      const p = sampleCurve(c, Math.min(live.fed, TEAR_FROM_SLOT))
      tearGuide.current.position.set(p.x, p.y - p.tz * 0.045, p.z + p.ty * 0.045)
      tearGuide.current.rotation.x = Math.atan2(p.tz, p.ty)
      const atPaperEnd = Math.abs(live.fed - live.contentLen) < 0.001
      tearGuide.current.visible = st.started && live.fed >= TEAR_FROM_SLOT
        && atPaperEnd
        && st.phase !== 'ejecting' && st.phase !== 'pinning'
        && now >= tearRevealAt.current
    }
    if (front.current.material.map !== live.tex) {
      front.current.material.map = live.tex
      front.current.material.needsUpdate = true
    }
  })

  return (
    <group ref={grp} position={live.scene.slotWorld}>
      {/* 正面: 印着内容 */}
      <mesh ref={front} geometry={geo} castShadow onClick={placeCaret}>
        <meshToonMaterial gradientMap={grad} side={THREE.FrontSide} />
      </mesh>
      {/* 背面: 素纸, 不镜像文字 */}
      <mesh geometry={geo} onClick={placeCaret}>
        <meshToonMaterial color="#ece7dc" gradientMap={grad} side={THREE.BackSide} />
      </mesh>
      <mesh ref={caret} renderOrder={2} visible={false}>
        <planeGeometry args={[0.055, 0.44]} />
        <meshBasicMaterial color="#2b2b33" side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <group ref={tearGuide} visible={false}>
        {Array.from({ length: TEAR_DASHES }, (_, i) => (
          <mesh
            key={i}
            position={[-PAPER_W / 2 + (i + 0.5) * PAPER_W / TEAR_DASHES, 0, 0]}
            renderOrder={3}
          >
            <planeGeometry args={[PAPER_W / TEAR_DASHES * 0.55, 0.045]} />
            <meshBasicMaterial color="#82786d" depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        ))}
        <mesh onClick={(e) => { e.stopPropagation(); pin() }} renderOrder={4}>
          <planeGeometry args={[PAPER_W, 0.42]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  )
}
