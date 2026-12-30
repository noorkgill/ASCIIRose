import { createRoot } from 'react-dom/client'
import { useEffect, useMemo, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { makeRose } from './rose'
import Scene from './scene'
import './style.css'

function App() {
  const [n, setN] = useState(0)
  const rose = useMemo(() => {
    const small = Math.min(innerWidth, innerHeight) < 700 && matchMedia('(pointer: coarse)').matches
    return makeRose(11, small ? 0.6 : 1)
  }, [])
  useEffect(() => {
    const k = (e) => { if (e.key === 'r' || e.key === 'R') setN((x) => x + 1) }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [])
  return (
    <Canvas dpr={[1, 2]} gl={{ antialias: false, powerPreference: 'high-performance' }} camera={{ fov: 38, near: 0.05, far: 250, position: [3, 2, 4] }}>
      <Scene key={n} rose={rose} n={n} />
    </Canvas>
  )
}

createRoot(document.getElementById('root')).render(<App />)
