import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Muscle } from '../../lib/program'

const COLD = new THREE.Color('#2E4860')
const HOT = new THREE.Color('#F2C230')
const BASE = '#33506A'

/** sets → 0..1, saturating at `full` sets/week */
const level = (sets: number, full: number) => Math.min(1, sets / full)

type V3 = [number, number, number]
function MuscleMesh({
  muscle: id, sets, full, selected, onSelect, children, position, rotation, scale,
}: {
  muscle: Muscle; sets: Record<Muscle, number>; full: number; selected: Muscle | null; onSelect: (m: Muscle) => void; children: React.ReactNode
  position?: V3; rotation?: V3; scale?: V3
}) {
  const mat = useRef<THREE.MeshStandardMaterial>(null!)
  const target = useMemo(() => COLD.clone().lerp(HOT, level(sets[id], full)), [sets, id, full])
  useFrame(({ clock }, dt) => {
    mat.current.color.lerp(target, Math.min(1, dt * 4))
    const pulse = selected === id ? 0.35 + Math.sin(clock.elapsedTime * 5) * 0.2 : 0.08 * level(sets[id], full)
    mat.current.emissiveIntensity += (pulse - mat.current.emissiveIntensity) * Math.min(1, dt * 6)
  })
  return (
    <mesh
      position={position}
      rotation={rotation}
      scale={scale}
      castShadow
      onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onSelect(id) }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer' }}
      onPointerOut={() => { document.body.style.cursor = '' }}
    >
      {children}
      <meshStandardMaterial ref={mat} color={COLD} emissive={HOT} emissiveIntensity={0} roughness={0.45} metalness={0.15} />
    </mesh>
  )
}

function Base(props: { children: React.ReactNode; position?: V3; rotation?: V3; scale?: V3 }) {
  return (
    <mesh position={props.position} rotation={props.rotation} scale={props.scale} castShadow>
      {props.children}
      <meshStandardMaterial color={BASE} roughness={0.7} metalness={0.2} />
    </mesh>
  )
}

function Body({ sets, full, selected, onSelect }: { sets: Record<Muscle, number>; full: number; selected: Muscle | null; onSelect: (m: Muscle) => void }) {
  const M = { sets, full, selected, onSelect }
  const arm = (side: 1 | -1) => (
    <group position={[side * 0.86, 1.62, 0]} rotation={[0, 0, side * 0.16]}>
      {/* shoulder caps: front, side, rear */}
      <MuscleMesh muscle="deltAnt" {...M} position={[side * 0.02, -0.04, 0.13]} scale={[0.2, 0.25, 0.15]}><sphereGeometry args={[1, 28, 18]} /></MuscleMesh>
      <MuscleMesh muscle="deltLat" {...M} position={[side * 0.1, -0.03, 0]} scale={[0.15, 0.27, 0.19]}><sphereGeometry args={[1, 28, 18]} /></MuscleMesh>
      <MuscleMesh muscle="deltPost" {...M} position={[side * 0.02, -0.04, -0.13]} scale={[0.2, 0.25, 0.15]}><sphereGeometry args={[1, 28, 18]} /></MuscleMesh>
      {/* upper arm core + muscles */}
      <Base position={[side * 0.04, -0.55, 0]}><capsuleGeometry args={[0.12, 0.5, 8, 16]} /></Base>
      <MuscleMesh muscle="bicipiti" {...M} position={[side * 0.04, -0.55, 0.075]} scale={[0.125, 0.29, 0.115]}><sphereGeometry args={[1, 28, 18]} /></MuscleMesh>
      <MuscleMesh muscle="tricipiti" {...M} position={[side * 0.04, -0.5, -0.075]} scale={[0.135, 0.33, 0.12]}><sphereGeometry args={[1, 28, 18]} /></MuscleMesh>
      {/* elbow, forearm, hand */}
      <Base position={[side * 0.05, -0.93, 0]}><sphereGeometry args={[0.115, 20, 14]} /></Base>
      <group position={[side * 0.05, -0.93, 0]} rotation={[0.25, 0, side * -0.06]}>
        <Base position={[0, -0.36, 0]}><capsuleGeometry args={[0.105, 0.5, 8, 16]} /></Base>
        <Base position={[0, -0.74, 0]} scale={[0.9, 1.15, 0.7]}><sphereGeometry args={[0.11, 16, 12]} /></Base>
      </group>
    </group>
  )
  return (
    <group position={[0, -0.55, 0]}>
      {/* head + neck */}
      <Base position={[0, 2.3, 0.02]} scale={[0.92, 1.08, 1]}><sphereGeometry args={[0.27, 32, 24]} /></Base>
      <Base position={[0, 1.95, 0]}><cylinderGeometry args={[0.13, 0.16, 0.32, 20]} /></Base>
      {/* traps */}
      <Base position={[0, 1.74, -0.06]} scale={[0.56, 0.17, 0.27]}><sphereGeometry args={[1, 28, 18]} /></Base>
      {/* torso: one lathed V-taper shell */}
      <Torso />
      {/* chest */}
      {[-1, 1].map((s) => (
        <MuscleMesh key={`p${s}`} muscle="petto" {...M} position={[s * 0.29, 1.38, 0.33]} rotation={[0.1, s * 0.3, s * -0.1]} scale={[0.32, 0.2, 0.13]}>
          <sphereGeometry args={[1, 32, 20]} />
        </MuscleMesh>
      ))}
      {/* lats: wide on top, tapering to the waist */}
      {[-1, 1].map((s) => (
        <MuscleMesh key={`l${s}`} muscle="dorsali" {...M} position={[s * 0.5, 1.12, -0.2]} rotation={[0.12, s * -0.4, s * 0.3]} scale={[0.27, 0.52, 0.16]}>
          <sphereGeometry args={[1, 32, 20]} />
        </MuscleMesh>
      ))}
      {arm(1)}
      {arm(-1)}
    </group>
  )
}

function Torso() {
  const geo = useMemo(() => {
    const pts = [
      [0.0, -0.12], [0.36, -0.1], [0.5, 0.02], [0.53, 0.2], [0.48, 0.45], [0.5, 0.68], [0.6, 0.92],
      [0.72, 1.16], [0.79, 1.38], [0.78, 1.56], [0.66, 1.7], [0.42, 1.8], [0.16, 1.85], [0.0, 1.86],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    const g = new THREE.LatheGeometry(pts, 56)
    g.computeVertexNormals()
    return g
  }, [])
  return (
    <mesh geometry={geo} scale={[1, 1, 0.56]} castShadow>
      <meshStandardMaterial color={BASE} roughness={0.6} metalness={0.2} />
    </mesh>
  )
}

function Platform() {
  const ring = useRef<THREE.Mesh>(null!)
  useFrame(({ clock }) => { ring.current.rotation.z = clock.elapsedTime * 0.15 })
  return (
    <group position={[0, -0.95, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh receiveShadow>
        <circleGeometry args={[1.9, 64]} />
        <meshStandardMaterial color="#182938" roughness={0.9} />
      </mesh>
      <mesh ref={ring} position={[0, 0, 0.005]}>
        <ringGeometry args={[1.62, 1.66, 64, 1, 0, Math.PI * 1.6]} />
        <meshBasicMaterial color="#F2C230" transparent opacity={0.55} />
      </mesh>
      <mesh position={[0, 0, 0.004]}>
        <ringGeometry args={[1.86, 1.9, 64]} />
        <meshBasicMaterial color="#36536E" />
      </mesh>
    </group>
  )
}

export default function BodyScene({ sets, full = 18, selected, onSelect }: { sets: Record<Muscle, number>; full?: number; selected: Muscle | null; onSelect: (m: Muscle | null) => void }) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ fov: 32, position: [0, 1.2, 7.6] }}
      gl={{ antialias: true, alpha: true }}
      onPointerMissed={() => onSelect(null)}
      aria-label="Modello del corpo colorato per serie settimanali"
    >
      <ambientLight intensity={0.75} color="#A9C2D6" />
      <hemisphereLight args={["#C9DCEB", "#0F1B26", 0.6]} />
      <directionalLight position={[2.5, 5, 4]} intensity={2.4} castShadow shadow-mapSize={[1024, 1024]} />
      <pointLight position={[-3, 1.5, -3]} intensity={9} color="#35A9C6" distance={10} />
      <pointLight position={[3, -1, 3]} intensity={3} color="#F2C230" distance={8} />
      <Body sets={sets} full={full} selected={selected} onSelect={onSelect} />
      <Platform />
      <OrbitControls enablePan={false} enableZoom={false} autoRotate autoRotateSpeed={1.1} minPolarAngle={Math.PI / 2.8} maxPolarAngle={Math.PI / 1.85} target={[0, 0.55, 0]} />
    </Canvas>
  )
}
