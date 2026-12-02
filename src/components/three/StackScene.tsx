import { Canvas, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Phase } from '../../lib/sensor/engine'

export interface LiveRef {
  p: number
  phase: Phase
}

const PLATES = 14
const PLATE_H = 0.12
const GAP = 0.018
const SCALE = 3.6 // scene units per metre of travel

const PHASE_COLOR: Record<Phase, string> = {
  calib: '#5E778C',
  bottom: '#A9BAC6',
  up: '#F2C230',
  top: '#E8EEF1',
  down: '#35A9C6',
}

function plateTexture(label: string, highlighted: boolean) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 48
  const g = c.getContext('2d')!
  g.fillStyle = highlighted ? '#2B4560' : '#1E3144'
  g.fillRect(0, 0, 512, 48)
  g.fillStyle = 'rgba(255,255,255,0.05)'
  for (let x = 0; x < 512; x += 6) g.fillRect(x, 0, 1, 48)
  g.font = '800 34px "Big Shoulders Display", sans-serif'
  g.fillStyle = highlighted ? '#F2C230' : '#7F93A3'
  g.textBaseline = 'middle'
  g.fillText(label, 28, 26)
  g.fillRect(400, 18, 80, 12)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function Stack({ live, selected, step }: { live: React.MutableRefObject<LiveRef>; selected: number; step: number }) {
  const moving = useRef<THREE.Group>(null!)
  const screen = useRef<THREE.MeshStandardMaterial>(null!)
  const ruler = useRef<THREE.Mesh>(null!)
  const rulerMat = useRef<THREE.MeshBasicMaterial>(null!)
  const peak = useRef<THREE.Mesh>(null!)
  const base = useRef(0)
  const lastPhase = useRef<Phase>('calib')
  const y = useRef(0)
  const peakY = useRef(0)
  const color = useMemo(() => new THREE.Color(), [])

  const textures = useMemo(
    () => Array.from({ length: PLATES }, (_, i) => plateTexture(`${(i + 1) * step}`, i < selected)),
    [selected, step],
  )
  useEffect(() => () => textures.forEach((t) => t.dispose()), [textures])

  useFrame((_, dt) => {
    const L = live.current
    if ((L.phase === 'bottom' || L.phase === 'calib') && lastPhase.current !== L.phase) base.current = L.p
    lastPhase.current = L.phase
    let target = Math.max(0, L.p - base.current) * SCALE
    if (L.phase === 'bottom' || L.phase === 'calib') target = 0
    target = Math.min(target, 2.6)
    y.current += (target - y.current) * Math.min(1, dt * 18)
    moving.current.position.y = y.current
    if (y.current > peakY.current) peakY.current = y.current
    peak.current.position.y = peakY.current + PLATES * (PLATE_H + GAP)
    peak.current.visible = false
    color.set(PHASE_COLOR[L.phase])
    screen.current.emissive.lerp(color, Math.min(1, dt * 10))
    rulerMat.current.color.lerp(color, Math.min(1, dt * 10))
    ruler.current.scale.y = Math.max(0.001, y.current)
    ruler.current.position.y = PLATES * (PLATE_H + GAP) + y.current / 2
  })

  const topOfStack = PLATES * (PLATE_H + GAP)
  const plates = (from: number, to: number) =>
    Array.from({ length: to - from }, (_, k) => {
      const i = from + k
      return (
        <mesh key={i} position={[0, (PLATES - 1 - i) * (PLATE_H + GAP) + PLATE_H / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.7, PLATE_H, 0.9]} />
          <meshStandardMaterial attach="material-0" color="#1E3144" roughness={0.55} metalness={0.5} />
          <meshStandardMaterial attach="material-1" color="#1E3144" roughness={0.55} metalness={0.5} />
          <meshStandardMaterial attach="material-2" color="#2A4258" roughness={0.4} metalness={0.6} />
          <meshStandardMaterial attach="material-3" color="#15232F" roughness={0.6} metalness={0.4} />
          <meshStandardMaterial attach="material-4" map={textures[i]} roughness={0.5} metalness={0.4} />
          <meshStandardMaterial attach="material-5" color="#1E3144" roughness={0.55} metalness={0.5} />
        </mesh>
      )
    })
  const moved = Math.max(1, Math.min(PLATES, selected))

  return (
    <group position={[0, -1.3, 0]}>
      {/* guide rods */}
      {[-0.62, 0.62].map((x) => (
        <mesh key={x} position={[x, 1.9, -0.1]}>
          <cylinderGeometry args={[0.035, 0.035, 3.8, 16]} />
          <meshStandardMaterial color="#C9D4DC" metalness={1} roughness={0.18} />
        </mesh>
      ))}
      {/* resting plates (below the pin) */}
      {plates(moved, PLATES)}
      {/* moving plates (pin and above) */}
      <group ref={moving}>
        {plates(0, moved)}
        {/* pin */}
        <mesh position={[0.95, (PLATES - moved) * (PLATE_H + GAP) + PLATE_H / 2, 0.15]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.03, 0.03, 0.45, 12]} />
          <meshStandardMaterial color="#F2C230" metalness={0.6} roughness={0.3} />
        </mesh>
        {/* selector rod + cable */}
        <mesh position={[0, topOfStack + 0.7, -0.1]}>
          <cylinderGeometry args={[0.02, 0.02, 1.4, 8]} />
          <meshStandardMaterial color="#8A9BA8" metalness={0.9} roughness={0.35} />
        </mesh>
        {/* phone on the top plate */}
        <group position={[0.05, topOfStack + 0.03, 0.08]} rotation={[0, 0.25, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.42, 0.04, 0.86]} />
            <meshStandardMaterial color="#0B1117" metalness={0.6} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.021, 0]}>
            <boxGeometry args={[0.38, 0.002, 0.8]} />
            <meshStandardMaterial ref={screen} color="#06090C" emissive="#5E778C" emissiveIntensity={0.9} />
          </mesh>
        </group>
      </group>
      {/* travel ruler */}
      <mesh ref={ruler} position={[-1.1, topOfStack, 0.3]}>
        <boxGeometry args={[0.05, 1, 0.05]} />
        <meshBasicMaterial ref={rulerMat} color="#A9BAC6" />
      </mesh>
      <mesh ref={peak} position={[-1.1, topOfStack, 0.3]}>
        <boxGeometry args={[0.28, 0.015, 0.015]} />
        <meshBasicMaterial color="#E8EEF1" />
      </mesh>
      {/* base */}
      <mesh position={[0, -0.05, 0]} receiveShadow>
        <boxGeometry args={[2.3, 0.1, 1.3]} />
        <meshStandardMaterial color="#101C27" roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 0]} receiveShadow>
        <circleGeometry args={[4, 48]} />
        <meshStandardMaterial color="#142230" roughness={1} />
      </mesh>
    </group>
  )
}

function Rig() {
  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime
    camera.position.x = 2.9 + Math.sin(t * 0.25) * 0.4
    camera.position.y = 1.9
    camera.position.z = 4.6
    camera.lookAt(0, 0.75, 0)
  })
  return null
}

export default function StackScene({ live, selected, step = 5 }: { live: React.MutableRefObject<LiveRef>; selected: number; step?: number }) {
  return (
    <Canvas shadows dpr={[1, 2]} camera={{ fov: 38, position: [3.6, 2.4, 5.4] }} gl={{ antialias: true, alpha: true }} aria-label="Pacco pesi in tempo reale">
      <ambientLight intensity={0.55} color="#9FB6C8" />
      <directionalLight position={[3, 6, 4]} intensity={2.2} castShadow shadow-mapSize={[1024, 1024]} />
      <pointLight position={[-3, 2, -2]} intensity={6} color="#35A9C6" distance={9} />
      <pointLight position={[2, 4, 3]} intensity={3} color="#F2C230" distance={8} />
      <Stack live={live} selected={selected} step={step} />
      <Rig />
    </Canvas>
  )
}
