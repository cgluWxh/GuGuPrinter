import { useMemo, useRef } from 'react'
import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { gradientMap } from '../lib/toon'
import { PRINTER_SIZE, SLOT_OFFSET } from '../lib/config'
import { useStore } from '../store'
import { live, printPaperHead } from '../live'

const BODY = '#7fd4c1'
const LID = '#5fc0ad'
const DARK = '#3a4a52'
const EDGE = '#2f3d45'
const LED_ON = '#ffd166'
const LED_MUTED = '#a4a7a6'
const LED_MUTED_GLOW = '#c0c4c3'

export default function Printer() {
  const grad = useMemo(() => gradientMap(0.52, 4), [])
  const ref = useRef()
  const led = useRef()
  const printing = useStore((s) => s.phase)
  const muted = useStore((s) => s.muted)
  const toggleMuted = useStore((s) => s.toggleMuted)
  const setViewMode = useStore((s) => s.setViewMode)

  useFrame((_, dt) => {
    const t = performance.now() * 0.001
    // 步进时机身轻微抖动 —— 手感的一半来自这里
    const on = printing === 'printing' || printing === 'ejecting'
    const amp = on ? 0.045 : 0
    ref.current.position.x = live.scene.printerPos[0] + Math.sin(t * 74) * amp
    ref.current.position.y = live.scene.printerPos[1] + Math.sin(t * 61) * amp * 0.7
    ref.current.position.z = live.scene.printerPos[2]
    if (led.current) {
      const pulse = Math.sin(t * 12)
      led.current.material.color.set(muted ? LED_MUTED : LED_ON)
      led.current.material.emissive.set(muted ? LED_MUTED_GLOW : '#ffb703')
      led.current.material.emissiveIntensity = muted
        ? (on ? 0.3 + pulse * 0.1 : 0.12)
        : (on ? 1.6 + pulse * 0.9 : 0.35)
    }
  })

  const [w, h, d] = PRINTER_SIZE
  return (
    <group
      ref={ref}
      position={live.scene.printerPos}
      onClick={(e) => {
        const state = useStore.getState()
        if (state.viewMode !== 'board'
          || state.phase === 'ejecting'
          || state.phase === 'pinning') return
        e.stopPropagation()
        setViewMode('print')
        printPaperHead()
      }}
    >
      {/* 描边: 放大一圈的背面壳 */}
      <RoundedBox args={[w, h, d]} radius={0.9} smoothness={4} scale={1.035}>
        <meshBasicMaterial color={EDGE} side={1} />
      </RoundedBox>
      <RoundedBox args={[w, h, d]} radius={0.9} smoothness={4} castShadow>
        <meshToonMaterial color={BODY} gradientMap={grad} />
      </RoundedBox>

      {/* 顶盖: 后半段抬起一点, 前面让出出纸口 */}
      <RoundedBox args={[w + 0.5, 0.8, 5.4]} radius={0.3} smoothness={4}
        position={[0, 3.5, -2.0]} castShadow>
        <meshToonMaterial color={LID} gradientMap={grad} />
      </RoundedBox>

      {/* 出纸口: 顶面的深色横槽, 纸从这里向上吐 */}
      <mesh position={[0, 3.42, 2.5]}>
        <boxGeometry args={[6.0, 0.5, 1.3]} />
        <meshBasicMaterial color="#20292e" />
      </mesh>
      {/* 槽口两侧的压边 */}
      {[-3.35, 3.35].map((x) => (
        <mesh key={x} position={[x, 3.5, 2.5]}>
          <boxGeometry args={[0.7, 0.42, 1.6]} />
          <meshToonMaterial color={DARK} gradientMap={grad} />
        </mesh>
      ))}
      {/* 滚轴, 从槽口往下能看见一点 */}
      <mesh position={[0, 2.95, 2.5]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.5, 0.5, 5.6, 16]} />
        <meshToonMaterial color="#8e9aa2" gradientMap={grad} />
      </mesh>

      {/* 指示灯同时是全局静音按钮；透明外圈稍微扩大点击范围。 */}
      <group position={[-4.2, 1.1, 4.8]}>
        <mesh ref={led}>
          <sphereGeometry args={[0.32, 16, 16]} />
          <meshStandardMaterial color={LED_ON} emissive="#ffb703" emissiveIntensity={0.4} />
        </mesh>
        <mesh
          onClick={(e) => { e.stopPropagation(); toggleMuted() }}
          onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer' }}
          onPointerOut={() => { document.body.style.cursor = '' }}
        >
          <sphereGeometry args={[0.55, 16, 16]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>

      {/* 两只眼睛 */}
      {[-1.7, 1.7].map((x) => (
        <mesh key={x} position={[x, 1.0, 4.78]} scale={[1, 1.25, 0.5]}>
          <sphereGeometry args={[0.42, 18, 18]} />
          <meshBasicMaterial color={EDGE} />
        </mesh>
      ))}

      {/* 承板: 挂在软木板上的搁板, 顶面贴住机身底面 */}
      <RoundedBox args={[14, 0.55, 5]} radius={0.22} smoothness={3}
        position={[0, -3.775, -1.5]} castShadow receiveShadow>
        <meshToonMaterial color="#c8a273" gradientMap={grad} />
      </RoundedBox>

      {/* 给 Blender 模型留的锚点: 以后按名字找 PaperSlot 即可, 代码不用改 */}
      <group name="PaperSlot" position={SLOT_OFFSET} />
    </group>
  )
}
