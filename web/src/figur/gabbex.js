// Gabbex i spelets stil: lågpoly och handmålade texturer. Måtten är avlästa ur skärmdumpar, 1000 px = 1 enhet.
// Karaktären tittar mot +z, hans högra hand är åt -x. Höjd ca 1,62.
import * as THREE from 'three';
import { loft, smooth, clamp, lerp, gauss } from './surf.js';
import { Surf, tube } from './lowpoly.js';
import { Paint, leather, cloth, rng, relief } from './paint.js';

const CAPE = { w: 0.38, y1: 1.12, y0: 0.2 }; // mantelns ruta, samma mått i nätet och texturen
const FACE = { w: 0.3 }; // halva ansiktstexturens bredd
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// djup = hur starkt reliefen slår igenom, glans = hur mycket ytan blänker
const mat = (map, { djup = 0.8, glans = 0.035, skärpa = 22, ...o } = {}) => new THREE.MeshPhongMaterial({ map, normalMap: relief(map), normalScale: new THREE.Vector2(djup, djup), specular: new THREE.Color(glans, glans * 0.9, glans * 0.75), shininess: skärpa, ...o });
const plain = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });

const REST = {
  root: [null, 0, 0, 0], hips: ['root', 0, 0.64, 0], spine: ['hips', 0, 0.76, 0], chest: ['spine', 0, 0.95, 0], head: ['chest', 0, 1.15, -0.01],
  shL: ['chest', 0.245, 1.05, 0], elL: ['shL', 0.3, 0.795, 0], wrL: ['elL', 0.348, 0.655, 0.005],
  shR: ['chest', -0.245, 1.05, 0], elR: ['shR', -0.3, 0.795, 0], wrR: ['elR', -0.348, 0.655, 0.005],
  hipL: ['hips', 0.115, 0.6, 0], knL: ['hipL', 0.13, 0.44, 0], anL: ['knL', 0.131, 0.24, 0],
  hipR: ['hips', -0.115, 0.6, 0], knR: ['hipR', -0.13, 0.44, 0], anR: ['knR', -0.131, 0.24, 0],
};
export const BONES = Object.keys(REST);

export function buildGabbex() {
  const group = new THREE.Group(), bones = {}, gear = {}, rest = {};
  for (const [k, [p, x, y, z]] of Object.entries(REST)) {
    const b = (bones[k] = new THREE.Bone()); b.name = k; rest[k] = V(x, y, z);
    if (p) { b.position.copy(rest[k]).sub(rest[p]); bones[p].add(b); } else group.add(b);
  }
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(BONES.map((k) => bones[k]));
  const reg = (name, o) => { if (name) (gear[name] ??= []).push(o); return o; };
  const sh = (o) => { o.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); return o; };
  const soft = (geo, material, weights, name) => {
    const p = geo.attributes.position, si = [], sw = [];
    for (let i = 0; i < p.count; i++) { const w = weights(p.getX(i), p.getY(i), p.getZ(i)).filter((e) => e[1] > 0.001); for (let k = 0; k < 4; k++) { si.push(w[k] ? BONES.indexOf(w[k][0]) : 0); sw.push(w[k] ? w[k][1] : 0); } }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const m = new THREE.SkinnedMesh(geo, material); m.frustumCulled = false; group.add(m); m.bind(skeleton, new THREE.Matrix4()); return reg(name, sh(m));
  };
  const rigid = (bone, o, name) => { const g = new THREE.Group(); g.position.copy(rest[bone]).negate(); g.add(o); bones[bone].add(g); return reg(name, sh(g)); };
  const mesh = (g, m) => new THREE.Mesh(g, m);

  const wTorso = (x, y) => { const s = smooth(0.64, 0.78, y), c = smooth(0.82, 0.98, y); return [['hips', 1 - s], ['spine', s * (1 - c)], ['chest', s * c]]; };
  const wMantle = (x) => { const s = smooth(0.17, 0.29, Math.abs(x)) * 0.45; return [['chest', 1 - s], [x > 0 ? 'shL' : 'shR', s]]; };
  const wArm = (S) => (x, y) => { const e = 1 - smooth(0.755, 0.835, y); return [['sh' + S, 1 - e], ['el' + S, e]]; };
  const wLeg = (S) => (x, y) => { const h = smooth(0.54, 0.63, y), k = 1 - smooth(0.395, 0.475, y), a = 1 - smooth(0.225, 0.275, y); return [['hips', h], ['hip' + S, (1 - h) * (1 - k)], ['kn' + S, k * (1 - a)], ['an' + S, k * a]]; };

  // Delar som är målade på kroppen: ytan byter målning när slotten är tom. Den avklädda målas först när den behövs.
  const byten = [], yta = (o, klädd, bar) => { byten.push({ m: o.material, klädd, bar }); return o; };

  /* ---------- huvud ---------- */
  const headP = loft([[1.56, 0, -0.02, 0.135, 0.12, 0.145], [1.47, 0, -0.012, 0.142, 0.15, 0.155], [1.385, 0, -0.005, 0.145, 0.142, 0.155], [1.31, 0, 0, 0.148, 0.14, 0.15], [1.265, 0, 0, 0.141, 0.136, 0.135], [1.225, 0, 0.002, 0.117, 0.125, 0.11], [1.19, 0, 0.01, 0.09, 0.1, 0.09], [1.158, 0, 0.018, 0.058, 0.07, 0.07]], {
    n: 2.1, roundTop: 0.1, roundBot: 0.03,
    warp: (p) => {
      if (p.z < 0) return p; const x = p.x, ax = Math.abs(x), y = p.y; let d = 0;
      d += 0.036 * gauss(x, y - 1.322, 0.019, 0.016) + 0.011 * gauss(x, y - 1.35, 0.013, 0.016) + 0.013 * gauss(ax - 0.023, y - 1.315, 0.009, 0.011); // uppnäst tipp, låg rygg, vingar
      d -= 0.02 * gauss(ax - 0.06, y - 1.38, 0.026, 0.017) + 0.008 * gauss(ax - 0.038, y - 1.335, 0.008, 0.03); d += 0.012 * gauss(ax - 0.06, y - 1.424, 0.04, 0.012);
      d += 0.01 * gauss(ax - 0.085, y - 1.325, 0.028, 0.024) + 0.012 * gauss(x, y - 1.266, 0.042, 0.016) - 0.008 * gauss(x, y - 1.24, 0.045, 0.009);
      d += 0.016 * smooth(1.226, 1.214, y - 1.6 * x * x); // skägget ligger utanpå hakan
      p.z += d; return p;
    },
  });
  // Framsidan är platt utbredd i texturen, kinderna vecklas ut bakåt så att polisongerna får plats.
  const cols = [0.11, 0.155, 0.2, 0.235, 0.27, 0.3, 0.33, 0.36, 0.385, 0.41, 0.43, 0.448, 0.46, 0.472, 0.486, 0.5, 0.514, 0.528, 0.54, 0.552, 0.57, 0.59, 0.615, 0.64, 0.67, 0.7, 0.73, 0.765, 0.8, 0.845, 0.89], rowsY = [1.56, 1.553, 1.53, 1.49, 1.455, 1.43, 1.41, 1.393, 1.378, 1.363, 1.35, 1.338, 1.327, 1.317, 1.308, 1.3, 1.288, 1.276, 1.265, 1.253, 1.24, 1.226, 1.212, 1.195, 1.177, 1.165, 1.1581];
  const face = new Surf(rowsY.map((y) => cols.map((u) => headP.at(u, y))), cols);
  const mFace = mat(paintFace(false), { djup: 0.22, glans: 0.03, skärpa: 12 }), faceOpen = mFace.map, faceShut = paintFace(true);
  rigid('head', mesh(face.geo((p) => [(p.x + Math.sign(p.x) * Math.max(0, 0.06 - p.z) * smooth(0.02, 0.1, Math.abs(p.x)) + FACE.w) / (2 * FACE.w), (1.57 - p.y) / 0.42]), mFace));
  const skull = new Surf([0, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85].map((v) => Array.from({ length: 11 }, (_, i) => headP(-0.13 + i * 0.026, v))));
  rigid('head', mesh(skull.geo(), plain('#8a5636')));
  // Hår: en kalott med hårfäste framtill, lockar i nacken. Sista raden fram ligger an mot pannan.
  const hairP = loft([[1.576, 0, -0.012, 0.158, 0.13, 0.225], [1.5, 0, -0.012, 0.166, 0.147, 0.237], [1.425, 0, -0.012, 0.168, 0.148, 0.238], [1.34, 0, -0.012, 0.166, 0.148, 0.212], [1.262, 0, -0.012, 0.154, 0.14, 0.232], [1.226, 0, -0.012, 0.13, 0.12, 0.218], [1.204, 0, -0.012, 0.1, 0.1, 0.17]], { n: 2.3, roundTop: 0.09 });
  const half = [[0, 1.497], [14, 1.503], [24, 1.53], [38, 1.54], [54, 1.522], [66, 1.475], [77, 1.442], [83, 1.394], [98, 1.39], [112, 1.335], [125, 1.262], [139, 1.216], [160, 1.206], [180, 1.205]], around = (h) => [...h.slice(1).reverse().map(([a, ...r]) => [-a, ...r]), ...h];
  const hc = around(half), hairS = new Surf([0, 0.1, 0.24, 0.42, 0.6, 0.76, 0.9, 1].map((t, j) => hc.map(([a, y1]) => { const y = 1.5755 - (1.5755 - y1) * (j === 0 ? 0 : t ** 1.25), u = 0.5 + a / 360, p = hairP.at(u, y); if (Math.abs(a) < 76 && j > 5) p.lerp(headP.at(u, Math.min(y, 1.555)).multiply(V(1.03, 1, 1.03)), j === 7 ? 0.9 : 0.35); if (Math.abs(a) > 76 && Math.abs(a) < 120) p.x *= 1 - 0.12 * smooth(1.46, 1.39, y); if (j === 7 && Math.abs(a) > 90) p.multiply(V(0.97, 1, 0.97)); return p; })));
  rigid('head', mesh(hairS.geo((p, i) => [0.5 + hc[i][0] / 360, (1.576 - p.y) / 0.406]), mat(paintHair(), { color: '#c8a89c', side: THREE.DoubleSide })));
  const mSkin = mat(new Paint(128, 128, '#a8693f', 3).mottle(6, 50, 0.08, '#5a2c18').tex());
  rigid('chest', mesh(tube([[1.3, 0, -0.055, 0.09, 0.05, 0.085], [1.22, 0, -0.05, 0.09, 0.075, 0.095], [1.155, 0, -0.035, 0.096, 0.095, 0.1], [1.09, 0, 0, 0.1, 0.1, 0.1]], { N: 10 }).geo(), mSkin));
  const earO = [[-0.005, 0.014], [-0.006, -0.02], [-0.005, -0.05], [0.0055, -0.061], [0.05, -0.061], [0.0913, -0.0397], [0.1, 0.005], [0.1045, 0.046], [0.1074, 0.0657], [0.075, 0.059], [0.043, 0.0497], [0.0037, 0.021], [-0.005, 0.014]], earT = mat(paintEar());
  for (const s of [-1, 1]) {
    const at = (a, b, n) => V(s * (0.147 + 0.27 * a + 0.963 * n), 1.368 + b, -0.036 - 0.963 * a + 0.27 * n), ring = (k, n) => earO.map(([a, b]) => { const A = lerp(0.045, a, k), B = b * k; return [A, B, n * smooth(-0.008, 0.016, A)]; });
    const R = [ring(0.02, 0.004), ring(0.62, 0.006), ring(0.87, 0.018), ring(1, 0.013), ring(0.97, -0.002), ring(0.55, -0.04)], S = new Surf(R.map((r) => r.map((q) => at(...q))));
    rigid('head', mesh(S.geo((p, i, j) => [0.08 + R[j][i][0] / 0.125, 0.5 - R[j][i][1] / 0.145]), earT));
  }

  /* ---------- diadem: karvat band med spets och ås fram ---------- */
  const dc = around([[0, 1.575, 1.423, 0.026], [9, 1.545, 1.429, 0.011], [22, 1.519, 1.436, 0.005], [38, 1.502, 1.438, 0.005], [56, 1.495, 1.437, 0.013], [80, 1.494, 1.434, 0.024]]);
  const dia = new Surf([[0, -0.004], [0, 0.011], [0.35, 0.011], [0.7, 0.012], [1, 0.013], [1, -0.004]].map(([t, o]) => dc.map(([a, y1, y0, e]) => { const b = Math.abs(a) > 60 ? Math.sign(a) * lerp(82, 68, t) : a, q = headP.at(0.5 + b / 360, 1.452), r = Math.hypot(q.x, q.z), mid = Math.abs(a) < 15 ? 1.3 - 2.2 * t * (1 - t) - 0.55 * t : 1, k = 1 + (o + e * (o > 0 ? mid : 0.4)) / r; return V(q.x * k, lerp(y1, y0, t), q.z * k); })), null, [0, 0.05, 0.36, 0.67, 0.96, 1]);
  rigid('head', mesh(dia.geo(), mat(paintDiadem(), { side: THREE.DoubleSide })), 'diadem');

  /* ---------- bål: väst, bälten och byxlinning är målade ---------- */
  const torso = tube([[1.122, 0, 0, 0.13, 0.085, 0.1], [1.09, 0, 0, 0.21, 0.13, 0.13], [0.98, 0, 0, 0.226, 0.165, 0.14], [0.89, 0, 0, 0.233, 0.186, 0.145], [0.78, 0, 0, 0.243, 0.2, 0.15], [0.7, 0, 0, 0.236, 0.192, 0.148], [0.64, 0, 0, 0.217, 0.163, 0.14], [0.597, 0, 0, 0.19, 0.125, 0.125], [0.555, 0, 0, 0.03, 0.05, 0.05]], { N: 12, n: 2.5 });
  const bål = soft(torso.geo(), mat(paintTorso(torso, { väst: true, bälte: true, byxor: true })), wTorso);
  yta(bål, null, (på) => paintTorso(torso, { väst: på.väst, bälte: på.bälte, byxor: på.byxor }));

  const book = new THREE.Group(), bt = paintBook(), bg = new THREE.BoxGeometry(0.142, 0.118, 0.034), cream = plain('#9c8c6c'), red = plain('#5a1216');
  { const u = bg.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1 - u.getY(i)); }
  book.add(mesh(bg, [cream, red, red, cream, mat(bt), mat(bt)]));
  for (const x of [-0.04, 0.036]) { const m = mesh(new THREE.BoxGeometry(0.016, 0.026, 0.042), plain('#7f9f92')); m.position.set(x, 0.052, 0); book.add(m); }
  book.position.set(-0.236, 0.655, 0.085); book.rotation.set(0, -1.2, 0); rigid('hips', book, 'bälte');
  const pouchT = paintPouch();
  for (const [x, y, z, r] of [[0.14, 0.672, 0.19, 0.16], [0.25, 0.694, 0.075, 1.1]]) { const g = mesh(tube([[0.05, 0, 0, 0.001, 0.001, 0.001], [0.048, 0, 0, 0.036, 0.026, 0.028], [0.02, 0, 0, 0.043, 0.036, 0.03], [-0.035, 0, 0, 0.04, 0.031, 0.028], [-0.05, 0, 0, 0.032, 0.022, 0.022], [-0.051, 0, 0, 0.001, 0.001, 0.001]], { N: 8, n: 5, flat: true }).geo(), mat(pouchT)); g.position.set(x, y, z); g.rotation.set(0, r, 0); rigid('hips', g, 'bälte'); }

  /* ---------- ben och fötter ---------- */
  const legRow = (s) => [[0.61, 0.112, 0, 0.104, 0.12, 0.117], [0.53, 0.126, 0, 0.096, 0.11, 0.108], [0.46, 0.129, 0, 0.09, 0.102, 0.093], [0.425, 0.131, 0, 0.094, 0.104, 0.095], [0.385, 0.131, 0, 0.087, 0.095, 0.095], [0.33, 0.131, 0, 0.08, 0.086, 0.092], [0.275, 0.131, 0, 0.073, 0.078, 0.082], [0.215, 0.131, 0, 0.068, 0.07, 0.074]].map(([y, cx, ...r]) => [y, cx * s, ...r]);
  const legL = tube(legRow(1), { N: 10, n: 2.7 }), legTex = paintLeg(legL), legBar = lat(() => linne(1024, 1024, legL)), footTex = paintFoot(), furTex = paintFur(), wrapTex = paintWrap();
  for (const [S, s] of [['L', 1], ['R', -1]]) {
    const flip = (p, i, j) => { const T = s > 0 ? legL : L; return [s > 0 ? T.us[i] : 1 - T.us[i], T.vs[j]]; }, L = tube(legRow(s), { N: 10, n: 2.7 });
    yta(soft(L.geo(flip), mat(legTex), wLeg(S)), 'byxor', legBar);
    const W = tube([[0.283, 0.131 * s, 0, 0.079, 0.084, 0.087], [0.255, 0.131 * s, 0, 0.082, 0.087, 0.09], [0.228, 0.131 * s, 0, 0.078, 0.082, 0.085]], { N: 10, n: 2.7, warp: (p, j) => { if (!j) p.y += 0.022 * smooth(0.03, -0.05, p.z) + 0.008 * smooth(0.02, -0.06, (p.x - 0.131 * s) * s); return p; } });
    soft(W.geo((p, i, j) => [s > 0 ? W.us[i] : 1 - W.us[i], W.vs[j]]), mat(wrapTex, { glans: 0, side: THREE.DoubleSide }), wLeg(S), 'fotlindor');
    // Foten är ett enda block, tårna är målade.
    const turn = 0.25, ct = Math.cos(turn), st = Math.sin(turn);
    const ring = (z, xi, xo, h, k, sk = 0) => [[xi * 0.97, 0], [xi, h * lerp(0.34, 0.4, k)], [xi * 0.87, h * lerp(0.74, 0.93, k)], [xi * 0.36, h], [xo * 0.36, h * lerp(0.98, 0.97, k)], [xo * 0.87, h * lerp(0.7, 0.86, k)], [xo, h * lerp(0.3, 0.38, k)], [xo * 0.98, 0]].map(([x, y]) => { const q = z - sk * clamp((x - xi) / (xo - xi)) ** 1.7; return V(s * (0.131 + x * ct + q * st), y, -x * st + q * ct); });
    const foot = new Surf([ring(-0.118, -0.0005, 0.0005, 0.2, 0), ring(-0.106, -0.05, 0.05, 0.235, 0), ring(-0.06, -0.074, 0.074, 0.245, 0), ring(0.045, -0.08, 0.08, 0.25, 0), ring(0.1, -0.088, 0.088, 0.205, 0.1), ring(0.18, -0.1, 0.108, 0.152, 0.35), ring(0.26, -0.112, 0.126, 0.116, 0.7, 0.012), ring(0.325, -0.119, 0.137, 0.098, 1, 0.034), ring(0.375, -0.118, 0.136, 0.082, 1, 0.058), ring(0.395, -0.112, 0.128, 0.05, 1, 0.066), ring(0.4, -0.108, 0.124, 0.002, 1, 0.066)], [0, 0.1, 0.22, 0.4, 0.6, 0.78, 0.9, 1]);
    const FV = foot.vs; const g = new THREE.Group(); g.add(mesh(foot.geo(), mat(footTex)));
    const card = foot.card(0.14, 0.86, FV[3] + 0.002, FV[6] + 0.02, 9, 8, (a, b) => V(0, 0.004 + 0.012 * Math.sin(Math.PI * a) ** 0.5 * (0.4 + 0.6 * Math.sin(Math.PI * Math.min(1, b + 0.15))), 0.004));
    const fm = mesh(card.geo(), mat(furTex, { color: '#c9a596', alphaTest: 0.5, side: THREE.DoubleSide })); g.add(fm); rigid('an' + S, g); fm.castShadow = false;
  }

  /* ---------- armar ---------- */
  const armR = (s) => [[1.085, 0.235, 0, 0.02, 0.03, 0.03], [1.06, 0.245, 0, 0.055, 0.062, 0.062], [0.985, 0.262, 0, 0.057, 0.066, 0.066], [0.885, 0.278, 0, 0.059, 0.069, 0.068], [0.835, 0.288, 0, 0.064, 0.073, 0.072], [0.785, 0.302, 0, 0.066, 0.074, 0.073], [0.735, 0.318, 0, 0.055, 0.065, 0.065]].map(([y, c, ...r]) => [y, c * s, ...r]);
  const brR = (s) => [[0.803, 0.3, 0, 0.058, 0.066, 0.066], [0.8, 0.301, 0, 0.076, 0.087, 0.084], [0.735, 0.322, 0.002, 0.08, 0.091, 0.087], [0.657, 0.35, 0.005, 0.068, 0.08, 0.076], [0.654, 0.35, 0.005, 0.05, 0.06, 0.056]].map(([y, c, ...r]) => [y, c * s, ...r]);
  const glR = (s) => [[0.672, 0.347, 0.005, 0.054, 0.064, 0.062], [0.622, 0.346, 0.009, 0.071, 0.082, 0.077], [0.558, 0.34, 0.015, 0.08, 0.095, 0.082], [0.502, 0.335, 0.017, 0.074, 0.09, 0.076], [0.474, 0.332, 0.016, 0.052, 0.066, 0.056], [0.473, 0.332, 0.016, 0.001, 0.001, 0.001]].map(([y, c, ...r]) => [y, c * s, ...r]);
  const aT = paintSleeve(tube(armR(1))), bT = paintBracer(), gT = paintGlove(tube(glR(1), { n: 3.2, flat: true }));
  const armBar = lat(() => paintArm(tube(armR(1)))), handBar = lat(() => paintGlove(tube(glR(1), { n: 3.2, flat: true }), true));
  // Underarmen syns bara utan armskydd
  const undR = (s) => [[0.775, 0.305, 0, 0.056, 0.064, 0.063], [0.72, 0.325, 0.002, 0.057, 0.066, 0.064], [0.66, 0.346, 0.005, 0.05, 0.059, 0.057], [0.635, 0.346, 0.008, 0.046, 0.054, 0.05]].map(([y, c, ...r]) => [y, c * s, ...r]);
  for (const [S, s] of [['L', 1], ['R', -1]]) {
    const mk = (r, o = {}) => { const T = tube(r, o); return T.geo((p, i, j) => [s > 0 ? T.us[i] : 1 - T.us[i], T.vs[j]]); };
    yta(soft(mk(armR(s)), mat(aT), wArm(S)), 'väst', armBar); soft(mk(undR(s)), mSkin, () => [['el' + S, 1]]);
    soft(mk(brR(s), { n: 3, flat: true }), mat(bT), () => [['el' + S, 1]], 'armskydd' + S); yta(soft(mk(glR(s), { n: 3.2, flat: true }), mat(gT), () => [['wr' + S, 1]]), 'handskar', handBar);
  }

  /* ---------- axelskydd: läderplåtar över axlarna ---------- */
  const px = [0.116, 0.165, 0.228, 0.29, 0.326, 0.34], pt = [1.178, 1.17, 1.15, 1.124, 1.1, 1.06], pb = [1.078, 1.074, 1.066, 1.056, 1.05, 1.034], pz = [0.146, 0.142, 0.13, 0.116, 0.104, 0.09], padT = mat(paintPad(), { side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const rows = [[0.03, 0.88], [0, 1], [0.55, 0.9], [0.92, 0.52], [1, 0], [0.95, -0.5], [0.6, -0.88], [0, -1], [0.03, -0.9]], S = new Surf(rows.map(([t, z]) => px.map((x, i) => V(s * x, lerp(pb[i], pt[i], t), pz[i] * z))), null, [0, 0.03, 0.22, 0.38, 0.5, 0.62, 0.78, 0.97, 1]);
    soft(S.geo(), padT, wMantle, 'axelskydd');
  }

  /* ---------- mantel: halsduk fram och trasig mantel bak ---------- */
  const scarf = tube([[1.143, 0, 0, 0.099, 0.1, 0.1], [1.14, 0, 0, 0.135, 0.124, 0.12], [1.108, 0, 0, 0.19, 0.16, 0.15], [1.078, 0, 0, 0.2, 0.174, 0.15]], { N: 12, n: 2.2, warp: (p, j) => { if (j > 1 && p.z > 0) p.y -= (j - 1) * 0.024 * (1 - clamp(Math.abs(p.x) / 0.14)) ** 0.9; return p; } });
  soft(scarf.geo(), mat(paintScarf(), { glans: 0, side: THREE.DoubleSide }), () => [['chest', 1]], 'mantel');
  const NU = 14, NV = 7, capeP = (t, go, u, v) => {
    const x = (u - 0.5) * 2, a = smooth(0.1, 1, v), sway = Math.sin(t * 1.3 + v * 2.2) * 0.014 * a + go * a * (0.1 + 0.03 * Math.sin(t * 7 + v * 3));
    return V(-x * CAPE.w + Math.sin(t * 0.8 + v * 2) * 0.01 * a, lerp(CAPE.y1, CAPE.y0, v) + go * 0.04 * a, -0.15 - 0.13 * v ** 1.2 - sway * 1.2 + Math.sin(x * 9 + Math.sin(t * 0.9 + v * 2) * 0.4) * 0.012 * a + 0.1 * x * x * (0.4 + 0.6 * v));
  };
  const capeR = (t, go) => Array.from({ length: NV + 1 }, (_, j) => Array.from({ length: NU + 1 }, (_, i) => capeP(t, go, i / NU, j / NV))), cT = paintCape();
  const capeGeo = new Surf(capeR(0, 0), null, Array.from({ length: NV + 1 }, (_, j) => j / NV)).geo();
  rigid('chest', mesh(capeGeo, mat(cT, { glans: 0, side: THREE.DoubleSide, alphaTest: 0.5, color: '#b4b4dc', emissive: '#30303c', emissiveMap: cT })), 'mantel');
  const swayCape = (t, go) => { const p = capeGeo.attributes.position; let k = 0; for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const q = capeP(t, go, i / NU, j / NV); p.setXYZ(k++, q.x, q.y, q.z); } p.needsUpdate = true; capeGeo.computeVertexNormals(); };

  /* ---------- ryggsäck ---------- */
  const pack = new THREE.Group(), pk = tube([[0.315, 0, -0.02, 0.001, 0.001, 0.001], [0.3, 0, -0.01, 0.17, 0.08, 0.09], [0.262, 0, 0, 0.255, 0.125, 0.11], [0.18, 0, 0, 0.268, 0.15, 0.12], [-0.05, 0, 0, 0.27, 0.162, 0.12], [-0.2, 0, 0, 0.265, 0.155, 0.118], [-0.275, 0, 0, 0.235, 0.118, 0.1], [-0.3, 0, 0, 0.15, 0.06, 0.06], [-0.302, 0, 0, 0.001, 0.001, 0.001]], { N: 12, n: 4.5 });
  pack.add(mesh(pk.geo(), mat(paintPack(pk))));
  const pc = tube([[0.072, 0, 0, 0.12, 0.012, 0.01], [0.068, 0, 0, 0.134, 0.036, 0.01], [0.02, 0, 0, 0.138, 0.05, 0.01], [-0.05, 0, 0, 0.134, 0.044, 0.01], [-0.068, 0, 0, 0.122, 0.014, 0.01]], { N: 10, n: 5 }), pocket = mesh(pc.geo(), mat(paintPocket(pc)));
  pocket.position.set(0, -0.145, 0.155); pack.add(pocket); pack.position.set(0, 0.918, -0.335); pack.rotation.y = Math.PI; rigid('chest', pack, 'ryggsäck');

  /* ---------- sköld: 14-hörning, allt målat på framsidan ---------- */
  const shield = new THREE.Group(), R = 0.35, disc = (rs, tex) => { const g = new Surf(rs.map(([r, z]) => Array.from({ length: 15 }, (_, i) => { const a = -(i / 14) * Math.PI * 2; return V(Math.cos(a) * r, Math.sin(a) * r, z); }))).geo((p) => [0.5 + p.x / (2 * R), 0.5 - p.y / (2 * R)]); return mesh(g, mat(tex, { djup: 0.35, color: '#d8c8c4', side: THREE.DoubleSide })); };
  shield.add(disc([[0.001, 0.062], [0.13, 0.055], [0.16, 0.038], [0.3, 0.02], [0.315, 0.034], [0.345, 0.024], [R, 0]], paintShield()), disc([[0.001, -0.004], [0.3, -0.004], [0.33, -0.02], [R, 0]], paintShieldBack()));
  for (const y of [-0.1, 0.12]) { const m = mesh(new THREE.TorusGeometry(0.08, 0.014, 4, 8, Math.PI), plain('#5a3a1e')); m.scale.set(0.74, 1.45, 1.8); m.rotation.x = -Math.PI / 2; m.position.set(0, y, -0.005); shield.add(m); }
  shield.position.set(0.478, 0.715, 0.05); shield.lookAt(0.478 + 0.92, 0.715 + 0.3, 0.05 + 0.3); rigid('elL', shield, 'sköld');

  /* ---------- spikklubba ---------- */
  const mace = new THREE.Group(), cyl = (r0, r1, l, z, m, n = 7) => { const c = mesh(new THREE.CylinderGeometry(r1, r0, l, n), m); c.rotation.x = Math.PI / 2; c.position.z = z; mace.add(c); };
  const wood = new Paint(128, 256, '#756777', 99); for (let i = 0; i < 9; i++) { const x = i * 15; wood.fold([[x, 0], [x + 8, 120], [x - 3, 256]], 5, 0.5, '#d8c8dc'); }
  cyl(0.02, 0.022, 0.4, 0.0, mat(wood.tex())); cyl(0.03, 0.03, 0.12, 0.19, mat(leather(128, 128, '#3a332c', 98).tex())); cyl(0.012, 0.021, 0.05, -0.215, plain('#2c2724'));
  const bgeo = new THREE.SphereGeometry(0.114, 12, 9); { const u = bgeo.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1 - u.getY(i)); }
  const ball = mesh(bgeo, mat(paintBall(), { glans: 0.25, skärpa: 30 })); ball.position.z = 0.34; ball.rotation.z = 0.2; mace.add(ball);
  const spikeT = (() => { const p = new Paint(128, 128, '#3f403d', 41); p.shade(0, 128, '#000000', 0, 0.5); for (let i = 0; i < 4; i++) p.taper([[i * 32, 0], [i * 32, 128]], 9, '#a9a89c', 0.5, { ends: [1, 1] }); return p.tex(); })();
  const dirs = [[0, 0, 1]]; for (let i = 0; i < 6; i++) dirs.push([Math.cos(i * 1.0472), Math.sin(i * 1.0472), 0.42]); for (let i = 0; i < 6; i++) dirs.push([Math.cos(i * 1.0472 + 0.52), Math.sin(i * 1.0472 + 0.52), -0.4]);
  for (const d of dirs) { const v = V(...d).normalize(), c = mesh(new THREE.ConeGeometry(0.023, 0.092, 4), mat(spikeT, { flatShading: true })); c.position.copy(v).multiplyScalar(0.148).add(V(0, 0, 0.34)); c.quaternion.setFromUnitVectors(V(0, 1, 0), v); mace.add(c); }
  const tip = new THREE.Object3D(); tip.position.z = 0.34; mace.add(tip);
  mace.position.set(-0.325, 0.548, 0.02); mace.rotation.set(0.03, -0.28, 0); rigid('wrR', mace, 'klubba');

  const wear = (på) => {
    for (const [name, os] of Object.entries(gear)) for (const o of os) o.visible = !!på[name];
    for (const b of byten) { b.orig ??= b.m.map; const t = (b.klädd ? på[b.klädd] : på.väst && på.bälte && på.byxor) ? b.orig : b.bar(på); if (b.m.map !== t) { b.m.map = t; b.m.normalMap = relief(t); } }
  };
  return { group, bones, wear, swayCape, tip, blink: (shut) => { mFace.map = shut ? faceShut : faceOpen; } };
}

/* ================= texturer ================= */
// Målas en gång, första gången den behövs
const lat = (f) => { let t; return () => (t ??= f()); };
// Bar arm med skjortans korta ärm
function paintArm(T) {
  const W = 768, p = new Paint(W, 768, '#a8693f', 3).mottle(14, 230, 0.14, '#5a2c18', '#e8b48a').grain(900, 30, 2, 1.4, 0.06, ['#5a2c18', '#f0c8a0']), f = map(p, T), y = f(0.27, 0.935)[1];
  p.each((g) => { g.globalAlpha = 1; g.fillStyle = '#b3a284'; g.fillRect(0, 0, W, y); }); for (const x of [90, 260, 430, 600]) p.fold([[x, y - 250], [x + 40, y - 120], [x + 10, y - 20]], 20, 0.35, '#fff4d8');
  return p.taper([[0, y + 10], [W, y + 10]], 44, '#1c0e06', 0.6, { ends: [1, 1] }).taper([[0, y - 26], [W, y - 26]], 7, '#3a2a1a', 0.6, { ends: [1, 1], layers: 3 }).tex();
}
// Ofärgat linne: det han har under rustningen
function linne(w, h, T) {
  const p = cloth(w, h, '#a8977a', 61, 0.1), f = map(p, T);
  for (let i = 0; i < 15; i++) { const x = p.r() * w, y = p.r() * h; p.fold([[x, y], [x + 90, y + 20 * (p.r() - 0.3) + 10], [x + 190, y + 40 * (p.r() - 0.5)]], 20, 0.3, '#fff4d8'); }
  p.seam([f(0.045, 0.56), f(0.058, 0.4), f(0.062, 0.24)], 5, 0.5); return p.shade(0, h * 0.1, '#000000', 0.35, 0).tex();
}
const ORANGE = ['#5c1e07', '#75290a', '#8c350d', '#a24212', '#b85218', '#cc6624'];

function paintFace(shut) {
  const W = 3072, H = 2150, S = W / (2 * FACE.w), p = new Paint(W, H, '#b87650', 2, false), X = (x) => (x + FACE.w) * S, Y = (y) => (1.57 - y) * (H / 0.42), E = (x, y) => [X(x), Y(y)];
  const D = '#6a3216', M = '#96542e', L = '#ecb88c', B = (x, y, r, col, a, sx, sy) => p.blob(X(x), Y(y), r * S, col, a, sx, sy), T = (pts, w, col, a, o) => p.taper(pts.map((q) => E(...q)), w * S, col, a, { layers: 11, ...o });
  p.mottle(26, 260, 0.08, '#7a3c20', '#f0c8a0').grain(2200, 50, 3, 0.8, 0.035, ['#6a3018', '#f4d4b0']);
  // Stora former: ljus mitt, skuggade sidor och tinningar
  B(0, 1.45, 0.1, L, 0.4, 1.1, 0.6); B(0, 1.34, 0.15, L, 0.25, 0.9, 1);
  for (const s of [-1, 1]) {
    B(s * 0.285, 1.3, 0.09, '#3a1608', 0.75, 0.8, 2.4); B(s * 0.165, 1.31, 0.06, D, 0.4, 0.8, 2.2); B(s * 0.15, 1.43, 0.045, D, 0.4, 0.8, 1.4);
    B(s * 0.083, 1.318, 0.05, L, 0.55, 1.1, 0.8); B(s * 0.09, 1.298, 0.05, '#d07448', 0.25, 1.2, 0.7); B(s * 0.105, 1.262, 0.045, D, 0.25, 1.1, 0.8);
    // Ögonhåla: djup vid näsroten, skuggad ovanlock, ljus kant under
    B(s * 0.038, 1.39, 0.027, D, 0.75, 0.8, 1.15); B(s * 0.066, 1.392, 0.044, M, 0.75, 1.15, 0.62); T([[s * 0.03, 1.405], [s * 0.06, 1.413], [s * 0.104, 1.394]], 0.018, D, 0.4);
    T([[s * 0.04, 1.36], [s * 0.066, 1.3525], [s * 0.1, 1.364]], 0.014, D, 0.12);
    // Näsans sidor: mycket mjuka, tydligast runt vingen
    T([[s * 0.026, 1.405], [s * 0.02, 1.375], [s * 0.024, 1.345], [s * 0.031, 1.322]], 0.024, D, 0.22); T([[s * 0.0265, 1.337], [s * 0.0335, 1.322], [s * 0.032, 1.308], [s * 0.022, 1.2975]], 0.009, D, 0.5); T([[s * 0.038, 1.33], [s * 0.041, 1.315], [s * 0.036, 1.3]], 0.012, D, 0.2); B(s * 0.0245, 1.3175, 0.01, L, 0.35);
  }
  // Näsa: rund ljus kula, två små sneda näsborrar, mjuk skugga under
  B(0, 1.372, 0.015, L, 0.35, 0.9, 2.6); B(0, 1.326, 0.03, '#d68c60', 0.55, 1.1, 0.95); B(0, 1.329, 0.02, '#f6c89c', 0.75, 1.15, 0.9);
  T([[-0.031, 1.306], [-0.018, 1.2965], [0, 1.293], [0.018, 1.2965], [0.031, 1.306]], 0.011, '#562410', 0.6, { ends: [0.3, 0.3] }); B(0, 1.287, 0.02, D, 0.4, 1.3, 0.55);
  for (const s of [-1, 1]) { T([[s * 0.0235, 1.3065], [s * 0.016, 1.303], [s * 0.0085, 1.2995]], 0.0095, '#341005', 0.85, { ends: [0.4, 0.3] }); B(s * 0.0165, 1.3035, 0.006, '#200803', 0.8, 1.3, 0.7); }
  T([[0, 1.29], [0.0005, 1.277]], 0.012, D, 0.55, { ends: [0.9, 0.6] });
  // Mun: fyllig, mörkare överläpp, ljus underläpp, skugga under
  const lip = [[-0.0635, 1.2735], [-0.04, 1.2685], [-0.012, 1.2675], [0, 1.2655], [0.012, 1.2675], [0.04, 1.2685], [0.0635, 1.2735]];
  p.fill([E(-0.0635, 1.2738), E(-0.035, 1.2745), E(-0.011, 1.277), E(0, 1.2745), E(0.011, 1.277), E(0.035, 1.2745), E(0.0635, 1.2738), E(0.034, 1.2635), E(0, 1.2615), E(-0.034, 1.2635)], '#90492a', 0.65, true);
  p.fill([E(-0.05, 1.2685), E(0, 1.2665), E(0.05, 1.2685), E(0.03, 1.2495), E(0, 1.2445), E(-0.03, 1.2495)], '#aa623e', 0.6, true); B(0, 1.2545, 0.02, '#e09a70', 0.6, 1.6, 0.36);
  T(lip, 0.008, '#55210e', 0.6, { ends: [0.4, 0.4] }); T(lip, 0.0026, '#341005', 0.75, { ends: [0.6, 0.6], layers: 3 });
  T([[-0.034, 1.243], [0, 1.2385], [0.034, 1.243]], 0.012, D, 0.38); B(0, 1.23, 0.02, L, 0.3, 1.5, 0.45);
  for (const s of [-1, 1]) B(s * 0.0655, 1.2735, 0.008, '#562410', 0.45);
  // Små oregelbundna fräknar
  for (const [x, y] of [[0.062, 1.349], [0.072, 1.344], [0.08, 1.35], [0.084, 1.34], [0.092, 1.347], [0.1, 1.351], [0.097, 1.337], [0.105, 1.34], [0.078, 1.332], [0.088, 1.328], [0.07, 1.335], [0.11, 1.348], [0.056, 1.341]]) for (const s of [-1, 1]) B(s * (x + (p.r() - 0.5) * 0.008), y + (p.r() - 0.5) * 0.008, 0.0013 + p.r() * 0.0012, '#4a1e0c', 0.55 + p.r() * 0.35);
  for (const s of [-1, 1]) {
    const e = (x, y) => E(s * x, y), eye = [e(0.0375, 1.3675), e(0.0455, 1.3845), e(0.062, 1.396), e(0.082, 1.393), e(0.0966, 1.3805), e(0.082, 1.3655), e(0.066, 1.3625), e(0.05, 1.363)], lid = [[0.0365, 1.3665], [0.045, 1.3835], [0.061, 1.3955], [0.0815, 1.3925], [0.099, 1.3795]].map(([x, y]) => [s * x, y]);
    if (shut) { p.fill(eye, '#a8693f', 1, true); T([[s * 0.036, 1.371], [s * 0.066, 1.3625], [s * 0.099, 1.3785]], 0.0055, '#1c0a05', 0.95, { layers: 4 }); }
    else {
      p.each((g) => {
        const P = new Path2D(), m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = eye.length; P.moveTo(...eye[0]); for (let i = 1; i < 4; i++) P.quadraticCurveTo(...eye[i], ...m(eye[i], eye[i + 1])); P.lineTo(...eye[4]); for (let i = 5; i < n - 1; i++) P.quadraticCurveTo(...eye[i], ...m(eye[i], eye[i + 1])); P.quadraticCurveTo(...eye[n - 1], ...eye[0]);
        g.save(); g.clip(P); g.fillStyle = '#e2b094'; g.fillRect(...e(0.0665 + s * -0.05, 1.42), 0.1 * S, 0.08 * S);
        const [cx, cy] = e(0.0645, 1.38), R = 0.017 * S, rad = (x, y, r0, r1, st, w = R * 3) => { const q = g.createRadialGradient(x, y, r0, x, y, r1); st.forEach(([k, c]) => q.addColorStop(k, c)); g.fillStyle = q; g.fillRect(cx - w, cy - w, 2 * w, 2 * w); };
        for (const o of [-1, 1]) rad(cx + o * 0.034 * S, cy, 0, 0.018 * S, [[0, '#7a3c22cc'], [1, '#7a3c2200']]);
        rad(cx, cy, R * 0.9, R * 1.12, [[0, '#0c1e10'], [0.3, '#0c1e10cc'], [1, '#0c1e1000']]);
        g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip(); const q = g.createLinearGradient(0, cy - R, 0, cy + R); q.addColorStop(0, '#0c1206'); q.addColorStop(0.45, '#25381a'); q.addColorStop(1, '#668240'); g.fillStyle = q; g.fillRect(cx - R, cy - R, 2 * R, 2 * R);
        rad(cx, cy + R * 0.55, 0, R * 0.8, [[0, '#a4cc6077'], [1, '#a4cc6000']], R); rad(cx, cy, R * 0.72, R, [[0, '#06140a00'], [1, '#06140ae0']], R); rad(cx, cy - R * 0.2, R * 0.2, R * 0.66, [[0, '#040301'], [0.5, '#040301d8'], [1, '#04030100']], R); g.restore();
        const k = g.createLinearGradient(0, e(0, 1.398)[1], 0, e(0, 1.377)[1]); k.addColorStop(0, '#1c0804f0'); k.addColorStop(0.45, '#1c080466'); k.addColorStop(1, '#1c080400'); g.fillStyle = k; g.fillRect(cx - 300, cy - 200, 600, 300);
        rad(cx + R * 0.38, cy - R * 0.3, 0, R * 0.25, [[0, '#ffffff'], [0.6, '#fffffff0'], [1, '#ffffff00']], R); rad(cx - R * 0.45, cy + R * 0.38, 0, R * 0.16, [[0, '#f0ffd8d0'], [1, '#f0ffd800']], R); g.restore();
      });
      T(lid, 0.0085, '#2a0d05', 0.75, { ends: [0.3, 0.45] }); T(lid, 0.0036, '#2a0d05', 0.85, { ends: [0.4, 0.5], layers: 3 });
      T([[s * 0.0975, 1.379], [s * 0.084, 1.365], [s * 0.067, 1.3605], [s * 0.049, 1.364], [s * 0.037, 1.3705]], 0.004, '#6e3018', 0.45); B(s * 0.0395, 1.3705, 0.004, '#c8785a', 0.8);
      T([[s * 0.036, 1.387], [s * 0.05, 1.4025], [s * 0.07, 1.4065], [s * 0.101, 1.391]], 0.0055, '#5a2810', 0.4); T([[s * 0.046, 1.3935], [s * 0.067, 1.4015], [s * 0.09, 1.3965]], 0.0065, L, 0.15);
    }
    // Ögonbryn: kraftig form, tjock inåt, smal spets utåt
    const br = [e(0.0225, 1.3975), e(0.0265, 1.4145), e(0.046, 1.4265), e(0.071, 1.435), e(0.095, 1.4265), e(0.112, 1.4095), e(0.121, 1.3925), e(0.106, 1.4045), e(0.09, 1.4145), e(0.07, 1.4165), e(0.046, 1.4065)];
    p.fill(br.map(([x, y]) => [x, y + 18]), D, 0.3, true).fill(br, '#812b0c', 1, true);
    p.hair(150, (r) => { const t = r(), k = r(), up = [0.0235, 1.4095, 0.05, 1.427, 0.083, 1.428, 0.112, 1.405], q = t * 3, i = Math.min(2, q | 0), f = q - i, x = lerp(up[i * 2], up[i * 2 + 2], f), y = lerp(up[i * 2 + 1], up[i * 2 + 3], f) - 0.001 - k * 0.011 * (1 - 0.7 * t); return [...e(x, y), s > 0 ? -0.5 + t * 1.3 : Math.PI + 0.5 - t * 1.3]; }, 46, 8, ['#6a2208', '#8c320d', '#a84412', '#bc5419'], 0.5, 0.2);
  }
  // Skägg: följer käken upp till örat, taggig överkant med liten topp i mitten
  const top = [[0, 1.2225], [0.03, 1.2195], [0.0915, 1.2185], [0.115, 1.233], [0.155, 1.262], [0.187, 1.288], [0.2, 1.313], [0.197, 1.345], [0.195, 1.372], [0.207, 1.379], [0.222, 1.372], [0.23, 1.34], [0.234, 1.313], [0.236, 1.285], [0.228, 1.25], [0.212, 1.15]];
  const edge = (k) => { const o = []; for (let i = 0; i < top.length - 1; i++) for (let j = 0; j < 9; j++) { const f = j / 9, z = (p.r() - 0.4) * 0.0026; o.push(E(k * (lerp(top[i][0], top[i + 1][0], f) + (i > 3 ? z : 0)), lerp(top[i][1], top[i + 1][1], f) + (i > 3 ? 0 : z))); } return o; };
  const ed = [...edge(1).reverse(), ...edge(-1)]; p.taper(ed.map(([x, y]) => [x, y - 3]), 26, D, 0.16, { ends: [1, 1], layers: 11 }).fill([[X(0.212), H], ...ed, [X(-0.212), H]], '#8f3610');
  const at = (x) => { const a = Math.abs(x); if (a > 0.194) return 1.372; for (let i = 0; i < 5; i++) if (a <= top[i + 1][0]) return lerp(top[i][1], top[i + 1][1], (a - top[i][0]) / (top[i + 1][0] - top[i][0])); return 1.28; };
  p.hair(2400, (r) => { const x = (r() - 0.5) * 0.44, y = at(x) - 0.004 - r() * (at(x) - 1.15); return [X(x), Y(y), Math.PI / 2 - x * (Math.abs(x) < 0.13 ? 3 : 0) + Math.sign(x) * (Math.abs(x) > 0.19 ? 0.25 : 0) + (r() - 0.5) * 0.14]; }, 150, 7, ['#6e260a', '#802e0c', '#983c10', '#b04c18', '#c25e22'], 0.34, 0.12);
  for (const x of [-0.07, -0.042, -0.018, 0.02, 0.045, 0.075]) T([[x, at(x) - 0.006], [x * 0.96, at(x) - 0.03], [x * 0.85, 1.168]], 0.011, '#4a1606', 0.25); B(0, 1.203, 0.05, '#d87a34', 0.35, 1.3, 0.35);
  for (const s of [-1, 1]) B(s * 0.235, 1.2, 0.05, '#1c0702', 0.5, 0.9, 1.5);
  return p.shade(Y(1.19), Y(1.158), '#1c0702', 0, 0.7).tex();
}
function paintHair() {
  const W = 1536, H = 900, p = new Paint(W, H, '#7c2c0a', 8);
  for (let i = 0; i < 15; i++) { const x = i * 104 + p.r() * 30; p.taper([[x, 0], [x + 24, 300], [x - 12, 760]], 80, i % 2 ? '#3c1204' : '#e0762a', 0.35); }
  // Flödet: från pannan bakåt över örat, sedan rakt ned i mjuka vågor
  p.hair(4600, (r) => { const x = r() * W, y = r() * 800 - 60, a = (x / W - 0.5) * 360, h = 1.576 - y / 2217, k = smooth(150, 70, Math.abs(a)) * smooth(1.37, 1.47, h); return [x, y, Math.PI / 2 - Math.sign(a) * k * 1.25 + Math.sin(y / 110 + Math.sin(x / 200) * 1.5) * 0.16 * (1 - 0.3 * k) + (r() - 0.5) * 0.05]; }, 210, 7, ORANGE, 0.3, 0.1);
  p.shade(600, 760, '#4a1605', 0, 0.25);
  // Stora mjuka virvlar i nacken
  for (let i = 0; i < 15; i++) for (const k of [0, 1]) { const cx = i * 103 + k * 52 + p.r() * 16, cy = (k ? 765 : 655) + p.r() * 34, R = k ? 44 : 60, d = p.r() < 0.5 ? 1 : -1, a0 = p.r() * 6; p.blob(cx, cy, R * 0.55, '#3a1004', 0.6, 0.8, 1.2);
    for (let q = 0; q < 26; q++) { const r0 = R * (0.18 + 0.9 * p.r()), b = a0 + p.r() * 6.3, n = 1.2 + p.r() * 1.6; p.taper(Array.from({ length: 6 }, (_, j) => { const t = j / 5, r = r0 * (1 - 0.25 * t); return [cx + Math.cos(b + d * n * t) * r * 0.85, cy + Math.sin(b + d * n * t) * r * 1.25]; }), 8, ORANGE[(q * 5 + i) % 6], 0.42, { ends: [0.3, 0], layers: 3 }); } }
  return p.shade(0, 120, '#3c1204', 0.25, 0).shade(840, H, '#200802', 0, 0.6).tex();
}
function paintEar() {
  const p = new Paint(640, 740, '#b0744e', 4, false), K = (x, y) => [(0.08 + (x / 3.18 - 47) / 110) * 640, (0.5 - (72 - y / 3.18) / 127.6) * 740], G = (pts, w, c, a, o) => p.taper(pts.map((q) => K(...q)), w, c, a, { layers: 9, ...o }), DK = '#3a1407';
  p.mottle(8, 120, 0.15, '#6a3216').blob(...K(230, 385), 130, '#dea074', 0.5, 1.3, 0.5).blob(...K(150, 290), 90, '#dea074', 0.4, 0.5, 1.5);
  p.fill([K(192, 200), K(205, 155), K(290, 122), K(392, 92), K(394, 170), K(372, 265), K(315, 335), K(220, 362), K(188, 325), K(170, 255)], '#834524', 0.9, true);
  G([[398, 92], [398, 170], [376, 270], [316, 340], [225, 366]], 20, DK, 0.55); G([[200, 215], [200, 165], [285, 126], [392, 94]], 24, DK, 0.7);
  G([[378, 112], [362, 200], [338, 275], [270, 345]], 42, '#cc8a5e', 0.75); G([[330, 135], [328, 200], [312, 270], [262, 335]], 24, DK, 0.6); G([[296, 135], [306, 205], [294, 275]], 34, '#c48256', 0.7);
  G([[205, 175], [212, 208], [250, 222], [276, 200]], 40, DK, 0.65); G([[300, 222], [250, 240], [205, 236], [182, 228]], 24, '#cc8a5e', 0.75);
  p.fill([K(176, 245), K(215, 250), K(262, 246), K(284, 262), K(276, 305), K(248, 340), K(206, 352), K(196, 325), K(204, 300), K(182, 275)], '#1e0803', 0.8, true).blob(...K(222, 290), 120, '#1e0803', 0.95, 0.9, 1.1).blob(...K(212, 190), 70, '#3a1407', 0.7, 0.6, 1);
  G([[290, 240], [294, 290], [268, 340]], 16, '#d89a6c', 0.6); return G([[155, 180], [270, 100], [440, 55]], 26, '#dea074', 0.45).taper([K(443, 50), K(438, 110), K(402, 338), K(290, 398)], 22, '#6a3216', 0.5, { ends: [1, 1] }).tex();
}
function paintDiadem() {
  const W = 1536, H = 420, p = leather(W, H, '#7a5230', 61, false), c = W / 2;
  // Karvade ränder som följer bandet och stiger mot spetsen
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const y = 100 + k * 74; p.fold([[c + s * 12, y - 34 + k * 5], [c + s * 120, y + 14 - k * 5], [c + s * 330, y + 24 - k * 8], [c + s * 800, y + 2]], 30, 0.34, '#e8b880'); }
  p.taper([[c, 0], [c, 210], [c, H]], 44, '#e8b880', 0.5, { ends: [0.9, 0.2] }); for (const s of [-1, 1]) p.taper([[c + s * 20, 0], [c + s * 18, 210], [c + s * 14, H]], 26, '#1c0c04', 0.5, { ends: [0.8, 0.4] });
  for (const x of [0, W]) p.blob(x, H / 2, 150, '#1c0c04', 0.6, 0.7, 2);
  return p.shade(0, 24, '#f4d2a0', 0.6, 0.45).taper([[0, 30], [W, 30]], 12, '#1a0b04', 0.6, { ends: [1, 1] }).shade(330, H, '#140802', 0, 0.6).taper([[0, H - 16], [W, H - 16]], 9, '#0e0502', 0.9, { ends: [1, 1] }).tex();
}
function paintPad() {
  const W = 768, H = 1400, p = leather(W, H, '#70501f', 62, false), L = '#f0d890';
  for (const y of [170, 1230]) p.blob(300, y, 260, '#c8a050', 0.35, 1.3, 0.6); p.blob(330, 700, 300, '#d8b468', 0.3, 1.2, 1);
  p.seam([[36, 0], [36, H]], 7, 0.85, L).seam([[W - 150, 0], [W - 150, H]], 7, 0.8, L);
  for (const y of [245, H - 245]) p.fold([[40, y], [380, y - 14], [W - 150, y]], 18, 0.6, L);
  // Rem tvärs över axeln
  p.patch([[330, -40], [420, -40], [420, H + 40], [330, H + 40]], '#5c4319', { r: 4, lw: 7 }); for (const [x, y] of [[60, 200], [W - 190, 215], [374, 78], [W - 60, 98], [70, 88]]) for (const k of [y, H - y]) p.rivet(x, k, 17, '#c4c4c0');
  for (const [y, h] of [[0, 46], [H - 46, 46]]) p.each((g) => { g.globalAlpha = 1; g.fillStyle = '#3c2810'; g.fillRect(0, y, W, h); }); for (const y of [50, H - 50]) p.taper([[0, y], [W, y]], 20, '#0c0602', 0.85, { ends: [1, 1] });
  p.taper([[0, 66], [W, 66]], 9, L, 0.55, { ends: [1, 1] }).taper([[0, H - 66], [W, H - 66]], 9, L, 0.55, { ends: [1, 1] }); return p.taper([[W - 8, 0], [W - 8, H]], 50, '#0c0602', 0.6, { ends: [1, 1] }).tex();
}
const BLUE = '#3a409c';
function paintScarf() {
  const W = 1536, H = 420, p = cloth(W, H, BLUE, 63), c = W / 2, L = '#a8a8f4';
  for (const o of [0, c]) for (const [x0, y0, xm, ym, x1, y1, w, d] of [[-330, 10, -40, 100, 290, 30, 34, 0.7], [-380, 90, 20, 185, 250, 120, 40, 0.65], [-200, 190, 40, 250, 370, 110, 30, 0.55], [-340, 200, -60, 305, 210, 260, 38, 0.6], [60, 330, 210, 290, 380, 210, 26, 0.5], [-120, 40, 60, 62, 200, 20, 18, 0.45]]) p.fold([[c + x0 + o, y0], [c + xm + o, ym], [c + x1 + o, y1]], w, d, L);
  return p.shade(0, 70, '#08061c', 0.6, 0).shade(350, H, '#08061c', 0, 0.55).tex();
}
const map = (p, T) => { const f = (x, y) => { const [u, v] = T.uv(x, y); return [u * p.w, v * p.h]; }; f.b = (x, y) => { const [u, v] = T.uv(x, y, true); return [u * p.w, v * p.h]; }; return f; };

function paintTorso(T, { väst, bälte, byxor }) {
  const p = väst ? leather(2048, 1152, '#94501c', 15) : cloth(2048, 1152, '#b3a284', 62, 0.1), f = map(p, T), row = (y) => f(0, y)[1], W = 2048;
  // Utan väst: linneskjorta med sprund och snörning
  if (!väst) {
    for (const x of [0, W]) p.blob(x, row(0.9), 420, '#1c140c', 0.4, 1, 1.4);
    for (const s of [-1, 1]) for (const [x0, y0, x1, y1, w] of [[0.16, 1.05, 0.05, 0.96, 30], [0.19, 0.99, 0.08, 0.89, 34], [0.2, 0.9, 0.1, 0.83, 30], [0.06, 0.9, 0.09, 0.8, 24], [0.13, 0.86, 0.15, 0.78, 24]]) p.fold([f(s * x0, y0), f(s * (x0 + x1) / 2, (y0 + y1) / 2 - 0.012), f(s * x1, y1)], w, 0.34, '#fff4d8', s);
    p.taper([f(0, 1.12), f(0.003, 1.03), f(0, 0.965)], 42, '#3a2416', 0.9, { ends: [1, 0.1], layers: 4 }).seam([f(-0.016, 1.11), f(-0.013, 1.03), f(0, 0.96)], 5, 0.6).seam([f(0.018, 1.11), f(0.015, 1.03), f(0, 0.96)], 5, 0.6);
    for (const y of [1.06, 1.025, 0.99]) p.taper([f(-0.026, y), f(0.026, y - 0.018)], 11, '#6a4626', 0.95, { ends: [0.8, 0.8], layers: 2 }).taper([f(0.026, y), f(-0.026, y - 0.018)], 11, '#7a5430', 0.95, { ends: [0.8, 0.8], layers: 2 });
  } else {
  // Väst: stora mjuka läderpaneler med mörka sömmar
  for (const u of [700, 1348]) p.blob(u, row(0.9), 200, '#1c0e04', 0.6, 0.8, 2).blob(u === 700 ? 860 : 1190, row(0.87), 150, '#d89a4a', 0.3, 0.9, 1.4);
  for (const x of [0, W]) p.blob(x, row(0.9), 420, '#120802', 0.5, 1, 1.4);
  p.seam([f(-0.008, 1.15), f(-0.008, 0.8)], 7, 0.95);
  const clasp = (y, x0, x1) => p.patch([f(x0, y + 0.014), f(x1, y + 0.014), f(x1, y - 0.014), f(x0, y - 0.014)], '#4a2c10', { r: 14, lw: 4 }).rivet(...f(x0 + 0.016, y), 13).rivet(...f(x1 - 0.016, y), 13);
  clasp(0.995, -0.068, 0.067); clasp(0.893, -0.07, 0.067);
  // Bröstplåtens former, nitar vid halsen och skjorta ovanför
  for (const s of [-1, 1]) { const q = [f(s * 0.19, 0.99), f(s * 0.15, 0.958), f(s * 0.085, 0.95), f(s * 0.02, 0.976)]; p.taper(q, 84, '#200c02', 0.4, { layers: 11 }).taper(q.map(([x, y]) => [x, y + 44]), 50, '#f0a850', 0.2).blob(...f(s * 0.1, 1.0), 170, '#f0a850', 0.35, 1.1, 0.7).taper([f(s * 0.186, 1.06), f(s * 0.178, 1.0), f(s * 0.195, 0.9)], 40, '#1c0a02', 0.45); p.taper([f(s * 0.11, 0.93), f(s * 0.125, 0.87), f(s * 0.11, 0.81)], 90, '#200c02', 0.16); }
  p.each((g) => { g.globalAlpha = 1; g.fillStyle = '#6e5040'; g.fillRect(0, 0, W, row(1.072)); }); p.taper([[0, row(1.07)], [W, row(1.07)]], 26, '#0c0502', 0.85, { ends: [1, 1] }).taper([[0, row(1.062)], [W, row(1.062)]], 9, '#f0b060', 0.5, { ends: [1, 1] });
  for (const x of [0.035, 0.085, 0.13, 0.168]) for (const s of [-1, 1]) p.rivet(...f(s * x, 1.047), 13, '#c09a78');
  }
  // Linning och byxor längst ned
  const py = row(0.655); p.each((g) => { g.fillStyle = byxor ? '#7f7350' : '#a8977a'; g.fillRect(0, py, W, 1152 - py); });
  for (let i = 0; i < 12; i++) { const x = 480 + p.r() * 1100, y = py + 30 + p.r() * 120; p.fold([[x, y], [x + 70, y + 16], [x + 170, y + 4]], 14, 0.35); }
  if (väst) { // Mockaflik med taggig kant, sedan västens V-formade fram
  const flik = [f(-0.2, 0.69), f(-0.13, 0.655), f(-0.1, 0.61), f(-0.072, 0.592), f(-0.045, 0.6), f(-0.008, 0.574), f(0.03, 0.6), f(0.06, 0.59), f(0.13, 0.65), f(0.2, 0.69)];
  p.patch(flik, '#9a866a', { r: 6, lw: 4, tone: 0.15 }).taper(flik.slice(1, 9).map(([x, y]) => [x, y - 9]), 14, '#e6d3b0', 0.5, { ends: [0.6, 0.6] }).taper([f(-0.096, 0.647), f(-0.086, 0.636)], 26, '#1c0e06', 0.9, { ends: [0.9, 0.9], layers: 3 });
  const vest = [f(-0.236, 0.72), f(-0.19, 0.69), f(-0.1, 0.645), f(-0.008, 0.619), f(0.09, 0.645), f(0.19, 0.69), f(0.236, 0.72), f(0.2, 0.76), f(-0.2, 0.76)];
  p.patch(vest, '#70481c', { r: 8, lw: 6 }).taper(vest.slice(1, 6).map(([x, y]) => [x, y - 15]), 9, '#d8a050', 0.5, { ends: [0.8, 0.8] }).seam([f(-0.008, 0.71), f(-0.008, 0.622)], 7, 0.95);
  p.patch([f(-0.062, 0.667), f(0.05, 0.66), f(0.05, 0.643), f(-0.062, 0.649)], '#54330f', { r: 6, lw: 4 }).patch([f(-0.066, 0.676), f(-0.04, 0.676), f(-0.04, 0.642), f(-0.066, 0.642)], '#4a2c10', { r: 8, lw: 4 }).rivet(...f(-0.053, 0.668), 11).rivet(...f(-0.053, 0.65), 11);
  }
  if (!väst && !bälte) p.taper([[0, row(0.668)], [W, row(0.668)]], 44, '#1c120a', 0.6, { ends: [1, 1] }).taper([[0, row(0.682)], [W, row(0.682)]], 8, '#fff4d8', 0.35, { ends: [1, 1] }); // skjortans fåll
  if (bälte) { // Tre grå bälten
  const belt = (y1, y0, col) => { const a = row(y1), b = row(y0); p.each((g) => { const q = g.createLinearGradient(0, a, 0, b); q.addColorStop(0, '#b0a596'); q.addColorStop(0.2, col); q.addColorStop(0.75, col); q.addColorStop(1, '#2c241e'); g.fillStyle = '#080402'; g.globalAlpha = 0.5; g.fillRect(0, a - 5, W, b - a + 20); g.globalAlpha = 1; g.fillStyle = q; g.fillRect(0, a, W, b - a); g.fillStyle = '#100a06'; g.fillRect(0, a - 3, W, 5); g.fillRect(0, b - 3, W, 6); }); for (let i = 0; i < 14; i++) p.blob(p.r() * W, (a + b) / 2, 90, i % 2 ? '#1c140e' : '#cfc2ae', 0.28, 1.4, 0.35); };
  const hole = (x, y, r = 9) => p.blob(...f(x, y), r * 1.9, '#000000', 0.7).fill(Array.from({ length: 10 }, (_, i) => { const [a, b] = f(x, y); return [a + Math.cos(i * 0.628) * r, b + Math.sin(i * 0.628) * r]; }), '#0c0704').taper([[f(x, y)[0] - r, f(x, y)[1] + r * 1.1], [f(x, y)[0] + r, f(x, y)[1] + r * 1.1]], 6, '#d8ccb8', 0.5);
  const keeper = (x, y1, y0) => p.patch([f(x - 0.009, y1 + 0.002), f(x + 0.009, y1 + 0.002), f(x + 0.009, y0 - 0.002), f(x - 0.009, y0 - 0.002)], '#8a7d6e', { r: 3, lw: 3 });
  belt(0.748, 0.694, '#6e6257'); belt(0.782, 0.744, '#75695d'); belt(0.806, 0.778, '#85796b');
  for (const x of [-0.19, -0.13, -0.035, 0.18, 0.212]) hole(x, 0.72, 11); for (const x of [-0.2, -0.155, -0.02, 0.04, 0.1, 0.16]) hole(x, 0.762, 8); for (const x of [0.06, 0.11]) hole(x, 0.792, 5);
  keeper(0.03, 0.748, 0.694); keeper(-0.04, 0.806, 0.778); keeper(0.13, 0.806, 0.778);
  p.seam([f(0.14, 0.805), f(0.172, 0.803), f(0.186, 0.792), f(0.172, 0.781), f(0.14, 0.779)], 4, 0.8);
  const bk = (x, y, w, h, t) => { const a = f(x - w / 2, y), b = f(x + w / 2, y); p.buckle((a[0] + b[0]) / 2, a[1], b[0] - a[0], (h / 0.595) * p.h, t); };
  bk(-0.1, 0.763, 0.075, 0.035, 10); bk(0.091, 0.721, 0.085, 0.047, 12);
  // Snodd med knut ovanför bältena
  const cord = (pts) => p.taper(pts, 22, '#140a05', 0.8, { ends: [1, 1], layers: 3 }).taper(pts, 11, '#8a7350', 0.95, { ends: [1, 1], layers: 2 }); cord(Array.from({ length: 15 }, (_, i) => [i * 150 - 20, row(0.809)]));
  for (const [a, b] of [[[0.03, 0.806], [0.006, 0.788]], [[0.03, 0.806], [0.054, 0.786]], [[0.03, 0.806], [0.008, 0.803]], [[0.03, 0.806], [0.056, 0.803]]]) p.taper([f(...a), f(...b)], 20, '#1a0a05', 0.95, { ends: [0.9, 0.4], layers: 3 }).taper([f(...a), f(...b)], 9, '#6a3420', 0.95, { ends: [0.9, 0.4], layers: 2 });
  }
  return p.shade(row(0.6), 1152, '#000000', 0, 0.45).tex();
}
function paintBook() {
  const p = new Paint(512, 426, '#701a20', 8, false).mottle(26, 120, 0.4, '#1c0204', '#d0604a').grain(900, 20, 3, 0.5, 0.14, ['#2a0406', '#e08068']); p.shade(0, 90, '#2a0406', 0.5, 0).shade(300, 426, '#1c0204', 0, 0.55);
  for (const [a, b] of [[[6, 6], [506, 6]], [[6, 6], [6, 420]], [[506, 6], [506, 420]], [[6, 420], [506, 420]]]) p.taper([a, b], 26, '#1c0204', 0.8, { ends: [1, 1] }).line([a, b], 5, '#c8503c', 0.5);
  return p.patch([[50, 388], [150, 302], [330, 296], [226, 380]], '#8f7d58', { r: 5, lw: 5 }).tex();
}
function paintPouch() {
  const p = leather(512, 256, '#7c5f48', 30); for (let i = 0; i < 12; i++) { const x = p.r() * 512; p.fold([[x, 110], [x + 8, 180], [x, 250]], 10, 0.4); }
  p.patch([[60, 20], [452, 20], [452, 100], [330, 130], [256, 112], [182, 130], [60, 100]], '#8e7058', { r: 16, lw: 5 }).taper([[62, 96], [182, 128], [256, 110], [330, 128], [450, 96]], 15, '#c8893a', 0.95, { ends: [1, 1], layers: 3 }).buckle(256, 142, 34, 40, 6, ['#4a2a0c', '#b07a34', '#f0c87a']); return p.shade(190, 256, '#000000', 0, 0.5).tex();
}
function paintLeg(T) {
  const p = cloth(1024, 1024, '#836640', 7, 0.3), f = map(p, T); p.each((g) => { g.globalAlpha = 0.25; g.fillStyle = '#967a58'; g.fillRect(0, 0, 1024, 1024); });
  // Veck: från skrevet utåt på låret, tvärs vid knät, hoprynkat över vristen
  for (const [a, b, c, w, d] of [[[0.01, 0.585], [0.06, 0.575], [0.13, 0.583], 20, 0.55], [[0.012, 0.565], [0.05, 0.545], [0.1, 0.54], 26, 0.6], [[0.016, 0.54], [0.05, 0.515], [0.1, 0.505], 24, 0.5], [[0.022, 0.515], [0.05, 0.488], [0.11, 0.474], 26, 0.55], [[0.05, 0.47], [0.11, 0.462], [0.2, 0.468], 22, 0.55], [[0.05, 0.375], [0.11, 0.366], [0.2, 0.372], 24, 0.6], [[0.06, 0.345], [0.09, 0.32], [0.1, 0.28], 20, 0.45]]) p.fold([f(...a), f(...b), f(...c)], w, d, '#f4e8c0');
  for (let i = 0; i < 16; i++) { const x = (900 + p.r() * 480) % 1024, y = 40 + i * 58; p.fold([[x, y], [x + 90, y + 26 * (p.r() - 0.5) + 14], [x + 200, y + 40 * (p.r() - 0.5)]], 22, 0.42, '#f4e8c0'); }
  p.seam([f(0.045, 0.43), f(0.058, 0.37), f(0.062, 0.25)], 6, 0.75).blob(...f(0.02, 0.58), 170, '#0c0603', 0.55, 1, 1.2);
  const q = (x0, x1, y1, y0, col, o = {}) => p.patch([f(x0, y1), f(x1, y1 + 0.003), f(x1, y0 + 0.002), f(x0, y0)], col, { r: 16, lw: 6, ...o }), cr = (a, b) => p.taper([f(...a), f(...b)], 8, '#0c0502', 0.8);
  q(0.1, 0.216, 0.581, 0.476, '#5c3a17'); cr([0.1, 0.56], [0.118, 0.553]); cr([0.1, 0.5], [0.121, 0.506]); cr([0.15, 0.478], [0.162, 0.492]);
  p.patch([f(0.04, 0.44), f(0.11, 0.452), f(0.11, 0.408), f(0.04, 0.402)], '#6a4a26', { r: 4, lw: 5 }); { const y1 = f(0.2, 0.446)[1], y0 = f(0.2, 0.405)[1]; p.patch([[740, y1], [1100, y1], [1180, y1 + 8], [1180, y0], [740, y0]], '#6a4a26', { r: 4, lw: 5 }); }
  q(0.094, 0.216, 0.455, 0.383, '#6e451b', { r: 22 }); q(0.113, 0.187, 0.445, 0.391, '#3f250d', { r: 8, lw: 7 }); cr([0.112, 0.44], [0.128, 0.432]);
  q(0.088, 0.208, 0.356, 0.27, '#54330f', { r: 20 }); cr([0.09, 0.335], [0.106, 0.329]); cr([0.15, 0.355], [0.158, 0.338]);
  return p.shade(0, 90, '#000000', 0.4, 0).tex();
}
function paintWrap() {
  const p = cloth(1024, 160, '#8ba0dc', 44).shade(0, 40, '#ffffff', 0.25, 0).shade(110, 160, '#101a48', 0, 0.5);
  for (let i = 0; i < 7; i++) { const x = i * 150; p.fold([[x, 30 + (i % 3) * 30], [x + 80, 60 + (i % 2) * 30], [x + 170, 40 + (i % 3) * 30]], 16, 0.35, '#f0f4ff'); }
  p.blob(512, 80, 90, '#f4f8ff', 0.5, 0.7, 1); for (const [a, b] of [[38, 84], [84, 38], [70, 122], [118, 84]]) p.taper([[400, a], [512, (a + b) / 2 + 12], [628, b]], 9, '#161a30', 0.95, { ends: [0.8, 0.8], layers: 2 });
  for (const x of [400, 628]) for (const y of [40, 86, 120]) p.blob(x, y, 11, '#101428', 0.9); return p.tex();
}
function paintFoot() {
  const W = 1024, H = 1400, p = new Paint(W, H, '#8f6444', 27, false).mottle(30, 220, 0.24, '#3a1c0e', '#e2c6a2').grain(1800, 70, 3, 1.5, 0.06, ['#3a1c0e', '#f0dcc0']);
  for (const x of [0, W]) p.blob(x, 700, 360, '#2a1208', 0.7, 0.6, 2.4); p.blob(230, 330, 110, '#e2c6a2', 0.35).blob(800, 330, 110, '#e2c6a2', 0.35);
  // Tår: mörka fåror, ljus ovansida, nagel, skugga mot marken
  const sep = [0.12, 0.4, 0.49, 0.585, 0.68, 0.885].map((u) => u * W), y0 = 985, yN = 1165, yE = 1262;
  for (let i = 0; i < 5; i++) { const a = sep[i], b = sep[i + 1], c = (a + b) / 2, w = b - a; p.blob(c, yN - 10, w * 0.62, '#e0c19a', 0.5, 1, 1.5).blob(c, yE + 60, w * 0.6, '#d0aa82', 0.35, 1, 1.3).taper([[c - w * 0.3, yN - 92], [c, yN - 104], [c + w * 0.3, yN - 92]], 18, '#4a2614', 0.45).taper([[c - w * 0.28, yN - 64], [c, yN - 74], [c + w * 0.28, yN - 64]], 16, '#4a2614', 0.38); }
  for (let i = 1; i < 5; i++) p.taper([[sep[i] + (i - 2.5) * -8, y0 + 75], [sep[i], 1150], [sep[i], 1260], [sep[i], H + 30]], 66, '#321609', 0.5, { ends: [0.02, 1], layers: 11 }).taper([[sep[i], 1165], [sep[i], 1260], [sep[i], H + 20]], 11, '#1a0803', 0.6, { ends: [0.05, 1], layers: 5 });
  for (let i = 0; i < 5; i++) { const a = sep[i], b = sep[i + 1], c = (a + b) / 2, rx = (b - a) * (i ? 0.27 : 0.25), ry = i ? 27 : 36, e = (k) => Array.from({ length: 18 }, (_, j) => [c + Math.cos(j * 0.349) * rx * k, yN + Math.sin(j * 0.349) * ry * k]); p.blob(c, yN, rx * 1.75, '#2c1208', 0.65, 1, ry / rx + 0.1).fill(e(1), '#c0a383').fill(e(0.72), '#d6bd9c', 0.6).taper([[c - rx, yN + 5], [c, yN + ry], [c + rx, yN + 5]], 8, '#f0dcc0', 0.5); }
  return p.shade(1300, H, '#140602', 0, 0.6).tex();
}
function paintFur() {
  const W = 768, H = 768, p = new Paint(W, H, null, 31, false), c = W / 2, half = (t) => (t < 0.3 ? 0.27 + 0.3 * t : 0.36 * Math.sqrt(Math.max(0, 1 - ((t - 0.3) / 0.7) ** 2))) * W; // bredd per höjd
  const E = []; for (let i = 0; i <= 24; i++) E.push([c + half(i / 24), 20 + (i / 24) * 650]); for (let i = 24; i >= 0; i--) E.push([c - half(i / 24), 20 + (i / 24) * 650]); p.fill(E, '#4a1e0b');
  const spot = (r) => { const t = r() ** 0.85, x = (r() * 2 - 1) * half(t); return [c + x, 20 + t * 650, Math.PI / 2 - (x / c) * 0.75 + (r() - 0.5) * 0.16]; };
  p.hair(320, spot, 110, 22, ['#3c1607', '#4e1f0a', '#60280d'], 0.95, 0.2).hair(2200, spot, 90, 5.5, ['#3c1607', '#5a250c', '#74330f', '#8c4216', '#a5531e'], 0.5, 0.2);
  for (let k = 0; k < 4; k++) for (let i = 0; i < 6; i++) { const t = 0.16 + k * 0.2, x = ((i + (k % 2) * 0.5) / 5.5 * 2 - 1) * half(t) * 0.9; p.taper([[c + x - 50, 20 + t * 650 - 8], [c + x, 20 + t * 650 + 26], [c + x + 50, 20 + t * 650 - 8]], 46, '#1c0803', 0.3, { layers: 9 }); }
  return p.hair(260, spot, 80, 5, ['#a5531e', '#bd6a2a'], 0.4, 0.2).tex();
}
function paintSleeve(T) {
  const p = cloth(1024, 768, '#70503f', 70, 0), f = map(p, T), y = (k) => f(0.28, k)[1];
  for (const [a, w, d] of [[0.868, 26, 0.65], [0.85, 20, 0.5], [0.832, 28, 0.6], [0.812, 18, 0.45], [0.795, 20, 0.4]]) p.fold([[-30, y(a) + 6], [180, y(a) - 14], [420, y(a) + 12], [640, y(a) - 4], [860, y(a) + 16], [1054, y(a) + 6]], w, d, '#e0c6a4').taper([[300, y(a) + 20], [480, y(a) + 34], [700, y(a) + 18]], 12, '#4a1c12', 0.5);
  p.patch([[-40, y(0.915)], [1064, y(0.915)], [1064, y(0.882)], [-40, y(0.882)]], '#8a5220', { r: 2, lw: 6 }); for (const x of [0.25, 0.272]) { const q = f(x, 0.898); p.rivet(...q, 17); } return p.tex();
}
function paintBracer() {
  const p = leather(1024, 512, '#a0581c', 74), w = (u) => u * 1024;
  p.blob(w(0.5), 180, 230, '#e0a850', 0.35, 1, 0.9).shade(330, 512, '#000000', 0, 0.45);
  // Spalt med snörning på insidan, plåten slutar i en mörk kant med nitar
  p.fill([[w(0.2), 0], [w(0.36), 0], [w(0.37), 512], [w(0.2), 512]], '#3a1e0c'); for (const y of [150, 340]) p.patch([[w(0.24), y - 26], [w(0.37), y - 30], [w(0.37), y + 22], [w(0.24), y + 26]], '#6e3c16', { r: 5, lw: 5 }).buckle(w(0.33), y - 2, 34, 50, 6, ['#4a3a2c', '#a89a88', '#f4ece0']);
  for (const [u, s] of [[0.375, 1], [0.2, -1]]) { p.seam([[w(u), -10], [w(u + 0.008), 256], [w(u), 522]], 9, 0.95); for (const y of [120, 410]) p.rivet(w(u) + s * 44, y, 20); }
  for (const [x, y, a] of [[0.56, 130, 1], [0.66, 250, -1], [0.47, 330, 1], [0.8, 180, 1], [0.95, 300, -1]]) p.taper([[w(x), y], [w(x) + 50, y - 14 * a], [w(x) + 110, y - 34 * a]], 8, '#1c0c03', 0.75).taper([[w(x), y + 7], [w(x) + 50, y - 7 * a + 5], [w(x) + 105, y - 27 * a]], 5, '#ffdf98', 0.3);
  for (const y of [26, 486]) p.taper([[-20, y], [1044, y]], 26, '#140802', 0.8, { ends: [1, 1] }); return p.taper([[-20, 44], [1044, 44]], 8, '#ffdf98', 0.35, { ends: [1, 1] }).tex();
}
function paintGlove(T, bar) {
  const p = bar ? new Paint(1024, 768, '#a8693f', 80).mottle(16, 200, 0.16, '#5a2c18', '#e8b48a') : leather(1024, 768, '#5c3a18', 80), f = map(p, T), y = (k) => f(0.34, k)[1];
  if (bar) for (let i = 1; i < 4; i++) p.taper([[590 + i * 75, y(0.57)], [596 + i * 75, y(0.52)], [590 + i * 75, 768]], 24, '#3a1a0c', 0.6, { ends: [0.1, 0.8] }); // knogarna syns även på utsidan
  else p.blob(600, y(0.6), 240, '#a87c38', 0.35); p.shade(0, 110, '#000000', bar ? 0.2 : 0.5, 0); if (!bar) for (const [a, b] of [[0.64, 30], [0.615, -20]]) p.fold([[300, y(a)], [520, y(a) + b], [760, y(a) - 6]], 24, 0.4, '#e0b46a');
  // Fingerlös: knuten hand nertill på insidan, mörka springor mellan fingrarna
  const x0 = 250, x1 = 545, yt = y(0.565), yb = y(0.474) + 30; p.patch([[x0 - 90, yt + 20], [x0 + 60, yt - 18], [x1 - 50, yt - 6], [x1, yt + 40], [x1 - 20, yb], [x0 - 90, yb]], bar ? '#a8693f' : '#9a7459', { r: 18, lw: bar ? 3 : 8, hi: '#f0d0aa' });
  for (let i = 0; i < 4; i++) { const x = x0 + 20 + i * 74; p.blob(x + 36, yt + 70, 60, '#dcb88e', 0.5, 0.7, 1.3); if (i) p.taper([[x - 6, yt + 4], [x + 5, yt + 90], [x - 4, yb]], 26, '#1c0a04', 0.9, { ends: [0.3, 0.8] }); }
  return p.taper([[820, y(0.62)], [860, y(0.56)], [840, y(0.49)]], 60, '#120802', 0.5).shade(y(0.5), 768, '#000000', 0, 0.55).tex();
}
function paintCape() {
  const W = 1024, H = 1240, raw = cloth(W, H, '#3c43a6', 23, 1.57, false), X = (x) => (0.5 + x / (2 * CAPE.w)) * W, Y = (y) => ((CAPE.y1 - y) / (CAPE.y1 - CAPE.y0)) * H, r = rng(9);
  raw.grain(5200, 18, 3, 1.57, 0.16, ['#1c1a58', '#8886dc']);
  for (const [a, b] of [[0, 0.02], [0.06, 0.1], [0.13, 0.17], [0.2, 0.28], [0.25, 0.33]]) for (const s of [-1, 1]) raw.taper([[X(s * a * 0.8), Y(1.05)], [X(s * a), Y(0.7)], [X(s * b), Y(0.25)]], 64, a * 100 % 2 > 0.5 ? '#14123e' : '#9c9aec', 0.22, { ends: [0.2, 0.7] });
  raw.shade(0, Y(0.62), '#0c0a2a', 0.5, 0);
  // Trasig fåll: tre stora uddar och två små per sida
  const h = [[0.15, 1.12], [0.24, 1.02], [0.272, 0.95], [0.29, 0.8], [0.262, 0.83], [0.27, 0.72], [0.316, 0.608], [0.238, 0.655], [0.3, 0.5], [0.356, 0.394], [0.25, 0.455], [0.166, 0.512], [0.11, 0.4], [0.07, 0.315], [0, 0.22]], side = (s) => { const o = []; h.forEach(([x, y], i) => { o.push([X(s * x), Y(y)]); const n = h[i + 1]; if (n && i > 1) for (let k = 1; k < 7; k++) o.push([X(s * lerp(x, n[0], k / 7)) + (r() - 0.5) * 9, Y(lerp(y, n[1], k / 7)) + (r() - 0.5) * 9]); }); return o; };
  const edge = [...side(1), ...side(-1).reverse()], p = new Paint(W, H, null, 1, false), g = p.g; g.beginPath(); edge.forEach((q) => g.lineTo(...q)); g.closePath(); g.save(); g.clip(); g.drawImage(raw.c, 0, 0);
  g.strokeStyle = '#0c0a2c'; for (const [w, a] of [[46, 0.14], [26, 0.22], [9, 0.7]]) { g.globalAlpha = a; g.lineWidth = w; g.beginPath(); edge.forEach((q) => g.lineTo(...q)); g.closePath(); g.stroke(); } g.restore(); return p.tex();
}
function paintPack(T) {
  const p = leather(2048, 1280, '#644a1e', 90), f = map(p, T), y = (k) => f(0, k)[1], HL = '#f0dc90'; // y här är lokalt: 0 = mitten av säcken
  p.shade(y(0.02), y(-0.3), '#000000', 0, 0.5); for (const s of [-1, 1]) { p.blob(...f(s * 0.24, 0), 220, '#0c0802', 0.6, 0.5, 2.4); for (const x of [0.02, 0.05, 0.14]) { const u = 0.5 + s * (0.2 + x); p.fold([[u * 2048, y(0.2)], [u * 2048 + s * 6, y(0)], [u * 2048, y(-0.24)]], 24, 0.5, HL); } }
  for (const [x, a, l] of [[-0.12, 0.075, 0.1], [0.1, 0.06, 0.1], [-0.02, 0.045, 0.14], [-0.2, 0.02, 0.06], [0.2, 0.03, -0.06]]) p.fold([f(x - l / 2, a), f(x, a - 0.012), f(x + l / 2, a + 0.002)], 24, 0.38, HL);
  // Bågsöm runt fickan
  p.seam([f(-0.215, -0.25), f(-0.2, -0.12), f(-0.15, -0.045), f(-0.06, -0.03), f(0.06, -0.03), f(0.15, -0.045), f(0.2, -0.12), f(0.215, -0.25)], 8, 0.8, HL).seam([f(-0.25, 0.1), f(-0.245, -0.05), f(-0.235, -0.2)], 7, 0.6, HL).seam([f(0.25, 0.1), f(0.245, -0.05), f(0.235, -0.2)], 7, 0.6, HL);
  // Lock: slät båge, ljust ovantill
  const lid = [-0.262, -0.23, -0.17, -0.09, 0, 0.09, 0.17, 0.23, 0.262].map((x) => f(x, 0.105 + 1.35 * x * x)); const l = lid[0][0], r = lid[8][0];
  p.fill([[l - 160, -10], [r + 160, -10], [r + 160, y(0.19)], ...[...lid].reverse(), [l - 160, y(0.19)]], '#80602c').blob(1024, y(0.2), 420, '#e8d898', 0.28, 1.2, 0.5).taper(lid.map(([a, b]) => [a, b - 34]), 60, '#1c1404', 0.4, { ends: [0.8, 0.8] });
  p.taper([[l - 160, y(0.19)], ...lid, [r + 160, y(0.19)]].map(([a, b]) => [a, b + 14]), 50, '#050301', 0.75, { ends: [0.8, 0.8] }).line([[l - 160, y(0.19)], ...lid, [r + 160, y(0.19)]], 8, '#0a0602', 0.95).taper(lid.map(([a, b]) => [a, b - 10]), 8, HL, 0.55, { ends: [1, 1] });
  for (const s of [-1, 1]) { const x = s * 0.146; // remmar med spännen
    p.patch([f(x - 0.017, 0.085), f(x + 0.017, 0.085), f(x + 0.015, -0.022), f(x, -0.036), f(x - 0.015, -0.022)], '#40240c', { r: 8, lw: 6 }).patch([f(x - 0.027, 0.222), f(x + 0.027, 0.222), f(x + 0.022, 0.12), f(x + 0.024, 0.085), f(x - 0.024, 0.085), f(x - 0.022, 0.12)], '#4a2c10', { r: 8, lw: 7 });
    p.patch([f(x - 0.016, 0.21), f(x + 0.016, 0.21), f(x + 0.014, 0.135), f(x - 0.014, 0.135)], '#35200a', { r: 6, lw: 4 }); const a = f(x - 0.036, 0.04), b = f(x + 0.036, 0.04); p.buckle((a[0] + b[0]) / 2, a[1], b[0] - a[0], (0.042 / 0.617) * 1280, 14, ['#3a2008', '#8f6226', '#e8bf70']); }
  return p.tex();
}
function paintPocket(T) {
  const p = leather(1024, 512, '#60481d', 93), f = map(p, T); p.shade(260, 512, '#000000', 0, 0.55);
  p.fill([[150, -10], [874, -10], f(0.13, 0.03), f(0.09, 0.018), f(0, 0.01), f(-0.09, 0.018), f(-0.13, 0.03)], '#785a28').taper([f(-0.134, 0.032), f(-0.07, 0.012), f(0, 0.006), f(0.07, 0.012), f(0.134, 0.032)], 44, '#050301', 0.75, { ends: [0.8, 0.8], shift: 12 }).line([f(-0.134, 0.032), f(-0.07, 0.014), f(0, 0.009), f(0.07, 0.014), f(0.134, 0.032)], 7, '#0a0602', 0.95);
  p.patch([f(-0.024, 0.066), f(0.024, 0.066), f(0.02, -0.02), f(0, -0.036), f(-0.02, -0.02)], '#4a2c10', { r: 8, lw: 6 }); const a = f(-0.034, 0), b = f(0.034, 0); return p.buckle(512, f(0, 0.0)[1], b[0] - a[0], 145, 15, ['#3a2008', '#a06e2a', '#f0c878']).tex();
}
function paintShield() {
  const W = 1024, c = W / 2, p = new Paint(W, W, '#26202e', 25, false), g = p.g, U = W / 0.7, poly = (r) => { g.beginPath(); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; g.lineTo(c + Math.cos(a) * r * U, c + Math.sin(a) * r * U); } g.closePath(); }, ell = (r, col, a = 1) => { g.globalAlpha = a; g.fillStyle = col; poly(r); g.fill(); };
  // Kant
  for (const [r, col, w] of [[0.334, '#3c344c', 30], [0.34, '#6a6084', 9], [0.319, '#0c0812', 12]]) { g.strokeStyle = col; g.lineWidth = w; poly(r); g.stroke(); }
  // Fyra fält: brunt och mörkrött om vartannat, med borstad glans
  ell(0.312, '#4a1210'); g.save(); poly(0.312); g.clip(); g.fillStyle = '#50381c'; for (const a of [Math.PI * 0.93, -Math.PI * 0.07]) { g.beginPath(); g.moveTo(c, c); g.arc(c, c, W, a, a + Math.PI * 0.5); g.fill(); }
  const shine = (a, s, col, al) => { const q = g.createConicGradient(a - s, c, c); q.addColorStop(0, col + '00'); q.addColorStop(s / 6.283, col); q.addColorStop((2 * s) / 6.283, col + '00'); g.globalAlpha = al; g.fillStyle = q; g.fillRect(0, 0, W, W); };
  shine(Math.PI * 1.22, 0.5, '#c08a4a', 0.75); shine(Math.PI * 0.2, 0.45, '#a06c34', 0.4); shine(Math.PI * 1.72, 0.45, '#9a3a28', 0.4); shine(Math.PI * 0.7, 0.4, '#8a3020', 0.35);
  for (let i = 0; i < 420; i++) { const r = 210 + p.r() * 250, a = p.r() * 6.283; g.globalAlpha = 0.1 * p.r() + 0.02; g.strokeStyle = i % 2 ? '#000000' : '#f0b878'; g.lineWidth = 2 + p.r() * 3; g.beginPath(); g.arc(c, c, r, a, a + 0.1 + p.r() * 0.3); g.stroke(); }
  const v = g.createRadialGradient(c, c, 0.15 * U, c, c, 0.314 * U); v.addColorStop(0, '#000000dd'); v.addColorStop(0.18, '#00000030'); v.addColorStop(0.75, '#00000000'); v.addColorStop(1, '#000000cc'); g.globalAlpha = 1; g.fillStyle = v; g.fillRect(0, 0, W, W); g.restore();
  // Buckla i stål med fyra bultar
  ell(0.165, '#0e0a10'); ell(0.16, '#5a5260'); ell(0.15, '#2c2630'); ell(0.138, '#68606a'); p.blob(c - 30, c - 50, 190, '#e8e0e6', 0.75, 0.75, 1.2).blob(c + 90, c + 70, 130, '#1c161e', 0.7).blob(c - 110, c + 90, 110, '#1c161e', 0.5).blob(c + 60, c - 90, 80, '#f4eef2', 0.45);
  p.taper([[c - 90, c - 60], [c - 40, c + 10], [c - 20, c + 90]], 12, '#ffffff', 0.5).taper([[c + 20, c - 130], [c + 70, c - 60]], 9, '#100c12', 0.6);
  for (let i = 0; i < 4; i++) { const a = 0.9 + i * 1.5708, x = c + Math.cos(a) * 0.108 * U, y = c + Math.sin(a) * 0.108 * U; p.rivet(x, y, 27, '#8a808a'); } return p.tex();
}
function paintShieldBack() {
  const W = 1024, p = leather(W, W, '#5e3216', 98, false), c = 512; for (let x = 120; x < W; x += 130) p.seam([[x, 0], [x + 3, 512], [x, W]], 8, 0.7, '#e0a060');
  const g = p.g; g.strokeStyle = '#2c2636'; g.lineWidth = 70; g.beginPath(); g.arc(c, c, 480, 0, 7); g.stroke(); g.strokeStyle = '#0a0608'; g.lineWidth = 14; g.beginPath(); g.arc(c, c, 444, 0, 7); g.stroke();
  for (const y of [0.12, -0.1]) for (const s of [-1, 1]) { const x = c + s * 110, k = c - y * (W / 0.7); p.patch([[x - 34, k - 58], [x + 34, k - 58], [x + 34, k + 58], [x - 34, k + 58]], '#8a7c70', { r: 14, lw: 6 }).rivet(x, k - 30, 13).rivet(x, k + 30, 13); } return p.tex();
}
function paintBall() {
  const p = new Paint(512, 256, '#383b3e', 5).mottle(20, 60, 0.3, '#000000', '#a8b0aa'); p.shade(0, 90, '#c8ccd4', 0.25, 0).shade(120, 256, '#000000', 0, 0.6);
  for (const x of [150, 400]) p.blob(x, 62, 60, '#ffffff', 0.75, 1, 0.7); return p.tex();
}
