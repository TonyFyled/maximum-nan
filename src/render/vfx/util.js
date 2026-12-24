// Shared bits for the VFX layer: colour helpers, the glyph sheet, common GLSL, and one tiny "instanced immediate buffer" helper.
import * as THREE from 'three';
import { U, BEND_GLSL } from '../materials.js';

/** cached linear colour (never mutate the result). m = HDR multiplier */
const cache = new Map();
export function C(hex, m = 1) { const k = hex + '|' + m; let c = cache.get(k); if (!c) cache.set(k, (c = new THREE.Color(hex).multiplyScalar(m))); return c; }

// Uniforms private to VFX but shared by all of its materials
export const V = {
  uClock: { value: 0 },                        // particle clock: sim time in play, real time in cinematics
  uPx: { value: 1 },                           // screen pixels per 1080p pixel (for comic dots)
  uGlyph: { value: null },                     // digits sheet
  uNan: { value: new THREE.Vector4(0, 0, 0.2, 0) },  // Nan's keep-clear bubble: ndc x, ndc y, radius (ndc y units), strength
  uRes: { value: new THREE.Vector2(1280, 720) },
};
export const BASE = { uBend: U.uBend, uFocus: U.uFocus, uTime: U.uTime, uInk: U.uInk, uFog: U.uFog, uFogNear: U.uFogNear, uFogFar: U.uFogFar, uClock: V.uClock, uPx: V.uPx, uGlyph: V.uGlyph, uNan: V.uNan, uRes: V.uRes };

// 16 x 6 sheet of 64x~85px cells: 0-9, then symbols. Drawn once the fonts are in.
export const GLYPHS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'N', 'a', '\u221e', '!', '%', '?'];
export function makeGlyphs() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 64; const x = c.getContext('2d');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  const draw = () => { x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 64); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; GLYPHS.forEach((g, i) => { x.font = g === '\u221e' ? "bold 60px 'Arial Black', Arial, sans-serif" : "56px 'Luckiest Guy', 'Arial Black', Arial, sans-serif"; x.fillText(g, i * 64 + 32, 54, 62); }); t.needsUpdate = true; };
  draw(); V.uGlyph.value = t; return draw;
}

export const GLSL_COMMON = /* glsl */`
  precision highp float;
  uniform float uTime, uClock, uPx, uFogNear, uFogFar; uniform vec3 uInk, uFog; uniform sampler2D uGlyph; uniform vec4 uNan; uniform vec2 uRes;
  #define TAU 6.2831853
  float h1(float n){ return fract(sin(n * 127.13) * 4375.85453); }
  float h2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 4375.5453); }
  float n1(float x){ float i = floor(x), f = x - i; f = f*f*(3.-2.*f); return mix(h1(i), h1(i+1.), f); }
  float n1p(float x, float per){ float i = floor(x), f = x - i; f = f*f*(3.-2.*f); return mix(h1(mod(i,per)), h1(mod(i+1.,per)), f); }   // periodic value noise
  float n2(vec2 p){ vec2 i = floor(p), f = p - i; f = f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
  float clearNan(float lo){ vec2 d = (gl_FragCoord.xy / uRes * 2. - 1. - uNan.xy) * vec2(uRes.x / uRes.y, 1.) / max(uNan.z, .01); return mix(1., mix(lo, 1., smoothstep(.30, 1.05, length(d))), uNan.w); }   // fireworks fade out in a bubble around Nan
  float dots(float s){ vec2 p = mat2(.7071,-.7071,.7071,.7071) * gl_FragCoord.xy / (uPx * s); p = fract(p) - .5; return length(p); }    // 0 centre .. .7 corner, comic dot grid
`;
export { BEND_GLSL };

/** mat for all "drawn in ink" transparents: premultiplied, so each fragment picks its own mix of alpha-over and additive glow */
export function premul(o) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, ...o, uniforms: { ...BASE, ...(o.uniforms || {}) } });
}

/** Instanced geometry with one interleaved Float32 buffer of `vec4s` vec4 attributes named i0..iN */
export class Inst {
  constructor(scene, base, max, vec4s, mats, order = 0) {
    this.max = max; this.stride = vec4s * 4; this.n = 0; this.data = new Float32Array(max * this.stride);
    const g = (this.geo = new THREE.InstancedBufferGeometry()); g.index = base.index; for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, this.stride, 1); this.buf.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < vec4s; i++) g.setAttribute('i' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4));
    g.instanceCount = 0; this.meshes = [].concat(mats).map((m, i) => { const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = order + i * 0.1; me.matrixAutoUpdate = false; scene.add(me); return me; });
  }
  begin() { this.n = 0; }
  /** returns the write offset, or -1 when full */
  next() { return this.n < this.max ? this.n++ * this.stride : -1; }
  end() {
    this.geo.instanceCount = this.n; const v = this.n > 0; for (const m of this.meshes) m.visible = v;
    if (v) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * this.stride); this.buf.needsUpdate = true; }
  }
}
