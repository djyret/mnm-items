// Lågpoly-ytor: få hörn, raka kanter, mjuka normaler. All detalj ligger i den målade texturen.
import * as THREE from 'three';
import { clamp, lerp } from './surf.js';

const sp = (v, e) => Math.sign(v) * Math.abs(v) ** e;

export class Surf {
  // rings: lista av ringar, varje ring en lista av Vector3. us/vs: uv per kolumn och rad.
  constructor(rings, us, vs) {
    this.rings = rings; this.us = us ?? rings[0].map((_, i, a) => i / (a.length - 1));
    if (!vs) { const mid = rings[0].length >> 1; let d = 0; vs = rings.map((r, j) => (d += j ? r[mid].distanceTo(rings[j - 1][mid]) : 0)); vs = vs.map((v) => v / d); }
    this.vs = vs;
  }
  P(u, v, out = new THREE.Vector3()) {
    const f = (a, t) => { let i = 0; while (i < a.length - 2 && t > a[i + 1]) i++; return [i, clamp((t - a[i]) / (a[i + 1] - a[i] || 1))]; };
    const [i, s] = f(this.us, u), [j, t] = f(this.vs, v), A = this.rings[j], B = this.rings[j + 1], q = new THREE.Vector3().lerpVectors(B[i], B[i + 1], s);
    return out.lerpVectors(A[i], A[i + 1], s).lerp(q, t);
  }
  geo(uvFn) {
    const pos = [], uv = [], idx = [], w = this.us.length;
    this.rings.forEach((r, j) => r.forEach((p, i) => { pos.push(p.x, p.y, p.z); uv.push(...(uvFn ? uvFn(p, i, j) : [this.us[i], this.vs[j]])); if (j < this.rings.length - 1 && i < w - 1) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } }));
    return finish(pos, uv, idx);
  }
  // Extra lapp ovanpå ytan (päls med taggig alfakant).
  card(u0, u1, v0, v1, nu, nv, lift) {
    const rings = []; for (let j = 0; j <= nv; j++) { const r = []; for (let i = 0; i <= nu; i++) { const a = i / nu, b = j / nv, p = this.P(lerp(u0, u1, a), lerp(v0, v1, b)); p.add(lift(a, b)); r.push(p); } rings.push(r); }
    return new Surf(rings, null, Array.from({ length: nv + 1 }, (_, i) => i / nv));
  }
}

export function finish(pos, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const c = [0, 0, 0]; for (let i = 0; i < pos.length; i += 3) { c[0] += pos[i]; c[1] += pos[i + 1]; c[2] += pos[i + 2]; } const k = pos.length / 3;
  g.setIndex(idx); g.computeVertexNormals();
  let n = g.attributes.normal, s = 0; for (let i = 0; i < k; i++) s += n.getX(i) * (pos[i * 3] - c[0] / k) + n.getY(i) * (pos[i * 3 + 1] - c[1] / k) + n.getZ(i) * (pos[i * 3 + 2] - c[2] / k);
  if (s < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); n = g.attributes.normal; }
  // Samma punkt ska ha samma normal även över textursömmar.
  const m = new Map(), key = (i) => `${Math.round(pos[i * 3] * 5e3)},${Math.round(pos[i * 3 + 1] * 5e3)},${Math.round(pos[i * 3 + 2] * 5e3)}`;
  for (let i = 0; i < k; i++) { const q = m.get(key(i)) ?? m.set(key(i), new THREE.Vector3()).get(key(i)); q.x += n.getX(i); q.y += n.getY(i); q.z += n.getZ(i); }
  for (let i = 0; i < k; i++) { const q = m.get(key(i)).clone().normalize(); n.setXYZ(i, q.x, q.y, q.z); }
  return g;
}

// Kantig tub. Rader: [y, cx, cz, rx, zFram, zBak]. u = 0.5 är rakt fram. flat: platt framsida i stället för hörn.
export function tube(rows, { N = 8, n = 2.4, flat = false, warp } = {}) {
  const us = Array.from({ length: N + 1 }, (_, i) => (i - (flat ? 0.5 : 0)) / N), top = rows[0][0], bot = rows[rows.length - 1][0];
  const rings = rows.map(([y, cx, cz, rx, zf, zb], j) => us.map((u) => { const a = (u - 0.5) * Math.PI * 2, c = sp(Math.cos(a), 2 / n), p = new THREE.Vector3(cx + rx * sp(Math.sin(a), 2 / n), y, cz + (c > 0 ? zf : zb) * c); return warp ? warp(p, j, u) : p; }));
  const S = new Surf(rings, us, rows.map((r) => (top - r[0]) / (top - bot)));
  // Från mått i bilden (x, y) till texturens (u, v), fram eller bak.
  S.uv = (x, y, back) => { const v = (top - y) / (top - bot); let best = 9, bu = 0.5; for (let i = 0; i <= 120; i++) { const u = back ? 0.75 + i / 240 : 0.25 + i / 240, p = S.P(u > us[N] ? u - 1 : u, clamp(v)), d = Math.abs(p.x - x); if (d < best) { best = d; bu = u; } } return [bu, v]; };
  return S;
}
