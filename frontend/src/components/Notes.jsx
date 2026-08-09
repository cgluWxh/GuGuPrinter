import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { PAPER_W } from '../lib/config'
import { gradientMap } from '../lib/toon'
import { boardWidthForScene, columnCountForBoardWidth, layoutNotes } from '../lib/layout'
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

function shareURL(id) {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('t', id)
  return url.toString()
}

async function uploadText(text) {
  const response = await fetch('/api/upload-text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  })
  if (!response.ok) throw new Error('upload failed')
  const data = await response.json()
  if (typeof data.id !== 'string' || !data.id) throw new Error('invalid upload id')
  return data.id
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const input = document.createElement('textarea')
  input.value = text
  input.style.position = 'fixed'
  input.style.opacity = '0'
  document.body.appendChild(input)
  input.select()
  document.execCommand('copy')
  input.remove()
}

function forwardWheelToBoard(event) {
  const scroller = document.querySelector('.board-scroll')
  if (!scroller) return
  const unit = event.deltaMode === 1
    ? 16
    : event.deltaMode === 2 ? scroller.clientHeight : 1
  scroller.scrollTop += event.deltaY * unit
  event.preventDefault()
  event.stopPropagation()
}

function TackMenu({ note }) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [linkCopied, setLinkCopied] = useState(false)
  const [linkUploading, setLinkUploading] = useState(false)
  const root = useRef()
  const removeNote = useStore((s) => s.removeNote)

  useEffect(() => {
    if (!open) return undefined
    const close = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])

  const copyLink = async () => {
    if (linkUploading) return
    setLinkUploading(true)
    try {
      const id = await uploadText(note.text)
      await copyText(shareURL(id))
      setLinkCopied(true)
      window.setTimeout(() => setLinkCopied(false), 1200)
    } catch {
      setLinkCopied(false)
    } finally {
      setLinkUploading(false)
    }
  }

  const copyTextOnly = async () => {
    try {
      await copyText(note.text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1200)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Html center position={[0, note.len - 0.55, 0.95]} zIndexRange={[100, 20]}>
      <div
        ref={root}
        className="tack-menu-root"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onWheel={forwardWheelToBoard}
      >
        {open && (
          <div className="tack-menu" role="menu" aria-label="纸条操作">
            <button type="button" role="menuitem" onClick={() => removeNote(note.id)}>
              <span aria-hidden="true">🗑️</span>删除
            </button>
            <button type="button" role="menuitem" onClick={copyTextOnly}>
              <span aria-hidden="true">📄</span>{copied ? '已复制' : '复制文字'}
            </button>
            <button type="button" role="menuitem" onClick={copyLink} disabled={linkUploading}>
              <span aria-hidden="true">🔗</span>
              {linkUploading ? '上传中…' : (linkCopied ? '已复制' : '复制链接')}
            </button>
          </div>
        )}
        <button
          type="button"
          className="tack-hit-area"
          aria-label={open ? '关闭纸条菜单' : '打开纸条菜单'}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        />
      </div>
    </Html>
  )
}

function Note({ note, anchor }) {
  const geo = useMemo(() => makeGeo(note.len, note.paperLen), [note])
  const grad = useMemo(() => gradientMap(0.82, 3), [])
  return (
    <group position={anchor.pos} rotation={[0, 0, anchor.tilt]}>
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
      <TackMenu note={note} />
    </group>
  )
}

export default function Notes() {
  const notes = useStore((s) => s.notes)
  const phase = useStore((s) => s.phase)
  const pinStage = useStore((s) => s.pinStage)
  const sceneSize = useStore((s) => s.sceneSize)
  const ensureLayoutColumns = useStore((s) => s.ensureLayoutColumns)
  const group = useRef()
  const width = boardWidthForScene(sceneSize.width)
  const columns = columnCountForBoardWidth(width)
  useEffect(() => ensureLayoutColumns(columns), [columns, ensureLayoutColumns])
  const visualNotes = useMemo(() => [...notes].reverse(), [notes])
  const hasReservedSpace = phase === 'pinning' && pinStage !== 'scrolling'
  const layoutNotesInput = hasReservedSpace
    ? [{ id: live.pendingId, len: live.contentLen }, ...visualNotes]
    : visualNotes
  const layout = useMemo(
    () => layoutNotes(layoutNotesInput, width, sceneSize.height - 1.3),
    [layoutNotesInput, width, sceneSize.height],
  )
  const anchorOffset = hasReservedSpace ? 1 : 0
  useFrame(() => group.current?.position.set(...live.scene.boardOrigin))
  return (
    <group ref={group}>
      {visualNotes.map((n, i) => (
        <Note key={n.id} note={n} anchor={layout.anchors[i + anchorOffset]} />
      ))}
    </group>
  )
}
