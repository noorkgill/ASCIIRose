import * as THREE from 'three'

export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const grad = (stops, t) => {
  t = THREE.MathUtils.clamp(t, 0, 1)
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [t0, c0] = stops[i - 1], [t1, c1] = stops[i]
      return new THREE.Color(c0).lerp(new THREE.Color(c1), (t - t0) / (t1 - t0))
    }
  }
  return new THREE.Color(stops[stops.length - 1][1])
}

const E = 1e-3

export function row(ctx, { S, line, h, maxLen = 1.6, maxArc = 1.2, single = false, fn }) {
  const M = 48, pts = [], cum = [0]
  for (let i = 0; i <= M; i++) {
    pts.push(S(...line(i / M), 1))
    if (i) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]))
  }
  const total = cum[M], hh = (t) => Math.max(0.012, h(t))
  if (total < hh(0.5) * 0.9) return
  let turn = 0
  for (let i = 1; i < M; i++) turn += pts[i].clone().sub(pts[i - 1]).angleTo(pts[i + 1].clone().sub(pts[i]))
  const cap = Math.min(maxLen, turn > 0.05 ? (maxArc / turn) * total : Infinity)
  const tAt = (s) => {
    let i = 1
    while (i < M && cum[i] < s) i++
    return (i - 1 + (s - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1])) / M
  }
  const n = single ? 1 : Math.max(1, Math.round(total / Math.min(cap, hh(0.5) * (1.7 + ctx.rnd() * 0.5))))
  for (let i = 0; i < n; i++) {
    const ta = tAt((total * i) / n), tb = tAt((total * (i + 1)) / n)
    if (tb > ta + 1e-5) put(ctx, { S, line, ta, tb, h: hh((ta + tb) / 2), fn })
  }
}

function put(ctx, { S, line, ta, tb, h, fn }) {
  const tc = (ta + tb) / 2, [ac, bc] = line(tc)
  const pose = [0, 1].map((k) => {
    const Pa = S(...line(ta), k), Pb = S(...line(tb), k), P = S(ac, bc, k)
    const Su = S(ac + E, bc, k).sub(S(ac - E, bc, k)), Sv = S(ac, bc + E, k).sub(S(ac, bc - E, k))
    const T = Pb.clone().sub(Pa).normalize()
    if (!isFinite(T.x) || T.lengthSq() < 0.5) T.set(1, 0, 0)
    const N = Su.cross(Sv)
    if (N.lengthSq() < 1e-20) N.set(0, 0, 1)
    N.normalize().addScaledVector(T, -N.dot(T)).normalize()
    return { P, T, N, bend: N.dot(Pa.clone().add(Pb).multiplyScalar(0.5).sub(P)), len: Pa.distanceTo(Pb) }
  })
  const w = { pose, h, tc, ab: [ac, bc] }
  fn(w)
  ctx.out.push(w)
}

export function pack(tiles, rnd) {
  const n = tiles.length, A = (k) => new Float32Array(n * k)
  const at = {
    iPos0: A(3), iPos1: A(3), iTan0: A(3), iTan1: A(3), iNrm0: A(3), iNrm1: A(3), iHinge: A(3),
    iShape: A(4), iFrom: A(4), iColor: A(4), iMeta: A(4),
  }
  tiles.forEach((w, i) => {
    const [p0, p1] = w.pose
    p0.P.toArray(at.iPos0, i * 3); p1.P.toArray(at.iPos1, i * 3)
    p0.T.toArray(at.iTan0, i * 3); p1.T.toArray(at.iTan1, i * 3)
    p0.N.toArray(at.iNrm0, i * 3); p1.N.toArray(at.iNrm1, i * 3)
    w.hinge.toArray(at.iHinge, i * 3)
    at.iShape.set([p1.len, w.h, p1.bend, p0.bend], i * 4)
    const arm = Math.floor(rnd() * 3), rg = 0.3 + 6.6 * Math.pow(rnd(), 0.62)
    const spread = (rnd() + rnd() + rnd() - 1.5) * 0.62
    const lift = 0.16 + rnd() * 0.12 + (rnd() + rnd()) * 0.7 * Math.exp(-rg * 0.75)
    at.iFrom.set([rg, lift, arm * 10 + spread, w.delay], i * 4)
    at.iColor.set([w.color.r, w.color.g, w.color.b, rnd()], i * 4)
    at.iMeta.set([w.comp, w.open ?? 0, w.sway ?? 0, p0.len], i * 4)
  })
  return at
}
