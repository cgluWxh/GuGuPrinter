import { useMemo } from 'react'
import * as THREE from 'three'
import { PAPER_W } from '../lib/config'
import { gradientMap } from '../lib/toon'
import { noteAnchor } from '../lib/layout'
import { useStore } from '../store'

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

function Note({ note, index }) {
  const geo = useMemo(() => makeGeo(note.len, note.paperLen), [note])
  const grad = useMemo(() => gradientMap(0.82, 3), [])
  const a = noteAnchor(index, note.len)
  return (
    <group position={a.pos} rotation={[0, 0, a.tilt]}>
      <mesh geometry={geo} castShadow receiveShadow>
        <meshToonMaterial map={note.tex} gradientMap={grad} side={THREE.DoubleSide} />
      </mesh>
      {/* 图钉钉在顶边 (原点在底边, 所以顶边 y = len) */}
      <mesh position={[0, note.len - 0.55, 0.62]}>
        <sphereGeometry args={[0.42, 16, 16]} />
        <meshStandardMaterial color="#ef6f6c" roughness={0.35} />
      </mesh>
      <mesh position={[0, note.len - 0.55, 0.25]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.1, 0.1, 0.7, 8]} />
        <meshStandardMaterial color="#8a8f96" />
      </mesh>
    </group>
  )
}

export default function Notes() {
  const notes = useStore((s) => s.notes)
  return notes.map((n, i) => <Note key={n.id} note={n} index={i} />)
}
