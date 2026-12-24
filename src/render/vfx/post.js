// Base post: HDR target -> tone map -> sRGB. (VFX owner extends: bloom, aberration, radial blur, speed lines... keep TONEMAP identical so everyone's colours stay put.)
import * as THREE from 'three';
export const TONEMAP = /* glsl */`
  vec3 tonemap(vec3 c){ c *= .78; vec3 s = .6 + .4 * (1. - exp(-(c - .6) / .4)); c = mix(c, s, step(.6, c)); float m = max(c.r, max(c.g, c.b)); return c; }
  vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(max(c,vec3(0.)), vec3(1./2.4)) - .055, step(.0031308, c)); }`;
export function createPost({ renderer, scene, camera }) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const s = new THREE.Scene(), c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const m = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture } }, depthTest: false, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 v; uniform sampler2D t; ${TONEMAP} void main(){ gl_FragColor = vec4(toSRGB(tonemap(texture2D(t, v).rgb)), 1.); }` });
  s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m));
  return { resize(w, h) { rt.setSize(w, h); }, render() { renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(s, c); } };
}
