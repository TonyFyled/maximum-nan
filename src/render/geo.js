// Tiny modelling kit: build a chunky low-poly model from painted primitives, merge into ONE geometry (color + glow + smoothN attrs).
//   const g = merge([ box(1,2,1,'#f00').at(0,1,0), sph(.5,'#ffe0c0').at(0,2.2,0), cone(.5,1,'#c00',8).at(0,3,0).rot(0,0,.2) ]);
import * as THREE from 'three';
class P {                       // painted part
  constructor(g, col, glow = 0) { this.g = g.index ? g.toNonIndexed() : g; this.col = new THREE.Color(col); this.glow = glow; }
  at(x = 0, y = 0, z = 0) { this.g.translate(x, y, z); return this; }
  rot(x = 0, y = 0, z = 0) { this.g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z))); return this; }
  scl(x = 1, y = x, z = x) { this.g.scale(x, y, z); this.g.computeVertexNormals(); return this; }
  lit(v = 1) { this.glow = v; return this; }           // emissive amount (1 = full self-colour added, 3 = blooms hard)
  flat() { this.g.computeVertexNormals(); return this; } // faceted normals (geometry is non-indexed)
  grad(top, bottom) { this.top = new THREE.Color(top); this.bottom = new THREE.Color(bottom); return this; }  // vertical gradient, resolved at merge
  clone() { const p = Object.create(P.prototype); Object.assign(p, this); p.g = this.g.clone(); return p; }
  mirror() { const p = this.clone(); p.g.scale(-1, 1, 1); const a = p.g.attributes; for (const k of Object.keys(a)) { const { array: r, itemSize: s } = a[k]; for (let i = 0; i < r.length; i += s * 3) for (let j = 0; j < s; j++) { const t = r[i + s + j]; r[i + s + j] = r[i + 2 * s + j]; r[i + 2 * s + j] = t; } } return p; } // x-flipped copy
}
export const part = (g, c, glow) => new P(g, c, glow);
export const box = (w, h, d, c) => part(new THREE.BoxGeometry(w, h, d), c);
export const sph = (r, c, ws = 14, hs = 10) => part(new THREE.SphereGeometry(r, ws, hs), c);
export const ico = (r, c, det = 0) => part(new THREE.IcosahedronGeometry(r, det), c);
export const cyl = (rt, rb, h, c, seg = 12) => part(new THREE.CylinderGeometry(rt, rb, h, seg), c);
export const cone = (r, h, c, seg = 12) => part(new THREE.ConeGeometry(r, h, seg), c);
export const torus = (r, t, c, a = 8, b = 18, arc = Math.PI * 2) => part(new THREE.TorusGeometry(r, t, a, b, arc), c);
export const caps = (r, h, c, a = 5, b = 10) => part(new THREE.CapsuleGeometry(r, h, a, b), c);
export const lathe = (pts, c, seg = 16) => part(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), c);
export const tube = (pts, r, c, seg = 24, rs = 6) => part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rs), c);
export const extrude = (shape2d, depth, c, bevel = 0) => part(new THREE.ExtrudeGeometry(new THREE.Shape(shape2d.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 }), c);

export function merge(parts) {
  let n = 0; for (const p of parts) n += p.g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), glo = new Float32Array(n), sm = new Float32Array(n * 3);
  let o = 0; const tmp = new THREE.Color();
  for (const p of parts) {
    const a = p.g.attributes, c = a.position.count;
    if (!a.normal) p.g.computeVertexNormals();
    pos.set(a.position.array.subarray(0, c * 3), o * 3); nor.set(a.normal.array.subarray(0, c * 3), o * 3);
    let lo = 0, hi = 1; if (p.top) { p.g.computeBoundingBox(); lo = p.g.boundingBox.min.y; hi = p.g.boundingBox.max.y; }
    for (let i = 0; i < c; i++) { const k = p.top ? tmp.copy(p.bottom).lerp(p.top, (a.position.getY(i) - lo) / (hi - lo || 1)) : p.col; col[(o + i) * 3] = k.r; col[(o + i) * 3 + 1] = k.g; col[(o + i) * 3 + 2] = k.b; glo[o + i] = p.glow; }
    // smooth normals per part (position-hashed) so ink outlines have no gaps at hard edges
    const map = new Map(); const key = (i) => `${Math.round(pos[i * 3] * 500)},${Math.round(pos[i * 3 + 1] * 500)},${Math.round(pos[i * 3 + 2] * 500)}`;
    for (let i = o; i < o + c; i++) { const k = key(i); let v = map.get(k); if (!v) map.set(k, (v = [0, 0, 0])); v[0] += nor[i * 3]; v[1] += nor[i * 3 + 1]; v[2] += nor[i * 3 + 2]; }
    for (let i = o; i < o + c; i++) { const v = map.get(key(i)), l = Math.hypot(...v) || 1; sm[i * 3] = v[0] / l; sm[i * 3 + 1] = v[1] / l; sm[i * 3 + 2] = v[2] / l; }
    o += c;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('glow', new THREE.BufferAttribute(glo, 1)); g.setAttribute('smoothN', new THREE.BufferAttribute(sm, 3));
  g.computeBoundingSphere(); return g;
}
