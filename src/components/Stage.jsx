import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import Board from './Board'
import Printer from './Printer'
import Strip from './Strip'
import Notes from './Notes'
import { FRAME_W, FRAME_H, LOOK_AT } from '../lib/config'

/**
 * 相机: 正对打印机, 只在 z 轴上。
 * 距离取「装满 FRAME_W」和「装满 FRAME_H」里更远的那个, 所以任何宽高比都不会切到内容 ——
 * 宽屏富余在左右, 方屏富余在上下。数值由 lib/config 里那组常量给定(用 fit 脚本解出来的)。
 */
function Rig() {
  const { camera, size, pointer } = useThree()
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
