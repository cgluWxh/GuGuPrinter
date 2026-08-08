import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import Board from './Board'
import Printer from './Printer'
import Strip from './Strip'
import Notes from './Notes'
import { FRAME_W, FRAME_H, LOOK_AT, PRINTER_POS, PRINTER_SIZE, SLOT_OFFSET } from '../lib/config'
import { PRINTER_VIEW_RATIO, boardWidthForScene } from '../lib/layout'
import { live } from '../live'
import { useStore } from '../store'
import { moveInputProxy } from '../lib/inputProxy'
import * as THREE from 'three'

/**
 * 相机: 正对打印机, 只在 z 轴上。
 * 距离取「装满 FRAME_W」和「装满 FRAME_H」里更远的那个, 所以任何宽高比都不会切到内容 ——
 * 宽屏富余在左右, 方屏富余在上下。数值由 lib/config 里那组常量给定(用 fit 脚本解出来的)。
 */
function Rig() {
  const { camera, size, pointer } = useThree()
  const setSceneSize = useStore((s) => s.setSceneSize)
  const lastSize = useRef('')
  useFrame(() => {
    const aspect = size.width / Math.max(1, size.height)
    const tan = Math.tan(((camera.fov * Math.PI) / 180) / 2)
    const dist = Math.max(FRAME_W / 2 / (tan * aspect), FRAME_H / 2 / tan)
    camera.position.set(
      LOOK_AT[0] + pointer.x * 1.0,     // 轻微视差, 不破坏正视
      LOOK_AT[1] + pointer.y * 0.6,
      LOOK_AT[2] + dist,
    )
    camera.lookAt(LOOK_AT[0], LOOK_AT[1], LOOK_AT[2])
    const worldHeight = 2 * tan * dist
    const worldWidth = worldHeight * aspect
    const key = `${size.width}:${size.height}:${worldWidth.toFixed(4)}`
    if (key !== lastSize.current) {
      lastSize.current = key
      setSceneSize({
        width: worldWidth,
        height: worldHeight,
        pixelWidth: size.width,
        pixelHeight: size.height,
      })
    }
  })
  return null
}

/** 统一推进双模式的位置，保证打印机、纸带、输入法锚点使用完全相同的坐标。 */
function SceneController() {
  useFrame((_, dt) => {
    const { viewMode, boardScroll, sceneSize } = useStore.getState()
    const { width, height, pixelHeight } = sceneSize
    const left = LOOK_AT[0] - width / 2
    const top = LOOK_AT[1] + height / 2
    const edgePad = Math.max(0.65, Math.min(1.15, width * 0.025))
    const boardWidth = boardWidthForScene(width)
    const printPrinterX = PRINTER_POS[0] - 1.2
    const printerX = viewMode === 'board'
      ? left + width * PRINTER_VIEW_RATIO * 0.9 - PRINTER_SIZE[0] / 2
      : printPrinterX
    const boardX = viewMode === 'board'
      ? left + width * PRINTER_VIEW_RATIO + edgePad + boardWidth / 2
      : printPrinterX + PRINTER_SIZE[0] / 2 + 2.2 + boardWidth / 2
    const boardTop = top - edgePad
    const scrollWorld = boardScroll * height / Math.max(1, pixelHeight)
    const k = 1 - Math.exp(-Math.min(dt, 0.05) * 7.5)
    const scene = live.scene
    scene.printerPos[0] = THREE.MathUtils.lerp(scene.printerPos[0], printerX, k)
    scene.printerPos[1] = PRINTER_POS[1]
    scene.printerPos[2] = PRINTER_POS[2]
    scene.boardOrigin[0] = THREE.MathUtils.lerp(scene.boardOrigin[0], boardX, k)
    // 原生滚动要一比一跟手；只有横向的模式切换需要缓动。
    scene.boardOrigin[1] = boardTop + scrollWorld
    scene.boardOrigin[2] = 0
    scene.boardWidth = boardWidth
    scene.slotWorld[0] = scene.printerPos[0] + SLOT_OFFSET[0]
    scene.slotWorld[1] = scene.printerPos[1] + SLOT_OFFSET[1]
    scene.slotWorld[2] = scene.printerPos[2] + SLOT_OFFSET[2]
  }, -10)
  return null
}

const caretWorld = new THREE.Vector3()

/** 把纸面输入位置投影到屏幕, 供透明原生 textarea 和系统 IME 定位。 */
function InputAnchor() {
  const { camera, gl } = useThree()
  useFrame(() => {
    const c = live.curve
    if (!c || !live.tex || live.fed <= 0) return
    const d = Math.max(0, Math.min(live.fed, live.fed - live.caret.s))
    const u = c.n > 1 ? d / c.len * (c.n - 1) : 0
    const i0 = Math.max(0, Math.min(c.n - 1, Math.floor(u)))
    const i1 = Math.min(c.n - 1, i0 + 1)
    const t = u - i0
    const x = THREE.MathUtils.lerp(c.pts[i0 * 3], c.pts[i1 * 3], t) + live.caret.x
    const y = THREE.MathUtils.lerp(c.pts[i0 * 3 + 1], c.pts[i1 * 3 + 1], t)
    const z = THREE.MathUtils.lerp(c.pts[i0 * 3 + 2], c.pts[i1 * 3 + 2], t) + 0.08
    caretWorld.set(x + live.scene.slotWorld[0], y + live.scene.slotWorld[1], z + live.scene.slotWorld[2])
    camera.updateMatrixWorld()
    caretWorld.project(camera)
    const rect = gl.domElement.getBoundingClientRect()
    const sx = rect.left + (caretWorld.x * 0.5 + 0.5) * rect.width
    const sy = rect.top + (-caretWorld.y * 0.5 + 0.5) * rect.height
    moveInputProxy(Math.max(4, Math.min(innerWidth - 4, sx)), Math.max(4, Math.min(innerHeight - 4, sy)))
  })
  return null
}

export default function Stage() {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ fov: 30, near: 1, far: 300, position: [10, 8, 50] }}
      gl={{ antialias: true }}
    >
      <color attach="background" args={['#f0e6d8']} />
      <fog attach="fog" args={['#f0e6d8', 90, 190]} />
      <Rig />
      <SceneController />
      <InputAnchor />

      <hemisphereLight args={['#fff6e8', '#b79b7a', 0.85]} />
      <directionalLight
        position={[-16, 26, 34]}
        intensity={1.5}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.05}
      >
        <orthographicCamera attach="shadow-camera" args={[-30, 30, 26, -26, 1, 120]} />
      </directionalLight>
      <directionalLight position={[22, 6, 20]} intensity={0.35} color="#ffd9b0" />

      <Board />
      <Printer />
      <Notes />
      <Strip />
    </Canvas>
  )
}
