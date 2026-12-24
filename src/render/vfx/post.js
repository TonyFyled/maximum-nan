// The lens. HDR scene -> bloom pyramid (quarter res down) -> ONE full-screen pass that does everything else:
// aberration, radial blur, bloom, grade, halftone, speed lines, impact frames, glitch, vignette, tone map, sRGB. (TONEMAP is the colour contract: do not touch.)
import * as THREE from 'three';
import { clamp, damp } from '../../core/rng.js';
import { U } from '../materials.js';
import { introClock } from '../../core/introClock.js';
import { V } from './util.js';
export const TONEMAP = /* glsl */`
  vec3 tonemap(vec3 c){ c *= .78; vec3 s = .6 + .4 * (1. - exp(-(c - .6) / .4)); c = mix(c, s, step(.6, c)); float m = max(c.r, max(c.g, c.b)); return c; }
  vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(max(c,vec3(0.)), vec3(1./2.4)) - .055, step(.0031308, c)); }`;

const QV = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const PRE = /* glsl */`varying vec2 v; uniform sampler2D t; uniform vec2 px;
  vec3 s(vec2 o){ vec3 c = min(texture2D(t, v + o * px).rgb, vec3(7.)); float m = max(c.r, max(c.g, c.b)); float k = clamp(m - 1.12, 0., .5); k = max(m - 1.45, k * k * .9); c *= k / max(m, 1e-3); return c / (1. + m * .22); }
  void main(){ gl_FragColor = vec4((s(vec2(-1.,-1.)) + s(vec2(1.,-1.)) + s(vec2(-1.,1.)) + s(vec2(1.,1.))) * .4, 1.); }`;
const DOWN = /* glsl */`varying vec2 v; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = texture2D(t, v).rgb * .4; c += (texture2D(t, v + px * vec2(-1.2,-1.2)).rgb + texture2D(t, v + px * vec2(1.2,-1.2)).rgb + texture2D(t, v + px * vec2(-1.2,1.2)).rgb + texture2D(t, v + px * vec2(1.2,1.2)).rgb) * .15; gl_FragColor = vec4(c, 1.); }`;
const UP = /* glsl */`varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float w; void main(){ vec3 c = (texture2D(t, v + px * vec2(-1.,-1.)).rgb + texture2D(t, v + px * vec2(1.,-1.)).rgb + texture2D(t, v + px * vec2(-1.,1.)).rgb + texture2D(t, v + px).rgb) * .25; gl_FragColor = vec4(c * w, 1.); }`;

// frame-average luminance is measured in the vertex shader (3 vertices x 35 taps: free), so impact frames always split cleanly whatever the scenery
const QVA = 'varying vec2 v; varying float vAvg, vGlow; uniform sampler2D t, g; uniform float impact; void main(){ v = uv; vAvg = .25; vGlow = 0.; for (int j = 0; j < 4; j++) for (int i = 0; i < 6; i++) { vec3 q = texture2D(g, vec2((float(i) + .5) / 6., (float(j) + .5) / 4.)).rgb; vGlow += max(q.r, max(q.g, q.b)); } vGlow /= 24.; if (impact > .001) { float s = 0.; for (int j = 0; j < 5; j++) for (int i = 0; i < 7; i++) s += min(dot(texture2D(t, vec2((float(i) + .5) / 7., (float(j) + .5) / 5.)).rgb, vec3(.35, .5, .15)), 1.); vAvg = s / 35.; } gl_Position = vec4(position.xy, 0., 1.); }';
const FINAL = /* glsl */`
  varying vec2 v; varying float vAvg, vGlow; uniform vec4 nan; uniform sampler2D t, b; uniform vec2 res, ctr; uniform vec3 uInk, vigCol, paper, inkC, lineCol; uniform mat3 grade;
  uniform float bloom, ca, radial, lines, lineSeed, impact, glitch, gseed, vig, tone, px;
  ${TONEMAP}
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 4375.5453); }
  void main(){
    vec2 uv = v; float inv = 0.;
    if (glitch > 0.) { float row = floor(uv.y * 22. + gseed * 3.); float a = h(vec2(row, gseed)), b2 = h(vec2(floor(uv.y * 7.), gseed + 2.)); uv.x += (a - .5) * glitch * .16 * step(.62, b2); vec2 cell = floor(uv * vec2(18., 10.)); inv = step(1. - glitch * .09, h(cell + gseed)); }
    vec2 d = uv - ctr; vec3 c;
    if (radial > .002) {                                                       // 6-tap zoom blur, taps tinted across the spectrum so it doubles as aberration
      float k = radial * smoothstep(.16, .7, length(d * vec2(res.x / res.y, 1.))); vec2 s = -d * k * .042;
      c = texture2D(t, uv).rgb * vec3(.06, .2, .34) + texture2D(t, uv + s).rgb * vec3(.10, .24, .28) + texture2D(t, uv + s * 2.).rgb * vec3(.16, .22, .18) + texture2D(t, uv + s * 3.).rgb * vec3(.22, .16, .1) + texture2D(t, uv + s * 4.).rgb * vec3(.24, .11, .06) + texture2D(t, uv + s * 5.).rgb * vec3(.22, .07, .04);
    } else if (ca > .0004) { vec2 s = (v - .5) * ca; c = vec3(texture2D(t, uv + s).r, texture2D(t, uv).g, texture2D(t, uv - s).b); }
    else c = texture2D(t, uv).rgb;
    vec2 q = gl_FragCoord.xy / (px * 5.5); q = fract(vec2(q.x + q.y, q.x - q.y) * .7071) - .5; float dt = dot(q, q);                                   // comic dot screen, 45 degrees
    vec3 bl = texture2D(b, uv).rgb; float over = max(vGlow - .10, 0.); bl /= 1. + over * 5.; bl /= 1. + .75 * max(bl.r, max(bl.g, bl.b)); vec2 nd = (v * 2. - 1. - nan.xy) * vec2(res.x / res.y, 1.) / nan.z; bl *= mix(1., mix(.35, 1., smoothstep(.2, 1.1, length(nd))), nan.w); float bm = max(bl.r, max(bl.g, bl.b));   // bloom ceiling: per frame, per pixel, and a dim bubble round Nan bl *= 1. + tone * .5 * smoothstep(.6, .12, bm) * (smoothstep(.2, .02, dt) - .45);
    c = grade * (c + bl * bloom); float L = max(c.r, max(c.g, c.b)); float sh = mix(.5, .2, clamp(over * 3., 0., 1.)); c *= L > 1. ? (1. + (L - 1.) * sh) / L : 1.; c *= 1. - .1 * clamp(over * 2.5, 0., 1.);                             // hue-keeping shoulder + gentle auto exposure
    c *= 1. - tone * .3 * smoothstep(.2, .015, L) * smoothstep(.05, .11, dt);
    vec2 e = (v - .5) * vec2(1.05, 1.); float r2 = dot(e, e); c = mix(c, vigCol, clamp(smoothstep(.16, .56, r2) * vig, 0., 1.));
    if (lines > .01) {                                                         // anime speed lines around the subject
      vec2 l = (v - ctr) * vec2(res.x / res.y, 1.); float an = atan(l.y, l.x) * 38., r = length(l); vec2 ed2 = abs(v - .5) * 2.; float rim = smoothstep(.62, 1.02, max(ed2.x, ed2.y)); float i = floor(an), f = abs(fract(an) - .5); float a = h(vec2(i, lineSeed)), r0 = .46 + .45 * h(vec2(i, lineSeed + 3.)) + (1. - lines) * .4; float w = (r - r0) * .42 * a; float m = step(.5, a) * smoothstep(0., .05, w - f * .55); c = mix(c, lineCol, m * rim * min(lines * 1.1, 1.) * .55); }
    if (inv > .5) c = c.gbr * 1.3;
    if (impact > .001) { float y = dot(c, vec3(.35, .5, .15)); float th = clamp(vAvg * 1.45, .1, .75); vec2 o = px * 1.6 / res; float y1 = dot(texture2D(t, uv + vec2(o.x, o.y)).rgb, vec3(.35, .5, .15)), y2 = dot(texture2D(t, uv - vec2(o.x, o.y)).rgb, vec3(.35, .5, .15)); float k = smoothstep(.0, .03, y - th + (.16 - dt) * th * .7); float ed = smoothstep(.10, .2, abs(y1 - y2) / (th + .05)); k = mix(k, 1. - k, ed * step(abs(y - th) , th * 4.) * step(radial, .7)); k = max(k, ed * step(y, th)); vec3 z = mix(inkC, paper, k); c = mix(c, z, impact); }
    gl_FragColor = vec4(toSRGB(tonemap(c)), 1.);
  }`;

export function createPost(ctx) {
  const { renderer, scene, camera, view } = ctx;
  const HF = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
  let rt = null, chain = [], W = 0, H = 0, low = null; const fs = new THREE.Scene(), oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const quad = new THREE.Mesh(new THREE.BufferGeometry(), null); quad.frustumCulled = false;
  quad.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); quad.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2)); fs.add(quad);
  const mk = (fragmentShader, uniforms, { vertexShader = QV, ...o } = {}) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...o }); const v1 = (value) => ({ value });
  const mPre = mk(PRE, { t: v1(null), px: v1(new THREE.Vector2()) }), mDown = mk(DOWN, { t: v1(null), px: v1(new THREE.Vector2()) }), mUp = mk(UP, { t: v1(null), px: v1(new THREE.Vector2()), w: v1(1) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const f = { t: v1(null), b: v1(null), g: v1(null), nan: V.uNan, res: v1(new THREE.Vector2()), ctr: v1(new THREE.Vector2(0.5, 0.5)), uInk: U.uInk, vigCol: v1(new THREE.Color(0x140a1e)), paper: v1(new THREE.Color(0xfff6e0)), inkC: v1(new THREE.Color(0x140a1e)), lineCol: v1(new THREE.Color(1.5, 1.45, 1.35)), grade: v1(new THREE.Matrix3()), bloom: v1(0.95), ca: v1(0), radial: v1(0), lines: v1(0), lineSeed: v1(0), impact: v1(0), glitch: v1(0), gseed: v1(0), vig: v1(0.4), tone: v1(1), px: v1(1) };
  const mFin = mk(FINAL, f, { vertexShader: QVA }); const pass = (m, target, clear = false) => { quad.material = m; renderer.setRenderTarget(target); const ac = renderer.autoClear; renderer.autoClear = clear; renderer.render(fs, oc); renderer.autoClear = ac; };
  const S = { lines: 0, radial: 0, ca: 0, imp: 0, impHold: 0, sinceFlash: 9, glitch: 0, sat: 1, hue: 0, vig: 0.4, red: 0 }, o = {}, vigInk = new THREE.Color(0x140a1e), vigRed = new THREE.Color(0x9a0a20); let warmed = false;
  const flash = (paper, ink, hold = 0.05) => { if (S.sinceFlash < 0.5) return; S.sinceFlash = 0; S.imp = 1; S.impHold = hold; f.paper.value.set(paper).multiplyScalar(1.5); f.inkC.value.set(ink); };   // at most two gentle flashes a second, ever
  function build() {
    const q = (view?.quality ?? 1) < 0.7; if (rt && low === q && rt.width === W && rt.height === H) return; low = q; rt?.dispose(); for (const c of chain) c.dispose();
    rt = new THREE.WebGLRenderTarget(W, H, { ...HF, depthBuffer: true, samples: q ? 0 : 4 }); chain = []; let w = Math.max(2, W >> 2), h = Math.max(2, H >> 2); if (q) { w = Math.max(2, W >> 2); h = Math.max(2, H >> 2); } const n = q ? 4 : 6; for (let i = 0; i < n && w > 3 && h > 3; i++) { chain.push(new THREE.WebGLRenderTarget(w, h, HF)); w >>= 1; h >>= 1; }
  }
  /** compile + first-draw every material in the scene into a postage stamp, so nothing hitches on first use */
  function warmup() {
    warmed = true; const seen = []; scene.traverse((m) => { seen.push(m, m.visible); m.visible = true; if (m.isInstancedMesh && !m.count) { m.count = 1; seen.push(null, m); } else if (m.geometry?.isInstancedBufferGeometry && !m.geometry.instanceCount) { m.geometry.instanceCount = 1; seen.push(undefined, m); } });
    const vp = new THREE.WebGLRenderTarget(8, 8, { ...HF, depthBuffer: true, samples: low ? 0 : 4 }); renderer.setRenderTarget(vp); renderer.compile(scene, camera); renderer.render(scene, camera); renderer.setRenderTarget(null); vp.dispose();
    for (let i = 0; i < seen.length; i += 2) { if (seen[i] === null) seen[i + 1].count = 0; else if (seen[i] === undefined) seen[i + 1].geometry.instanceCount = 0; else seen[i].visible = seen[i + 1]; }
  }
  let ticked = -1;
  function direct(view) {                                                  // runs every sim frame (vfx calls it), even when a capture tool skips the draw
    if (ticked === view.t && !view.reset) return; ticked = view.t; const { G, dt } = view, p = G.player; if (view.reset) { S.lines = S.radial = S.ca = S.imp = S.glitch = S.red = 0; S.sinceFlash = 9; S.sat = 1; S.hue = 0; } S.sinceFlash += dt;
    for (const e of view.events) switch (e.type) {
      case 'ult': flash('#ffb52e', '#2a0a3a', 0.06); S.lines = 1; S.radial = 1; S.ca = 0.02; break;
      case 'bossDie': flash('#fff6e0', '#140a1e', 0.07); S.radial = 0.8; S.ca = 0.02; break;
      case 'bossPhase': flash('#ff2e88', '#140a1e', 0.05); S.radial = Math.max(S.radial, 0.7); S.ca = 0.016; break;
      case 'bossIntro': S.lines = 1; break; case 'bossStart': S.lines = 0.9; S.radial = 0.6; break;
      case 'dash': S.lines = Math.max(S.lines, 0.62); S.radial = Math.max(S.radial, 0.85); break;
      case 'maxNan': if (e.on) { flash('#ff3df2', '#2a0a3a', 0.05); S.lines = 1; S.radial = 0.8; } break;
      case 'hurt': S.ca = Math.max(S.ca, 0.012); S.red = 1; break; case 'dashHit': S.ca = Math.max(S.ca, 0.006); break;
      case 'explode': S.ca = Math.max(S.ca, Math.min(0.01, 0.0012 * (e.r || 1))); break; case 'strike': case 'slam': S.ca = Math.max(S.ca, 0.007); break;
      case 'overflow': S.glitch = 1; S.ca = 0.02; break; case 'choose': if (e.overkill) { S.radial = 0.8; S.lines = 0.9; } break; case 'stage': if (G.mode === 'scaleUp') { flash('#fff6e0', '#2a0a3a', 0.05); S.radial = 1; S.lines = 1; } break; default:
    }
    S.lines = damp(S.lines, 0, 5, dt); S.radial = Math.max(0, S.radial - dt * 1.9); S.ca = damp(S.ca, 0, 6, dt); S.red = damp(S.red, 0, 5, dt); S.glitch = Math.max(0, S.glitch - dt * 1.3); S.impHold -= dt; if (S.impHold <= 0) S.imp = Math.max(0, S.imp - dt * 9);
    let lines = S.lines, vig = 0.42; if (p.dash.t > 0) lines = Math.max(lines, 0.45); if (p.ultT > 0) { vig = 0.95; if (p.ultT > 0.6 && p.ultT < 3.4) S.ca = Math.max(S.ca, 0.0035); } if (G.mode === 'bossIntro') { const bt = G.boss ? introClock(G.boss.id, G.modeT) : 0; vig = 0.8; lines = Math.max(lines, bt > 1.9 && bt < 3.7 ? 0.55 : 0); } if (p.maxNan > 0) lines = Math.max(lines, 0.2); if (G.mode === 'scaleUp') { lines = Math.max(lines, 0.5 * Math.sin(clamp(G.modeT / 4.2, 0, 1) * Math.PI)); vig = 0.7; } if (G.mode === 'bossDie') { if (G.modeT > 2.0 && o.bm < 2.0) { S.radial = 1; S.ca = 0.02; if (S.sinceFlash > 0.5) flash('#ffe600', '#2a0a3a', 0.05); } o.bm = G.modeT; vig = 0.7; } else o.bm = 0;
    // the last boss drains the colour out of everything
    let sat = 1, hue = 0; const b = G.boss; if (b && b.id === 'heatdeath' && G.mode !== 'bossIntro' && b.state !== 'die') { sat = [0.82, 0.55, 0.3][b.phase] ?? 1; hue = [0, 0.1, 0.2][b.phase] * Math.sin(view.t * 0.7); if (p.ultT > 0 || p.maxNan > 0) sat = 1; } if (G.mode === 'dead') sat = 0.25; S.sat = damp(S.sat, sat, 1.6, dt); S.hue = damp(S.hue, hue, 1.6, dt); S.vig = damp(S.vig, vig, 4, dt);
    const s = S.sat, c = Math.cos(S.hue), n = Math.sin(S.hue), k = 1 / 3, sq = Math.sqrt(k), a = c + (1 - c) * k, b1 = k * (1 - c) - sq * n, c1 = k * (1 - c) + sq * n, R = [a, b1, c1, c1, a, b1, b1, c1, a], lr = 0.25, lg = 0.6, lb = 0.15; const m = (i, l) => R[i] * s + l * (1 - s);
    f.grade.value.set(m(0, lr), m(1, lg), m(2, lb), m(3, lr), m(4, lg), m(5, lb), m(6, lr), m(7, lg), m(8, lb));
    const shake = view.app?.settings?.shake ?? 1, foc = G.mode === 'bossDie' && G.boss ? G.boss : p; view.project(foc.x, foc === p ? 1.5 : (foc.y > 2 ? foc.y : (foc.h || 16) * 0.45), foc.z, o); const cx = clamp(o.x / view.W, 0.1, 0.9), cy = clamp(1 - o.y / view.H, 0.1, 0.9); if (G.mode === 'bossIntro') f.ctr.value.set(0.5, 0.5); else f.ctr.value.set(cx, cy);
    f.ca.value = S.ca * (0.3 + 0.7 * shake) + view.trauma * view.trauma * 0.007 * shake; if (f.ca.value < 0.0008) f.ca.value = 0; f.radial.value = S.radial * S.radial * shake; f.lines.value = lines; f.lineSeed.value = Math.floor(view.t * 14) % 64; f.impact.value = S.imp; f.glitch.value = S.glitch > 0.02 ? S.glitch : 0; f.gseed.value = Math.floor(view.t * 16) % 97; f.vig.value = S.vig + S.red * 0.4; f.vigCol.value.copy(vigInk).lerp(vigRed, S.red * 0.85);
  }
  ctx.postTick = direct;
  return {
    warmup, flash, state: S,
    resize(w, h) { W = w; H = h; build(); },
    render(view) {
      build(); if (!warmed) warmup(); direct(view); f.px.value = Math.max(0.35, H / 1080); f.res.value.set(W, H);
      renderer.setRenderTarget(rt); renderer.render(scene, camera);
      mPre.uniforms.t.value = rt.texture; mPre.uniforms.px.value.set(1 / W, 1 / H); pass(mPre, chain[0]);
      for (let i = 1; i < chain.length; i++) { mDown.uniforms.t.value = chain[i - 1].texture; mDown.uniforms.px.value.set(1 / chain[i - 1].width, 1 / chain[i - 1].height); pass(mDown, chain[i]); }
      for (let i = chain.length - 1; i > 0; i--) { mUp.uniforms.t.value = chain[i].texture; mUp.uniforms.px.value.set(1 / chain[i].width, 1 / chain[i].height); mUp.uniforms.w.value = i > 3 ? 0.8 : 0.95; pass(mUp, chain[i - 1]); }
      f.t.value = rt.texture; f.b.value = chain[0].texture; f.g.value = chain[chain.length - 1].texture; pass(mFin, null);
    },
  };
}
