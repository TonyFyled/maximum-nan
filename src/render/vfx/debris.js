// Tumbling 3D bits with toy physics: enemy chunks, custard creams, teacups, sugar cubes, teaspoons.
import { Crowd } from '../instanced.js';
import { box, sph, cyl, torus, lathe, merge, extrude } from '../geo.js';

export const DB = { CHUNK: 0, BISCUIT: 1, CUP: 2, SUGAR: 3, SPOON: 4 };
const chunkGeo = () => merge([extrude([[-0.5, -0.4], [0.45, -0.5], [0.5, 0.2], [-0.05, 0.55]], 0.34, '#ffffff').at(0, 0, -0.17).lit(0.25)]);
const biscuitGeo = () => merge([box(1.5, 0.2, 1, '#e8a84e').at(0, 0.2, 0).lit(0.15), box(1.36, 0.2, 0.88, '#fff1c4').lit(0.3), box(1.5, 0.2, 1, '#e8a84e').at(0, -0.2, 0).lit(0.15), torus(0.26, 0.06, '#b56a22', 5, 12).rot(Math.PI / 2).at(0, 0.31, 0), torus(0.14, 0.05, '#b56a22', 5, 10).rot(Math.PI / 2).at(0.52, 0.31, 0), torus(0.14, 0.05, '#b56a22', 5, 10).rot(Math.PI / 2).at(-0.52, 0.31, 0)]);
const cupGeo = () => merge([lathe([[0, -0.4], [0.3, -0.4], [0.34, -0.3], [0.58, 0.05], [0.66, 0.42], [0.58, 0.42], [0.48, 0.1]], '#fffaf0', 14).lit(0.12), cyl(0.54, 0.54, 0.04, '#ff9a1e', 14).at(0, 0.28, 0).lit(1.4), torus(0.23, 0.065, '#ffc93c', 5, 12).at(0.78, 0.02, 0).lit(0.3), torus(0.64, 0.05, '#ffc93c', 5, 16).rot(Math.PI / 2).at(0, 0.42, 0).lit(0.4), torus(0.5, 0.06, '#ff5fa2', 5, 16).rot(Math.PI / 2).at(0, -0.06, 0).lit(0.2)]);
const sugarGeo = () => merge([box(0.8, 0.8, 0.8, '#ffffff').lit(0.35)]);
const spoonGeo = () => merge([sph(0.36, '#dfe7ff', 10, 7).scl(1, 0.4, 1.35).at(0, 0, 0.75).lit(0.25), box(0.13, 0.1, 1.5, '#dfe7ff').at(0, 0, -0.3).lit(0.25), sph(0.16, '#ffc93c', 7, 6).at(0, 0, -1.05).lit(0.4)]);

export class Debris {
  constructor(scene) {
    const max = [460, 110, 80, 110, 60]; this.kinds = [chunkGeo, biscuitGeo, cupGeo, sugarGeo, spoonGeo].map((g, i) => new Crowd(scene, g(), max[i], { thick: 0.07 })); this.max = max; this.count = [0, 0, 0, 0, 0]; this.live = []; this.free = [];
    for (let i = 0; i < 820; i++) this.free.push({ kind: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, s: 1, t: 0, life: 1, col: 0, floor: 0.2, b: 0 });
  }
  clear() { while (this.live.length) this.free.push(this.live.pop()); this.count.fill(0); }
  add(r, kind, x, y, z, vx, vy, vz, s, life, col = 0xffffff) {
    if (this.count[kind] >= this.max[kind] || !this.free.length) return; const d = this.free.pop(); d.kind = kind; d.x = x; d.y = y; d.z = z; d.vx = vx; d.vy = vy; d.vz = vz; d.rx = r() * 6; d.ry = r() * 6; d.rz = r() * 6; const w = 14; d.wx = (r() - 0.5) * w; d.wy = (r() - 0.5) * w; d.wz = (r() - 0.5) * w; d.s = s; d.t = 0; d.life = life; d.col = col; d.floor = 0.3 * s; d.b = 0; this.count[kind]++; this.live.push(d);
  }
  update(dt) {
    for (const c of this.kinds) c.begin(); const L = this.live; let n = 0;
    for (let i = 0; i < L.length; i++) {
      const d = L[i]; d.t += dt; if (d.t >= d.life) { this.count[d.kind]--; this.free.push(d); continue; } L[n++] = d; d.vy -= 34 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rx += d.wx * dt; d.ry += d.wy * dt; d.rz += d.wz * dt;
      if (d.y < d.floor && d.vy < 0) { d.y = d.floor; if (d.b++ < 3 && d.vy < -4) { d.vy *= -0.42; d.vx *= 0.6; d.vz *= 0.6; d.wx *= 0.6; d.wz *= 0.6; } else { d.vy = 0; const f = Math.exp(-8 * dt); d.vx *= f; d.vz *= f; d.wx *= f; d.wy *= f; d.wz *= f; } }
      const s = d.s * Math.min(1, d.t * 14 + 0.3) * Math.min(1, (d.life - d.t) * 4); this.kinds[d.kind].add(d.x, d.y, d.z, d.rx, d.ry, d.rz, s, s, s, 0, 0, d.kind === 0 ? d.col : null);
    }
    L.length = n; for (const c of this.kinds) c.end();
  }
}
