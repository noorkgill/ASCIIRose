import * as THREE from 'three'
import { v3, rng, grad, row, pack } from './lay'

const DEG = Math.PI / 180
const GOLDEN = 137.50776 * DEG
const clamp = THREE.MathUtils.clamp
const smooth = THREE.MathUtils.smoothstep
const lerp = THREE.MathUtils.lerp

const C = {
  petal: [[0, '#080102'], [0.3, '#1b0308'], [0.55, '#35060f'], [0.76, '#4e0b17'], [0.9, '#641120'], [1, '#7c1c2b']],
  heart: [[0, '#080102'], [0.45, '#28040b'], [0.8, '#530d19'], [1, '#741a29']],
  stem: [[0, '#14231a'], [0.5, '#1f3427'], [1, '#33493a']],
  leaf: [[0, '#101f16'], [0.5, '#1d3426'], [1, '#4c6653']],
  sepal: [[0, '#132219'], [1, '#3d5645']],
}

export const P = [v3(0, 0, 0), v3(-0.45, 1.8, -0.4), v3(0.53, 3.82, 0.76), v3(0, 5, 0)]

export function makeRose(seed, density) {
  const rnd = rng(seed)
  const ctx = { rnd, out: [] }
  const sp = (x) => x / Math.sqrt(density)
  const curve = new THREE.CubicBezierCurve3(...P)
  const head = P[3].clone()
  const axis = P[3].clone().sub(P[2]).normalize()
  const headQ = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), axis)
  const headM = new THREE.Matrix4().compose(head, headQ, v3(1, 1, 1))
  const toWorld = (p) => p.applyMatrix4(headM)
  const sway = (p) => clamp(p.y / head.y, 0, 1.3)
  const SEG = 300
  const nn = [], bn = []
  {
    let Nn = v3(1, 0, 0)
    for (let i = 0; i <= SEG; i++) {
      const T = curve.getTangent(i / SEG).normalize()
      Nn = Nn.clone().addScaledVector(T, -Nn.dot(T)).normalize()
      nn.push(Nn)
      bn.push(T.clone().cross(Nn).normalize())
    }
  }
  const stemR = (t) => 0.085 + 0.04 * Math.pow(1 - t, 1.4)
  const stemS = (t, ang) => {
    const tt = clamp(t, 0, 1), i = Math.round(tt * SEG), r = stemR(tt)
    return curve.getPoint(tt).addScaledVector(nn[i], Math.cos(ang) * r).addScaledVector(bn[i], Math.sin(ang) * r)
  }
  for (let s = 0; s < 8; s++) {
    const a0 = (s / 8) * Math.PI * 2
    row(ctx, {
      S: stemS, line: (t) => [t * 0.995, a0 + 1.4 * t], h: () => 0.115,
      fn: (w) => {
        const t = w.ab[0]
        Object.assign(w, {
          comp: 0, color: grad(C.stem, 0.25 + 0.5 * t + (rnd() - 0.5) * 0.3),
          hinge: w.pose[1].P.clone(), delay: t, sway: sway(w.pose[1].P),
        })
      },
    })
  }
  for (const [t, ang, L] of [[0.1, 0.6, 0.2], [0.2, 3.7, 0.23], [0.33, 1.9, 0.21], [0.47, 5.2, 0.2], [0.56, 2.9, 0.18], [0.69, 0.2, 0.17], [0.8, 4.1, 0.14]]) {
    const i = Math.round(t * SEG), pt = curve.getPoint(t), T = curve.getTangent(t).normalize()
    const out = nn[i].clone().multiplyScalar(Math.cos(ang)).addScaledVector(bn[i], Math.sin(ang))
    const side = T.clone().cross(out).normalize()
    const S = (u, a) => {
      const q = clamp(u, 0, 1), r = Math.pow(1 - q, 1.3)
      return pt.clone().addScaledVector(out, stemR(t) * 0.8 + q * L).addScaledVector(T, -0.35 * L * q * q + Math.cos(a) * r * L * 0.42)
        .addScaledVector(side, Math.sin(a) * r * L * 0.17)
    }
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2
      row(ctx, {
        S, line: (x) => [x * 0.97, a], h: () => L * 0.3, single: true,
        fn: (w) => Object.assign(w, { comp: 0, color: grad([[0, '#24040a'], [1, '#440a16']], rnd()), hinge: w.pose[1].P.clone(), delay: Math.min(1, t + 0.05), sway: sway(pt) }),
      })
    }
  }
  const leaves = [
    { t: 0.4, az: 262, R: 1.05, elev: [82, 24], size: 1.0 },
    { t: 0.52, az: 82, R: 0.95, elev: [84, 30], size: 0.92 },
    { t: 0.7, az: 330, R: 0.72, elev: [85, 38], size: 0.72 },
  ]
  leaves.forEach((lf, li) => {
    const base = curve.getPoint(lf.t)
    const D = v3(Math.cos(lf.az * DEG), 0, Math.sin(lf.az * DEG)), up = v3(0, 1, 0), Lt = D.clone().cross(up).normalize()
    const hinge = base.clone().addScaledVector(D, stemR(lf.t) * 0.7)
    const frame = (pose, q) => {
      const e = (lf.elev[pose] - (pose ? 26 : 3) * q) * DEG
      const F = D.clone().multiplyScalar(Math.cos(e)).addScaledVector(up, Math.sin(e))
      const U = D.clone().multiplyScalar(-Math.sin(e)).addScaledVector(up, Math.cos(e))
      return { F, U }
    }
    const rachis = [0, 1].map((pose) => {
      const pts = [hinge.clone()], N = 40
      for (let i = 0; i < N; i++) pts.push(pts[i].clone().addScaledVector(frame(pose, i / N).F, lf.R / N))
      return (q) => { const f = clamp(q, 0, 1) * N, i = Math.min(N - 1, Math.floor(f)); return pts[i].clone().lerp(pts[i + 1], f - i) }
    })
    const deco = (tone, q0) => (w) => Object.assign(w, {
      comp: 1, color: grad(C.leaf, tone(w) + (rnd() - 0.5) * 0.14), hinge, sway: sway(hinge),
      delay: clamp(li * 0.14 + q0 * 0.45 + rnd() * 0.12, 0, 1), open: li * 0.2,
    })
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2
      const S = (u, aa, pose) => {
        const { U } = frame(pose, u)
        return rachis[pose](u).addScaledVector(Lt, Math.cos(aa) * 0.028).addScaledVector(U, Math.sin(aa) * 0.028)
      }
      row(ctx, { S, line: (t) => [t, a], h: () => 0.06, fn: deco(() => 0.3, 0.2) })
    }
    const lfs = [
      { q: 1, side: 0, L: 1.12, W: 0.43 },
      { q: 0.8, side: 1, L: 0.9, W: 0.35 }, { q: 0.8, side: -1, L: 0.9, W: 0.35 },
      { q: 0.36, side: 1, L: 0.72, W: 0.29 }, { q: 0.36, side: -1, L: 0.72, W: 0.29 },
    ]
    for (const lt of lfs) {
      const L = lt.L * lf.size, W = lt.W * lf.size, turn = lt.side * 62 * DEG
      const S = (u, v, pose) => {
        const { F, U } = frame(pose, lt.q)
        const tn = turn * (pose ? 1 : 0.35)
        const dir = F.clone().multiplyScalar(Math.cos(tn)).addScaledVector(Lt, Math.sin(tn))
        const lat = Lt.clone().multiplyScalar(Math.cos(tn)).addScaledVector(F, -Math.sin(tn))
        const x = clamp(u, 0, 1)
        let w = W * Math.pow(Math.sin(Math.PI * Math.pow(x, 0.72)), 0.8) * (1 - 0.25 * x)
        const tooth = (x * 13) % 1
        w *= 1 + 0.13 * tooth * smooth(Math.abs(v), 0.6, 1)
        const fold = pose ? 0.28 : 1.1
        return rachis[pose](lt.q).addScaledVector(dir, 0.05 + x * L).addScaledVector(lat, v * w * (pose ? 1 : 0.45))
          .addScaledVector(U, fold * Math.abs(v) * w - 0.3 * L * x * x * (pose ? 1 : 0.1))
      }
      const veins = Math.round(L / sp(0.075)), kk = 0.3
      for (const side of [1, -1]) {
        for (let j = 0; j < veins; j++) {
          const u0 = 0.01 + (j / veins) * 0.95
          const end = Math.min(1, (0.985 - u0) / kk)
          if (end < 0.12) continue
          const line = side > 0 ? (t) => [u0 + kk * (end * (1 - t)), end * (1 - t)] : (t) => [u0 + kk * end * t, -end * t]
          row(ctx, { S, line, h: () => (L / veins) * 1.5, fn: deco((w) => 0.25 + 0.5 * Math.abs(w.ab[1]), lt.q) })
        }
      }
      row(ctx, { S: (u, v, p) => S(u, v, p).addScaledVector(frame(p, lt.q).U, 0.012), line: (t) => [0.01 + t * 0.95, 0], h: () => 0.06, fn: deco(() => 1, lt.q) })
    }
  })
  const N = 72
  function petalSurf(o) {
    const cl = [0, 1].map((pose) => {
      const arr = []
      let rho = pose ? o.r0 : o.r0 * 0.75, y = 0
      for (let i = 0; i <= N; i++) {
        const u = i / N
        const a = pose
          ? (o.open + o.flare * Math.pow(1 - smooth(u, 0, 0.42), 1.5) + o.curl * Math.pow(smooth(u, 0.66, 1.04), 1.4)) * DEG
          : (o.belly * (1 - 1.72 * Math.pow(u, 0.85))) * DEG
        arr.push([rho, y, a])
        rho = Math.max(0.03, rho + (Math.sin(a) * o.L) / N)
        y += (Math.cos(a) * o.L) / N
      }
      return arr
    })
    return (u, v, pose) => {
      const av = Math.abs(v)
      const m = 1 - o.round * Math.pow(av, 2.6) + o.tip * Math.exp(-(v * v) / 0.02) * smooth(u, 0.7, 1)
      const f = clamp(u * m, 0, 1) * N, i = Math.min(N - 1, Math.floor(f)), q = f - i
      const A = cl[pose][i], B = cl[pose][i + 1]
      let rho = A[0] + (B[0] - A[0]) * q, y = A[1] + (B[1] - A[1]) * q
      const a = A[2] + (B[2] - A[2]) * q
      const half = (pose ? o.half : o.halfBud) * lerp(0.8, 1, smooth(u, 0, 0.5)) * DEG
      const th = o.theta + v * half
      rho *= 1 + o.tuck * v
      if (pose) {
        const back = o.back * Math.pow(Math.max(0, av - 0.45), 2) * smooth(u, 0.35, 1)
        rho += back * Math.cos(a)
        y -= back * (0.55 + Math.sin(a) * 0.6)
        y += o.wave * Math.sin(v * 5.2 + o.seed) * u * u * u
      }
      return toWorld(v3(rho * Math.cos(th), y + o.lift, rho * Math.sin(th)))
    }
  }
  function petal(o, k, dBase, od) {
    const S = petalSurf(o)
    const hinge = S(0, 0, 1)
    const u0 = o.u0
    const K = Math.max(8, Math.round((o.L * (1 - u0)) / sp(o.rh)))
    const step = (1 - u0) / K
    const hue = new THREE.Color(['#1c0206', '#30050c', '#28040d', '#360710'][Math.floor(rnd() * 4)])
    for (let j = 0; j < K; j++) {
      const u = u0 + (j + 0.5) * step
      row(ctx, {
        S, line: (t) => [u, 1 - 2 * t],
        h: (t) => step * o.L * 1.4 * (1 - o.round * 0.75 * Math.pow(Math.abs(1 - 2 * t), 2.6)),
        maxArc: 0.85, maxLen: o.maxLen,
        fn: (w) => {
          const v = Math.abs(w.ab[1])
          const e = clamp(u + 0.05 * v * v, 0, 1)
          const tone = Math.pow(e, 1.75) * 0.9 + 0.1 * smooth(e, 0.9, 1)
          const c = grad(C.petal, tone).lerp(hue, 0.22 * (1 - smooth(e, 0.8, 1)))
          Object.assign(w, { comp: 3, color: c, hinge, delay: clamp(dBase + u * 0.06 + rnd() * 0.05, 0, 1), open: od, sway: 1 })
        },
      })
    }
  }
  const NP = 31
  for (let i = 0; i < NP; i++) {
    const k = i / (NP - 1), j = () => rnd() - 0.5
    const L = (1.18 + 0.95 * Math.pow(k, 0.9)) * (1 + j() * 0.1)
    petal({
      theta: i * GOLDEN + j() * 0.16,
      r0: 0.1 + 0.16 * k,
      L,
      lift: 0.14 * (1 - k) - 0.03,
      flare: 34 + 22 * k,
      open: 1 + 55 * Math.pow(k, 1.45) + j() * 7 * k,
      curl: 26 + 76 * Math.pow(k, 0.75) + j() * 14,
      half: 58 + 58 * Math.pow(1 - k, 1.6),
      round: 0.2 + 0.1 * k,
      tip: 0.02 + 0.035 * k,
      tuck: 0.09 - 0.03 * k,
      back: 0.2 + 0.55 * k,
      wave: 0.045 * k,
      belly: 26 + 12 * k,
      halfBud: 118 - 22 * k,
      seed: rnd() * 6,
      u0: 0.08, rh: 0.043 + 0.02 * k, maxLen: 0.42 + 0.5 * k,
    }, k, (1 - k) * 0.6, clamp((1 - k) * 0.6 + rnd() * 0.05, 0, 0.64))
  }
  {
    const TURNS = 2.6
    const S = (u, w) => {
      const q = clamp(w, -0.02, 1.02)
      const r = 0.035 + 0.185 * Math.pow(Math.max(q, 0), 0.85)
      const top = 1.2 - 0.1 * q * q
      const a = 1.1 + q * TURNS * Math.PI * 2
      const lip = 0.03 * Math.pow(smooth(u, 0.86, 1), 1.5)
      return toWorld(v3((r * (0.75 + 0.25 * smooth(u, 0, 0.5)) + lip) * Math.cos(a), 0.12 + u * (top - 0.12), (r * (0.75 + 0.25 * smooth(u, 0, 0.5)) + lip) * Math.sin(a)))
    }
    const K = Math.round(0.62 / sp(0.036))
    for (let j = 0; j < K; j++) {
      const u = 0.45 + ((j + 0.5) / K) * 0.55
      row(ctx, {
        S, line: (t) => [u, 1 - t], h: () => ((0.55 * 1.08) / K) * 1.5, maxArc: 0.8, maxLen: 0.3,
        fn: (w) => {
          const c = grad(C.heart, Math.pow((u - 0.45) / 0.55, 1.6) + (rnd() - 0.5) * 0.08)
          Object.assign(w, { comp: 2, color: c, hinge: w.pose[1].P.clone(), delay: clamp(0.62 + 0.14 * u + rnd() * 0.06, 0, 1), sway: 1 })
        },
      })
    }
  }
  {
    const S = (u, a) => {
      const q = clamp(u, 0, 1), r = 0.09 + 0.2 * Math.pow(Math.sin(Math.PI * 0.5 * Math.min(1, q * 1.15)), 1.3)
      return toWorld(v3(r * Math.cos(a), -0.3 + 0.36 * q, r * Math.sin(a)))
    }
    for (let j = 0; j < 7; j++) {
      const u = (j + 0.5) / 7
      row(ctx, {
        S, line: (t) => [u, (1 - t) * Math.PI * 2], h: () => 0.085, maxArc: 0.8,
        fn: (w) => Object.assign(w, { comp: 2, color: j > 2 ? new THREE.Color('#1a0307') : grad(C.sepal, 0.2 + rnd() * 0.4), hinge: w.pose[1].P.clone(), delay: clamp(0.1 + rnd() * 0.08, 0, 1), sway: 1 }),
      })
    }
    for (let i = 0; i < 5; i++) {
      const th0 = (i / 5) * Math.PI * 2 + 0.3, L = 1.15 + rnd() * 0.25
      const prof = [0, 1].map((pose) => {
        const arr = []; let rho = 0.27, y = 0
        for (let q = 0; q <= 40; q++) {
          const a = (pose ? 78 + 74 * Math.pow(q / 40, 0.8) : 24 - 40 * (q / 40)) * DEG
          arr.push([rho, y]); rho += (Math.sin(a) * L) / 40; y += (Math.cos(a) * L) / 40
        }
        return arr
      })
      const S = (u, v, pose) => {
        const f = clamp(u, 0, 1) * 40, q = Math.min(39, Math.floor(f)), g = f - q
        const rho = lerp(prof[pose][q][0], prof[pose][q + 1][0], g), y = lerp(prof[pose][q][1], prof[pose][q + 1][1], g)
        const w = 0.19 * Math.pow(1 - clamp(u, 0, 1), 0.75) * (0.75 + 0.6 * Math.sin(Math.PI * Math.min(1, u * 1.6)))
        const ca = Math.cos(th0), sa = Math.sin(th0)
        return toWorld(v3(rho * ca - v * w * sa, y - 0.12 - 0.08 * v * v * w, rho * sa + v * w * ca))
      }
      const hinge = S(0, 0, 1)
      const dl = 0.14 + rnd() * 0.06, op = rnd() * 0.04
      for (let j = 0; j < 5; j++) {
        const v = -0.86 + j * 0.43
        row(ctx, {
          S, line: (t) => [t * (0.97 - 0.12 * Math.abs(v)), v], h: (t) => 0.11 * Math.pow(1 - t * 0.9, 0.7),
          fn: (w) => Object.assign(w, { comp: 4, color: grad(C.sepal, 0.25 + 0.6 * w.ab[0] + (rnd() - 0.5) * 0.15), hinge, delay: dl + w.ab[0] * 0.05, open: op, sway: 1 }),
        })
      }
    }
  }
  return { at: pack(ctx.out, rnd), n: ctx.out.length, head, axis }
}
