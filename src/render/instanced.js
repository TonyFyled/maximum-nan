// Instanced crowd helper: one toon mesh + one ink-outline mesh sharing matrices, with per-instance iFx (flash, glow, tint, free).
import * as THREE from 'three';
import { toon, ink } from './materials.js';
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
export class Crowd {
  /** geo from geo.js merge(). opts: {outline=true, thick, mat, glowMul} */
  constructor(scene, geo, max, opts = {}) {
    this.max = max; this.n = 0;
    const g = geo.clone(); this.fx = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.fx.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iFx', this.fx);
    this.mesh = new THREE.InstancedMesh(g, opts.mat || toon({ vertexColors: true, glow: true, fx: true, glowMul: opts.glowMul }), max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
    if (opts.outline !== false) { this.line = new THREE.InstancedMesh(g, ink({ thick: opts.thick }), max); this.line.instanceMatrix = this.mesh.instanceMatrix; this.line.frustumCulled = false; this.line.count = 0; scene.add(this.line); }
  }
  begin() { this.n = 0; }
  /** rotation order YXZ. sx/sy/sz scale. tint: colour multiplied in by amount `tintAmt` */
  add(x, y, z, rx, ry, rz, sx, sy = sx, sz = sx, flash = 0, glow = 0, tint = null, tintAmt = 1, w = 0) {
    if (this.n >= this.max) return; const i = this.n++;
    M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz)); this.mesh.setMatrixAt(i, M);
    this.fx.setXYZW(i, flash, glow, tint == null ? 0 : tintAmt, w); if (tint != null) this.mesh.setColorAt(i, C.set(tint));
  }
  end() {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.fx.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
    if (this.line) { this.line.count = this.n; this.line.visible = this.n > 0; }
  }
}
