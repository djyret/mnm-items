// Parametriska ytor: kroppen byggs av profiler (ringar per höjd) som provas av till nät.
import * as THREE from 'three';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const gauss = (x, y, sx, sy) => Math.exp(-(x * x) / (2 * sx * sx) - (y * y) / (2 * sy * sy));

// Mjuk interpolation av en tabell. Första kolumnen är nyckeln (stigande eller fallande).
export function table(rows) {
  const r = rows[0][0] > rows[rows.length - 1][0] ? [...rows].reverse() : rows;
  const n = r.length, m = r[0].length;
  const slope = r.map((_, i) => {
    const a = r[Math.max(0, i - 1)], b = r[Math.min(n - 1, i + 1)];
    return a.map((v, c) => (b[c] - v) / (b[0] - a[0]));
  });
  return (k) => {
    k = clamp(k, r[0][0], r[n - 1][0]);
    let i = 0;
    while (i < n - 2 && k > r[i + 1][0]) i++;
    const a = r[i], b = r[i + 1], h = b[0] - a[0], t = (k - a[0]) / h, t2 = t * t, t3 = t2 * t;
    const out = [k];
    for (let c = 1; c < m; c++) out[c] = (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * h * slope[i][c] + (-2 * t3 + 3 * t2) * b[c] + (t3 - t2) * h * slope[i + 1][c];
    return out;
  };
}

const sp = (v, e) => Math.sign(v) * Math.abs(v) ** e;

// Rader: [y, cx, cz, rx, zFram, zBak]. u = 0.5 är rakt fram (+z), v = 0 är toppen.
// roundTop/roundBot drar ihop ändarna till en kupol.
export function loft(rows, { n = 2.4, roundTop = 0, roundBot = 0, warp } = {}) {
  const T = table(rows), ys = rows.map((r) => r[0]), top = Math.max(...ys), bot = Math.min(...ys);
  const at = (u, y, out = new THREE.Vector3()) => {
    const [, cx, cz, rx, zf, zb] = T(y);
    let f = 1;
    if (roundTop && y > top - roundTop) f = Math.sqrt(Math.max(0, 1 - ((y - top + roundTop) / roundTop) ** 2));
    if (roundBot && y < bot + roundBot) f = Math.sqrt(Math.max(0, 1 - ((bot + roundBot - y) / roundBot) ** 2));
    const a = (u - 0.5) * Math.PI * 2, s = sp(Math.sin(a), 2 / n), c = sp(Math.cos(a), 2 / n);
    out.set(cx + rx * f * s, y, cz + (c > 0 ? zf : zb) * f * c);
    return warp ? warp(out, u, y) : out;
  };
  const P = (u, v, out) => {
    // Tätare prov nära runda ändar.
    let w = v;
    if (roundTop && roundBot) w = (1 - Math.cos(Math.PI * v)) / 2;
    else if (roundTop) w = 1 - Math.sin((Math.PI / 2) * (1 - v));
    else if (roundBot) w = Math.sin((Math.PI / 2) * v);
    return at(u, top + (bot - top) * w, out);
  };
  return Object.assign(P, { at, top, bot, v: (y) => (top - y) / (top - bot), byY: (u, v, o) => at(u, top + (bot - top) * v, o) });
}

export function normalAt(P, u, v, out = new THREE.Vector3()) {
  const e = 0.004, v0 = clamp(v - e, 0.0005, 0.9995), v1 = clamp(v + e, 0.0005, 0.9995);
  const vm = clamp(v, 0.003, 0.997);
  const V = () => new THREE.Vector3(), A = P(u + e, vm, V()), B = P(u - e, vm, V()), C = P(u, v1, V()), D = P(u, v0, V());
  return out.copy(C.sub(D)).cross(A.sub(B)).normalize();
}
export const offset = (P, d) => (u, v, out = new THREE.Vector3()) => {
  const n = normalAt(P, u, v);
  return P(u, v, out).addScaledVector(n, typeof d === 'function' ? d(u, v) : d);
};

// Nät av en yta. uvFn(p,u,v) kan ersätta standard-uv.
export function grid(P, nu, nv, { u0 = 0, u1 = 1, v0 = 0, v1 = 1, uv, us, vs } = {}) {
  us ??= Array.from({ length: nu + 1 }, (_, i) => lerp(u0, u1, i / nu));
  vs ??= Array.from({ length: nv + 1 }, (_, i) => lerp(v0, v1, i / nv));
  const pos = [], nor = [], tex = [], idx = [], p = new THREE.Vector3(), n = new THREE.Vector3(), w = us.length;
  vs.forEach((v, j) => us.forEach((u, i) => {
    P(u, v, p); normalAt(P, u, v, n);
    pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z);
    tex.push(...(uv ? uv(p, u, v) : [u, v]));
    if (j < vs.length - 1 && i < w - 1) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2));
  g.setIndex(idx);
  return g;
}

// Platta på en yta: samma form men utlyft d, med fasad kant. uv går 0..1 över plattan.
export function plate(P, u0, u1, v0, v1, d, { nu = 8, nv = 6, edge = 0.06, ring = false, sink = 0.004 } = {}) {
  const cuts = (n, flat) => flat ? Array.from({ length: n + 1 }, (_, i) => i / n)
    : [0, edge * 0.35, edge, ...Array.from({ length: n - 1 }, (_, i) => lerp(edge, 1 - edge, (i + 1) / n)), 1 - edge, 1 - edge * 0.35, 1];
  const us = cuts(nu, ring), vs = cuts(nv), h = (t) => Math.sqrt(1 - (1 - clamp(Math.min(t, 1 - t) / edge)) ** 2);
  const S = (a, b, out = new THREE.Vector3()) => {
    const u = lerp(u0, u1, a), v = lerp(v0, v1, b), n = normalAt(P, u, v);
    return P(u, v, out).addScaledVector(n, -sink + (d + sink) * (ring ? 1 : h(a)) * h(b));
  };
  const g = grid(S, 0, 0, { us, vs });
  if (!ring) g.computeVertexNormals();
  return g;
}

// Ställ ett föremål på en yta, vänt utåt.
export function place(obj, P, u, v, off = 0, spin = 0) {
  const p = P(u, v, new THREE.Vector3()), n = normalAt(P, u, v, new THREE.Vector3());
  obj.position.copy(p).addScaledVector(n, off);
  obj.lookAt(p.clone().addScaledVector(n, 1 + off));
  obj.rotateZ(spin);
  return obj;
}
