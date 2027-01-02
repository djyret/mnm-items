// Poser som ren kod: varje läge ger rotationer per ben, lägena tonas mot varandra.
import { BONES } from './gabbex.js';
import { lerp, clamp, smooth } from './surf.js';

const kf = (p, k) => { let i = 0; while (i < k.length - 2 && p > k[i + 1][0]) i++; return lerp(k[i][1], k[i + 1][1], smooth(k[i][0], k[i + 1][0], p)); };
const { sin, cos, max, abs, PI } = Math;

const loops = {
  stå: (t) => {
    const b = sin(t * 1.7), look = sin(t * 0.43) * smooth(0.2, 0.8, abs(sin(t * 0.21)));
    return { spine: [0.012 * b, 0.03 * sin(t * 0.5), 0], chest: [-0.02 * b, 0, 0.012 * sin(t * 0.6)], head: [0.02 * b - 0.02, 0.34 * look, 0.04 * sin(t * 0.37)], shL: [0.02, 0, 0.05 + 0.012 * b], elL: [-0.12, 0, 0], shR: [0, 0, -0.07 - 0.012 * b], elR: [-0.1 - 0.02 * b, 0, 0] };
  },
  gå: (t) => {
    const a = t * 5.4, s = sin(a), c = cos(a), leg = (q) => { const h = -0.52 * sin(q), k = 0.12 + 0.85 * max(0, cos(q)) ** 1.5; return [h, k, -(h + k) * 0.62 + 0.1]; };
    const L = leg(a), R = leg(a + PI);
    return { hips: [0.05, 0.14 * s, 0.045 * c], spine: [0.04, -0.16 * s, -0.04 * c], chest: [0.02, -0.14 * s, -0.02 * c], head: [-0.06, 0.16 * s, 0], hipL: [L[0], 0, 0], knL: [L[1], 0, 0], anL: [L[2], 0, 0], hipR: [R[0], 0, 0], knR: [R[1], 0, 0], anR: [R[2], 0, 0], shL: [0.34 * s, 0, 0.08], elL: [-0.35 - 0.12 * s, 0, 0], shR: [-0.42 * s, 0, -0.1], elR: [-0.4 + 0.15 * s, 0, 0] };
  },
  dansa: (t) => {
    const a = t * 6.4, b = sin(a), s = sin(a / 2), d = abs(sin(a / 2)), k = 0.28 + 0.24 * abs(cos(a / 2)), up = (q) => max(0, q) ** 2;
    const L = 0.6 * up(s), R = 0.6 * up(-s);
    return { rootY: 0, hips: [0, 0.26 * s, 0.13 * s], spine: [0.05, -0.2 * s, -0.12 * s], chest: [-0.03, -0.24 * s, -0.08 * s], head: [0.1 * b, 0.22 * s, 0.14 * s], hipL: [-k - L, 0, 0.05], knL: [2 * k + L * 1.4, 0, 0], anL: [-k - L * 0.4, 0, -0.05], hipR: [-k - R, 0, -0.05], knR: [2 * k + R * 1.4, 0, 0], anR: [-k - R * 0.4, 0, 0.05], shL: [-0.5 - 0.5 * d, 0, 0.35 + 0.35 * s], elL: [-0.9 - 0.3 * b, 0, 0], shR: [-1.3 + 0.7 * s, 0, -0.35], elR: [-1.1 - 0.35 * b, 0, 0] };
  },
};
const shots = {
  slå: { dur: 1.15, pose: (p) => ({ hips: [0, kf(p, [[0, 0], [0.32, -0.3], [0.5, 0.35], [1, 0]]), 0], spine: [kf(p, [[0, 0], [0.32, -0.12], [0.5, 0.26], [0.75, 0.2], [1, 0]]), kf(p, [[0, 0], [0.32, -0.35], [0.5, 0.4], [1, 0]]), 0], chest: [0, kf(p, [[0, 0], [0.32, -0.25], [0.5, 0.3], [1, 0]]), 0], head: [0.04, kf(p, [[0, 0], [0.32, 0.6], [0.5, -0.5], [1, 0]]), 0], shR: [kf(p, [[0, 0], [0.32, -2.55], [0.5, -0.85], [0.72, -0.7], [1, 0]]), 0, kf(p, [[0, -0.07], [0.32, -0.5], [0.5, 0.15], [1, -0.07]])], elR: [kf(p, [[0, -0.1], [0.32, -1.15], [0.5, -0.12], [1, -0.1]]), 0, 0], shL: [kf(p, [[0, 0], [0.4, -0.5], [1, 0]]), 0, 0.2], elL: [-0.8, 0, 0], hipL: [-0.28, 0, 0], knL: [0.42, 0, 0], anL: [-0.14, 0, 0], hipR: [0.06, 0, 0], knR: [0.3, 0, 0], anR: [-0.36, 0, 0] }) },
  trolla: { dur: 3.6, pose: (p, t) => { const u = kf(p, [[0, 0], [0.22, 1], [0.8, 1], [1, 0]]), w = sin(t * 9) * 0.03 * u; return { spine: [-0.1 * u, 0, 0], chest: [-0.1 * u, w, 0], head: [-0.26 * u, 0, w], shR: [-2.75 * u, 0, -0.18 * u - 0.07 + w], elR: [-0.1 - 0.15 * u, 0, 0], shL: [-0.75 * u, 0, 0.75 * u + 0.05 + w], elL: [-0.12 - 0.5 * u, 0, 0] }; } },
};
export const LOOPS = Object.keys(loops), SHOTS = Object.keys(shots);

export class Rig {
  constructor(g) { this.g = g; this.w = { stå: 1, gå: 0, dansa: 0 }; this.mode = 'stå'; this.shot = null; this.sw = 0; this.t = 0; }
  play(n) { if (loops[n]) this.mode = n; else { this.shot = { n, t: 0 }; } }
  get cast() { return this.shot?.n === 'trolla' ? clamp(this.shot.t / shots.trolla.dur) : -1; }
  get swing() { return this.shot?.n === 'slå' ? this.shot.t / shots.slå.dur : -1; }
  update(dt) {
    this.t += dt; const acc = {};
    let sum = 0; for (const n of LOOPS) { this.w[n] += ((this.mode === n ? 1 : 0) - this.w[n]) * (1 - Math.exp(-dt * 7)); sum += this.w[n]; }
    for (const n of LOOPS) { const w = this.w[n] / sum; if (w < 0.002) continue; const p = loops[n](this.t); for (const b in p) if (b !== 'rootY') { acc[b] ??= [0, 0, 0]; for (let i = 0; i < 3; i++) acc[b][i] += p[b][i] * w; } }
    if (this.shot) { const s = shots[this.shot.n]; this.shot.t += dt; if (this.shot.t >= s.dur) this.shot = null; else this.last = [s, this.shot]; }
    this.sw += ((this.shot ? 1 : 0) - this.sw) * (1 - Math.exp(-dt * 16));
    if (this.sw > 0.01 && this.last) { const [s, q] = this.last, p = s.pose(Math.min(1, q.t / s.dur), this.t); for (const b in p) { if (this.w.gå > 0.3 && /hip|kn|an/.test(b)) continue; acc[b] ??= [0, 0, 0]; for (let i = 0; i < 3; i++) acc[b][i] = lerp(acc[b][i], p[b][i], this.sw); } }
    const { bones, group } = this.g;
    for (const b of BONES) if (b !== 'root') { const r = acc[b]; bones[b].rotation.set(...(r ?? [0, 0, 0])); }
    // Håll den lägsta foten på marken.
    bones.root.position.y = 0; bones.root.updateMatrixWorld(true);
    let low = 9; const v = this.v ??= bones.root.position.clone();
    for (const a of ['anL', 'anR']) for (const z of [-0.1, 0.34]) { v.set(0, -0.24, z); bones[a].localToWorld(v); low = Math.min(low, v.y - group.position.y); }
    bones.root.position.y = -low;
  }
}
