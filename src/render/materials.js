// One shader family for the whole game: 3-band toon + rim + fog + "curved world" bend + hit flash. Cheap (no shadows, no PBR).
import * as THREE from 'three';

// Shared uniforms. World owner sets colours per stage via setLook(); main sets uTime / uFocus every frame.
export const U = {
  uTime: { value: 0 },
  uBend: { value: 0.0015 },                 // y -= bend * dist(xz, focus)^2
  uFocus: { value: new THREE.Vector3() },   // what the camera follows
  uSun: { value: new THREE.Vector3(0.45, 0.8, 0.4).normalize() },
  uSunCol: { value: new THREE.Color(0xfff2d8) },
  uSky: { value: new THREE.Color(0x8fb4ff) },     // ambient from above
  uGround: { value: new THREE.Color(0x5a3a6a) },  // ambient from below / shadow band tint
  uRim: { value: new THREE.Color(0xffffff) },
  uRimAmt: { value: 0.35 },
  uFog: { value: new THREE.Color(0x223355) },
  uFogNear: { value: 60 }, uFogFar: { value: 170 },
  uInk: { value: new THREE.Color(0x140a1e) },     // outline colour
};
export const BEND_GLSL = /* glsl */`
  uniform float uBend; uniform vec3 uFocus;
  vec3 bend(vec3 w){ vec2 d = w.xz - uFocus.xz; w.y -= uBend * dot(d,d); return w; }`;

const VERT = /* glsl */`
  ${BEND_GLSL}
  uniform float uTime;
  #ifdef USE_FX
    attribute vec4 iFx;               // x: hit flash 0..1, y: glow boost 0..n, z: tint-to-instanceColor amount 0..1, w: free
    varying vec4 vFx;
  #endif
  #ifdef USE_GLOWATTR
    attribute float glow; varying float vGlow;   // per-vertex emissive amount (from geo.js paint(..., glow))
  #endif
  varying vec3 vN, vCol, vW;
  #ifdef OUTLINE
    attribute vec3 smoothN; uniform float uThick;
  #endif
  void main(){
    vec3 p = position, n = normal;
    vCol = vec3(1.);
    #ifdef USE_COLOR
      vCol = color;
    #endif
    #ifdef USE_FX
      vFx = iFx;
    #endif
    #ifdef USE_GLOWATTR
      vGlow = glow;
    #endif
    #ifdef USE_INSTANCING
      mat4 m = modelMatrix * instanceMatrix;
      #ifdef USE_INSTANCING_COLOR
        #ifdef USE_FX
          vCol = mix(vCol, vCol * instanceColor, clamp(iFx.z,0.,1.));
        #else
          vCol *= instanceColor;
        #endif
      #endif
    #else
      mat4 m = modelMatrix;
    #endif
    vec4 w = m * vec4(p, 1.);
    vN = normalize(mat3(m) * n);
    #ifdef OUTLINE
      vec3 sn = normalize(mat3(m) * smoothN);
      float camD = distance(cameraPosition, w.xyz);
      w.xyz += sn * uThick * clamp(camD * 0.022, 0.35, 3.0);
    #endif
    w.xyz = bend(w.xyz);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const FRAG = /* glsl */`
  uniform vec3 uSun, uSunCol, uSky, uGround, uRim, uFog, uInk, uColor, uEmissive;
  uniform float uRimAmt, uFogNear, uFogFar, uOpacity, uFlash, uGlowMul;
  varying vec3 vN, vCol, vW;
  #ifdef USE_FX
    varying vec4 vFx;
  #endif
  #ifdef USE_GLOWATTR
    varying float vGlow;
  #endif
  void main(){
    vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
    float f = smoothstep(uFogNear, uFogFar, dist);
    #ifdef OUTLINE
      gl_FragColor = vec4(mix(uInk, uFog, f), 1.);
    #else
      vec3 n = normalize(vN);
      #ifdef DOUBLE_SIDED
        n *= gl_FrontFacing ? 1. : -1.;
      #endif
      vec3 base = vCol * uColor;
      float ndl = dot(n, uSun);
      float band = smoothstep(-.03,.03,ndl)*.62 + smoothstep(.52,.58,ndl)*.38;
      vec3 amb = mix(uGround, uSky, n.y*.5+.5);
      vec3 c = base * (amb * .75 + uSunCol * band);
      float rim = smoothstep(.62,.78, 1. - max(dot(n,V),0.)) * (.35 + .65*step(0.,n.y));
      c += uRim * rim * uRimAmt * (.4 + .6*base);
      vec3 em = uEmissive;
      #ifdef USE_GLOWATTR
        em += base * vGlow * uGlowMul;
      #endif
      float fl = uFlash;
      #ifdef USE_FX
        em += base * vFx.y; fl = max(fl, vFx.x);
      #endif
      c += em;
      c = mix(c, vec3(1.6), clamp(fl,0.,1.));
      c = mix(c, uFog, f);
      gl_FragColor = vec4(c, uOpacity);
    #endif
  }`;

/** toon({color, emissive, opacity, vertexColors, glow, fx, side, additive, outline, thick})
 *  vertexColors: geometry has `color` attr. glow: geometry has `glow` attr (values >1 bloom). fx: InstancedMesh has per-instance vec4 `iFx`.
 *  Output is LINEAR HDR; post.js tone-maps. Colours >1 bloom. */
export function toon(o = {}) {
  const defines = {};
  if (o.fx) defines.USE_FX = 1;
  if (o.glow) defines.USE_GLOWATTR = 1;
  if (o.outline) defines.OUTLINE = 1;
  const m = new THREE.ShaderMaterial({
    defines, vertexShader: VERT, fragmentShader: FRAG,
    vertexColors: !!o.vertexColors && !o.outline,
    side: o.outline ? THREE.BackSide : o.side ?? THREE.FrontSide,
    transparent: (o.opacity ?? 1) < 1 || !!o.additive, depthWrite: o.depthWrite ?? ((o.opacity ?? 1) >= 1 && !o.additive),
    blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      ...U,
      uColor: { value: new THREE.Color(o.color ?? 0xffffff) }, uEmissive: { value: new THREE.Color(o.emissive ?? 0x000000).multiplyScalar(o.emissiveIntensity ?? 1) },
      uOpacity: { value: o.opacity ?? 1 }, uFlash: { value: 0 }, uGlowMul: { value: o.glowMul ?? 1 }, uThick: { value: o.thick ?? 0.06 },
    },
  });
  return m;
}
/** Matching inverted-hull ink outline. Use same geometry (needs `smoothN` attr -> geo.js merge() adds it). */
export const ink = (o = {}) => toon({ ...o, outline: true, vertexColors: false, glow: false });

export function setLook(l) {   // l: {sunDir:[x,y,z], sun, sky, ground, rim, rimAmt, fog, fogNear, fogFar, bend, ink}
  if (l.sunDir) U.uSun.value.set(...l.sunDir).normalize();
  for (const [k, u] of [['sun', 'uSunCol'], ['sky', 'uSky'], ['ground', 'uGround'], ['rim', 'uRim'], ['fog', 'uFog'], ['ink', 'uInk']]) if (l[k] !== undefined) U[u].value.set(l[k]);
  for (const [k, u] of [['rimAmt', 'uRimAmt'], ['fogNear', 'uFogNear'], ['fogFar', 'uFogFar'], ['bend', 'uBend']]) if (l[k] !== undefined) U[u].value = l[k];
}
/** JS twin of the GLSL bend, for projecting world points to screen. */
export function bendY(x, y, z) { const f = U.uFocus.value, dx = x - f.x, dz = z - f.z; return y - U.uBend.value * (dx * dx + dz * dz); }
