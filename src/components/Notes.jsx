import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { PAPER_W } from '../lib/config'
import { gradientMap } from '../lib/toon'
import { boardWidthForScene, layoutNotes } from '../lib/layout'
import { useStore } from '../store'
import { live } from '../live'

/** 钉上的纸条: 烘焙成静态四边形, 带一点鼓起和底边翘角, 不再参与任何模拟 */
function makeGeo(len, paperLen) {
  const g = new THREE.PlaneGeometry(PAPER_W, len, 6, Math.max(2, Math.ceil(len / 2)))
  const p = g.attributes.position
  const uv = g.attributes.uv
  const v0 = 1 - len / paperLen
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i)
    const ty = (y + len / 2) / len          // 0=底 1=顶
    // 横向轻微鼓起 + 底边翘起(自由端), 纸的呆感
    const bow = (1 - (x / (PAPER_W / 2)) ** 2) * 0.12
    const curl = Math.pow(1 - ty, 3) * 0.5
    p.setZ(i, bow + curl)
    uv.setY(i, v0 + (1 - v0) * ty)          // 只取贴图里有内容的那段
  }
  g.translate(0, len / 2, 0)                // 原点移到底边, 与锚点对齐
  g.computeVertexNormals()
  return g
}

function Note({ note, anchor }) {
  const ref = useRef()
  const geo = useMemo(() => makeGeo(note.len, note.paperLen), [note])
  const grad = useMemo(() => gradientMap(0.82, 3), [])
  useFrame((_, dt) => {
    const p = ref.current
    if (!p) return
    const k = 1 - Math.exp(-Math.min(dt, 0.05) * 9)
    p.position.x = THREE.MathUtils.lerp(p.position.x, anchor.pos[0], k)
    p.position.y = THREE.MathUtils.lerp(p.position.y, anchor.pos[1], k)
    p.position.z = anchor.pos[2]
    p.rotation.z = THREE.MathUtils.lerp(p.rotation.z, anchor.tilt, k)
  })
  return (
    <group ref={ref} position={anchor.pos} rotation={[0, 0, anchor.tilt]}>
      <mesh geometry={geo} castShadow receiveShadow>
        <meshToonMaterial map={note.tex} gradientMap={grad} side={THREE.DoubleSide} />
      </mesh>
      {/* 图钉钉在顶边；整组缩至原来的 0.8，钉点位置保持不变。 */}
      <group position={[0, note.len - 0.55, 0]} scale={0.8}>
        <mesh position={[0, 0, 0.62]}>
          <sphereGeometry args={[0.42, 16, 16]} />
          <meshStandardMaterial color="#ef6f6c" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0, 0.25]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.1, 0.1, 0.7, 8]} />
          <meshStandardMaterial color="#8a8f96" />
        </mesh>
      </group>
    </group>
  )
}

export default function Notes() {
  const notes = useStore((s) => s.notes)
  const phase = useStore((s) => s.phase)
  const sceneSize = useStore((s) => s.sceneSize)
  const group = useRef()
  const width = boardWidthForScene(sceneSize.width)
  const visualNotes = useMemo(() => [...notes].reverse(), [notes])
  const layoutNotesInput = phase === 'pinning'
    ? [{ id: live.pendingId, len: live.contentLen }, ...visualNotes]
    : visualNotes
  const layout = useMemo(
    () => layoutNotes(layoutNotesInput, width, sceneSize.height - 1.3),
    [layoutNotesInput, width, sceneSize.height],
  )
  const anchorOffset = phase === 'pinning' ? 1 : 0
  useFrame(() => group.current?.position.set(...live.scene.boardOrigin))
  return (
    <group ref={group}>
      {visualNotes.map((n, i) => (
        <Note key={n.id} note={n} anchor={layout.anchors[i + anchorOffset]} />
      ))}
    </group>
  )
}
