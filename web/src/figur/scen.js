// Scenen: nattläger med eld, kamera, ljus och effekter. Laddas först när någon väljer 3D i Armory.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildGabbex } from './gabbex.js';
import { Rig } from './anim.js';
import { Paint, leather, rng, relief } from './paint.js';
import { lerp, smooth } from './surf.js';
import { makePost } from './post.js';

/** Bygger scenen i stage. panel = knapparna som ligger ovanpå nederkanten, figuren lyfts så att fötterna syns. */
export function skapaScen(stage, { panel, onLost } = {}) {
  const smal = innerWidth <= 700, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  stage.append(renderer.domElement); const noll = new AbortController(); renderer.domElement.addEventListener('webglcontextlost', () => onLost?.(), { signal: noll.signal });

  const scene = new THREE.Scene(); scene.background = new THREE.Color('#120d1c'); scene.fog = new THREE.Fog('#1b1226', 3.5, 12);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40), ctl = new OrbitControls(camera, renderer.domElement);
  ctl.enableDamping = true; ctl.enablePan = false; ctl.minDistance = 1.1; ctl.maxDistance = 6.5; ctl.maxPolarAngle = 1.62; ctl.minPolarAngle = 0.5;
  ctl.enableZoom = false; renderer.domElement.style.touchAction = 'pan-y'; // sidan ska gå att rulla med musen eller fingret över figuren

  const R = rng(4), std = (o) => new THREE.MeshLambertMaterial(o);
  const add = (g, m, x = 0, y = 0, z = 0, cast = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; scene.add(o); return o; };

  /* mark och klippor */
  const sand = new Paint(1024, 1024, '#9c6242', 3).mottle(26, 330, 0.34, '#4a1c14', '#e09a68').grain(1500, 60, 3, 0.1, 0.07, ['#3a140c', '#f0b488']);
  for (let i = 0; i < 9; i++) { const x = R() * 1024, y = R() * 1024; sand.taper([[x, y], [x + 200, y + 26], [x + 430, y + 4]], 90, i % 2 ? '#4a1c14' : '#e8a878', 0.16); }
  const ground = new THREE.CircleGeometry(12, 64); ground.rotateX(-Math.PI / 2);
  for (let i = 0; i < 70; i++) { const x = R() * 1024, y = R() * 1024, r = 4 + R() * 9; sand.blob(x + r * 0.5, y + r * 0.6, r * 1.7, '#2a0e08', 0.6, 1.2, 0.8).blob(x, y, r, '#e0a884', 0.9, 1.2, 0.8); } // småsten
  const sandT = sand.tex([12, 12]); add(ground, std({ map: sandT, normalMap: relief(sandT), normalScale: new THREE.Vector2(0.7, 0.7) }), 0, 0, 0, false);
  const rockP = new Paint(2048, 1024, '#54454c', 6).mottle(34, 300, 0.4, '#0c0812', '#8a7a9c').mottle(14, 260, 0.3, '#5a2c1c', '#8a4a30');
  // Klippblock: sneda ytor i olika ton med ljus överkant och mörk spricka under
  for (let i = 0; i < 46; i++) { const x = R() * 2048, y = R() * 1024, w = 130 + R() * 260, h = 60 + R() * 150, k = (R() - 0.3) * 110, q = [[x - w, y - h * 0.4 + k], [x - w * 0.2, y - h + k * 0.3], [x + w, y - h * 0.5 - k], [x + w * 0.8, y + h * 0.6 - k], [x - w * 0.5, y + h + k * 0.4]];
    rockP.fill(q, i % 2 ? '#1a1220' : '#9486a8', 0.16).taper([q[0], q[1], q[2]], 16, '#c8b8d8', 0.3, { layers: 5 }).taper([q[4], [x + w * 0.1, y + h * 0.95], q[3]], 30, '#08040c', 0.55).taper([q[2], q[3]], 20, '#08040c', 0.4); }
  for (let i = 0; i < 12; i++) { const x = R() * 2048, y = R() * 700, d = (R() - 0.5) * 160; rockP.taper([[x, y], [x + d * 0.3 + 20, y + 120], [x + d * 0.7 - 14, y + 230], [x + d, y + 380]], 20, '#060308', 0.75, { layers: 5 }); }
  rockP.grain(2600, 50, 3, 0.5, 0.1, ['#08040c', '#c0b0cc']);
  const rockMap = rockP.tex();
  const mRock = std({ map: rockMap, flatShading: false });
  const mSten = std({ map: new Paint(256, 256, '#62555f', 14).mottle(26, 70, 0.4, '#120c16', '#b0a4bc').tex(), flatShading: true });
  const cliff = new THREE.CylinderGeometry(7.5, 6.4, 6.5, 150, 26, true), cp = cliff.attributes.position;
  for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i), a = Math.atan2(z, x), k = 1 + 0.07 * Math.sin(a * 7 + y * 1.3) + 0.05 * Math.sin(a * 17 - y * 2.1) + 0.02 * Math.sin(a * 31 + y * 5) + 0.018 * Math.abs(Math.sin(a * 43 - y * 3)); cp.setXYZ(i, x * k, y + 0.5 * Math.sin(a * 5) * smooth(0, 3, y), z * k); }
  cliff.computeVertexNormals(); const cm = mRock.clone(); cm.side = THREE.BackSide; cm.fog = false; cm.color.set('#8c7c7c'); cm.emissive = new THREE.Color('#1c1428'); cm.flatShading = false; cm.map = rockMap.clone(); cm.map.wrapT = THREE.RepeatWrapping; cm.map.repeat.set(3, 1); add(cliff, cm, 0, 2.6, 0, false);
  const stone = (x, z, r, sy = 0.7) => { const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position, h = R() * 9; for (let i = 0; i < p.count; i++) { const a = p.getX(i) / r, b = p.getY(i) / r, c = p.getZ(i) / r, k = 1 + 0.16 * Math.sin(a * 4 + h) + 0.14 * Math.sin(b * 5 + c * 4 + h); p.setXYZ(i, a * r * k, b * r * k * sy, c * r * k); } g.computeVertexNormals(); const m = add(g, mSten, x, r * 0.25, z); m.rotation.y = R() * 6; return m; };
  [[-2.6, -2.4, 0.55], [-3.3, -1.1, 0.35], [2.9, -2.6, 0.7], [3.4, 0.6, 0.4], [-1.9, 3.1, 0.3], [-3.6, 2.2, 0.6], [0.2, -4, 0.8], [2.6, 3, 0.45]].forEach((a) => stone(...a));

  /* lägereld med spett */
  const FX = 1.22, FZ = -1.0;
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.28; stone(FX + Math.cos(a) * 0.5, FZ + Math.sin(a) * 0.5, 0.1 + R() * 0.035, 0.8).castShadow = false; }
  const bark = leather(256, 512, '#3a2416', 8).brush(200, 200, 5, Math.PI / 2, 0.4, ['#000000', '#c07a40'], 0.1).shade(0, 180, '#ff5a10', 0.5, 0).tex();
  for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28 + 0.2, g = new THREE.CylinderGeometry(0.035, 0.05, 0.66, 7); const m = add(g, std({ map: bark, emissive: '#ff4a08', emissiveIntensity: 0.16, emissiveMap: bark }), FX + Math.cos(a) * 0.2, 0.23, FZ + Math.sin(a) * 0.2, false); m.lookAt(FX, 0.62, FZ); m.rotateX(Math.PI / 2); }
  const coal = add(new THREE.CircleGeometry(0.4, 20), new THREE.MeshBasicMaterial({ color: '#b3300a' }), FX, 0.015, FZ, false); coal.rotation.x = -Math.PI / 2; coal.receiveShadow = false;
  const iron = std({ color: '#4a4450' });
  const spit = new THREE.Group(); spit.position.set(FX, 1.14, FZ); scene.add(spit);
  const addTo = (p, g, m, f) => { const o = new THREE.Mesh(g, m); o.castShadow = true; f?.(o); p.add(o); return o; };
  addTo(spit, new THREE.CylinderGeometry(0.018, 0.018, 1.5, 10), iron, (o) => { o.rotation.z = Math.PI / 2; });
  const meat = leather(512, 256, '#8a3a18', 12).brush(200, 90, 5, 0, 0.35, ['#200800', '#ffb060'], 0.3).tex(), cut = new Paint(256, 256, '#c4705c', 13, false); cut.mottle(20, 60, 0.3, '#6a1a10', '#ffd8c0'); for (let i = 0; i < 9; i++) { const a = i * 0.7; cut.line([[128, 128], [128 + 60 * Math.cos(a), 128 + 60 * Math.sin(a + 0.2)], [128 + 122 * Math.cos(a), 128 + 122 * Math.sin(a)]], 7, '#f4d8c4', 0.7); }
  cut.each((g) => { g.strokeStyle = '#e8c8a8'; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 116, 0, 7); g.stroke(); });
  addTo(spit, new THREE.CylinderGeometry(0.17, 0.2, 0.5, 20), [std({ map: meat }), std({ map: cut.tex() }), std({ map: cut.tex() })], (o) => { o.rotation.z = Math.PI / 2; });
  for (const s of [-1, 1]) for (const k of [-1, 1]) { const m = add(new THREE.CylinderGeometry(0.02, 0.028, 1.3, 7), std({ map: bark }), FX + s * 0.64, 0.6, FZ + k * 0.14); m.rotation.x = -k * 0.22; }

  const flameMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, s: { value: 0 } },
    vertexShader: 'varying vec2 v; void main(){ v=uv; vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.); vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); m.xyz+=vec3(1.,0.,0.)*position.x+up*position.y; gl_Position=projectionMatrix*m; }',
    fragmentShader: `varying vec2 v; uniform float t,s;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fb(vec2 p){return n(p)*.55+n(p*2.1)*.3+n(p*4.3)*.15;}
      void main(){ vec2 p=vec2((v.x-.5)*2.,v.y); float w=fb(vec2(p.x*2.2+s,p.y*2.-t*1.9)); p.x+=(w-.5)*.9*p.y; float f=fb(vec2(p.x*3.+s*3.,p.y*2.6-t*2.6));
        float b=(1.-pow(abs(p.x)/(.62*(1.-p.y*.72)),2.))*(1.-p.y)*1.5; float k=smoothstep(.28,.95,b*(.45+f)); k*=smoothstep(0.,.06,v.y);
        vec3 c=mix(vec3(.9,.13,.01),vec3(1.,.5,.06),smoothstep(.1,.6,k)); c=mix(c,vec3(1.,.9,.5),smoothstep(.62,1.,k)); gl_FragColor=vec4(pow(c*.8,vec3(2.2))*1.3,k); }`,
  });
  const flames = [[0, 0.9, 0.95, 0], [-0.12, 0.6, 0.62, 3.1], [0.13, 0.6, 0.7, 7.7]].map(([x, w, h, s]) => { const g = new THREE.PlaneGeometry(w, h); g.translate(x, h / 2, 0); const m = new THREE.Mesh(g, flameMat.clone()); m.material.uniforms.s.value = s; m.position.set(FX, 0.05, FZ); m.frustumCulled = false; scene.add(m); return m; });
  const dot = (() => { const p = new Paint(64, 64, null, 1, false); p.blob(32, 32, 32, '#ffffff', 1).blob(32, 32, 14, '#ffffff', 1); return p.tex(); })();
  const NE = 60, eg = new THREE.BufferGeometry(), ep = new Float32Array(NE * 3), es = Array.from({ length: NE }, () => [R(), R(), R(), 0.5 + R()]);
  eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
  const embers = new THREE.Points(eg, new THREE.PointsMaterial({ map: dot, color: '#ff8a30', size: 0.032, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); embers.frustumCulled = false; scene.add(embers);

  /* ljus */
  // Ett tydligt huvudljus snett uppifrån vänster, svagt kallt himmelsljus i skuggorna, kall kant bakifrån och elden från höger
  const sky = new THREE.HemisphereLight('#7f86b8', '#8a4a2c', 1.3); scene.add(sky);
  const KEY = new THREE.Vector3(-3.1, 2.9, 2.3), key = new THREE.DirectionalLight('#ffe0bc', 3.5); key.castShadow = true; key.shadow.radius = 2.6; key.shadow.intensity = 0.88; key.shadow.mapSize.setScalar(!smal ? 4096 : 2048);
  Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 0.5, far: 9 }); key.shadow.bias = -0.0012; key.shadow.normalBias = 0.012; scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#9fb2ff', 1.5); rim.position.set(-1.6, 2.4, -3.4); scene.add(rim);
  const glow = new THREE.PointLight('#ff7e38', 7, 8, 1.5); glow.position.set(FX - 0.05, 0.62, FZ + 0.1); glow.castShadow = !smal; glow.shadow.mapSize.set(512, 512); glow.shadow.bias = -0.002; glow.shadow.normalBias = 0.03; glow.shadow.radius = 2; scene.add(glow);
  const warm = new THREE.PointLight('#ff6c2c', 1.5, 4, 1.4); warm.position.set(1.45, 0.75, 0.1); scene.add(warm); // eldskenet som når framsidan
  const magic = new THREE.PointLight('#6dff8a', 0, 4, 1.6); scene.add(magic);


  /* karaktären */
  const gab = buildGabbex(), rig = new Rig(gab); scene.add(gab.group);

  const fot = new Paint(128, 128, null, 1, false).blob(64, 64, 64, '#1a0806', 1), under = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.95), new THREE.MeshBasicMaterial({ map: fot.tex(), transparent: true, opacity: 0.75, depthWrite: false })); // mjuk skugga under fötterna
  under.rotation.x = -Math.PI / 2; under.position.set(0, 0.006, 0.08); gab.group.add(under);

  /* druidens spell: runring, löv och ljus */
  const rune = new Paint(1024, 1024, null, 9, false), rg = rune.g; rg.strokeStyle = '#8dffa0'; rg.lineWidth = 9; for (const r of [480, 440, 250]) { rg.beginPath(); rg.arc(512, 512, r, 0, 7); rg.stroke(); }
  for (let i = 0; i < 3; i++) for (const o of [0, Math.PI]) { const a = i * 2.0944 + o + 0.52; rg.beginPath(); rg.moveTo(512 + 440 * Math.cos(a), 512 + 440 * Math.sin(a)); rg.lineTo(512 + 440 * Math.cos(a + 2.0944), 512 + 440 * Math.sin(a + 2.0944)); rg.stroke(); }
  for (let i = 0; i < 12; i++) { rg.save(); rg.translate(512, 512); rg.rotate(i * 0.5236); rg.translate(0, -345); rg.beginPath(); rg.moveTo(0, 34); rg.quadraticCurveTo(-34, 0, 0, -40); rg.quadraticCurveTo(34, 0, 0, 34); rg.moveTo(0, 50); rg.lineTo(0, -20); rg.stroke(); rg.restore(); }
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), new THREE.MeshBasicMaterial({ map: rune.tex(), color: '#4fd070', toneMapped: false, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012; scene.add(ring);
  const lf = new THREE.Shape(); lf.moveTo(0, -0.045); lf.quadraticCurveTo(0.032, -0.005, 0, 0.05); lf.quadraticCurveTo(-0.032, -0.005, 0, -0.045);
  const NL = 70, leaves = new THREE.InstancedMesh(new THREE.ShapeGeometry(lf, 5), new THREE.MeshLambertMaterial({ color: '#6fcf5a', emissive: '#2f9a3a', side: THREE.DoubleSide }), NL); leaves.frustumCulled = false; leaves.visible = false; scene.add(leaves);
  const ld = Array.from({ length: NL }, () => [R() * 6.28, R(), 0.35 + R() * 0.45, 2 + R() * 2.4, R() * 6]), dummy = new THREE.Object3D();
  const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: '#4ee070', toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })); scene.add(orb);

  /* vandring i cirkel och kamera */
  let sol = 0, walk = 0, phase = 0, heading = 0, spin = false, flying = null;
  const last = new THREE.Vector3(), C = new THREE.Vector3(-0.85, 0, 0.1);
  const views = { fram: [-0.42, 1.1, 4.35, 0.82], rygg: [-2.1, 1.2, -3.6, 0.84], ansikte: [-0.3, 1.36, 1.42, 1.34] };
  const fit = () => (camera.aspect < 0.72 ? 1 + (0.72 - camera.aspect) * 1.25 : 1);
  function view(n, now) {
    const [x, y, z, ty] = views[n], k = n === 'ansikte' ? Math.min(1.25, fit()) : fit(), h = gab.group.rotation.y, q = gab.group.position, c = Math.cos(h), s = Math.sin(h);
    const to = new THREE.Vector3(q.x + (x * c + z * s) * k, ty + (y - ty) * k, q.z + (-x * s + z * c) * k), tt = new THREE.Vector3(q.x, ty, q.z);
    if (now) { camera.position.copy(to); ctl.target.copy(tt); } else flying = { a: camera.position.clone(), b: to, ta: ctl.target.clone(), tb: tt, t: 0 };
  }
  ctl.addEventListener('start', () => { flying = null; });

  const post = makePost(renderer, { taps: !smal ? 22 : 12 });
  // Panelen täcker nederkanten: lyft figuren, och gör den mindre om panelen är hög
  const resize = () => { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); post.resize(); camera.aspect = w / h; const p = panel?.offsetHeight ?? 0; camera.zoom = Math.min(1, (h - p) / h / 0.8); camera.setViewOffset(w, h, 0, p * 0.5, w, h); camera.updateProjectionMatrix(); };
  const ro = new ResizeObserver(resize); ro.observe(stage); if (panel) ro.observe(panel); resize(); view('fram', true);

  /* loop */
  const wp = new THREE.Vector3(); let blinkAt = 2, time = 0;
  function step(dt) {
    time += dt; rig.update(calm && rig.mode === 'stå' && !rig.shot && rig.sw < 0.01 && time > 0.5 ? 0 : dt);
    walk += ((rig.mode === 'gå' ? 1 : 0) - walk) * (1 - Math.exp(-dt * 6));
    const g = gab.group; last.copy(g.position);
    if (walk > 0.02) { phase += dt * walk * 0.98; g.position.set(C.x + 0.85 * Math.cos(phase), 0, C.z - 0.1 + 0.85 * Math.sin(phase)); heading = -phase; }
    g.rotation.y = heading; const d = g.position.clone().sub(last); camera.position.add(d); ctl.target.add(d); if (flying) { flying.b.add(d); flying.tb.add(d); }
    key.target.position.copy(g.position).setY(0.75); if (rig.mode !== 'gå') sol += Math.atan2(Math.sin(heading - sol), Math.cos(heading - sol)) * (1 - Math.exp(-dt * 2.5)); // ljuset följer mjukt med när han stannat åt ett nytt håll
    key.position.copy(KEY).applyAxisAngle(THREE.Object3D.DEFAULT_UP, sol).add(g.position); ring.position.x = g.position.x; ring.position.z = g.position.z;
    gab.swayCape(calm ? 0 : time, walk + rig.w.dansa * 0.25);
    if (time > blinkAt) { gab.blink(true); if (time > blinkAt + 0.13) { gab.blink(false); blinkAt = time + 1.8 + Math.random() * 3.4; } }

    const ft = calm ? 1 : time; flames.forEach((f) => { f.material.uniforms.t.value = ft; });
    glow.intensity = 5.4 + 1.6 * Math.sin(ft * 11) * Math.sin(ft * 7.3) + 0.9 * Math.sin(ft * 23); spit.rotation.x = ft * 0.35;
    es.forEach(([a, b, c, v], i) => { const k = (ft * 0.28 * v + a) % 1; ep[i * 3] = FX + (b - 0.5) * 0.4 + Math.sin(k * 9 + a * 20) * 0.1 * k; ep[i * 3 + 1] = 0.25 + k * 1.9; ep[i * 3 + 2] = FZ + (c - 0.5) * 0.4 + Math.cos(k * 8 + b * 20) * 0.1 * k; }); eg.attributes.position.needsUpdate = true;

    const k = rig.cast, u = k < 0 ? 0 : smooth(0.08, 0.28, k) * (1 - smooth(0.82, 1, k));
    g.updateMatrixWorld(true); gab.tip.getWorldPosition(wp); magic.position.copy(wp); magic.intensity = 7 * u; orb.position.copy(wp); orb.scale.setScalar(0.35 + 0.35 * u + 0.05 * Math.sin(time * 20)); orb.material.opacity = 0.6 * u; ring.material.opacity = 0.62 * u; ring.rotation.z = time * 0.5;
    leaves.visible = u > 0.01; if (leaves.visible) { ld.forEach(([a, b, r, v, s], i) => { const h = (b + time * 0.3) % 1, t = a + time * v; dummy.position.set(g.position.x + Math.cos(t) * r * (1.1 - h * 0.4), h * 2.0, g.position.z + Math.sin(t) * r * (1.1 - h * 0.4)); dummy.rotation.set(t * 2 + s, t, s + time * 2); dummy.scale.setScalar(u * Math.sin(h * Math.PI) * 1.1); dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix); }); leaves.instanceMatrix.needsUpdate = true; }

    if (flying) { flying.t = Math.min(1, flying.t + dt / (calm ? 0.01 : 0.9)); const e = smooth(0, 1, flying.t), o = flying.a.clone().sub(flying.ta), q = flying.b.clone().sub(flying.tb), so = new THREE.Spherical().setFromVector3(o), sq = new THREE.Spherical().setFromVector3(q); let dth = sq.theta - so.theta; dth = Math.atan2(Math.sin(dth), Math.cos(dth)); so.set(lerp(so.radius, sq.radius, e), lerp(so.phi, sq.phi, e), so.theta + dth * e); ctl.target.lerpVectors(flying.ta, flying.tb, e); camera.position.setFromSpherical(so).add(ctl.target); if (flying.t >= 1) flying = null; }
    ctl.autoRotate = spin && !flying; ctl.autoRotateSpeed = 2.4; ctl.update(dt); post.render(scene, camera);
  }
  let prev = 0; const rita = (ms) => { const dt = Math.min(0.05, (ms - prev) / 1000 || 0.016); prev = ms; step(dt); };
  // Vila när figuren inte syns (bortrullad eller dold bakom porträttet)
  const io = new IntersectionObserver(([e]) => renderer.setAnimationLoop(e.isIntersecting ? rita : null)); io.observe(stage);

  return {
    /** Vad han har på sig: { diadem: true, väst: false … } */
    wear: gab.wear,
    /** stå, gå och dansa pågår tills nästa; slå och trolla spelas en gång */
    play(n) { const gick = rig.mode === 'gå'; rig.play(n); if (gick && rig.mode !== 'gå') view('fram'); },
    view: (n) => view(n),
    spin(on) { spin = on; },
    dispose() { noll.abort(); io.disconnect(); ro.disconnect(); renderer.setAnimationLoop(null); ctl.dispose(); renderer.dispose(); if (!renderer.getContext().isContextLost()) renderer.forceContextLoss(); renderer.domElement.remove(); },
  };
}
