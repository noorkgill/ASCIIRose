import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

const CHARS = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i))
const FONT = 'Menlo, "SF Mono", Consolas, "DejaVu Sans Mono", "Courier New", monospace'
const GRID = 16

function glyphs(cw, ch) {
  const c = document.createElement('canvas')
  c.width = cw * GRID
  c.height = ch * Math.ceil(CHARS.length / GRID)
  const g = c.getContext('2d', { willReadFrequently: true })
  g.font = `700 100px ${FONT}`
  g.font = `700 ${(100 * cw) / g.measureText('M').width}px ${FONT}`
  g.fillStyle = '#fff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  CHARS.forEach((s, i) => {
    const x = (i % GRID) * cw, y = Math.floor(i / GRID) * ch
    g.save()
    g.beginPath(); g.rect(x, y, cw, ch); g.clip()
    g.fillText(s, x + cw / 2, y + ch * 0.53)
    g.restore()
  })
  const zones = CHARS.map((_, i) => {
    const px = g.getImageData((i % GRID) * cw, Math.floor(i / GRID) * ch, cw, ch).data
    const sum = new Array(6).fill(0), n = new Array(6).fill(0)
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const k = Math.min(2, Math.floor((y * 3) / ch)) * 2 + (x * 2 >= cw ? 1 : 0)
      sum[k] += px[(y * cw + x) * 4 + 3] / 255
      n[k]++
    }
    return sum.map((v, k) => v / n[k])
  })
  const max = [0, 1, 2, 3, 4, 5].map((k) => Math.max(...zones.map((z) => z[k])))
  const A = zones.map((z) => new THREE.Vector3(z[0] / max[0], z[1] / max[1], z[2] / max[2]))
  const B = zones.map((z) => new THREE.Vector3(z[3] / max[3], z[4] / max[4], z[5] / max[5]))
  const sheet = new THREE.CanvasTexture(c)
  sheet.minFilter = sheet.magFilter = THREE.NearestFilter
  sheet.generateMipmaps = false
  sheet.flipY = false
  return { sheet, A, B }
}

const qv = `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`

const pickFs = `
  uniform sampler2D uScene;
  uniform vec3 uA[95], uB[95];
  uniform ivec2 uSize;
  float tone(float x) { return clamp(1.16 * pow(x * 5.2, 0.78), 0.0, 1.0); }
  float distAt(ivec2 p) { return texelFetch(uScene, clamp(p, ivec2(0), uSize - 1), 0).a; }
  float shade(ivec2 p) {
    float d = distAt(p), s = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398 + 0.2;
      for (int r = 1; r <= 3; r++) {
        float gap = d - distAt(p + ivec2(vec2(cos(a) * 3.2, sin(a) * 2.9) * float(r)));
        s += smoothstep(0.03, 0.30, gap) * (1.0 - smoothstep(1.2, 2.6, gap)) / float(r);
      }
    }
    return exp(-0.50 * s);
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    ivec2 cell = ivec2(gl_FragCoord.xy), base = cell * ivec2(4, 6);
    float v[6];
    vec3 sum = vec3(0.0);
    float m = 0.0;
    for (int k = 0; k < 6; k++) {
      ivec2 z = base + ivec2((k % 2) * 2, (2 - k / 2) * 2);
      vec3 c = (texelFetch(uScene, z, 0).rgb + texelFetch(uScene, z + ivec2(1, 0), 0).rgb
              + texelFetch(uScene, z + ivec2(0, 1), 0).rgb + texelFetch(uScene, z + ivec2(1, 1), 0).rgb) * 0.25;
      sum += c;
      v[k] = tone(max(c.r, max(c.g, c.b)) * shade(z));
      m = max(m, v[k]);
    }
    if (m < 0.035) { gl_FragColor = vec4(0.0); return; }
    for (int k = 0; k < 6; k++) v[k] = pow(v[k] / m, 1.5) * m;
    vec3 a = vec3(v[0], v[1], v[2]), b = vec3(v[3], v[4], v[5]);
    float best = 1e9; int pick = 0;
    for (int i = 0; i < 95; i++) {
      vec3 da = a - uA[i], db = b - uB[i];
      bool rose = i == 82 || i == 79 || i == 83 || i == 69 || i == 50 || i == 47 || i == 51 || i == 37;
      bool bar = i == 92 || i == 1 || i == 73 || i == 76 || i == 61 || i == 59 || i == 91 || i == 93;
      float d = dot(da, da) + dot(db, db) + m * ((bar ? 0.10 : 0.0) + 0.16 * hash(vec2(cell) + vec2(i * 3, i * 7)) - (rose ? 0.06 : 0.0));
      if (d < best) { best = d; pick = i; }
    }
    vec3 hue = sum / max(1e-5, max(sum.r, max(sum.g, sum.b)));
    bool red = sum.r >= sum.g;
    vec3 ink = red ? mix(vec3(0.125, 0.008, 0.030), vec3(0.430, 0.036, 0.100), pow(m, 1.35)) : pow(hue, vec3(0.8)) * mix(0.10, 0.25, m);
    if (red) ink = mix(ink, vec3(0.50, 0.15, 0.09), smoothstep(0.17, 0.22, hue.g) * (1.0 - smoothstep(0.27, 0.34, hue.g)));
    gl_FragColor = vec4(ink, float(pick) / 255.0);
  }`

const drawFs = `
  uniform sampler2D uCells, uSheet;
  uniform ivec2 uCell;
  uniform float uLevel;
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy);
    vec4 c = texelFetch(uCells, p / uCell, 0);
    int i = int(c.a * 255.0 + 0.5);
    ivec2 q = ivec2(p.x % uCell.x, uCell.y - 1 - p.y % uCell.y);
    float ink = texelFetch(uSheet, ivec2(i % ${GRID}, i / ${GRID}) * uCell + q, 0).a;
    gl_FragColor = vec4(min(c.rgb * uLevel, 1.0) * ink, 1.0);
  }`

export default function Ascii() {
  const { size, viewport: vp } = useThree()
  const kit = useMemo(() => {
    const dpr = vp.dpr
    const W = Math.round(size.width * dpr), H = Math.round(size.height * dpr)
    const want = size.width > size.height ? 256 : 120
    const cw = Math.max(5, Math.round(W / want)), ch = Math.round(cw * 1.75)
    const cols = Math.ceil(W / cw), rows = Math.ceil(H / ch)
    const { sheet, A, B } = glyphs(cw, ch)
    const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }
    const scene = new THREE.WebGLRenderTarget(cols * 4, rows * 6, { ...near, type: THREE.HalfFloatType, samples: 4 })
    const cells = new THREE.WebGLRenderTarget(cols, rows, { ...near, depthBuffer: false })
    const mat = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: qv, fragmentShader, uniforms, depthTest: false, depthWrite: false })
    const pick = mat(pickFs, { uScene: { value: scene.texture }, uA: { value: A }, uB: { value: B }, uSize: { value: new THREE.Vector2(cols * 4, rows * 6) } })
    const draw = mat(drawFs, { uCells: { value: cells.texture }, uSheet: { value: sheet }, uCell: { value: new THREE.Vector2(cw, ch) }, uLevel: { value: 1 } })
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), pick)
    quad.frustumCulled = false
    const stage = new THREE.Scene()
    stage.add(quad)
    return { scene, cells, pick, draw, quad, stage, sheet, eye: new THREE.Camera() }
  }, [size.width, size.height, vp.dpr])
  useEffect(() => () => { kit.scene.dispose(); kit.cells.dispose(); kit.sheet.dispose(); kit.pick.dispose(); kit.draw.dispose() }, [kit])
  const level = useRef(1)
  useEffect(() => {
    const k = (e) => {
      if (e.metaKey || e.ctrlKey) return
      if (e.key === '+' || e.key === '=') level.current = Math.min(2.2, level.current * 1.12)
      if (e.key === '-' || e.key === '_') level.current = Math.max(0.5, level.current / 1.12)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
  useFrame(({ gl, scene, camera }) => {
    gl.setClearColor(0x000000, 60)
    gl.setRenderTarget(kit.scene)
    gl.render(scene, camera)
    gl.setClearColor(0x000000, 1)
    kit.quad.material = kit.pick
    gl.setRenderTarget(kit.cells)
    gl.render(kit.stage, kit.eye)
    kit.quad.material = kit.draw
    kit.draw.uniforms.uLevel.value = level.current
    gl.setRenderTarget(null)
    gl.render(kit.stage, kit.eye)
  }, 1)
  return null
}
