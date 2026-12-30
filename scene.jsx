import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import Ascii from './ascii'
import { vert, frag } from './shader'
import { makeTl, pulse } from './tl'
import { P } from './rose'

const D = Math.PI / 180

function Tiles({ rose, u }) {
  const [geo, mat] = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, 1, 6, 1), g = new THREE.InstancedBufferGeometry()
    g.index = base.index
    g.setAttribute('position', base.getAttribute('position'))
    for (const k in rose.at) g.setAttribute(k, new THREE.InstancedBufferAttribute(rose.at[k], rose.at[k].length / rose.n))
    g.instanceCount = rose.n
    return [g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide })]
  }, [rose, u])
  return <mesh geometry={geo} material={mat} frustumCulled={false} />
}

function Embers({ u, count = 140 }) {
  const [geo, mat] = useMemo(() => {
    const dir = new Float32Array(count * 3), seed = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, y = -0.25 + Math.random() * 1.25, r = Math.sqrt(Math.max(0, 1 - y * y))
      dir.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3)
      seed[i] = Math.random()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(dir, 3))
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1))
    return [g, new THREE.ShaderMaterial({
      uniforms: { uBurst: u.uBurst, uTime: u.uTime, uHeart: u.uHeart },
      vertexShader: `
        attribute float seed; uniform float uBurst, uTime; uniform vec3 uHeart; varying float vA, vD;
        void main() {
          float b = uBurst;
          vec3 p = uHeart + position * (1.6 + 7.5 * seed) * (1.0 - pow(1.0 - b, 2.5));
          p.y -= 2.6 * b * b * (0.4 + seed);
          p.xz += 0.25 * vec2(sin(uTime + seed * 50.0), cos(uTime * 0.8 + seed * 31.0)) * b;
          gl_PointSize = 2.0; vD = distance(cameraPosition, p);
          vA = step(0.0005, b) * pow(1.0 - b, 1.3) * (0.5 + 0.5 * sin(uTime * 5.0 + seed * 80.0)) * step(0.0, p.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        varying float vA, vD;
        void main() { if (vA < 0.03) discard; gl_FragColor = vec4(vec3(0.30, 0.055, 0.030) * vA, vD); }`,
    })]
  }, [count, u])
  return <points geometry={geo} material={mat} frustumCulled={false} />
}

function Petals({ u, count = 15 }) {
  const [geo, mat] = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, 1, 12, 12), g = new THREE.InstancedBufferGeometry()
    g.index = base.index
    g.setAttribute('position', base.getAttribute('position'))
    g.setAttribute('uv', base.getAttribute('uv'))
    const sd = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) sd.set([Math.random(), Math.random(), Math.random(), (i + Math.random() * 0.6) / count], i * 4)
    g.setAttribute('sd', new THREE.InstancedBufferAttribute(sd, 4))
    g.instanceCount = count
    return [g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uTime: u.uTime, uFall: u.uFall },
      vertexShader: `
        attribute vec4 sd; uniform float uTime, uFall; varying vec2 vUv; varying vec3 vN, vW; varying float vOn;
        mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
        mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
        mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
        void main() {
          vUv = uv;
          float size = mix(0.34, 0.56, sd.x);
          vec2 q = position.xy;
          vec3 p = vec3(q.x, q.y, 0.75 * q.x * q.x + 0.42 * q.y * q.y - 1.0 * pow(max(0.0, q.y), 3.0)) * size;
          vec3 n = normalize(vec3(-1.5 * q.x, -0.84 * q.y + 3.0 * pow(max(0.0, q.y), 2.0), 1.0));
          float life = fract(uTime * mix(0.020, 0.032, sd.y) + sd.w);
          float t = uTime * mix(0.35, 0.7, sd.z) + sd.w * 40.0;
          mat3 R = ry(t * 0.8 + sd.x * 6.0) * rx(0.9 * sin(t) + 1.2) * rz(0.7 * cos(t * 0.8) + sd.y * 6.0);
          float a = sd.w * 6.2831 * 2.0 + sd.x * 3.0, r = 2.5 + 3.0 * sd.z;
          vec3 c = vec3(cos(a) * r, 8.2 * (1.0 - life) + 0.12, sin(a) * r);
          c.x += 0.55 * sin(t * 0.9); c.z += 0.45 * cos(t * 0.7);
          vN = R * n; vW = c + R * p;
          vOn = uFall * smoothstep(0.0, 0.10, life) * (1.0 - smoothstep(0.93, 1.0, life));
          vOn *= 1.0 - smoothstep(0.55, 0.85, dot(normalize(c.xz), normalize(cameraPosition.xz)));
          gl_Position = projectionMatrix * viewMatrix * vec4(c + R * p * vOn, 1.0);
        }`,
      fragmentShader: `
        varying vec2 vUv; varying vec3 vN, vW; varying float vOn;
        void main() {
          vec2 q = vUv * 2.0 - 1.0;
          float wdt = mix(0.34, 1.0, smoothstep(-1.0, 0.25, q.y)) * sqrt(max(0.0, 1.0 - pow(max(0.0, q.y), 3.2)));
          if (abs(q.x) > wdt || vOn < 0.02) discard;
          vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
          N *= dot(N, V) < 0.0 ? -1.0 : 1.0;
          float diff = max(0.0, dot(N, normalize(vec3(-0.3, 0.95, 0.2) + V * 0.4)) * 0.85 + 0.15);
          vec3 base = mix(vec3(0.030, 0.0015, 0.004), vec3(0.150, 0.011, 0.022), smoothstep(-0.9, 0.9, q.y));
          gl_FragColor = vec4(base * (0.22 + 1.0 * diff * diff), distance(cameraPosition, vW));
        }`,
    })]
  }, [u, count])
  return <mesh geometry={geo} material={mat} frustumCulled={false} />
}

function Cam({ cam, u, free }) {
  const { camera, size } = useThree()
  const ctl = useRef()
  const look = useRef(new THREE.Vector3(0, 1, 0))
  const curve = useMemo(() => new THREE.CubicBezierCurve3(...P), [])
  const tmp = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    if (free) return
    curve.getPoint(u.uGrow.value, tmp)
    tmp.addScaledVector(u.uAxis.value, 0.25 + 0.75 * u.uBudScale.value)
    const t = look.current.set(0, cam.ty, 0).lerp(tmp, cam.f)
    const r = cam.r / Math.min(1, (size.width / size.height) * 0.95)
    const a = cam.az * D, e = cam.el * D
    camera.position.set(t.x + r * Math.cos(e) * Math.sin(a), Math.max(0.25, t.y + r * Math.sin(e)), t.z + r * Math.cos(e) * Math.cos(a))
    camera.lookAt(t)
  })
  useEffect(() => {
    if (!free || !ctl.current) return
    ctl.current.target.copy(look.current)
    ctl.current.update()
  }, [free])
  return <OrbitControls ref={ctl} enabled={free} enableDamping dampingFactor={0.06} autoRotate={free} autoRotateSpeed={0.35} minDistance={3} maxDistance={60} maxPolarAngle={Math.PI / 2 - 0.04} enablePan={false} />
}

export default function Scene({ rose, n }) {
  const [free, setFree] = useState(false)
  const cam = useMemo(() => ({}), [])
  const u = useMemo(() => {
    const o = {}
    for (const k of 'uTime uGrow uAssemble uBudScale uBloom uLeaf uLeafOpen uSway uGalaxy uSpin uTwist uWaveR uWaveA uBurst uFall'.split(' ')) o[k] = { value: 0 }
    P.forEach((p, i) => (o['uB' + i] = { value: p }))
    o.uHeadBase = { value: rose.head }
    o.uAxis = { value: rose.axis }
    o.uHeart = { value: rose.head.clone().add(rose.axis) }
    return o
  }, [rose])
  useLayoutEffect(() => {
    let p
    setFree(false)
    const tl = makeTl(u, cam, () => {
      setFree(true)
      p = pulse(u)
    })
    const q = new URLSearchParams(location.search)
    if (n === 0 && q.get('seek')) {
      tl.seek(+q.get('seek'))
      if (q.has('pause')) tl.pause()
    }
    return () => { tl.kill(); if (p) p.kill() }
  }, [u, cam, n])
  useFrame((_, dt) => { u.uTime.value += Math.min(dt, 0.05) })
  return (
    <>
      <Tiles rose={rose} u={u} />
      <Embers u={u} />
      <Petals u={u} />
      <Cam cam={cam} u={u} free={free} />
      <Ascii />
    </>
  )
}
