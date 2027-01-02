// Målade texturer på canvas i spelets stil: mjuka toner, avsmalnande veck, mörka sömmar. Inga bildfiler.
import * as THREE from 'three';

export function rng(s) {
  return () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rows = (p) => { // tätare punkter längs en mjuk kurva
  if (p.length < 3) { const [a, b] = p; return Array.from({ length: 9 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8]); }
  const o = [], n = p.length - 1;
  for (let i = 0; i < n; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)]; for (let k = 0; k < 8; k++) { const t = k / 8; o.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); } }
  o.push(p[n]); return o;
};

export class Paint {
  constructor(w, h, base, seed = 1, wrap = true) {
    this.c = document.createElement('canvas'); this.c.width = w; this.c.height = h;
    this.g = this.c.getContext('2d'); this.w = w; this.h = h; this.wrap = wrap; this.r = rng(seed);
    if (base) { this.g.fillStyle = base; this.g.fillRect(0, 0, w, h); }
    this.g.lineCap = this.g.lineJoin = 'round';
  }
  each(fn) {
    for (const dx of this.wrap ? [-this.w, 0, this.w] : [0]) { this.g.save(); this.g.translate(dx, 0); fn(this.g); this.g.restore(); }
    return this;
  }
  // Avsmalnande mjukt drag: tunt i ändarna, brett i mitten.
  taper(pts, w, col, a = 0.5, { layers = 7, ends = [0, 0], shift = 0 } = {}) {
    const q = rows(pts), n = q.length - 1, nor = q.map((_, i) => { const A = q[Math.max(0, i - 1)], B = q[Math.min(n, i + 1)], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; });
    const wd = q.map((_, i) => { const t = i / n; return Math.max(t < 0.5 ? ends[0] : ends[1], Math.sin(Math.PI * t) ** 0.7); });
    const la = 1 - (1 - a) ** (1 / (layers * 0.55));
    return this.each((g) => {
      g.fillStyle = col; g.globalAlpha = la;
      for (let k = layers; k > 0; k--) { const s = (w / 2) * (k / layers); g.beginPath(); for (let i = 0; i <= n; i++) g.lineTo(q[i][0] + nor[i][0] * (shift + wd[i] * s), q[i][1] + nor[i][1] * (shift + wd[i] * s)); for (let i = n; i >= 0; i--) g.lineTo(q[i][0] + nor[i][0] * (shift - wd[i] * s), q[i][1] + nor[i][1] * (shift - wd[i] * s)); g.fill(); }
    });
  }
  line(p, w, col, a = 1) { const q = rows(p); return this.each((g) => { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); q.forEach((k) => g.lineTo(...k)); g.stroke(); }); }
  // Veck: mörk dal med ljus rygg intill. side = vilken sida ljuset ligger.
  fold(p, w, d = 0.5, light = '#ffeecb', side = -1) { return this.taper(p, w * 2.9, '#140b06', d * 0.62, { layers: 10, shift: -side * w * 0.25 }).taper(p, w * 2.0, light, d * 0.3, { layers: 9, shift: side * w * 1.25 }).taper(p, w * 0.55, '#0c0603', d * 0.38, { layers: 4 }); }
  // Söm: smal mörk linje med ljus kant.
  seam(p, w = 5, d = 0.8, light = '#ffe2b0') { return this.taper(p, w * 4, '#0a0502', d * 0.45, { ends: [0.7, 0.7] }).line(p, w, '#0a0502', d).line(p.map(([x, y]) => [x + w * 0.7, y + w * 0.7]), w * 0.45, light, d * 0.3); }
  blob(x, y, r, col, a = 0.3, sx = 1, sy = 1) {
    return this.each((g) => {
      g.translate(x, y); g.scale(sx, sy); g.globalAlpha = a; const q = g.createRadialGradient(0, 0, 0, 0, 0, r);
      q.addColorStop(0, col); q.addColorStop(0.5, col + '80'); q.addColorStop(1, col + '00'); g.fillStyle = q; g.fillRect(-r, -r, 2 * r, 2 * r);
    });
  }
  mottle(n, size, a = 0.12, dark = '#000000', light = '#ffe2b0') { for (let i = 0; i < n; i++) this.blob(this.r() * this.w, this.r() * this.h, size * (0.5 + this.r()), this.r() < 0.55 ? dark : light, a * (0.4 + this.r() * 0.6), 1 + this.r(), 0.6 + this.r() * 0.6); return this; }
  // Fin duk/läderkorn: korta, nästan osynliga drag.
  grain(n, len, w, ang, a = 0.05, cols = ['#000000', '#ffe8c0']) {
    const g = this.g; g.save();
    for (let i = 0; i < n; i++) { const x = this.r() * this.w, y = this.r() * this.h, t = ang + (this.r() - 0.5) * 0.5, l = len * (0.3 + this.r()); g.globalAlpha = a * (0.3 + this.r() * 0.7); g.strokeStyle = cols[i % cols.length]; g.lineWidth = w * (0.5 + this.r()); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(t) * l, y + Math.sin(t) * l); g.stroke(); }
    g.restore(); return this;
  }
  brush(n, len, w, ang, a = 0.1, cols) { return this.grain(n, len, w * 2, ang, a * 0.5, cols); }
  shade(y0, y1, c, a0, a1) {
    const q = this.g.createLinearGradient(0, y0, 0, y1), h = (a) => c + Math.round(a * 255).toString(16).padStart(2, '0');
    q.addColorStop(0, h(a0)); q.addColorStop(1, h(a1)); this.g.globalAlpha = 1; this.g.fillStyle = q; this.g.fillRect(0, Math.min(y0, y1), this.w, Math.abs(y1 - y0)); return this;
  }
  fill(p, col, a = 1, smooth = false) { const q = smooth ? rows([...p, p[0]]) : p; return this.each((g) => { g.globalAlpha = a; g.fillStyle = col; g.beginPath(); q.forEach((k) => g.lineTo(...k)); g.closePath(); g.fill(); }); }
  // Lapp med målad fasning: ljus kant upptill, mörk nedtill, mjuk skugga utanför.
  patch(p, col, { r = 10, out = 1, hi = '#ffdca0', lw = 5, tone = 0.5, draw } = {}) {
    const n = p.length, path = (g) => { g.beginPath(); for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; if (!i) g.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); const c = p[(i + 2) % n]; g.arcTo(b[0], b[1], (b[0] + c[0]) / 2, (b[1] + c[1]) / 2, r); } g.closePath(); };
    const ys = p.map((q) => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
    return this.each((g) => {
      g.strokeStyle = '#080402'; for (let k = 5; k > 0; k--) { g.globalAlpha = 0.16 * out; g.lineWidth = lw * k * 0.9; path(g); g.stroke(); }
      g.globalAlpha = 1; path(g); g.fillStyle = col; g.fill(); g.save(); path(g); g.clip();
      const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, '#ffe6b038'); q.addColorStop(0.45, '#00000000'); q.addColorStop(1, '#000000a0'); g.globalAlpha = tone * 2 > 1 ? 1 : tone * 2; g.fillStyle = q; g.fillRect(-9e3, y0, 2e4, y1 - y0);
      draw?.(g); g.strokeStyle = '#080402'; for (let k = 4; k > 0; k--) { g.globalAlpha = 0.14; g.lineWidth = lw * k * 1.5; path(g); g.stroke(); }
      g.translate(0, lw * 1.1); g.strokeStyle = hi; g.globalAlpha = 0.22; g.lineWidth = lw * 0.8; path(g); g.stroke(); g.restore();
      g.globalAlpha = 0.85; g.strokeStyle = '#0c0603'; g.lineWidth = lw * 0.7; path(g); g.stroke();
    });
  }
  rivet(x, y, r, col = '#b9ada0') {
    return this.blob(x + r * 0.2, y + r * 0.5, r * 2.3, '#050201', 0.9).each((g) => {
      const q = g.createRadialGradient(x - r * 0.3, y - r * 0.35, 0, x, y, r); q.addColorStop(0, '#ffffff'); q.addColorStop(0.3, '#e9e0d4'); q.addColorStop(0.65, col); q.addColorStop(1, '#3a2e26');
      g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#0c0603'; g.lineWidth = r * 0.22; g.stroke();
    });
  }
  // Målat spänne sett rakt framifrån.
  buckle(x, y, w, h, t, [lo, mid, hi] = ['#5a3608', '#c08a1e', '#ffe07a'], back = '#00000000') {
    return this.each((g) => {
      const rect = (a, lw, c, al = 1) => { g.globalAlpha = al; g.strokeStyle = c; g.lineWidth = lw; g.lineJoin = 'miter'; g.strokeRect(x - w / 2 + a, y - h / 2 + a, w - 2 * a, h - 2 * a); };
      g.globalAlpha = 1; g.fillStyle = back; g.fillRect(x - w / 2, y - h / 2, w, h); rect(t / 2 + 1, t * 2.1, '#0a0502', 0.45); rect(t / 2, t * 1.35, '#140a03'); rect(t / 2, t, mid); rect(t * 0.24, t * 0.3, hi, 0.85); rect(t * 0.84, t * 0.3, lo, 0.9);
      const a = x - w * 0.16, b = x + w / 2 + t * 0.3; for (const [lw, c, o] of [[t * 1.5, '#140a03', 0], [t * 0.85, mid, 0], [t * 0.3, hi, -t * 0.2]]) { g.globalAlpha = 1; g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(a, y + o); g.lineTo(b, y + o); g.stroke(); }
    });
  }
  // Hårstrån: avsmalnande drag från mörkt i botten till ljust överst.
  hair(n, spot, len, w, cols, a = 0.8, bend = 0.5) { for (let i = 0; i < n; i++) { const t = i / n, [x, y, ang] = spot(this.r), l = len * (0.5 + this.r()), b = (this.r() - 0.5) * bend, c = cols[Math.min(cols.length - 1, ((t + (this.r() - 0.5) * 0.4) * cols.length) | 0)] ?? cols[0]; this.taper([[x, y], [x + Math.cos(ang) * l * 0.5, y + Math.sin(ang) * l * 0.5], [x + Math.cos(ang + b) * l, y + Math.sin(ang + b) * l]], w * (0.6 + this.r() * 0.8), c, a, { layers: 2, ends: [0.5, 0] }); } return this; }
  tex(rep) {
    const t = new THREE.CanvasTexture(this.c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
    t.userData.c = this.c; t.wrapS = THREE.RepeatWrapping; if (rep) { t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t;
  }
}
export const leather = (w, h, base, seed = 1, wrap = true) => new Paint(w, h, base, seed, wrap).mottle(26, h * 0.3, 0.3).mottle(26, h * 0.1, 0.2).grain(700, h * 0.05, 1.6, 0.3, 0.1);
export const cloth = (w, h, base, seed = 1, ang = 0, wrap = true) => new Paint(w, h, base, seed, wrap).mottle(24, h * 0.3, 0.22).grain(1400, h * 0.05, 1.4, ang, 0.07);

// Relief: normalkarta räknad ur målningen. Mörka veck blir dalar, ljusa ryggar höjder, så att ljuset får något att ta i.
export function relief(t) {
  if (t.userData.b) return t.userData.b; const s = t.userData.c, k = Math.min(1, 768 / Math.max(s.width, s.height)), w = Math.round(s.width * k), h = Math.round(s.height * k);
  const read = (r) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); g.filter = `blur(${r}px)`; g.drawImage(s, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
  const A = read(1.1), B = read(5), H = new Float32Array(w * h), out = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) { const l = (D) => Math.sqrt((D[i * 4] * 0.4 + D[i * 4 + 1] * 0.5 + D[i * 4 + 2] * 0.1) / 255); H[i] = l(A) * 7 + l(B) * 16; }
  const lim = (v) => v / Math.sqrt(1 + v * v * 0.6);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = y * w, dx = lim(H[q + Math.min(w - 1, x + 1)] - H[q + Math.max(0, x - 1)]), dy = lim(H[Math.min(h - 1, y + 1) * w + x] - H[Math.max(0, y - 1) * w + x]), n = 127 / Math.hypot(dx, dy, 1), i = (q + x) * 4; out[i] = 128 - dx * n; out[i + 1] = 128 - dy * n; out[i + 2] = 128 + n; out[i + 3] = 255; }
  const b = new THREE.DataTexture(out, w, h); b.flipY = false; b.generateMipmaps = true; b.minFilter = THREE.LinearMipmapLinearFilter; b.magFilter = THREE.LinearFilter; b.anisotropy = 4; b.wrapS = t.wrapS; b.wrapT = t.wrapT; b.needsUpdate = true; return (t.userData.b = b);
}
