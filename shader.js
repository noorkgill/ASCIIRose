export const vert = `
  attribute vec3 iPos0, iPos1, iTan0, iTan1, iNrm0, iNrm1, iHinge;
  attribute vec4 iShape, iFrom, iColor, iMeta;
  uniform float uTime, uGrow, uAssemble, uBudScale, uBloom, uLeaf, uLeafOpen, uSway;
  uniform float uGalaxy, uSpin, uTwist, uWaveR, uWaveA;
  uniform vec3 uB0, uB1, uB2, uB3, uHeadBase, uAxis, uHeart;
  varying vec3 vColor;
  varying float vVis, vDist;
  const float TAU = 6.2831853;
  vec3 bez(float t) {
    float s = 1.0 - t;
    return s*s*s*uB0 + 3.0*s*s*t*uB1 + 3.0*s*t*t*uB2 + t*t*t*uB3;
  }
  mat3 rotZX(float az, float ax) {
    float cz = cos(az), sz = sin(az), cx = cos(ax), sx = sin(ax);
    return mat3(cz, sz, 0., -sz, cz, 0., 0., 0., 1.) * mat3(1., 0., 0., 0., cx, sx, 0., -sx, cx);
  }
  vec3 spinAbout(vec3 v, vec3 k, float a) {
    float c = cos(a), s = sin(a);
    return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
  }
  void main() {
    float comp = iMeta.x, seed = iColor.w;
    vec2 p = position.xy;
    float h = iShape.y;
    float local, uo;
    if (comp < 0.5) {
      local = clamp((uGrow - iFrom.w * 0.55) / 0.45, 0.0, 1.0);
      uo = 1.0;
    } else if (comp < 1.5) {
      local = clamp((uLeaf - iFrom.w * 0.5) / 0.5, 0.0, 1.0);
      uo = smoothstep(0.0, 1.0, clamp((uLeafOpen - iMeta.y * 0.6) / 0.4, 0.0, 1.0));
    } else {
      local = clamp((uAssemble - iFrom.w * 0.62) / 0.38, 0.0, 1.0);
      uo = comp < 2.5 ? 1.0 : smoothstep(0.0, 1.0, clamp((uBloom - iMeta.y) / 0.36, 0.0, 1.0));
    }
    vec3 d0 = iPos0 - iHinge, d1 = iPos1 - iHinge;
    vec3 target = iHinge + normalize(mix(d0, d1, uo) + 1e-6) * mix(length(d0), length(d1), uo);
    vec3 T = normalize(mix(iTan0, iTan1, uo));
    vec3 N = normalize(mix(iNrm0, iNrm1, uo));
    N = normalize(N - dot(N, T) * T);
    float scale = 1.0;
    if (comp > 1.5) {
      float tw = uTwist + (comp > 2.5 && comp < 3.5 ? (1.0 - uo) * -1.15 : 0.0);
      vec3 rel = spinAbout(target - uHeadBase, uAxis, tw);
      T = spinAbout(T, uAxis, tw);
      N = spinAbout(N, uAxis, tw);
      target = bez(uGrow) + uBudScale * rel;
      scale = uBudScale;
    }
    float sw = iMeta.z * uSway;
    mat3 R = rotZX(sw * 0.022 * sin(uTime * 0.5), sw * 0.016 * sin(uTime * 0.37 + 1.3));
    target = R * target; T = R * T; N = R * N;
    vec3 B = cross(N, T);
    float len = mix(iMeta.w, iShape.x, uo), bend = mix(iShape.w, iShape.z, uo);
    vec3 surf = (T * (p.x * len) + B * (p.y * h) + N * (bend * 4.0 * p.x * p.x)) * scale;
    h *= scale;
    float rG = iFrom.x;
    float inward = smoothstep(0.0, 0.40, local);
    float rise = smoothstep(0.14, 0.88, local);
    float land = smoothstep(0.66, 1.0, local);
    float arm = floor((iFrom.z + 5.0) / 10.0), spread = iFrom.z - arm * 10.0;
    float yy = mix(iFrom.y + 0.05 * sin(uTime * 0.9 + seed * 40.0), target.y, rise);
    float helix = mix(1.7, 0.55, clamp(yy / 5.5, 0.0, 1.0)) + 0.09 * (fract(seed * 7.0) - 0.5);
    float rad = mix(iFrom.x, helix, inward);
    float ang = arm * TAU / 3.0 + spread * mix(1.0, 0.15, inward)
              - 2.3 * log(1.0 + rad * 1.1) + 1.55 * yy + uSpin * 1.7 / (1.0 + rad * 0.28);
    vec3 pos = mix(vec3(cos(ang) * rad, yy, sin(ang) * rad), target, land);
    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float settle = smoothstep(0.80, 1.0, local);
    vec3 speck = (camRight * p.x + camUp * p.y) * mix(0.030, 0.062, fract(seed * 17.0));
    vec3 wp = pos + mix(speck, surf * 1.10, settle);
    float born = smoothstep(0.0, 1.0, clamp((uGalaxy * 1.6 - rG / 7.0) / 0.6, 0.0, 1.0));
    vVis = max(born, smoothstep(0.05, 0.5, local));
    vec3 V = normalize(cameraPosition - wp);
    vec3 Nv = normalize(N - T * (8.0 * bend * p.x / max(len, 1e-4)));
    float outside = comp > 2.5 && comp < 3.5 ? smoothstep(-0.05, 0.25, dot(Nv, V)) : 0.0;
    Nv *= dot(Nv, V) < 0.0 ? -1.0 : 1.0;
    vec3 L = normalize(vec3(0.0, 0.95, 0.0) - camRight * 0.55 + normalize(vec3(V.x, 0.0, V.z) + 1e-5) * 0.55);
    float diff = max(0.0, dot(Nv, L));
    float sheen = pow(1.0 - max(0.0, dot(Nv, V)), 2.6);
    vec3 base = iColor.rgb + vec3(0.052, 0.0034, 0.0085) * outside;
    float x = uWaveR - distance(wp, uHeart);
    float wave = uWaveA * (x > 0.0 ? exp(-x / 0.75) : exp(-x * x / 0.012)) * step(0.001, uWaveR) * settle
               * (iColor.r > iColor.g ? 1.0 : 0.12);
    vec3 lit = (base + vec3(0.0012, 0.0002, 0.0003)) * (0.05 + 0.13 * outside + 1.15 * pow(diff, 1.6))
             + base * sheen * 0.45 + (vec3(0.16, 0.012, 0.010) + base * 0.8) * wave;
    float ember = step(0.94, fract(seed * 11.0));
    vec3 star = mix(vec3(0.030, 0.0016, 0.004), vec3(0.135, 0.009, 0.018), fract(seed * 23.0));
    star = mix(star, vec3(0.34, 0.085, 0.035), max(ember * 0.9, 0.35 * (1.0 - smoothstep(0.3, 2.0, rG)) * (1.0 - inward)));
    star *= 0.72 + 0.28 * sin(uTime * (0.6 + fract(seed * 5.0)) + seed * 90.0);
    vColor = mix(star * 1.6, lit, settle);
    if (wp.y < 0.0) vVis = 0.0;
    vDist = distance(cameraPosition, wp);
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }
`

export const frag = `
  varying vec3 vColor;
  varying float vVis, vDist;
  void main() {
    if (vVis < 0.25) discard;
    gl_FragColor = vec4(vColor, vDist);
  }
`
