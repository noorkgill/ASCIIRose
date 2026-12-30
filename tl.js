import gsap from 'gsap'

const S = 'sine.inOut'

export function makeTl(u, cam, done) {
  for (const k of ['uGrow', 'uAssemble', 'uBloom', 'uLeaf', 'uLeafOpen', 'uSway', 'uGalaxy', 'uSpin', 'uWaveR', 'uWaveA', 'uBurst', 'uFall']) u[k].value = 0
  u.uBudScale.value = 0.22
  u.uTwist.value = -5
  const wide = innerWidth > innerHeight
  Object.assign(cam, { r: 9.5, az: 8, el: 52, f: 0, ty: 0.3 })

  const tl = gsap.timeline({ defaults: { lazy: false }, onComplete: done })
  const go = (k, value, duration, at, ease = S) => tl.to(u[k], { value, duration, ease }, at)
  const move = (at, duration, o) => tl.to(cam, { ...o, duration, ease: S }, at)

  go('uGalaxy', 1, 3.8, 0.1)
  go('uSpin', 6, 12, 0, 'power1.in')
  go('uGrow', 1, 6.9, 3.4)
  go('uAssemble', 1, 7.8, 3.4, 'none')
  go('uBudScale', 1, 6.8, 4.4)
  go('uLeaf', 1, 5.6, 5.4)
  go('uLeafOpen', 1, 6, 8.6)
  go('uBloom', 1, 11, 11)
  go('uTwist', 0, 11.8, 10.4)
  go('uFall', 1, 5, 17)
  tl.set(u.uWaveA, { value: 1 }, 21.6)
  go('uWaveR', 16, 6, 21.6, 'power1.in')
  go('uBurst', 1, 8, 21.7, 'power2.out')
  go('uSway', 1, 4, 21)

  move(0, 4, { r: 10, az: 44, el: 27, ty: 1 })
  move(4, 7, { r: 8.2, az: 136, el: 10, f: 0.8, ty: 2.6 })
  move(11, 11, { r: 7, az: 206, el: 20, f: 1 })
  move(22, 5, { r: wide ? 15 : 12, az: 218, el: 9, f: 0, ty: 2.5 })
  move(27, 4, { r: wide ? 8 : 7.8, az: 226, el: 15, f: 0.85, ty: 4.4 })
  return tl
}

export function pulse(u) {
  const tl = gsap.timeline({ repeat: -1, repeatDelay: 6, delay: 4 })
  tl.set(u.uWaveA, { value: 0.45 })
  tl.fromTo(u.uWaveR, { value: 0.001 }, { value: 13, duration: 7, ease: 'power1.in' })
  return tl
}
