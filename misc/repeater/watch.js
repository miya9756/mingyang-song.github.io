/* Repeater · scene, motion and player.
   World: the arbor (dial centre) is the origin, Y is up. Angles run clockwise from 12 o'clock.
   The camera pins the origin to the top-left corner, so instruments live on the arc A0..A1 only. */
const $ = i => document.getElementById(i), msg = t => { $('msg').textContent = t; };
let THREE, bloom;
try { THREE = await import('../museum/room/vendor/three.webgpu.min.js'); ({ bloom } = await import('./bloom.js')); }
catch { msg('The 3D library did not load. Check your connection and refresh.'); throw Error('three failed to load'); }
const { loadBank, bank, linkVocals, SR, DRUMS, composeDemo, composeBox, composeCanon, composeCanonBand, Band, parseMidi, analyse, roleOf } = window.Engine;
const { Fn, Loop, If, Break, uniform, uniformArray, attribute, varying, varyingProperty, vec2, vec3, vec4, float, int, bool, positionLocal, positionWorld, positionGeometry, cameraPosition, normalWorld, normalLocal, uv, texture, pmremTexture, refract, reflect, dot, cross, normalize, length, fwidth, bumpMap, sin, cos, exp, abs, min, max, mix, clamp: clampN, smoothstep, sqrt, fract, floor, pow, pass, renderOutput, screenUV } = THREE.TSL;
const PI = Math.PI, TAU = PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = t => { t = clamp(t); return t * t * (3 - 2 * t); }, deg = d => d * PI / 180;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, params = new URLSearchParams(location.search);
await Promise.race([Promise.all([document.fonts.load('500 60px "Bodoni Moda"', '05'), document.fonts.load('500 40px Jost', 'A')]), new Promise(r => setTimeout(r, 2500))]).catch(() => { });

/* ───────── renderer ───────── */
const canvas = $('c'), renderer = new THREE.WebGPURenderer({ canvas, antialias: false });
try { await renderer.init(); } catch { msg('This browser has neither WebGPU nor WebGL 2. Try a current Chrome or Edge.'); throw Error('no gpu'); }
const isGPU = !!renderer.backend.isWebGPUBackend;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .82;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 1, 400);
scene.background = new THREE.Color(0x0b0716);
{ // Studio: few, narrow, saturated lights on near-black, so polished metal breaks into gold, violet and blue bands
  const s = new THREE.Scene(); s.background = new THREE.Color(.03, .02, .075);
  { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); const blob = (x, y, r, col) => { for (const o of [-512, 0, 512]) { const q = g.createRadialGradient(x + o, y, 0, x + o, y, r); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 512, 256); } }; g.fillStyle = '#0c0720'; g.fillRect(0, 0, 512, 256); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) blob((i * 197.3) % 512, 12 + (i * 53.7) % 128, 34 + (i * 31) % 60, ['#3b2a9a', '#8a3f78', '#c77a55', '#2440a8', '#6a2f95'][i % 5] + '90'); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; s.add(new THREE.Mesh(new THREE.SphereGeometry(40, 48, 24), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, color: new THREE.Color(1.5, 1.5, 1.5) }))); }
  const box = (x, y, z, w, h, c, i, roll = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); m.rotateZ(roll); s.add(m); };
  box(-8, 7, -6, 3.4, 3, 0xffc9a0, 3.2, .3); box(-3, 10, 4, 7, .45, 0xffffff, 9, .5); box(8, 6, -6, 1.2, 9, 0xffb48a, 9, .2); box(10, 3, 5, 2.4, 8, 0x4a62ff, 7);
  box(2, 5, 11, 9, 1.1, 0xc05cff, 6); box(-10, 2, 6, 1.4, 8, 0xff6f9c, 5); box(4, 9, -3, .4, 7, 0xffd9c4, 4.5, .9); box(0, 2, -12, 14, .7, 0x7fb4ff, 6); box(5, .6, 12, 12, 2.2, 0xff9c8a, 2.2); box(12, 1, 7, 6, 1.6, 0x8a7bff, 2.6); box(6, 10, 6, 3, .5, 0xffd2b0, 9, -.6);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(s, .015, .1, 100, { size: 512 }).texture; scene.environmentIntensity = 1;
}
const sunDir = new THREE.Vector3(-.52, .72, -.46).normalize(), sun = new THREE.DirectionalLight(0xffe2cc, 2); sun.castShadow = true; sun.shadow.mapSize.setScalar(params.has('lite') ? 256 : isGPU ? 4096 : 2048);
sun.target.position.set(17, 0, 13); sun.position.copy(sun.target.position).addScaledVector(sunDir, 60); Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 30, bottom: -30, near: 10, far: 110 }); sun.shadow.bias = -.0005; sun.shadow.normalBias = .04; sun.shadow.radius = 3; scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0x8d8dff, 2.2); rim.position.set(30, 10, 34); scene.add(rim);
const hub = new THREE.PointLight(0xff9a78, 0, 30, 1.6); hub.position.set(5, 5, 5); scene.add(hub);
const U = { time: uniform(0), gemRot: uniform(0), sun: uniform(sunDir.clone()), photon: uniform(1), eco: uniform(1), gemOn: uniform(1), gemPos: uniform(new THREE.Vector3()), right: uniform(new THREE.Vector3(1, 0, 0)), up: uniform(new THREE.Vector3(0, 1, 0)) };

/* ───────── materials ───────── */
const tex = (w, h, draw, o = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (!o.raw) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; if (o.rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...o.rep); } return t; };
const Mp = (color, metalness, roughness, o = {}) => new THREE.MeshPhysicalNodeMaterial({ color, metalness, roughness, ...o });
const rose = Mp(0xf2ab8a, 1, .13), roseSoft = Mp(0xe29a7c, 1, .3), gold = Mp(0xf7c98c, 1, .12), copper = Mp(0xb8654f, 1, .2), steel = Mp(0xe6e4f0, 1, .09), blued = Mp(0x2b3bb0, 1, .16), obsidian = Mp(0x07050d, .1, .08, { clearcoat: 1, clearcoatRoughness: .03 }), hickory = Mp(0xf0c6a4, 1, .2);
const ruby = Mp(0xe0174f, 0, .03, { clearcoat: 1, iridescence: .6, emissive: 0x5c0420 });
const groove_ = () => tex(16, 512, (c, w, h) => { let s = 3; for (let y = 0; y < h; y += 2) { s = s * 48271 % 2147483647; const g = 90 + s % 80; c.fillStyle = `rgb(${g},${g},${g})`; c.fillRect(0, y, w, 2); } }, { raw: 1 });
const F0 = { rose: [.94, .60, .47], gold: [1, .74, .36], copper: [.93, .52, .40], bronze: [.90, .66, .40], steel: [.70, .69, .71], blue: [.16, .20, .62] }, f0 = k => new THREE.Color().setRGB(...F0[k], THREE.LinearSRGBColorSpace);
// Grooves scatter light across themselves, so the rough axis is radial for turned faces and tangential for sunray ones.
// Geometry must carry planar uv: u along local x, v along s * local z.
const lay = (k, s, sun) => { const p = positionGeometry.xz, d = p.div(length(p).max(1e-3)), q = sun ? vec2(d.y.negate(), d.x) : d; return vec2(q.x, q.y.mul(s)).mul(k); };
const turned = q => { const px = fwidth(q); let s = float(0); for (const [k, a] of [[83, .4], [131.3, .35], [57.7, .25], [211, .3]]) s = s.add(sin(q.mul(k)).mul(a).mul(float(1).sub(smoothstep(.5, 1.6, px.mul(k))))); return s; };   // grooves fade out before they alias
const turnedMetal = (k, rough = .24) => { const m = new THREE.MeshPhysicalNodeMaterial({ color: f0(k), metalness: 1, anisotropy: .8 }), g = turned(length(positionGeometry.xz)); m.roughnessNode = float(rough).add(g.mul(.035)); m.colorNode = vec3(...F0[k]).mul(g.mul(.035).add(.95)); m.anisotropyNode = lay(.8, -1); return m; };
const polished = (k, y0, y1, o = {}) => { const m = new THREE.MeshPhysicalNodeMaterial({ color: f0(k), metalness: 1, roughness: .07, ...o }); m.colorNode = vec3(...F0[k]).mul(smoothstep(float(y0), float(y1), positionGeometry.y).mul(.75).add(.25)); return m; };   // cheap occlusion down the flanks
const TINT = { piano: new THREE.Color(1, .56, .26), guitar: new THREE.Color(1, .3, .42), bass: new THREE.Color(.26, .5, 1), drums: new THREE.Color(1, .86, .74), vocals: new THREE.Color(.22, 1, .8), strings: new THREE.Color(.66, .36, 1), winds: new THREE.Color(1, .82, .24), mallets: new THREE.Color(.95, .74, 1) };
const add = (g, m, p = scene, o = {}) => { const x = new THREE.Mesh(g, m); x.castShadow = o.cast ?? true; x.receiveShadow = o.recv ?? true; if (o.at) x.position.set(...o.at); p.add(x); return x; };
const pol = (r, a) => [r * Math.sin(a), -r * Math.cos(a)];
const lathe = (pts, seg = 320) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg);
const A0 = deg(95), A1 = deg(175.5), ARC = A1 - A0;
// Flat ring sector whose uv runs along the arc, so anisotropic brushing follows the lathe marks
function sector(r0, r1, a0, a1, seg = 240, rs = 1) {
  const P = [], N = [], T = [], I = []; for (let i = 0; i <= seg; i++) for (let j = 0; j <= rs; j++) { const a = lerp(a0, a1, i / seg), r = lerp(r0, r1, j / rs), [x, z] = pol(r, a); P.push(x, 0, z); N.push(0, 1, 0); T.push(i / seg, j / rs); }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rs; j++) { const q = i * (rs + 1) + j, w = q + rs + 1; I.push(q, w, q + 1, w, w + 1, q + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); return g;
}
const brushed = (color, rough = .26, o = {}) => Mp(color, 1, rough, { anisotropy: .8, anisotropyRotation: PI / 2, ...o });
const wall = (r, y0, y1, w, m, bev = .05, p = scene) => add(lathe([[r - w, y0], [r - w, y1 - bev], [r - w + bev, y1], [r + w - bev, y1], [r + w, y1 - bev], [r + w, y0]], 400), m, p);   // raised rail between rings

/* ───────── pulses: engraved light that travels outward from the arbor ───────── */
const PULSE = 6, pulseR = uniformArray(Array(PULSE).fill(-9), 'float'), pulseA = uniformArray(Array.from({ length: PULSE }, () => new THREE.Vector3()), 'vec3'), pulses = Array.from({ length: PULSE }, () => ({ r: 99, a: 0, c: new THREE.Color() })); let pulseI = 0;
const emitPulse = (c, a) => { const p = pulses[pulseI++ % PULSE]; p.r = 5; p.a = a; p.c.copy(c); };
const engrave = Fn(([rest]) => {
  const r = length(positionWorld.xz), a = positionWorld.z.div(positionWorld.x.abs().add(.0001)).atan(), sum = vec3(0).toVar();
  Loop({ start: int(0), end: int(PULSE), type: 'int', condition: '<' }, ({ i }) => { const d = r.sub(pulseR.element(i)); sum.addAssign(pulseA.element(i).mul(exp(d.mul(d).mul(-.9)).add(exp(d.max(-8).mul(.55)).mul(d.lessThan(0).select(.22, 0))))); });
  const line = smoothstep(.40, .5, abs(fract(r.mul(1.6)).sub(.5))).mul(.7).add(smoothstep(.46, .5, abs(fract(a.mul(57.2958 / 1.5)).sub(.5))).mul(.55));
  return sum.mul(line.add(.05)).add(rest.mul(line));
});

/* ───────── ground and going train ───────── */
const CLEAR = .32, GLASS = uniform(1 - CLEAR), ground = Mp(0x241a48, 1, .3, { clearcoat: .5, clearcoatRoughness: .2, transparent: true });      // smoked glass over the lower train
{ const n = tex(2048, 2048, (c, w) => { c.fillStyle = '#808080'; c.fillRect(0, 0, w, w); c.lineWidth = 2; for (let k = 0; k < 48; k++) { c.strokeStyle = k % 2 ? '#a8a8a8' : '#5a5a5a'; c.beginPath(); for (let i = 0; i <= 160; i++) c.lineTo(i / 160 * w, (k + .5) / 48 * w + Math.sin(i / 160 * TAU * 4 + (k % 2) * PI) * w / 96); c.stroke(); } }, { raw: 1, rep: [16, 6] }); ground.bumpMap = n; ground.bumpScale = 1.6; ground.opacityNode = GLASS; ground.emissiveNode = engrave(vec3(.016, .01, .036)).mul(1.5).div(GLASS); }
const glass = add(sector(5, 90, deg(60), deg(210), 200, 8), ground, scene, { at: [0, -3.4, 0], cast: false }); glass.renderOrder = -1;
// Involute spur gears: one module, 20 degree pressure angle, addendum m, dedendum 1.25 m, a little backlash
const MOD = .5, PHI = deg(20), inv = x => Math.tan(x) - x, BACKLASH = .035;
function toothFlank(n, cut = 9) {                                      // [radius, half tooth angle] from root to tip
  const rp = MOD * n / 2, rb = rp * Math.cos(PHI), ra = rp + MOD, rf = rp - 1.25 * MOD, half = q => PI / (2 * n) - BACKLASH / (2 * rp) + inv(PHI) - inv(Math.acos(Math.min(1, rb / q))), r0 = Math.max(rb, rf), out = [];
  if (rf < rb) out.push([rf, half(rb) * 1.06]); for (let i = 0; i <= cut; i++) { const q = r0 + (ra - r0) * (i / cut) ** 1.4; out.push([q, half(q)]); } return out;
}
function gearOutline(n, cut) { const f = toothFlank(n, cut), P = []; for (let i = 0; i < n; i++) { const c = i / n * TAU; for (const [q, h] of f) P.push([q * Math.cos(c - h), q * Math.sin(c - h)]); for (const [q, h] of [...f].reverse()) P.push([q * Math.cos(c + h), q * Math.sin(c + h)]); } return P; }
const gearShape = (n, h, o = {}) => {
  const s = new THREE.Shape(gearOutline(n, o.cut).map(p => new THREE.Vector2(...p))), r = MOD * n / 2;
  if (o.hole) { const p = new THREE.Path(); p.absarc(0, 0, o.hole, 0, TAU, true); s.holes.push(p); }
  else { const S = o.spokes ?? 5, w = .55 / r, R1 = r * .84 - .95, R0 = r * .3; for (let i = 0; i < S; i++) { const a0 = i / S * TAU, a1 = (i + 1) / S * TAU, p = new THREE.Path(); p.absarc(0, 0, R1, a0 + w, a1 - w, false); p.absarc(0, 0, R0, a1 - w * 2.4, a0 + w * 2.4, true); p.closePath(); s.holes.push(p); } }
  const g = new THREE.ExtrudeGeometry(s, { depth: h - .1, bevelSize: .085, bevelOffset: -.085, bevelThickness: .09, bevelSegments: o.bevel ?? 3, curveSegments: o.seg ?? 40 }); g.translate(0, 0, -.04); g.rotateX(-PI / 2); g.translate(0, .09, 0); return g;
};
/* Face texture drawn per wheel: R height, G roughness, B colour depth. Real machining order: grain, engraving, wear. */
function faceTexture(r, n, fin, seed) {
  const ra = r + MOD + .05, S = Math.min(2048, Math.round(ra * 2 * 78)), k = S / 2 / ra; let s = seed * 7919 + 13; const rn = (a = 0, b = 1) => a + (b - a) * ((s = s * 48271 % 2147483647) / 2147483647);
  const t = tex(S, S, c => {
    c.fillStyle = 'rgb(128,96,238)'; c.fillRect(0, 0, S, S); c.translate(S / 2, S / 2); c.scale(k, k);
    for (let i = 0; i < 46; i++) { const x = rn(-ra, ra), y = rn(-ra, ra), q = rn(.8, 3.6), g = c.createRadialGradient(x, y, 0, x, y, q), d = rn() > .5; g.addColorStop(0, d ? 'rgba(128,150,190,.22)' : 'rgba(128,62,255,.2)'); g.addColorStop(1, d ? 'rgba(128,150,190,0)' : 'rgba(128,62,255,0)'); c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2); }   // handling patina
    const ink = () => { const u = rn(), h = u > .5 ? rn(150, 230) : rn(20, 105); return `rgba(${h | 0},${rn(50, 175) | 0},${rn(195, 255) | 0},${rn(.10, .34)})`; };
    if (fin === 'turned') for (let i = 0; i < 5200; i++) { const q = Math.sqrt(rn()) * ra, a = rn(0, TAU); c.strokeStyle = ink(); c.lineWidth = rn(.006, .03); c.beginPath(); c.arc(0, 0, q, a, a + rn(.12, 1.7)); c.stroke(); }
    if (fin === 'sunray') for (let i = 0; i < 5200; i++) { const a = rn(0, TAU), q = rn(0, ra), l = rn(.5, 4); c.strokeStyle = ink(); c.lineWidth = rn(.006, .03); c.beginPath(); c.moveTo(q * Math.cos(a), q * Math.sin(a)); c.lineTo((q + l) * Math.cos(a), (q + l) * Math.sin(a)); c.stroke(); }
    if (fin === 'perlage') { const d = .62; for (let y = -ra; y < ra; y += d * .86) for (let x = -ra, o = (Math.round(y / d / .86) & 1) * d / 2; x < ra; x += d) { c.save(); c.translate(x + o, y); c.beginPath(); c.arc(0, 0, d * .62, 0, TAU); c.clip(); c.fillStyle = 'rgb(128,92,236)'; c.fill(); for (let i = 0; i < 9; i++) { c.strokeStyle = ink(); c.lineWidth = rn(.02, .05); c.beginPath(); c.arc(0, 0, rn(.05, d * .6), 0, TAU); c.stroke(); } c.strokeStyle = 'rgba(60,150,190,.65)'; c.lineWidth = .03; c.beginPath(); c.arc(0, 0, d * .6, 0, TAU); c.stroke(); c.restore(); } }
    const cutLine = (q, lw) => { c.strokeStyle = 'rgb(18,150,120)'; c.lineWidth = lw; c.beginPath(); c.arc(0, 0, q, 0, TAU); c.stroke(); };   // engraved borders
    const hub = r * .3, rin = r * .84 - .95, root = r - .625; cutLine(hub - .22, .05); cutLine(hub - .34, .025); cutLine(rin + .2, .05); cutLine(root - .16, .05); cutLine(root - .27, .025);
    const arc = (txt, q, mid, size) => { c.font = `500 100px Jost,sans-serif`; const W = [...txt].map(x => c.measureText(x).width / 100 * size + size * .09), L = W.reduce((a, b) => a + b); let a = mid - L / q / 2; c.fillStyle = 'rgb(12,165,95)'; [...txt].forEach((x, i) => { const h = a + W[i] / q / 2; c.save(); c.rotate(h); c.translate(0, -q); c.scale(size / 100, size / 100); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(x, 0, 0); c.restore(); a += W[i] / q; }); };
    const rm = (rin + root) / 2, sz = Math.min(.62, (root - rin) * .42); arc(`Z ${n}   m ${MOD}   \u03b1 20\u00b0`, rm, 0, sz); arc('REPEATER', rm, PI * .98, sz); if (r > 9) { arc('INVOLUTE', rm, PI * .5, sz); arc('ADJUSTED TO TEMPO', rm, PI * 1.5, sz * .8); }
    for (let i = 0; i < 60; i++) { const x = rn(-ra, ra), y = rn(-ra, ra), a = rn(0, TAU), l = rn(.2, 2.2); c.strokeStyle = `rgba(${rn() > .5 ? 200 : 60},150,235,${rn(.12, .4)})`; c.lineWidth = rn(.006, .016); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l * .5 * Math.cos(a), y + l * .5 * Math.sin(a) + rn(-.1, .1), x + l * Math.cos(a), y + l * Math.sin(a)); c.stroke(); }   // hairline scratches
  }, { raw: 1 });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return { t, ra };
}
function gearMats(r, n, metal, fin, seed, h) {
  const { t, ra } = faceTexture(r, n, fin, seed), m = new THREE.MeshPhysicalNodeMaterial({ metalness: 1, anisotropy: .8, bumpMap: t, bumpScale: fin === 'perlage' ? 2.2 : 1.5 }); t.repeat.set(.5 / ra, .5 / ra); t.offset.set(.5, .5);   // cap uv is the outline in world units
  const x = texture(t, uv().mul(.5 / ra).add(.5)), rr = length(positionGeometry.xz), edge = smoothstep(r - 2.2, r + .4, rr);
  m.colorNode = mix(vec3(...F0[metal]).mul(.42), vec3(...F0[metal]), smoothstep(.35, .95, x.b)); m.roughnessNode = clampN(x.g.mul(.62).add(edge.mul(.03)), .1, .8); m.anisotropyNode = lay(fin === 'perlage' ? .15 : .82, -1, fin === 'sunray');
  if (metal === 'blue') { m.iridescence = 1; m.iridescenceIOR = 1.9; m.iridescenceThicknessRange = [260, 260]; }
  return [m, polished(metal, 0, h * .8)];
}
// Main wheel around the dial, and wheels that really mesh with it: centre distance = sum of pitch radii
const MAIN = { n: 125, r: MOD * 62.5, x: 0, z: 0 }, train = [];
MAIN.mesh = add(gearShape(MAIN.n, 1.5, { hole: 30.27, seg: 200 }), [turnedMetal('rose', .22), polished('rose', 0, 1.2)], scene, { at: [0, -1.1, 0] });
function wheel(parent, dirDeg, n, y, h, metal, fin, o = {}) {      // n teeth, placed at compass angle dirDeg from parent
  const r = MOD * n / 2, [dx, dz] = pol(parent.r + r, deg(dirDeg)), x = parent.x + dx, z = parent.z + dz, g = add(gearShape(n, h, { spokes: o.spokes }), gearMats(r, n, metal, fin, train.length + 1, h), scene, { at: [x, y, z] });
  const w = { r, n, x, z, mesh: g, parent, phi: Math.atan2(-dz, dx) }; train.push(w);
  add(lathe([[0, 1.0], [r * .1, 1.0], [r * .13, .9], [r * .14, 0], [r * .2, -.05], [r * .22, -.3]], 60), gold, scene, { at: [x, y + h - .1, z] }); const j = add(new THREE.SphereGeometry(r * .075, 32, 16), ruby, scene, { at: [x, y + h + .9, z] }); j.scale.y = .6; return w;
}
const w1 = wheel(MAIN, 111, 30, -1.2, 1.3, 'gold', 'turned', { spokes: 5 }), w2 = wheel(MAIN, 140.3, 42, -1.2, 1.3, 'rose', 'sunray', { spokes: 6 }), w3 = wheel(MAIN, 87.6, 22, -1.1, 1.2, 'copper', 'turned', { spokes: 4 }), w4 = wheel(MAIN, 167.4, 24, -1.2, 1.3, 'gold', 'perlage', { spokes: 5 });
const w5 = wheel(w1, 117, 38, -1.2, 1.3, 'steel', 'sunray', { spokes: 6 }), w6 = wheel(w3, 94, 28, -1.2, 1.2, 'rose', 'perlage', { spokes: 5 }), w7 = wheel(w2, 176, 28, -1.2, 1.2, 'steel', 'turned', { spokes: 5 }), w8 = wheel(w5, 62, 24, -1.2, 1.2, 'gold', 'turned', { spokes: 5 });
const turnTrain = a => { MAIN.a = MAIN.mesh.rotation.y = a; for (const w of train) w.mesh.rotation.y = w.a = w.phi + PI + (w.parent.n * (w.phi - w.parent.a) - PI) / w.n; };
turnTrain(0);
{ const s = [[35, 152.5], [32.4, 101.5], [43, 104], [41, 141]]; for (const [r, a] of s) { const [x, z] = pol(r, deg(a)); add(lathe([[0, .5], [.75, .5], [.9, .4], [.9, 0]], 48), steel, scene, { at: [x, -3.4, z] }); add(new THREE.BoxGeometry(1.7, .12, .2), obsidian, scene, { at: [x, -2.9, z] }).rotation.y = a; } }

/* ───────── lower train: three storeys of wheels under the glass ───────── */
// Each storey starts on the arbor of a wheel above it and turns with it; every other wheel meshes with its parent. Rows are [parent row or upper wheel, teeth, compass angle].
// Wheels of one storey never touch unless they mesh, which was searched offline: move one and check its whole storey again.
const DEEP = { dim: uniform(.7), list: [], seen: [], sets: {}, on: true };
{
  const H = 1.5, tones = [F0.gold, F0.copper, F0.bronze, [.50, .40, .62], F0.rose], up = { w1, w2, w3, w4, w5, w6, w7, w8 };
  const storeys = [[.8, -4.55, [['w1', 14], ['w3', 22], ['w6', 14], ['w5', 14], ['w2', 22], ['w7', 14], [5, 22, 329.5], [2, 22, 59.2], [2, 36, 187.7], [0, 36, 166.9], [0, 22, 261.7], [10, 22, 219.6], [1, 36, 37.6], [3, 36, 142.3], [12, 14, 355.8], [13, 36, 202.8], [5, 36, 94.3]]],
    [1, -7.3, [['w3', 14], ['w5', 14], ['w2', 36], [2, 60, 155.1], [0, 60, 355.3], [4, 14, 105], [2, 60, 255.5], [0, 36, 190.4], [1, 22, 143.5], [5, 60, 158], [1, 22, 232], [6, 22, 163.8], [11, 14, 105.3]]],
    [1.5, -11, [['w1', 22], ['w6', 14], [0, 60, 332.4], [1, 22, 25.5], [0, 60, 222.6], [4, 36, 106.3], [0, 36, 102.2], [4, 22, 219.8]]]];
  for (const [k, top, rows] of storeys) { const here = []; for (const [from, n, dir] of rows) { const r = MOD * k * n / 2, w = { n, k, r, top }; if (typeof from === 'string') { w.arbor = up[from]; w.x = w.arbor.x; w.z = w.arbor.z; } else { const p = w.parent = here[from], [dx, dz] = pol(p.r + r, deg(dir)); w.x = p.x + dx; w.z = p.z + dz; w.phi = Math.atan2(-dz, dx); } w.tone = tones[(DEEP.list.length * 3 + here.length) % 5]; here.push(w); DEEP.list.push(w); } }
  // The pulse is a ring of light running outwards along the glass: lit from above by its nearest point, once per pulse
  const ringLight = Fn(() => {
    const R = length(positionWorld.xz), out = positionWorld.xz.div(R), h = positionWorld.y.negate().sub(3), V = normalize(cameraPosition.sub(positionWorld)), sum = vec3(0).toVar();
    Loop({ start: int(0), end: int(PULSE), type: 'int', condition: '<' }, ({ i }) => { const d = pulseR.element(i).sub(R), L = vec3(out.x.mul(d), h, out.y.mul(d)), q = dot(L, L), l = L.div(sqrt(q)), spec = pow(max(dot(normalWorld, normalize(l.add(V))), 0), 14); sum.addAssign(pulseA.element(i).mul(spec.mul(5).add(max(dot(normalWorld, l), 0).mul(.7))).div(q.mul(.05).add(1))); });
    return sum;
  });
  for (const n of [14, 22, 36, 60]) {
    const list = DEEP.list.filter(w => w.n === n), r = MOD * n / 2, g = gearShape(n, H, { spokes: n > 40 ? 6 : 5, cut: 4, bevel: 1, seg: 14 }), m = new THREE.MeshPhysicalNodeMaterial({ metalness: 1, anisotropy: .8 });
    const im = new THREE.InstancedMesh(g, m, list.length), tone = new Float32Array(list.length * 3), glow = im.glow = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3).setUsage(THREE.DynamicDrawUsage); list.forEach((w, i) => { tone.set(w.tone, i * 3); w.im = im; w.i = i; });
    g.setAttribute('tone', new THREE.InstancedBufferAttribute(tone, 3)); g.setAttribute('glow', glow);
    const q = length(positionGeometry.xz), lines = turned(q), face = smoothstep(H * .8, H, positionGeometry.y), cut = [r * .3 - .3, r * .84 - .75, r - .85].map(x => float(1).sub(smoothstep(.03, .08, abs(q.sub(x))))).reduce((a, b) => a.add(b)).mul(face).min(1), far = varying(smoothstep(-4, -13, positionWorld.y)), c = varying(attribute('tone', 'vec3')).mul(mix(1, .55, far)).mul(DEEP.dim).mul(smoothstep(-.2, H, positionGeometry.y).mul(.8).add(.2));
    m.colorNode = c.mul(lines.mul(.04).add(.95)).mul(float(1).sub(cut.mul(.6))); m.roughnessNode = lines.mul(.04).add(.27).add(cut.mul(.2)); m.anisotropyNode = lay(.8, -1);
    m.emissiveNode = c.mul(ringLight().add(varying(attribute('glow', 'vec3')).mul(float(1).sub(face).mul(.8).add(cut.mul(2.4)).add(.12))));
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im); DEEP.sets[n] = im;
  }
  const N = DEEP.list.length, cap = new THREE.InstancedMesh(lathe([[0, 1.0], [.45, 1.0], [.6, .86], [.64, .1], [.95, .04], [1.02, -.2]], 28), gold, N), gem = new THREE.InstancedMesh(new THREE.SphereGeometry(.36, 18, 10), ruby, N), q = new THREE.Object3D();
  DEEP.list.forEach((w, i) => { const a = Math.min(1.5, w.r * .16); q.position.set(w.x, w.top - .1, w.z); q.scale.set(a, .55, a); q.updateMatrix(); cap.setMatrixAt(i, q.matrix); q.position.y = w.top + .42; q.scale.set(a, a * .6, a); q.updateMatrix(); gem.setMatrixAt(i, q.matrix); });
  for (const x of [cap, gem]) { x.receiveShadow = true; x.frustumCulled = false; scene.add(x); } DEEP.extra = [cap, gem];
}
const D3 = new THREE.Object3D();
function turnDeep(dt) {
  if (!DEEP.on) return; const f = Math.exp(-dt * 2.6);
  for (const w of DEEP.list) { w.a = w.arbor ? w.arbor.a : w.phi + PI + (w.parent.n * (w.phi - w.parent.a) - PI) / w.n; D3.position.set(w.x, w.top - 1.5 * w.k, w.z); D3.rotation.y = w.a; D3.scale.setScalar(w.k); D3.updateMatrix(); w.im.setMatrixAt(w.i, D3.matrix); }
  for (const n in DEEP.sets) { const im = DEEP.sets[n], g = im.glow.array; for (let i = 0; i < g.length; i++) g[i] *= f; im.glow.needsUpdate = im.instanceMatrix.needsUpdate = true; }
}
// Every note warms one of the wheels in view, in its instrument's colour: the same note always finds the same wheel
function warm(n) { const c = TINT[n.inst]; if (!c || !DEEP.on) return; const L = DEEP.seen, w = L[((n.p | 0) * 7 + n.inst.length * 5) % L.length], g = w.im.glow.array, i = w.i * 3, v = (n.v ?? .8) * .9; g[i] = Math.min(1.6, g[i] + c.r * v); g[i + 1] = Math.min(1.6, g[i + 1] + c.g * v); g[i + 2] = Math.min(1.6, g[i + 2] + c.b * v); }
// Off: the plate is solid again and nothing below it is drawn
DEEP.set = on => { DEEP.on = !!on; for (const x of [...Object.values(DEEP.sets), ...DEEP.extra]) x.visible = DEEP.on; GLASS.value = on ? 1 - CLEAR : 1; };
turnDeep(0); if (params.has('lite')) DEEP.set(0);

/* ───────── main plate, rails ───────── */
const Rg = { hub: 5.3, d0: 5.6, d1: 13.55, b0: 14.05, b1: 16.7, g0: 17.3, g1: 21.0, p0: 21.6, p1: 26.1, t0: 26.45, t1: 27.35, v0: 27.62, v1: 30.0 };
add(lathe([[30.15, .02], [30.15, -2.6], [5, -2.6]], 300), rose);
const plate = brushed(0x4a3a78, .3); plate.emissiveNode = engrave(vec3(0)); add(sector(0, Rg.d1 + .4, deg(60), deg(210), 260, 10), plate, scene, { cast: false });
for (const [r, h] of [[Rg.d1 + .25, 1.0], [Rg.b1 + .3, .85], [Rg.g1 + .3, .85], [Rg.p1 + .18, .8]]) wall(r, -.1, h, .13, rose);
wall(30.12, -.6, .62, .13, gold); wall(27.48, -.1, .5, .09, gold); wall(Rg.hub + .1, -.1, .7, .16, gold);

/* ───────── time track and retrograde hand ───────── */
let trackMap; const trackMat = Mp(0xffffff, .25, .22, { clearcoat: 1 }); add(sector(Rg.t0, Rg.t1, deg(88), deg(182.5), 260), trackMat, scene, { at: [0, .18, 0], cast: false });
function drawTrack(dur) {
  const span = deg(94.5), W = 4096, H = 84, X = t => (A0 + ARC * t / dur - deg(88)) / span * W;
  trackMap?.dispose(); trackMap = tex(W, H, c => {
    c.fillStyle = '#120b22'; c.fillRect(0, 0, W, H); c.fillStyle = '#f4c6a4'; const step = dur > 420 ? 60 : dur > 200 ? 30 : dur > 90 ? 15 : dur > 30 ? 5 : 1, sub = step >= 30 ? 5 : step >= 15 ? 3 : 1;
    c.fillRect(0, 4, W, 2); for (let t = 0; t <= dur; t += sub) { const big = t % step === 0; c.fillRect(X(t) - (big ? 1.6 : .7), 6, big ? 3.2 : 1.4, big ? 20 : 11); }
    c.font = '500 46px "Bodoni Moda",Didot,serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let t = 0; t <= dur; t += step) { const s = `${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`; c.save(); c.translate(X(t), 54); c.scale(-1, -1); c.fillText(s, 0, 0); c.restore(); }
  }); trackMat.map = trackMap; trackMat.emissiveMap = trackMap; trackMat.emissive.set(0xffffff); trackMat.emissiveIntensity = .22; trackMat.needsUpdate = true;
}
const hand = new THREE.Group(); hand.position.y = 3.1; scene.add(hand);
{ const s = new THREE.Shape([[-.2, 0], [-.11, 20], [-.24, 21], [0, 27.5], [.24, 21], [.11, 20], [.2, 0]].map(p => new THREE.Vector2(...p))), slot = new THREE.Path([[-.09, 3], [.09, 3], [.045, 19.4], [-.045, 19.4]].map(p => new THREE.Vector2(...p))); s.holes.push(slot);
  const g = new THREE.ExtrudeGeometry(s, { depth: .06, bevelSize: .06, bevelThickness: .09, bevelSegments: 1 }); g.rotateX(-PI / 2); add(g, gold, hand); const glow = new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(1.6, .85, .5) }); add(new THREE.BoxGeometry(.05, .03, 16.2), glow, hand, { at: [0, .06, -11.2], cast: false }); }

/* ───────── 88 glass keys ───────── */
const KEY = { r0: Rg.p0, r1: Rg.p1, whites: [], blacks: [], of: {}, step: ARC / 52 };
add(sector(Rg.p0 - .1, Rg.p1 + .1, deg(85), deg(185), 200), Mp(0x0a0614, .4, .4), scene, { at: [0, .0, 0], cast: false });
{
  const isB = p => [1, 3, 6, 8, 10].includes(p % 12); let w = 0;
  for (let p = 21; p <= 108; p++) { const b = isB(p), a = A0 + (b ? w : w + .5) * KEY.step; if (!b) w++; const k = { p, b, a, x: 0, v: 0, end: -1, vel: 0, i: (b ? KEY.blacks : KEY.whites).length, heat: 0 }; (b ? KEY.blacks : KEY.whites).push(k); KEY.of[p] = k; }
  const wedge = (r0, r1, half, h, bev, gap) => { const s = new THREE.Shape(), e = gap + bev; const X = (r, q) => q * (r * Math.sin(half) - e); s.moveTo(X(r0, -1), r0 + bev); s.lineTo(X(r1, -1), r1 - bev); s.lineTo(X(r1, 1), r1 - bev); s.lineTo(X(r0, 1), r0 + bev); s.closePath(); const q = new THREE.ExtrudeGeometry(s, { depth: h - bev * 2, bevelSize: bev, bevelThickness: bev, bevelSegments: 3, steps: 1 }); q.rotateX(-PI / 2); q.translate(0, bev, r0); return q; };
  const mk = (g, m, n, glow) => { const im = new THREE.InstancedMesh(g, m, n); im.heat = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); im.heat.setUsage(THREE.DynamicDrawUsage); g.setAttribute('heat', im.heat); const h = varying(attribute('heat', 'float')), along = varying(positionGeometry.z.negate().div(4.5)); m.emissiveNode = mix(vec3(1, .16, .3), vec3(1, .5, .2), along).mul(h.mul(h)).mul(along.mul(.8).add(.35)).mul(glow); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im); return im; };
  KEY.wm = mk(wedge(Rg.p0 + .02, Rg.p1 - .06, KEY.step / 2, .55, .05, .012), Mp(0xf1e8f6, 0, .1, { clearcoat: 1, clearcoatRoughness: .02, iridescence: .75, iridescenceIOR: 1.35, iridescenceThicknessRange: [180, 420], sheen: .3, sheenColor: new THREE.Color(0xbfa8ff) }), 52, 3.2);
  KEY.bm = mk(wedge(Rg.p0 + .02, Rg.p0 + 2.85, KEY.step * .29, .52, .07, 0), Mp(0x0b0716, .2, .06, { clearcoat: 1, clearcoatRoughness: .02, iridescence: .5 }), 36, 5);
}
for (const [a, b, y] of [[deg(84), A0 - .004, .78], [A1 + .004, deg(188), .78]]) { const s = new THREE.Shape(), q = v => PI / 2 - v; s.absarc(0, 0, Rg.p1 - .08, q(b), q(a), false); s.absarc(0, 0, Rg.p0 + .06, q(a), q(b), true); const g = new THREE.ExtrudeGeometry(s, { depth: y - .16, bevelSize: .06, bevelThickness: .08, bevelSegments: 3, curveSegments: 60 }); g.rotateX(-PI / 2); add(g, [turnedMetal('rose', .28), polished('rose', -.2, .3)], scene, { at: [0, .08, 0] }); }
const O = new THREE.Object3D(); O.rotation.order = 'YXZ';
function drawKey(k) { const [x, z] = pol(KEY.r0 + .02, k.a); O.position.set(x, k.b ? .62 : .12, z); O.rotation.set(-k.x * (k.b ? .075 : .085), -k.a, 0); O.updateMatrix(); const m = k.b ? KEY.bm : KEY.wm; m.setMatrixAt(k.i, O.matrix); m.heat.array[k.i] = k.heat; }
[...KEY.whites, ...KEY.blacks].forEach(drawKey);

/* ───────── guitar and bass: necks bent into arcs, frets at equal-tempered spacing ───────── */
const fretA = n => A0 + ARC * (1 - 2 ** (-n / 12)), DOTS = [3, 5, 7, 9, 12, 15, 17, 19, 21];
const mkNeck = (r0, r1, tune, frets, dots, tint, thick, base) => {
  const inlay = raw => tex(4096, 512, (c, W, H) => { let s = 11; const rn = () => (s = s * 48271 % 2147483647) / 2147483647, X = a => (a - deg(85)) / deg(100) * W;
    c.fillStyle = raw ? '#000' : base; c.fillRect(0, 0, W, H); if (!raw) { for (let i = 0; i < 500; i++) { c.strokeStyle = `rgba(${rn() > .5 ? '170,130,220' : '10,4,24'},${.03 + rn() * .07})`; const y = rn() * H, x = rn() * W; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 200 + rn() * 900, y + rn() * 3); c.stroke(); } }
    for (let i = 0; i < 420; i++) { c.fillStyle = `rgba(255,${190 + rn() * 50 | 0},${170 + rn() * 80 | 0},${rn() ** 3 * .9})`; const q = .8 + rn() ** 4 * 3; c.fillRect(rn() * W, rn() * H, q, q); }
    const star = (x, y, R) => { c.fillStyle = '#ffd9b8'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, q = i % 2 ? R * .24 : R; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.fill(); };
    for (const n of dots) { const x = X((fretA(n) + fretA(n - 1)) / 2); n === 12 ? (star(x, H * .27, 40), star(x, H * .73, 40)) : star(x, H / 2, 46); } }, raw ? { raw: 1 } : {});
  const m = Mp(0xffffff, .35, .24, { clearcoat: 1, clearcoatRoughness: .05, map: inlay(0), emissiveMap: inlay(1), emissive: 0xffffff, emissiveIntensity: .55 }); add(sector(r0 - .2, r1 + .2, deg(85), deg(185), 260), m, scene, { at: [0, .2, 0], cast: false });
  const bar = (a, w, h, mt, y) => { const [x, z] = pol((r0 + r1) / 2, a), b = add(new THREE.BoxGeometry(w, h, r1 - r0 + .1), mt, scene, { at: [x, y, z] }); b.rotation.y = -a; return b; };
  for (let n = 1; n <= frets; n++) { const [x, z] = pol((r0 + r1) / 2, fretA(n)), b = add(new THREE.CapsuleGeometry(.055, r1 - r0, 4, 12), gold, scene, { at: [x, .23, z] }); b.rotation.set(PI / 2, 0, fretA(n)); }
  bar(A0, .22, .5, steel, .36); bar(A1, .34, .62, rose, .4);
  const pa = [.34, .7].map(f => lerp(fretA(frets), A1, f)); for (const a of pa) { bar(a, 1.05, .22, obsidian, .28); tune.forEach((_, i) => { const [x, z] = pol(lerp(r0, r1, (tune.length - .5 - i) / tune.length), a); add(new THREE.CylinderGeometry(.13, .13, .1, 24), gold, scene, { at: [x, .41, z] }); }); }
  const strings = makeStrings(r0, r1, tune, tint, thick, scene, {}); return { r0, r1, tune, frets, strings, tint, at: fretA, end: A1 };
};
function makeStrings(r0, r1, tune, tint, thick, parent, extra) {
  return tune.map((p, i) => {
    const r = lerp(r0, r1, (tune.length - .5 - i) / tune.length), seg = 300, rad = 6, g = new THREE.BufferGeometry(), pos = new Float32Array((seg + 1) * rad * 3), nor = new Float32Array(pos.length), ix = [];
    for (let a = 0; a < seg; a++) for (let b = 0; b < rad; b++) { const q = a * rad + b, w = a * rad + (b + 1) % rad; ix.push(q, w, q + rad, w, w + rad, q + rad); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(ix);
    const mt = Mp(i < tune.length - 2 || tune.length === 4 ? 0xf3c9a6 : 0xf2f0fa, 1, .16), hot = uniform(0), fa = uniform(A0), ang = positionLocal.z.negate().atan(positionLocal.x);      // 0 at 3 o'clock, falls clockwise
    const cw = float(PI / 2).sub(ang); mt.emissiveNode = vec3(tint.r, tint.g, tint.b).mul(hot).mul(smoothstep(fa.sub(.01), fa.add(.02), cw).mul(.94).add(.06));
    const mesh = add(g, mt, parent); mesh.frustumCulled = false;
    const dot = add(new THREE.SphereGeometry(.17, 24, 14), new THREE.MeshBasicNodeMaterial({ color: tint.clone().multiplyScalar(1.7) }), parent, { cast: false }); dot.scale.setScalar(.001);
    const st = { p, i, r, seg, rad, g, pos, nor, hot, fa, th: thick * (1.3 - i / tune.length * .75), amp: 0, tau: .5, fret: 0, end: -1, dot, dirty: 1, press: 0, ...extra }; drawString(st, 0); return st;
  });
}
function drawString(s, t) {
  const lo = s.a0 ?? A0, hi = s.a1 ?? A1, a0 = lo - .02, a1 = hi + .015, f = (s.at || fretA)(s.fret), y0 = .62, { seg, rad, pos, nor } = s, w = s.amp * Math.cos(t * TAU * 13), w2 = s.amp * .45 * Math.cos(t * TAU * 21 + 1);
  for (let i = 0; i <= seg; i++) {
    const a = lerp(a0, a1, i / seg), u = clamp((a - f) / (hi - f)), d = u > 0 && u < 1 ? w * Math.sin(PI * u) + w2 * Math.sin(TAU * u) : 0, sn = Math.sin(a), cs = Math.cos(a), up = y0 + (s.rise || 0) * clamp((a - lo) / (hi - lo)), dip = s.press * .24 * Math.exp(-(((a - f + .006) / .016) ** 2));
    for (let b = 0; b < rad; b++) { const h = b / rad * TAU, nr = Math.cos(h), ny = Math.sin(h), R = s.r + d + nr * s.th, k = (i * rad + b) * 3; pos[k] = R * sn; pos[k + 1] = up - dip + ny * s.th + d * .3; pos[k + 2] = -R * cs; if (s.dirty) { nor[k] = nr * sn; nor[k + 1] = ny; nor[k + 2] = -nr * cs; } }
  }
  s.g.attributes.position.needsUpdate = true; if (s.dirty) { s.g.attributes.normal.needsUpdate = true; s.dirty = 0; } s.fa.value = f;
  const [x, z] = pol(s.r, f - .007); s.dot.position.set(x, .6 + (s.rise || 0) * clamp((f - lo) / (hi - lo)), z);
}
const neck = { guitar: mkNeck(Rg.g0, Rg.g1, [40, 45, 50, 55, 59, 64], 22, DOTS, TINT.guitar, .055, '#1c0f2c'), bass: mkNeck(Rg.b0, Rg.b1, [28, 33, 38, 43], 20, DOTS.slice(0, 8), TINT.bass, .08, '#101a3c') };

/* ───────── drum surfaces ───────── */
let ds = 77; const dr = (a = 0, b = 1) => a + (b - a) * ((ds = ds * 48271 % 2147483647) / 2147483647);
// Flake lacquer: every flake is a tiny tilted mirror (normal map) under a smooth clear coat
const flakeN = tex(1024, 256, (c, w, h) => { c.fillStyle = 'rgb(128,128,255)'; c.fillRect(0, 0, w, h); for (let i = 0; i < 26000; i++) { const a = dr(0, TAU), t = dr(0, .62) ** 1.3, q = dr(1, 3.2); c.fillStyle = `rgb(${128 + Math.cos(a) * t * 127 | 0},${128 + Math.sin(a) * t * 127 | 0},${Math.sqrt(1 - t * t) * 127 + 128 | 0})`; c.beginPath(); const x = dr(0, w), y = dr(0, h); for (let k = 0; k < 5; k++) { const e = k / 5 * TAU + a; c.lineTo(x + Math.cos(e) * q, y + Math.sin(e) * q); } c.fill(); } }, { raw: 1, rep: [3, 1] });
const flakeC = tex(1024, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#5a1a7a'); g.addColorStop(.5, '#ff2f7d'); g.addColorStop(1, '#8a1c8a'); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { c.fillStyle = `hsla(${dr(300, 380)},85%,${dr(35, 85)}%,${dr(.15, .8)})`; const q = dr(1, 2.6); c.fillRect(dr(0, w), dr(0, h), q, q); } }, { rep: [3, 1] });
const lacquer = new THREE.MeshPhysicalNodeMaterial({ map: flakeC, metalness: .82, roughness: .3, normalMap: flakeN, normalScale: new THREE.Vector2(.9, .9), clearcoat: 1, clearcoatRoughness: .025 });
// Coated head: gritty white film, clear collar at the hoop, stick wear in the middle. R height, G roughness, B whiteness
const skin = (r, k) => { const S = 1024, t = tex(S, S, c => {
  c.fillStyle = 'rgb(128,150,226)'; c.fillRect(0, 0, S, S); for (let i = 0; i < 60000; i++) { const g = dr(70, 190) | 0; c.fillStyle = `rgba(${g},${dr(110, 190) | 0},${dr(205, 245) | 0},.5)`; c.fillRect(dr(0, S), dr(0, S), dr(1, 2.4), dr(1, 2.4)); }
  c.translate(S / 2, S / 2); const R = S / 2;
  for (let i = 0; i < (k === 'kick' ? 90 : 420); i++) { const a = dr(0, TAU), q = R * .55 * dr() ** 1.1, l = dr(6, 34), e = dr(0, TAU), x = q * Math.cos(a), y = q * Math.sin(a); c.strokeStyle = `rgba(${dr(70, 115) | 0},${dr(50, 90) | 0},${dr(105, 165) | 0},${dr(.16, .6)})`; c.lineWidth = dr(1.5, 6); c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + l * Math.cos(e), y + l * Math.sin(e)); c.stroke(); }
  if (k === 'kick') { const g = c.createRadialGradient(0, 0, R * .1, 0, 0, R * .2); g.addColorStop(0, 'rgba(110,60,120,.75)'); g.addColorStop(1, 'rgba(128,120,190,0)'); c.fillStyle = g; c.fillRect(-R, -R, S, S); }
  c.lineWidth = R * .075; c.strokeStyle = 'rgb(108,34,92)'; c.beginPath(); c.arc(0, 0, R * .955, 0, TAU); c.stroke(); c.lineWidth = 3; c.strokeStyle = 'rgb(60,120,120)'; c.beginPath(); c.arc(0, 0, R * .915, 0, TAU); c.stroke();
  c.font = `500 ${k === 'kick' ? 74 : 58}px "Bodoni Moda",Didot,serif`; c.textAlign = 'center'; c.fillStyle = 'rgb(118,90,52)'; c.fillText('Repeater', 0, R * .66); c.font = '500 26px Jost,sans-serif'; c.fillText(k === 'kick' ? 'coated  \u00b7  22' : 'coated', 0, R * .745);
}, { raw: 1 }); return t; };
// Cymbal: turned tone grooves, hammer dimples, thumb patina. Same channel meaning
const bronzeTex = (r, k) => tex(1024, 1024, c => {
  const S = 1024, R = S / 2; c.fillStyle = 'rgb(128,105,232)'; c.fillRect(0, 0, S, S); c.translate(R, R);
  for (let i = 0; i < 60; i++) { const a = dr(0, TAU), q = dr(0, R), x = q * Math.cos(a), y = q * Math.sin(a), l = dr(30, 130), g = c.createRadialGradient(x, y, 0, x, y, l), d = dr() > .5 ? '128,165,150' : '128,70,255'; g.addColorStop(0, `rgba(${d},.32)`); g.addColorStop(1, `rgba(${d},0)`); c.fillStyle = g; c.fillRect(x - l, y - l, l * 2, l * 2); }
  for (let i = 0; i < (k === 'ride' ? 420 : 240); i++) { const a = dr(0, TAU), q = R * dr(.3, .97), x = q * Math.cos(a), y = q * Math.sin(a), l = dr(22, 46), g = c.createRadialGradient(x, y, 0, x, y, l); g.addColorStop(0, 'rgba(96,112,205,.34)'); g.addColorStop(.6, 'rgba(118,104,226,.16)'); g.addColorStop(1, 'rgba(128,105,232,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, l, 0, TAU); c.fill(); }   // hammering
  for (let q = R * .24; q < R; q += dr(1.6, 3.4)) { const h = dr(55, 200) | 0; c.strokeStyle = `rgba(${h},${dr(70, 150) | 0},${dr(180, 255) | 0},${dr(.25, .6)})`; c.lineWidth = dr(.8, 2); c.beginPath(); c.arc(0, 0, q, 0, TAU); c.stroke(); }
  c.fillStyle = 'rgb(60,140,70)'; c.font = '500 50px "Bodoni Moda",Didot,serif'; c.textAlign = 'center'; c.fillText('Repeater', 0, -R * .56); c.font = '500 24px Jost,sans-serif'; c.fillText({ ride: 'dry ride', crash: 'thin crash', hat: 'hi-hat' }[k], 0, -R * .49);
}, { raw: 1 });

/* ───────── drum kit: two staggered rows, one repeater hammer each ───────── */
const LAY = { hat: [11.65, 104, 1.4], snare: [11.55, 122, 1.62], kick: [11.45, 143.5, 1.95], floor: [11.55, 165.5, 1.68], crash: [8.0, 112.5, 1.36], tom1: [7.85, 132, 1.1], tom2: [7.85, 152, 1.18], ride: [7.95, 171.5, 1.4] }, kit = {};
const hoopM = polished('rose', .0, .5), rodG = new THREE.CylinderGeometry(.035, .035, 1.2, 10), nutG = new THREE.CylinderGeometry(.075, .085, .12, 6), lugG = new THREE.CapsuleGeometry(.1, .3, 6, 14);
for (const k of DRUMS) {
  const [R, A, r] = LAY[k], a = deg(A), [x, z] = pol(R, a), g = new THREE.Group(), g_ = g, cym = /ride|hat|crash/.test(k); g.position.set(x, 0, z); scene.add(g);
  const d = kit[k] = { k, r, a, x, z, g, cym, t: -9, v: 0, times: [], ptr: 0, y: cym ? 1.5 : 1.25, uT: uniform(9), uV: uniform(0) };
  const rr = varying(length(positionGeometry.xz).div(r)), front = d.uT.mul(cym ? 5 : 4), ringGlow = exp(rr.sub(front).mul(7).pow(2).negate()).add(exp(d.uT.mul(-9)).mul(.5)).mul(exp(d.uT.mul(-4))).mul(d.uV);
  if (cym) {
    add(new THREE.CylinderGeometry(.07, .1, 1.5, 16), steel, g, { at: [0, .75, 0] }); add(lathe([[0, .2], [.3, .2], [.5, .05], [.55, 0]], 40), gold, g);
    const prof = [[.04, .26], [r * .1, .25], [r * .18, .2], [r * .25, .1], [r * .3, .06], [r * .6, .02], [r * .85, -.04], [r, -.1]], bt = bronzeTex(r, k), mk = (y, e) => {
      const m = new THREE.MeshPhysicalNodeMaterial({ metalness: 1, side: THREE.DoubleSide, anisotropy: .85, bumpMap: bt, bumpScale: 1.3 }), x = texture(bt, uv()), F = k === 'ride' ? F0.bronze : F0.gold, g = lathe(prof, 96), P = g.attributes.position, V = g.attributes.uv; for (let i = 0; i < P.count; i++) V.setXY(i, .5 + P.getX(i) / r / 2, .5 - P.getZ(i) / r / 2);
      m.colorNode = mix(vec3(F[0] * .34, F[1] * .26, F[2] * .3), vec3(...F), smoothstep(.3, .95, x.b)); m.roughnessNode = clampN(x.g.mul(.6), .12, .7); m.anisotropyNode = lay(.85, -1); if (e) m.emissiveNode = vec3(1, .62, .36).mul(ringGlow).mul(1.6); return add(g, m, g_, { at: [0, y, 0] }); };
    if (k === 'hat') { d.low = mk(1.24); d.low.rotation.x = PI; }
    d.top = mk(d.y, 1); add(new THREE.SphereGeometry(.12, 24, 14), ruby, g, { at: [0, d.y + .33, 0] });
  } else {
    { const q = lathe([[r * .955, .12], [r * .955, 1.12]], 96); add(q, lacquer, g); }
    // flanged hoops, lugs and tension rods
    for (const [y, s] of [[1.1, 1], [.16, -1]]) add(lathe([[r * .955, y - .1 * s], [r * 1.0, y - .1 * s], [r * 1.005, y + .1 * s], [r * 1.05, y + .13 * s], [r * 1.055, y + .17 * s], [r * 1.0, y + .2 * s], [r * .965, y + .17 * s], [r * .96, y + .04 * s]], 128), hoopM, g);
    const n = r > 1.8 ? 10 : 8; for (let i = 0; i < n; i++) { const h = i / n * TAU + .2, put = (geo, m, q, y) => { const [lx, lz] = pol(q, h), b = add(geo, m, g, { at: [lx, y, lz] }); b.rotation.y = -h; return b; }; put(lugG, hoopM, r * 1.0, .64); put(rodG, steel, r * 1.075, .66); put(nutG, hoopM, r * 1.075, 1.3); put(nutG, hoopM, r * 1.075, .06); }
    const RN = 12, S = 60, q = new THREE.BufferGeometry(), pos = [0, 0, 0], ix = [], uvs = [.5, .5]; for (let i = 1; i <= RN; i++) for (let j = 0; j < S; j++) { const h = j / S * TAU, e = i / RN * r * .95; pos.push(e * Math.cos(h), 0, e * Math.sin(h)); uvs.push(.5 + Math.cos(h) * i / RN / 2, .5 - Math.sin(h) * i / RN / 2); }
    for (let j = 0; j < S; j++) { ix.push(0, 1 + (j + 1) % S, 1 + j); for (let i = 1; i < RN; i++) { const p = 1 + (i - 1) * S + j, w = 1 + (i - 1) * S + (j + 1) % S; ix.push(p, w, p + S, w, w + S, p + S); } }
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); q.setIndex(ix); q.computeVertexNormals();
    const st = skin(r, k), sx = texture(st, uv()), m = new THREE.MeshPhysicalNodeMaterial({ metalness: 0, bumpMap: st, bumpScale: 2, clearcoat: .35, clearcoatRoughness: .3, iridescence: .35, iridescenceIOR: 1.35, iridescenceThicknessRange: [200, 380], sheen: .4, sheenRoughness: .5, sheenColor: new THREE.Color(.5, .4, .8) });
    m.colorNode = mix(vec3(.05, .025, .1), vec3(.62, .55, .62), smoothstep(.2, .95, sx.b)).mul(mix(float(1), float(.72), smoothstep(.4, 1, rr))); m.roughnessNode = clampN(sx.g.mul(.85), .12, .9); m.emissiveNode = vec3(1, .66, .5).mul(ringGlow).mul(2.2);
    d.head = add(q, m, g, { at: [0, d.y, 0], cast: false }); d.head.frustumCulled = false; d.R = RN; d.S = S;
  }
  const L = (R > 10 ? 2.55 : 2.15) - (cym ? r * .45 : r * .1), pr = R - (R > 10 ? 2.55 : 2.15), [px, pz] = pol(pr, a), pv = new THREE.Group(); pv.position.set(px, d.y + .3, pz); pv.rotation.order = 'YXZ'; pv.rotation.y = -a; scene.add(pv);
  add(new THREE.CylinderGeometry(.06, .11, L + .4, 16), hickory, pv, { at: [0, 0, -L / 2 + .2] }).rotation.x = -PI / 2; add(new THREE.SphereGeometry(.2, 24, 14), gold, pv, { at: [0, 0, .42] });
  const tip = add(k === 'kick' ? new THREE.CylinderGeometry(.3, .3, .3, 32) : new THREE.SphereGeometry(.16, 24, 14), k === 'kick' ? steel : gold, pv, { at: [0, 0, -L] }); if (k !== 'kick') tip.scale.z = 1.4;
  add(lathe([[0, d.y + .26], [.15, d.y + .26], [.18, d.y], [.17, .25], [.32, .08], [.34, 0]], 36), rose, scene, { at: [px, 0, pz] }); add(new THREE.SphereGeometry(.16, 24, 14), ruby, scene, { at: [px, d.y + .42, pz] });
  d.pv = pv; d.drop = Math.asin(clamp((.3 - (cym ? .12 : .15)) / L, 0, 1));
}

// Bar across the vocal ring. R height, G roughness, B brightness
const gateTex = tex(256, 2048, (c, W, H) => { let q = 9137; const g = (a = 0, b = 1) => a + (b - a) * ((q = (q * 16807) % 2147483647) / 2147483647); c.fillStyle = 'rgb(128,96,170)'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 3200; i++) { const h = g() > .5 ? g(150, 220) : g(40, 108), x = g(0, W), y = g(-500, H); c.strokeStyle = `rgba(${h | 0},${g(50, 180) | 0},${g(90, 255) | 0},${g(.08, .3)})`; c.lineWidth = g(.5, 1.6); c.beginPath(); c.moveTo(x, y); c.lineTo(x + g(-1, 1), y + g(160, 1100)); c.stroke(); }
  for (let i = 0; i <= 24; i++) { const y = H * (.04 + .92 * i / 24), l = W * (i % 12 ? i % 2 ? .1 : .16 : .25); for (const [x, s] of [[W * .1, 1], [W * .9, -1]]) { c.fillStyle = 'rgba(220,70,255,.8)'; c.fillRect(Math.min(x, x + s * l), y + 5, l, 3); c.fillStyle = 'rgb(8,190,30)'; c.fillRect(Math.min(x, x + s * l), y - 4, l, 9); } }
  c.fillStyle = 'rgb(6,40,30)'; c.fillRect(W / 2 - 9, H * .02, 18, H * .96); }, { raw: 1 });

/* ───────── vocal ring: notes ride a turning glass ring into a fixed gate; radius is pitch ───────── */
const GATE = deg(143.5), AV = deg(21), voxR = p => lerp(Rg.v0 + .35, Rg.v1 - .35, clamp((p - song.lo) / (song.hi - song.lo || 1))), VOX = { cap: 9000, heads: 96, glow: uniform(0), age: uniform(9), ptr: 0, list: [], cur: null };
add(sector(Rg.v0 - .06, Rg.v1 + .06, deg(85), deg(185), 260), Mp(0x0d1a2e, .5, .12, { clearcoat: 1, clearcoatRoughness: .02, iridescence: .5 }), scene, { at: [0, .16, 0], cast: false });
{
  const g = VOX.g = new THREE.BufferGeometry(); VOX.pos = new Float32Array(VOX.cap * 3); VOX.col = new Float32Array(VOX.cap * 4); for (const [k, a, n] of [['position', VOX.pos, 3], ['vc', VOX.col, 4]]) g.setAttribute(k, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
  const ix = new Uint16Array(VOX.cap / 4 * 6); for (let i = 0; i < VOX.cap / 4; i++) ix.set([0, 1, 2, 1, 3, 2].map(k => k + i * 4), i * 6); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.setDrawRange(0, 0);
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), c = varying(attribute('vc', 'vec4')), e = abs(c.w); m.colorNode = c.rgb.mul(smoothstep(1, .86, e).mul(smoothstep(.55, .86, e).mul(.9).add(.4))); const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = 6; scene.add(x);
  const L = new THREE.OctahedronGeometry(1, 0); L.scale(.3, .2, .42); VOX.hm = new THREE.InstancedMesh(L, Mp(0xd8fff6, 0, .05, { clearcoat: 1, iridescence: 1, flatShading: true, emissive: new THREE.Color(.1, .75, .6), emissiveIntensity: .9 }), VOX.heads); VOX.hm.frustumCulled = false; VOX.hm.castShadow = true; VOX.hm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); VOX.hm.count = 0; scene.add(VOX.hm);
  // the gate: a jewelled bridge across the ring with a line of light under it
  const railM = Mp(0xffc58e, 1, .36, { clearcoat: .6, clearcoatRoughness: .08 }), G = new THREE.Group(); G.rotation.y = -GATE; scene.add(G); const mid = -(Rg.v0 + Rg.v1) / 2, len = Rg.v1 - Rg.v0; for (const s of [-.42, .42]) add(new THREE.CapsuleGeometry(.075, len + .5, 6, 24), railM, G, { at: [s, 1.05, mid] }).rotation.x = PI / 2;
  VOX.seats = []; for (const z of [-Rg.v0 + .14, -Rg.v1 - .12]) { add(lathe([[0, 1.24], [.24, 1.24], [.34, 1.18], [.34, .95], [.2, .85], [.2, .1]], 48), rose, G, { at: [0, 0, z] }); const b = add(new THREE.BoxGeometry(1.05, .14, .3), railM, G, { at: [0, 1.05, z] }); VOX.seats.push(z);
    add(lathe([[0, 1.2], [.26, 1.22], [.38, 1.32], [.43, 1.44], [.41, 1.47], [.37, 1.45], [.3, 1.34], [0, 1.28]], 64), gold, G, { at: [0, 0, z] }); add(new THREE.TorusGeometry(.405, .022, 10, 72), rose, G, { at: [0, 1.36, z] }).rotation.x = PI / 2;
    for (let i = 0; i < 6; i++) { const h = (i + .5) / 6 * TAU, c = Math.cos(h), s = Math.sin(h), P = (q, y) => new THREE.Vector3(q * c, y, z + q * s); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([P(.4, 1.34), P(.445, 1.48), P(.4, 1.57), P(.33, 1.6)]), 14, .03, 10), gold, G); } }
  // green titanium: brushed lengthwise, bevelled, a graduation for every semitone and a channel of light along the middle
  const L0 = len - .3, W0_ = .58, sh = new THREE.Shape([[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(([x, y]) => new THREE.Vector2(x * (W0_ - .12), y * (L0 - .12)))), bg = new THREE.ExtrudeGeometry(sh, { depth: .12, bevelSize: .06, bevelThickness: .05, bevelSegments: 4 }); bg.rotateX(-PI / 2);
  const bm = new THREE.MeshPhysicalNodeMaterial({ metalness: .86, anisotropy: .85, clearcoat: .22, clearcoatRoughness: .08 }); bm.anisotropyNode = vec2(0, .85);
  { const x = positionGeometry.x, z = positionGeometry.z, tx = texture(gateTex, vec2(x.div(W0_).add(.5), z.div(L0).add(.5))), top = smoothstep(.155, .168, positionGeometry.y), core = exp(x.mul(x).mul(-900)), edge = smoothstep(.2, .29, abs(x));
    bm.colorNode = mix(vec3(.01, .24, .07), vec3(.10, .88, .30), smoothstep(.25, .95, tx.b).mul(top).add(edge.mul(.35)).min(1)); bm.roughnessNode = mix(float(.1), clampN(tx.g.mul(.7), .14, .7), top); bm.normalNode = bumpMap(tx.r, float(1.1));
    bm.emissiveNode = vec3(.006, .085, .045).mul(tx.b.mul(tx.b)).mul(top).add(vec3(.01, .11, .06).mul(edge)).add(vec3(.24, 1, .78).mul(core.mul(top)).mul(VOX.glow.mul(1.9).add(.7))).add(vec3(.03, .5, .34).mul(exp(x.mul(x).mul(-60))).mul(VOX.glow).mul(.3)); }
  VOX.bar = add(bg, bm, G, { at: [0, .155, mid] });
  const lm = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); { const q = uv().x.sub(.5).mul(2); lm.colorNode = vec3(.3, 1, .82).mul(exp(q.mul(q).mul(-6)).mul(.5)).mul(VOX.glow.mul(1.5).add(.04)); } const lp = add(new THREE.PlaneGeometry(1.5, len), lm, G, { at: [0, .175, mid], cast: false }); lp.rotation.x = -PI / 2; lp.renderOrder = 7;
  const rm = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); { const q = length(uv().sub(.5)).mul(2), k = VOX.age.mul(3.2); rm.colorNode = vec3(.35, 1, .85).mul(exp(q.sub(k).mul(13).pow(2).negate()).mul(1.9).add(exp(q.mul(q).mul(-22)).mul(exp(VOX.age.mul(-9))).mul(2.5))).mul(smoothstep(1, .7, q)).mul(clampN(float(1).sub(k), 0, 1)); } VOX.rip = add(new THREE.PlaneGeometry(5.4, 5.4), rm, scene, { cast: false }); VOX.rip.rotation.x = -PI / 2; VOX.rip.renderOrder = 8; VOX.rip.position.y = 1.25;
}
function drawVox(t, dt) {
  const { pos, col } = VOX, T = TINT.vocals, far = (GATE - deg(86)) / AV; let q = 0, h = 0;
  const vert = (a, r, y, c, k, e) => { const i = q * 3, j = q * 4; pos[i] = r * Math.sin(a); pos[i + 1] = y; pos[i + 2] = -r * Math.cos(a); col[j] = c.r * k; col[j + 1] = c.g * k; col[j + 2] = c.b * k; col[j + 3] = e; q++; }, seg = (s0, r0, s1, r1, w, k) => { if (q + 4 > VOX.cap) return; const a0 = GATE - AV * s0, a1 = GATE - AV * s1, f0 = clamp((a0 - deg(90)) / .14), f1 = clamp((a1 - deg(90)) / .14); vert(a0, r0 - w, .34, T, k * f0, -1); vert(a0, r0 + w, .34, T, k * f0, 1); vert(a1, r1 - w, .34, T, k * f1, -1); vert(a1, r1 + w, .34, T, k * f1, 1); };
  const tick = (s, i) => { const a = GATE - AV * s, d = i % 4 ? .012 : .03, k = (i % 4 ? .22 : .6) * clamp((a - deg(90)) / .14); if (q + 4 > VOX.cap) return; for (const [x, r] of [[-d, Rg.v0], [d, Rg.v0], [-d, Rg.v1], [d, Rg.v1]]) vert(a + x / 28, r, .25, W0, k * .5, .3); };
  if (song.beats) { const B = song.beats; for (let i = Math.max(0, Math.ceil(beatAt(t) - 4)); i < B.length && B[i] < t + far; i++) if (B[i] >= t) tick(B[i] - t, i); } else if (song.grid) { const bt = 60 / song.bpm; for (let i = Math.max(0, Math.ceil(t / bt)); i * bt < t + far; i++) tick(i * bt - t, i); }
  VOX.cur = null; const V = VOX.list; if (on.vocals) for (let i = VOX.ptr; i < V.length; i++) {
    const n = V[i], end = n.t + n.d; if (n.t > t + far) break; if (end < t) { if (i === VOX.ptr) VOX.ptr++; continue; } const live = n.t <= t, r = voxR(n.p), r2 = n.next ? voxR(n.next.p) : r; if (live) VOX.cur = n;
    if (n.d > .15 || n.next) { const s0 = Math.max(n.t, t), s1 = Math.min(end, t + far), N = Math.max(1, Math.ceil((s1 - s0) / .035)), bend = Math.min(.09, n.d * .6), rr = s => lerp(r, r2, ss((s - end + bend) / bend)); for (let k = 0; k < N; k++) { const a = lerp(s0, s1, k / N), b = lerp(s0, s1, (k + 1) / N); seg(a - t, rr(a), b - t, rr(b), .2, live ? 1.7 : .62); } }
    if (!live && h < VOX.heads) { const a = GATE - AV * (n.t - t), sc = clamp((a - deg(90)) / .14) * (n.from ? .72 : 1); O.position.set(r * Math.sin(a), .5, -r * Math.cos(a)); O.rotation.set(0, -a, 0); O.scale.setScalar(Math.max(.001, sc)); O.updateMatrix(); VOX.hm.setMatrixAt(h++, O.matrix); }
  }
  O.scale.setScalar(1); VOX.hm.count = h; VOX.hm.instanceMatrix.needsUpdate = true; VOX.g.setDrawRange(0, q / 4 * 6); VOX.g.attributes.position.needsUpdate = VOX.g.attributes.vc.needsUpdate = true;
  VOX.glow.value = lerp(VOX.glow.value, VOX.cur && playing ? .8 : 0, 1 - Math.exp(-dt * 10)); VOX.age.value += dt;
  if (VOX.cur && playing && (VOX.em = (VOX.em || 0) + dt * 42 * FX) > 1) { VOX.em = 0; const [x, z] = pol(voxR(VOX.cur.p) + rnd(.15), GATE); spark(x, .7, z, rnd(2.2) + 1, rnd(1, 4), rnd(2.2) + 1.2, rnd(.5, 1.3), T, 1.5, rnd(.09, .22)); }
}
const W0 = new THREE.Color(1, .8, .66);

/* ───────── hub: balance, hairspring, crystal ───────── */
const balance = new THREE.Group(); balance.position.y = .9; scene.add(balance);
{ add(new THREE.TorusGeometry(4.55, .16, 20, 200), gold, balance).rotation.x = PI / 2; for (const a of [deg(20), deg(110)]) add(new THREE.BoxGeometry(9, .14, .3), rose, balance).rotation.y = a; for (let i = 0; i < 36; i++) { const a = i / 36 * TAU, [x, z] = pol(4.78, a), m = add(new THREE.CylinderGeometry(.1, .1, .3, 18), i % 3 ? rose : blued, balance, { at: [x, 0, z] }); m.rotation.order = 'YXZ'; m.rotation.set(PI / 2, -a, 0); } }
const spiral = (() => { const pts = []; for (let i = 0; i <= 700; i++) { const a = i / 700 * TAU * 9, r = .7 + i / 700 * 3.1; pts.push(new THREE.Vector3(r * Math.cos(a), 0, r * Math.sin(a))); } return add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 1100, .035, 6), blued, scene, { at: [0, 1.15, 0] }); })();
const clock = () => window.__clk ?? performance.now() / 1000;

/* ───────── crystal: internal reflections traced per pixel against its facet planes ───────── */
const GEM = { s: 2.7, pos: new THREE.Vector3(...(([x, z]) => [x, 4.3, z])(pol(34.9, deg(124.8)))), ior: 1.62 };
{
  const T = [], G = [], C = new THREE.Vector3(0, -1.0, 0), F = []; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = (i + .5) / 8 * TAU; T.push(new THREE.Vector3(.56 * Math.cos(a), .42, .56 * Math.sin(a))); G.push(new THREE.Vector3(Math.cos(b), 0, Math.sin(b))); }
  for (let i = 1; i < 7; i++) F.push([T[0], T[i], T[i + 1], 0]); for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; F.push([T[i], G[i], T[j], 1 + i], [G[i], G[j], T[j], 9 + i], [G[i], C, G[j], 17 + i]); }
  const pos = [], nor = [], planes = Array.from({ length: 25 }, () => new THREE.Vector4()); for (const [a, b, c, id] of F) { const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); let v = [a, b, c]; if (n.dot(a.clone().add(b).add(c).sub(new THREE.Vector3(0, -.6, 0))) < 0) { n.negate(); v = [a, c, b]; } for (const q of v) { pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); } planes[id].set(n.x, n.y, n.z, n.dot(a)); }
  GEM.planes = uniformArray(planes, 'vec4'); GEM.geo = new THREE.BufferGeometry(); GEM.geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); GEM.geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
}
const toGem = v => vec3(v.x.mul(cos(U.gemRot)).sub(v.z.mul(sin(U.gemRot))), v.y, v.x.mul(sin(U.gemRot)).add(v.z.mul(cos(U.gemRot))));
const toWorld = v => vec3(v.x.mul(cos(U.gemRot)).add(v.z.mul(sin(U.gemRot))), v.y, v.z.mul(cos(U.gemRot)).sub(v.x.mul(sin(U.gemRot))));
// nearest facet ahead of a point inside the crystal: xyz normal, w distance
const facet = (p, d) => { const best = vec4(0, 1, 0, 1e3).toVar(); Loop({ start: int(0), end: int(25), type: 'int', condition: '<' }, ({ i }) => { const q = GEM.planes.element(i), k = dot(q.xyz, d); If(k.greaterThan(1e-4), () => { const t = q.w.sub(dot(q.xyz, p)).div(k); If(t.lessThan(best.w), () => { best.assign(vec4(q.xyz, t)); }); }); }); return best; };
const gemMat = new THREE.MeshBasicNodeMaterial();
gemMat.colorNode = Fn(() => {
  const env = d => pmremTexture(scene.environment, d, float(.0)).rgb, n = normalize(normalLocal).toVar(), V = toGem(normalize(positionWorld.sub(cameraPosition))).toVar(), p = positionGeometry.toVar();
  const f0 = float(.06), F = f0.add(float(1).sub(f0).mul(pow(float(1).sub(clampN(dot(V.negate(), n), 0, 1)), 5))), out = env(toWorld(reflect(V, n))).mul(F).toVar(), thr = vec3(1).sub(F).toVar(), d = refract(V, n, float(1 / 1.9)).toVar();
  Loop({ start: int(0), end: int(5), type: 'int', condition: '<' }, () => {
    const h = facet(p, d), N = h.xyz.negate(); thr.mulAssign(exp(vec3(.05, .34, .2).mul(h.w).negate())); p.addAssign(d.mul(h.w));
    const r = refract(d, N, float(1.84)), g = refract(d, N, float(1.9)), b = refract(d, N, float(1.97)), ok = dot(g, g).greaterThan(.01).select(1, 0);
    const e = vec3(env(toWorld(r.add(vec3(0, 1e-4, 0)))).r, env(toWorld(g.add(vec3(0, 1e-4, 0)))).g, env(toWorld(b.add(vec3(0, 1e-4, 0)))).b);
    out.addAssign(e.mul(thr).mul(ok).mul(.8)); thr.mulAssign(mix(vec3(1), vec3(.2), ok)); d.assign(reflect(d, N)); p.addAssign(N.mul(1e-3));
  });
  return out.add(thr.mul(vec3(.30, .05, .12)));
})();
// rubies on the gate: the same tracing, with light that turns deep red along its path and a flash on each sung note
const rubyMat = new THREE.MeshBasicNodeMaterial(); rubyMat.colorNode = Fn(() => {
  const c = Math.cos(-GATE), s = Math.sin(-GATE), toL = v => vec3(v.x.mul(c).sub(v.z.mul(s)), v.y, v.x.mul(s).add(v.z.mul(c))), toW = v => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
  const env = d => pmremTexture(scene.environment, d, float(.04)).rgb, n = normalize(normalLocal).toVar(), W = normalize(positionWorld.sub(cameraPosition)).toVar(), V = toL(W).toVar(), p = positionGeometry.toVar(), R = toW(reflect(V, n)).toVar();
  const F = float(.077).add(float(.923).mul(pow(float(1).sub(clampN(dot(V.negate(), n), 0, 1)), 5))), out = env(R).mul(F).mul(1.3).add(vec3(1, .86, .8).mul(pow(clampN(dot(R, U.sun), 0, 1), 320)).mul(5)).toVar(), thr = vec3(1).sub(F).toVar(), d = refract(V, n, float(1 / 1.77)).toVar();
  Loop({ start: int(0), end: int(5), type: 'int', condition: '<' }, () => { const h = facet(p, d), N = h.xyz.negate(); thr.mulAssign(exp(vec3(.06, 2.3, 1.55).mul(h.w).negate())); p.addAssign(d.mul(h.w)); const g = refract(d, N, float(1.77)), ok = dot(g, g).greaterThan(.01).select(1, 0), e = toW(g.add(vec3(0, 1e-4, 0))), below = smoothstep(.1, -.35, e.y); out.addAssign(mix(env(e), vec3(1, .5, .3).mul(.5), below).mul(thr).mul(ok).mul(1.5)); thr.mulAssign(mix(vec3(1), vec3(.25), ok)); d.assign(reflect(d, N)); p.addAssign(N.mul(1e-3)); });
  return out.add(thr.mul(vec3(.5, .02, .05))).add(vec3(1, .05, .16).mul(VOX.glow).mul(.35).mul(float(1).sub(F)));
})();
for (const z of VOX.seats) { const g = new THREE.Group(); g.rotation.y = -GATE; scene.add(g); const m = add(GEM.geo, rubyMat, g, { at: [0, 1.5, z] }); m.scale.setScalar(.385); }
const gem = add(GEM.geo, gemMat); gem.scale.setScalar(GEM.s); gem.position.copy(GEM.pos); U.gemPos.value.copy(GEM.pos); GEM.seats = [GEM.pos.clone(), new THREE.Vector3(...(([x, z]) => [x, 4.3, z])(pol(34.6, deg(98.8))))]; GEM.seat = 0;
{ // column and claws
  const g = GEM.stand = new THREE.Group(); g.position.set(GEM.pos.x, 0, GEM.pos.z); scene.add(g); add(lathe([[.75, -3.4], [.72, -3.1], [.4, -2.8], [.36, -.4], [.42, .3], [.95, .75], [1.25, .82], [1.3, .95], [1.22, 1.06], [.8, 1.12], [.35, 1.3], [0, 1.32]], 64), rose, g);
  for (let i = 0; i < 4; i++) { const h = i / 4 * TAU + .45, P2 = (r, y) => { const [x, z] = pol(r, h); return new THREE.Vector3(x, y, z); }; add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([P2(.9, .95), P2(1.35, 1.7), P2(2.2, 3.2), P2(2.72, 4.25), P2(2.52, 4.62)]), 40, .085, 12), gold, g); }
  add(new THREE.TorusGeometry(1.62, .07, 14, 90), gold, g, { at: [0, 2.1, 0] }).rotation.x = PI / 2;
}

/* ───────── caustics: photons traced in the vertex shader, splatted as small Gaussians ───────── */
const quad = (n, seeds) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); g.instanceCount = n; for (const k in seeds) g.setAttribute(k, seeds[k]); return g; };
const seedAttr = n => { const s = new Float32Array(n * 4); for (let i = 0; i < n; i++) { s[i * 4] = (i * .7548776662 + Math.random() * .02) % 1; s[i * 4 + 1] = (i * .5698402910 + Math.random() * .02) % 1; s[i * 4 + 2] = (i * .6180339887) % 1; s[i * 4 + 3] = Math.random(); } return new THREE.InstancedBufferAttribute(s, 4); };
const photonMesh = (n, trace, size, colour) => {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), sd = attribute('seed', 'vec4'), hit = trace(sd).toVar(), c = varying(positionGeometry.xz), w = varying(hit.z), l = varying(sd.z);
  m.positionNode = Fn(() => { const h = trace(sd).toVar(); return vec3(h.x.add(positionGeometry.x.mul(size).mul(h.z.greaterThan(0).select(1, 0))), h.w, h.y.add(positionGeometry.z.mul(size).mul(h.z.greaterThan(0).select(1, 0)))); })();
  m.colorNode = colour(l).mul(exp(dot(c, c).mul(-3.5)).sub(.03).max(0)).mul(w).mul(U.photon).mul(U.eco); const x = new THREE.Mesh(quad(n, { seed: seedAttr(n) }), m); x.frustumCulled = false; x.renderOrder = 5; scene.add(x); return x;
};
const spectrum = l => vec3(clampN(float(1.25).sub(abs(l.sub(.2)).mul(2.9)), 0, 1), clampN(float(1.1).sub(abs(l.sub(.5)).mul(3.1)), 0, 1), clampN(float(1.3).sub(abs(l.sub(.82)).mul(2.9)), 0, 1));
const wheelA = uniformArray([0, 0, 0, 0], 'float');
const traceGem = Fn(([s]) => {                                       // sun ray → crystal → plate
  const L = toGem(U.sun.negate()).toVar(), bu = normalize(cross(L, vec3(0, 1, .01))).toVar(), bv = cross(L, bu).toVar(), rr = sqrt(s.x).mul(1.02), an = s.y.mul(TAU);
  const o = L.mul(-4).add(bu.mul(rr.mul(cos(an)))).add(bv.mul(rr.mul(sin(an)))).toVar(), tn = float(-1e3).toVar(), tf = float(1e3).toVar(), N = vec3(0, 1, 0).toVar();
  Loop({ start: int(0), end: int(25), type: 'int', condition: '<' }, ({ i }) => { const q = GEM.planes.element(i), k = dot(q.xyz, L), t = q.w.sub(dot(q.xyz, o)).div(k.abs().lessThan(1e-5).select(1e-5, k)); If(k.lessThan(0), () => { If(t.greaterThan(tn), () => { tn.assign(t); N.assign(q.xyz); }); }).Else(() => { tf.assign(min(tf, t)); }); });
  const n = float(GEM.ior - .05).add(s.z.mul(.12)), p = o.add(L.mul(tn)).toVar(), d = refract(L, N, float(1).div(n)).toVar(), ok = float(0).toVar(), e = vec3(0, 1, 0).toVar();
  Loop({ start: int(0), end: int(3), type: 'int', condition: '<' }, () => { If(ok.lessThan(.5), () => { const h = facet(p, d), M = h.xyz.negate(); p.addAssign(d.mul(h.w)); const r = refract(d, M, n).toVar(); If(dot(r, r).greaterThan(.01), () => { ok.assign(1); e.assign(r); }).Else(() => { d.assign(reflect(d, M)); p.addAssign(M.mul(1e-3)); }); }); });
  const w = toWorld(p).mul(GEM.s).add(U.gemPos), dw = toWorld(e), k = max(dw.y.negate(), .02), t = w.y.sub(.16).div(k), x = w.x.add(dw.x.mul(t)), z = w.z.add(dw.z.mul(t)), on = float(length(vec2(x, z)).lessThan(31.3).select(1, 0)).toVar();
  for (const [g, i] of [[w1, 0], [w2, 1], [w5, 2], [w3, 3]]) { const gx = x.sub(g.x), gz = z.sub(g.z), q = length(vec2(gx, gz)), S = [5, 6, 6, 4][i], th = gz.negate().atan(gx).sub(wheelA.element(i)).mul(S / TAU).add(.5), spoke = abs(fract(th).sub(.5)).mul(TAU / S).mul(q).lessThan(.62); on.addAssign(q.lessThan(g.r + .1).and(q.greaterThan(g.r * .84 - .95).or(q.lessThan(g.r * .3)).or(spoke)).select(1, 0)); }
  const y = on.greaterThan(.5).select(.16, -3.32), t2 = w.y.sub(y).div(k), good = tn.lessThan(tf).and(ok.greaterThan(.5)).and(dw.y.lessThan(-.2)).and(length(vec2(x, z)).greaterThan(30.3));
  return vec4(w.x.add(dw.x.mul(t2)), w.z.add(dw.z.mul(t2)), good.select(1, 0), y);
});
const traceRail = Fn(([s]) => {                                      // grazing light → polished rail wall, slightly rippled → plate
  const a = mix(float(deg(84)), float(deg(186)), s.x), h = s.y.mul(3.1), T = U.time, wob = sin(a.mul(31).add(T.mul(.9))).mul(.055).add(sin(a.mul(53).sub(T.mul(.6)).add(h.mul(1.7))).mul(.035)).add(sin(a.mul(17).add(h.mul(2.6)).add(T.mul(.4))).mul(.05)), b = a.add(wob);
  const n = vec3(sin(b).negate(), sin(a.mul(23).sub(h.mul(3)).add(T.mul(.7))).mul(.03), cos(b)), sway = sin(T.mul(.23)).mul(.16), L = normalize(vec3(float(.76).add(sway), -.36, float(.56).sub(sway))), d = reflect(L, normalize(n)), t = h.div(max(d.y.negate(), .05)), R = Rg.d1 + .1, x = sin(a).mul(R).add(d.x.mul(t)), z = cos(a).mul(-R).add(d.z.mul(t));
  return vec4(x, z, max(dot(L, n).negate(), 0).mul(length(vec2(x, z)).lessThan(R).and(d.y.lessThan(-.05)).select(1, 0)), .07);
});
const lite = params.has('lite'), NP = lite ? [300, 300] : [36000, 30000];
const photons = [photonMesh(NP[0], traceGem, .2, l => spectrum(l).mul(vec3(1, .74, .7)).mul(.085).mul(U.gemOn)), photonMesh(NP[1], traceRail, .16, l => mix(vec3(1, .5, .3), vec3(.62, .42, 1), smoothstep(.25, .9, l)).mul(.022))];

/* ───────── particles: stateless in the shader, spawned by hits ───────── */
const NQ = 4096, PA = new THREE.InstancedBufferAttribute(new Float32Array(NQ * 4).fill(-99), 4), PB = new THREE.InstancedBufferAttribute(new Float32Array(NQ * 4).fill(1), 4), PC = new THREE.InstancedBufferAttribute(new Float32Array(NQ * 4), 4); for (const a of [PA, PB, PC]) a.setUsage(THREE.DynamicDrawUsage);
{
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), A = attribute('pa', 'vec4'), B = attribute('pb', 'vec4'), C = attribute('pc', 'vec4');
  const age = U.time.sub(A.w), k = age.div(B.w), live = k.greaterThan(0).and(k.lessThan(1)).select(1, 0), sd = fract(A.w.mul(91.7).add(A.x.mul(13.1)).add(A.z.mul(7.7)));
  const at = A.xyz.add(B.xyz.mul(float(1).sub(exp(age.mul(-1.5))).div(1.5))), out = normalize(vec3(at.x, 0, at.z)), cur = vec3(sin(at.z.mul(.7).add(age.mul(1.3)).add(sd.mul(6))), cos(age.mul(1.7).add(sd.mul(20))).mul(.5), cos(at.x.mul(.7).sub(age.mul(1.1)).add(sd.mul(9)))).mul(age.mul(.32)), q = at.add(out.mul(age.mul(age).mul(.9))).add(cur);
  const sz = C.w.mul(live).mul(float(1).sub(k.mul(.55))), c = varying(positionGeometry.xz), tw = varying(smoothstep(0, .06, k).mul(pow(float(1).sub(clampN(k, 0, 1)), 1.6)).mul(sin(age.mul(sd.mul(14).add(6))).mul(.3).add(.75))), cc = varying(C.rgb);
  m.positionNode = q.add(U.right.mul(positionGeometry.x.mul(sz))).add(U.up.mul(positionGeometry.z.mul(sz)));
  const r2 = dot(c, c), star = exp(abs(c.x.mul(c.y)).mul(-90)).mul(exp(r2.mul(-5))).mul(.35); m.colorNode = cc.mul(exp(r2.mul(-26)).mul(3).add(exp(r2.mul(-5)).mul(.12)).add(star).sub(.003).max(0)).mul(tw);
  const x = new THREE.Mesh(quad(NQ, { pa: PA, pb: PB, pc: PC }), m); x.frustumCulled = false; x.renderOrder = 9; scene.add(x);
}
let qi = 0, qDirty = 0; const base = performance.now() / 1000, rnd = (a = 1, b) => b === undefined ? (Math.random() * 2 - 1) * a : a + Math.random() * (b - a);
function spark(x, y, z, vx, vy, vz, life, c, g, size) { const i = qi++ % NQ * 4; PA.array.set([x, y, z, clock() - base], i); PB.array.set([vx, vy, vz, life], i); PC.array.set([c.r * g, c.g * g, c.b * g, size], i); qDirty = 1; }
const FX = calm ? .3 : 1, ORIGIN = new THREE.Vector3();
function burst(n) {
  if (n.inst === 'piano') { const k = KEY.of[n.p]; for (let i = 0; i < 12 * n.v * FX; i++) { const a = k.a + rnd(KEY.step * .4), r = rnd(k.b ? 23 : 24.5, k.b ? 24.4 : 26), [x, z] = pol(r, a), s = rnd(1.5, 6) * n.v; spark(x, .8, z, Math.sin(a) * s + rnd(.6), rnd(1, 4.5), -Math.cos(a) * s + rnd(.6), rnd(.9, 2.2), TINT.piano, 1.5, rnd(.1, .3)); } }
  else if (n.inst === 'drums') {
    const d = kit[n.p], N = (n.p === 'hat' ? 7 : n.p === 'kick' ? 34 : 22) * n.v * FX; for (let i = 0; i < N; i++) { const h = Math.random() * TAU, r = d.r * (d.cym ? 1 : rnd(.5, 1)), s = rnd(1.5, 5); spark(d.x + Math.cos(h) * r, d.y + .1, d.z + Math.sin(h) * r, Math.cos(h) * s, rnd(1, 5) * n.v, Math.sin(h) * s, rnd(.6, 1.6), TINT.drums, 1.4, rnd(.07, .2)); }
    if (n.p === 'kick') { emitPulse(new THREE.Color(1, .42, .3), 1.5 * n.v); hub.intensity = 40 * n.v; } else if (n.p === 'snare') emitPulse(new THREE.Color(.5, .5, 1), .9 * n.v); else if (n.p === 'crash' && !n.roll) emitPulse(new THREE.Color(1, .8, .55), 2 * n.v);
  } else if (n.inst === 'vocals') { const [x, z] = pol(voxR(n.p), GATE); for (let i = 0; i < (n.from ? 9 : 20) * FX; i++) { const h = Math.random() * TAU, s = rnd(1.5, 6); spark(x, .8, z, Math.cos(h) * s, rnd(1, 5), Math.sin(h) * s, rnd(.6, 1.6), TINT.vocals, 1.5, rnd(.09, .27)); }
  } else if (n.inst === 'winds' || n.inst === 'mallets') { if (!ENS.want) return; const G = ENS.g.position, m = n.inst === 'mallets', a = m ? barOf(n.p).a : ENS.hole(((n.p - 58) % 12 + 12) % 12), [x, z] = pol(m ? 11 : ENS.wr, a); for (let i = 0; i < (m ? 10 : 8) * n.v * FX; i++) spark(G.x + x + rnd(.3), G.y + 1, G.z + z + rnd(.3), Math.sin(a) * rnd(.5, 4) + rnd(1), rnd(1, 4.5), -Math.cos(a) * rnd(.5, 4) + rnd(1), rnd(.7, 1.9), TINT[n.inst], 1.4, rnd(.08, .22));
  } else { const nk = neck[n.inst], s = nk.strings[n.s], f = nk.at(n.f), G = n.inst === 'strings' ? ENS.g.position : ORIGIN; for (let i = 0; i < (n.drive ? 4 : 9) * n.v * FX; i++) { const a = lerp(f, nk.end, Math.random()); let [x, z] = pol(s.r, a); x += G.x; z += G.z; const q = rnd(.4, 2.6); spark(x, .75 + G.y + (s.rise || 0) * clamp((a - (s.a0 ?? A0)) / ((s.a1 ?? A1) - (s.a0 ?? A0))), z, Math.sin(a) * q + rnd(.4), rnd(.8, 3.4), -Math.cos(a) * q + rnd(.4), rnd(.7, 1.9), nk.tint, 1.7, rnd(.08, .22)); } }
}

const ivoryM = Mp(0xf4ead8, 0, .3, { clearcoat: .6 });
/* ───────── second dial: strings, winds and bars. It slides in from the lower right only when a song needs it ───────── */
let es = 991; const er = (a = 0, b = 1) => a + (b - a) * ((es = es * 48271 % 2147483647) / 2147483647);
// Bar faces, one column per pitch class: R height, G roughness, B colour depth. Cord holes sit at 22.4% from each end, where a real bar does not move
const NOTE = ['C', 'C\u266f', 'D', 'E\u266d', 'E', 'F', 'F\u266f', 'G', 'A\u266d', 'A', 'B\u266d', 'B'], barTex = tex(2048, 1024, (c, W, H) => {
  c.fillStyle = 'rgb(128,92,236)'; c.fillRect(0, 0, W, H); const w = W / 12;
  for (let n = 0; n < 12; n++) { c.save(); c.beginPath(); c.rect(n * w, 0, w, H); c.clip(); c.translate(n * w, 0);
    for (let i = 0; i < 520; i++) { const h = er() > .5 ? er(150, 215) : er(45, 108), x = er(0, w), y = er(-200, H); c.strokeStyle = `rgba(${h | 0},${er(50, 165) | 0},${er(195, 255) | 0},${er(.1, .34)})`; c.lineWidth = er(.6, 2); c.beginPath(); c.moveTo(x, y); c.lineTo(x + er(-2, 2), y + er(120, 700)); c.stroke(); }
    for (const [x0, a] of [[0, 1], [w, -1]]) { const g = c.createLinearGradient(x0, 0, x0 + a * w * .16, 0); g.addColorStop(0, 'rgba(60,150,120,.8)'); g.addColorStop(1, 'rgba(128,92,236,0)'); c.fillStyle = g; c.fillRect(0, 0, w, H); }
    for (const y of [H * .224, H * .776]) { const g = c.createRadialGradient(w / 2, y, 6, w / 2, y, 34); g.addColorStop(0, 'rgb(0,200,18)'); g.addColorStop(.45, 'rgb(10,190,30)'); g.addColorStop(.6, 'rgba(225,60,255,.95)'); g.addColorStop(1, 'rgba(128,92,236,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(w / 2, y, 34, 17, 0, 0, TAU); c.fill(); }
    c.fillStyle = 'rgb(14,170,60)'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(w / 2, H * .09); c.scale(1, .5); c.font = '500 92px Jost,sans-serif'; c.fillText(NOTE[n], 0, 0); c.restore(); c.restore(); } }, { raw: 1 });
// Dial plate: circular waves with a pearled border, along the arc
const plateTex = tex(4096, 1024, (c, W, H) => { c.fillStyle = 'rgb(128,100,235)'; c.fillRect(0, 0, W, H); const N = 20, h = H / N; for (let k = 0; k < N; k++) { const g = c.createLinearGradient(0, k * h, 0, (k + 1) * h); g.addColorStop(0, k % 2 ? 'rgba(210,60,255,.55)' : 'rgba(60,140,200,.55)'); g.addColorStop(1, k % 2 ? 'rgba(60,140,200,.55)' : 'rgba(210,60,255,.55)'); c.fillStyle = g; c.fillRect(0, k * h, W, h); } for (let i = 0; i < 9000; i++) { const y = er(0, H), x = er(0, W), q = er() > .5 ? er(150, 210) : er(50, 105); c.strokeStyle = `rgba(${q | 0},${er(60, 160) | 0},230,${er(.08, .26)})`; c.lineWidth = er(.5, 1.5); c.beginPath(); c.moveTo(x, y); c.lineTo(x + er(60, 700), y + er(-1, 1)); c.stroke(); } }, { raw: 1 });
// Flamed maple under amber varnish, ebony board with silver-grey streaks, purfling and f-holes. Second canvas: height and gloss
const fiddle = raw => tex(4096, 512, (c, W, H) => { es = 4242; const X = W * .69; c.fillStyle = raw ? 'rgb(128,60,255)' : '#140b16'; c.fillRect(0, 0, X, H); if (!raw) for (let i = 0; i < 900; i++) { c.strokeStyle = `rgba(${er() > .4 ? '96,70,92' : '0,0,0'},${er(.04, .26)})`; c.lineWidth = er(.6, 2.4); const y = er(0, H), x = er(-300, X); c.beginPath(); c.moveTo(x, y); c.lineTo(x + er(200, 1400), y + er(-3, 3)); c.stroke(); }
  if (!raw) { const g = c.createLinearGradient(X, 0, W, 0); g.addColorStop(0, '#6e2408'); g.addColorStop(.35, '#b9561a'); g.addColorStop(.75, '#c9691f'); g.addColorStop(1, '#7a2c0a'); c.fillStyle = g; c.fillRect(X, 0, W - X, H); c.save(); c.beginPath(); c.rect(X, 0, W - X, H); c.clip(); for (let x = X; x < W; x += er(9, 30)) { const g2 = c.createLinearGradient(x, 0, x + 26, 0), a = er(.12, .42); g2.addColorStop(0, 'rgba(255,196,110,0)'); g2.addColorStop(.5, `rgba(${er() > .5 ? '255,200,120' : '70,18,4'},${a})`); g2.addColorStop(1, 'rgba(255,196,110,0)'); c.fillStyle = g2; c.beginPath(); c.moveTo(x, 0); for (let y = 0; y <= H; y += 32) c.lineTo(x + Math.sin(y * .017 + x) * 7, y); c.lineTo(x + 26, H); c.lineTo(x + 26, 0); c.fill(); } for (let i = 0; i < 500; i++) { c.strokeStyle = `rgba(60,16,4,${er(.05, .2)})`; c.lineWidth = er(.5, 1.6); const y = er(0, H); c.beginPath(); c.moveTo(er(X, W), y); c.lineTo(er(X, W), y + er(-4, 4)); c.stroke(); } c.restore(); }
  else { c.fillStyle = 'rgb(128,30,255)'; c.fillRect(X, 0, W - X, H); }
  const dark = raw ? 'rgb(10,220,255)' : '#0b0405'; c.strokeStyle = dark; for (const y of [18, H - 18]) { c.lineWidth = 3; c.beginPath(); c.moveTo(X, y - 4); c.lineTo(W, y - 4); c.moveTo(X, y + 4); c.lineTo(W, y + 4); c.stroke(); } c.fillStyle = dark; c.fillRect(X - 5, 0, 10, H);
  for (const s of [-1, 1]) { const x = W * .79, y = H / 2 + s * H * .33; c.lineWidth = 13; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 118, y - s * 22); c.bezierCurveTo(x - 60, y + s * 34, x + 60, y - s * 34, x + 118, y + s * 22); c.stroke(); for (const [a, b] of [[-112, -s * 14], [112, s * 14]]) { c.beginPath(); c.arc(x + a, y + b, 15, 0, TAU); c.fill(); } } }, raw ? { raw: 1 } : {});
const stickTex = tex(1024, 64, (c, W, H) => { c.fillStyle = '#7c2c10'; c.fillRect(0, 0, W, H); for (let i = 0; i < 420; i++) { c.strokeStyle = `rgba(${er() > .5 ? '214,110,50' : '40,8,2'},${er(.08, .36)})`; c.lineWidth = er(.5, 2); const x = er(-100, W), y = er(0, H); c.beginPath(); c.moveTo(x, y); c.lineTo(x + er(60, 420), y + er(-4, 4)); c.stroke(); } });
const hairTex = tex(64, 1024, (c, W, H) => { c.fillStyle = '#efe6d6'; c.fillRect(0, 0, W, H); for (let i = 0; i < 90; i++) { c.strokeStyle = `rgba(${er() > .5 ? '255,255,255' : '120,96,80'},${er(.15, .6)})`; c.lineWidth = er(.4, 1.2); const x = er(0, W); c.beginPath(); c.moveTo(x, 0); c.lineTo(x + er(-2, 2), H); c.stroke(); } });
// Lacquered brass with engraved scrollwork towards the bell. R height, G roughness, B colour depth
const brassTex = tex(2048, 512, (c, W, H) => { c.fillStyle = 'rgb(128,40,240)'; c.fillRect(0, 0, W, H); for (let i = 0; i < 60; i++) { const x = er(0, W), y = er(0, H), q = er(20, 110), g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, 'rgba(128,120,190,.4)'); g.addColorStop(1, 'rgba(128,40,240,0)'); c.fillStyle = g; c.fillRect(x - q, y - q, 2 * q, 2 * q); } for (let i = 0; i < 260; i++) { c.strokeStyle = `rgba(${er() > .5 ? 190 : 70},130,235,${er(.1, .35)})`; c.lineWidth = er(.5, 1.2); const x = er(0, W), y = er(0, H), a = er(0, TAU), l = er(8, 60); c.beginPath(); c.moveTo(x, y); c.lineTo(x + l * Math.cos(a), y + l * Math.sin(a)); c.stroke(); }
  c.strokeStyle = 'rgb(16,170,110)'; c.lineCap = 'round'; const curl = (x, y, s, d, k) => { c.lineWidth = Math.max(1.4, s * .07); c.beginPath(); for (let i = 0; i <= 50; i++) { const t = i / 50, a = t * TAU * 1.5 * d, q = s * (1 - t * .86); c.lineTo(x + q * Math.cos(a), y + q * Math.sin(a) * .8); } c.stroke(); if (k) for (const e of [-1, 1]) curl(x + s * 1.5 * e, y + s * .55 * e * d, s * .58, -d, k - 1); }; for (let x = W * .58; x < W * .95; x += 122) for (const y of [H * .12, H * .37, H * .62, H * .87]) curl(x, y, 34, (x / 122 | 0) % 2 ? 1 : -1, 1); for (const x of [W * .53, W * .545, W * .965, W * .98]) { c.lineWidth = 5; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); } }, { raw: 1 });
const ENS = { g: new THREE.Group(), want: 0, lift: 0, C: new THREE.Vector3(60, 0, 50), R: 13, y: 2.1, B0: deg(-87), B1: deg(-3.5), bars: [], pads: [], bow: null, dir: 1, bx: 0, speed: 2 }; ENS.g.visible = false; scene.add(ENS.g);
{
  const G = ENS.g, { B0, B1 } = ENS, S0 = deg(-120), S1 = deg(30), put = (g, m, o) => add(g, m, G, o);
  put(lathe([[0, -1.1], [12.7, -1.1], [13, -.8], [13, .5], [12.86, .66], [12.62, .66], [12.5, .5], [12.5, .02], [0, .02]], 260), rose); { const im = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.05, .8, 3, 8), gold, 150), o = new THREE.Object3D(); for (let i = 0; i < 150; i++) { const [x, z] = pol(13.02, lerp(S0, S1, i / 149)); o.position.set(x, -.15, z); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } im.castShadow = true; G.add(im); }
  const base = new THREE.MeshPhysicalNodeMaterial({ metalness: 1, anisotropy: .75, anisotropyRotation: PI / 2, bumpMap: plateTex, bumpScale: 1.4, clearcoat: .4, clearcoatRoughness: .1 }); { const x = texture(plateTex, uv()); base.colorNode = mix(vec3(.05, .035, .16), vec3(.20, .15, .46), x.b); base.roughnessNode = clampN(x.g.mul(.7), .14, .7); } put(sector(0, 12.5, S0, S1, 220, 8), base, { at: [0, .05, 0], cast: false }); for (const [r, h] of [[9.35, .9], [6.0, .9], [3.0, .8]]) wall(r, 0, h, .11, gold, .05, G);

  // bars: a chromatic row, long to short, each with its own small hammer
  const N = 32, P0 = 60, step = (B1 - B0) / N, len = i => lerp(2.55, 1.45, i / (N - 1)), shape = new THREE.Shape([[-.5, 0], [.5, 0], [.5, 1], [-.5, 1]].map(p => new THREE.Vector2(...p))), bg = new THREE.ExtrudeGeometry(shape, { depth: .16, bevelSize: .06, bevelOffset: -.06, bevelThickness: .05, bevelSegments: 2 }); bg.rotateX(-PI / 2);
  const bUv = varying(vec2(attribute('pc', 'float').add(positionGeometry.x.add(.5).clamp(.01, .99)).div(12), positionGeometry.z.negate().clamp(0, 1))), bt = texture(barTex, bUv), face = smoothstep(.12, .15, positionGeometry.y), ht = varying(attribute('heat', 'float')), hue = varying(attribute('hue', 'float'));
  const bm = new THREE.MeshPhysicalNodeMaterial({ metalness: 1, anisotropy: .8 }), along = positionGeometry.z.negate().sub(.5), heatBlue = smoothstep(.30, .5, abs(along)); bm.anisotropyNode = vec2(.8, 0);      // brushed lengthwise, so light spreads across the bar
  bm.colorNode = mix(mix(vec3(.30, .115, .035), vec3(.085, .07, .22), hue), vec3(.11, .035, .26), heatBlue.mul(.6)).mul(mix(float(1), smoothstep(.1, .95, bt.b).mul(.85).add(.15), face)); bm.roughnessNode = mix(float(.12), clampN(bt.g.mul(.95), .22, .8), face); bm.normalNode = bumpMap(bt.r, float(1.2)); bm.emissiveNode = vec3(1, .62, .9).mul(ht.mul(ht)).mul(1.7).mul(bt.b.mul(.8).add(.2));
  const im = ENS.barMesh = new THREE.InstancedMesh(bg, bm, N); im.heat = new THREE.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage); bg.setAttribute('heat', im.heat); bg.setAttribute('pc', new THREE.InstancedBufferAttribute(Float32Array.from({ length: N }, (_, i) => (P0 + i) % 12), 1)); bg.setAttribute('hue', new THREE.InstancedBufferAttribute(Float32Array.from({ length: N }, (_, i) => i / (N - 1)), 1)); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; G.add(im);
  for (const r of [9.95, 11.35]) put(new THREE.TorusGeometry(r, .06, 8, 200), Mp(0x7a1530, 0, .9), { at: [0, .42, 0] }).rotation.x = PI / 2;
  const hg = new THREE.CylinderGeometry(.03, .045, 1.05, 8); hg.rotateX(-PI / 2); hg.translate(0, 0, -.45); const tg = new THREE.SphereGeometry(.1, 14, 10); tg.translate(0, 0, -.98); ENS.hs = new THREE.InstancedMesh(hg, rose, N); ENS.ht = new THREE.InstancedMesh(tg, new THREE.MeshPhysicalNodeMaterial({ color: 0xe8295c, roughness: .3, clearcoat: 1 }), N); for (const m of [ENS.hs, ENS.ht]) { m.castShadow = true; m.frustumCulled = false; G.add(m); }
  for (let i = 0; i < N; i++) ENS.bars.push({ i, a: B0 + (i + .5) * step, w: step * (9.65 + len(i) / 2) * .86, len: len(i), heat: 0, t: -9, v: 0, times: [], ptr: 0 }); ENS.P0 = P0; ENS.step = step;

  // strings: unfretted, bowed near the bridge
  const span = B1 - B0, at = n => B0 + span * (1 - 2 ** (-n / 12)), tune = [48, 55, 62, 69], r0 = 6.3, r1 = 9.05, RISE = ENS.rise = .85;      // the strings climb to a tall bridge, so the bow passes over the bars
  put(sector(r0 - .15, r1 + .15, B0, B1, 200), (() => { const h = fiddle(1), x = texture(h, uv()), m = new THREE.MeshPhysicalNodeMaterial({ map: fiddle(0), bumpMap: h, bumpScale: 2, metalness: 0, clearcoatRoughness: .035, specularIntensity: 1 }); m.roughnessNode = mix(float(.5), float(.3), smoothstep(.68, .7, uv().x)); m.clearcoatNode = smoothstep(.68, .7, uv().x).mul(.75).add(.25); return m; })(), { at: [0, .16, 0], cast: false });
  const bar = (a, w, h, m, y) => { const [x, z] = pol((r0 + r1) / 2, a), b = put(new THREE.BoxGeometry(w, h, r1 - r0 + .1), m, { at: [x, y, z] }); b.rotation.y = -a; }; bar(B0, .2, .5, ivoryM, .36); bar(B1, .22, .66 + RISE, hickory, .4 + RISE / 2);
  neck.strings = { r0, r1, tune, frets: 27, tint: TINT.strings, at, end: B1, strings: makeStrings(r0, r1, tune, TINT.strings, .05, G, { a0: B0, a1: B1, at, rise: RISE }) };
  const bow = ENS.bow = new THREE.Group(); bow.rotation.order = 'YXZ'; const ab = lerp(B0, B1, .77); bow.a = ab; bow.rotation.y = -ab; G.add(bow); const L = 5.4, stick = new THREE.CatmullRomCurve3([[0, .5, L / 2], [0, .34, L / 4], [0, .3, 0], [0, .36, -L / 4], [0, .52, -L / 2]].map(p => new THREE.Vector3(...p)));
  add(new THREE.TubeGeometry(stick, 40, .055, 10), Mp(0xffffff, .05, .28, { map: stickTex, clearcoat: 1, clearcoatRoughness: .05 }), bow); add(new THREE.BoxGeometry(.17, .025, L - .3), Mp(0xffffff, 0, .55, { map: hairTex, sheen: 1, sheenRoughness: .3, sheenColor: new THREE.Color(1, .92, .8) }), bow); add(new THREE.BoxGeometry(.2, .46, .5), obsidian, bow, { at: [0, .24, L / 2 - .25] }); add(new THREE.CylinderGeometry(.09, .09, .22, 18), gold, bow, { at: [0, .24, L / 2 - .25] }).rotation.z = PI / 2; add(new THREE.BoxGeometry(.14, .5, .2), ivoryM, bow, { at: [0, .25, -L / 2 + .1] });

  // winds: the lit part of the tube is the vibrating air column, from the mouthpiece to the first open hole
  const wr = 4.5, W0 = B1 - .02, wl = B1 - B0 - .16, holeA = k => W0 - wl * 2 ** (-k / 12); ENS.hole = holeA; ENS.wr = wr; ENS.uEnd = uniform(W0); ENS.uGlow = uniform(0); ENS.uNode = uniform(1); ENS.uW0 = W0;
  const tube = new THREE.BufferGeometry(); { const P = [], Q = [], I = [], V = [], sg = 200, rd = 26; for (let i = 0; i <= sg; i++) { const a = W0 - (wl + .1) * i / sg, u = i / sg, rr = .2 + .2 * u + .5 * u ** 14; for (let j = 0; j <= rd; j++) { const h = j / rd * TAU, q = wr + Math.cos(h) * rr; P.push(q * Math.sin(a), Math.sin(h) * rr, -q * Math.cos(a)); Q.push(Math.cos(h) * Math.sin(a), Math.sin(h), -Math.cos(h) * Math.cos(a)); V.push(u, j / rd); } } for (let i = 0; i < sg; i++) for (let j = 0; j < rd; j++) { const q = i * (rd + 1) + j; I.push(q, q + rd + 1, q + 1, q + 1, q + rd + 1, q + rd + 2); } tube.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); tube.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); tube.setAttribute('uv', new THREE.Float32BufferAttribute(V, 2)); tube.setIndex(I); }
  const tm = new THREE.MeshPhysicalNodeMaterial({ metalness: 1, side: THREE.DoubleSide, bumpMap: brassTex, bumpScale: 2, clearcoat: .7, clearcoatRoughness: .04 }); { const x = texture(brassTex, uv()); tm.colorNode = mix(vec3(.16, .07, .02), vec3(.95, .62, .27), smoothstep(.2, .92, x.b)); tm.roughnessNode = clampN(x.g.mul(.8), .08, .7); }
  { const a = float(PI / 2).sub(positionLocal.z.negate().atan(positionLocal.x)), s = float(W0).sub(a), E = float(W0).sub(ENS.uEnd), inside = smoothstep(0, .02, E.sub(s)), wave = abs(cos(s.div(E.max(.05)).mul(PI).mul(ENS.uNode))); tm.emissiveNode = vec3(1, .74, .22).mul(inside).mul(wave.mul(.85).add(.15)).mul(ENS.uGlow); } const tb = put(tube, tm, { at: [0, .5, 0] });
  const pearl = Mp(0xf0e6ee, 0, .16, { clearcoat: 1, clearcoatRoughness: .02, iridescence: 1, iridescenceIOR: 1.55, iridescenceThicknessRange: [240, 520], sheen: .6, sheenColor: new THREE.Color(.7, .9, 1) });
  for (let k = 0; k < 14; k++) { const a = holeA(k), gap = wl * (2 ** (-k / 12) - 2 ** (-(k + 1) / 12)) * wr, q = Math.min(.24, gap * .42), [x, z] = pol(wr, a), g = new THREE.Group(); g.position.set(x, 1.0, z); G.add(g); const cup = add(lathe([[0, -.05], [q, -.05], [q, .03], [q * .93, .065], [q * .74, .065], [q * .7, .035], [0, .035]], 40), gold, g); add(new THREE.SphereGeometry(q * .74, 28, 12, 0, TAU, 0, PI / 2), pearl, g, { at: [0, .03, 0] }).scale.y = .22; const [ax, az] = pol(wr - .75, a), arm = put(new THREE.CylinderGeometry(.03, .03, .8, 8), rose, { at: [(x + ax) / 2, 1.06, (z + az) / 2] }); arm.rotation.set(PI / 2, 0, a); arm.rotation.order = 'XYZ'; ENS.pads.push({ k, g, arm, y: 1.12, up: 1 }); }
  put(new THREE.TorusGeometry(wr - .78, .045, 8, 160), rose, { at: [0, 1.06, 0] }).rotation.x = PI / 2;
  put(new THREE.SphereGeometry(1.5, 48, 24, 0, TAU, 0, PI / 2), new THREE.MeshPhysicalNodeMaterial({ color: 0x2438c8, roughness: .04, clearcoat: 1, iridescence: 1, emissive: 0x0a1050 }), { at: [0, .1, 0] }); put(new THREE.TorusGeometry(1.52, .16, 14, 80), gold, { at: [0, .16, 0] }).rotation.x = PI / 2;
}
const O2 = new THREE.Object3D(); O2.rotation.order = 'YXZ';
function drawBar(b, dy, lift) { let [x, z] = pol(9.62, b.a); O2.position.set(x, .5 + dy, z); O2.rotation.set(0, -b.a, 0); O2.scale.set(b.w, 1, b.len); O2.updateMatrix(); ENS.barMesh.setMatrixAt(b.i, O2.matrix); ENS.barMesh.heat.array[b.i] = b.heat; [x, z] = pol(9.5, b.a); O2.position.set(x, .92, z); O2.rotation.set(lift - .06, -b.a, 0); O2.scale.setScalar(1); O2.updateMatrix(); ENS.hs.setMatrixAt(b.i, O2.matrix); ENS.ht.setMatrixAt(b.i, O2.matrix); }
ENS.bars.forEach(b => drawBar(b, 0, .4));
function animEnsemble(dt, t, w) {
  const E = ENS; E.lift += ((E.want ? 1 : 0) - E.lift) * (1 - Math.exp(-dt * (calm ? 30 : 2.2))); if (!E.want && E.lift < .004) E.lift = 0; const k = 1 - E.lift; E.g.visible = E.lift > .003; E.g.position.set(E.C.x + k * 20, E.y - k * 6, E.C.z + k * 20);
  // the crystal changes seats out of sight: down through the floor, then up in its new place
  const seat = E.want && E.gemOut ? 1 : 0, moving = seat !== GEM.seat; GEM.down = clamp((GEM.down || 0) + dt * (moving ? 1.5 : -.9)); if (moving && GEM.down >= 1) { GEM.seat = seat; GEM.pos.copy(GEM.seats[seat]); U.gemPos.value.copy(GEM.pos); gem.position.copy(GEM.pos); GEM.stand.position.set(GEM.pos.x, 0, GEM.pos.z); }
  const dn = ss(GEM.down) * 9; gem.position.y = GEM.pos.y - dn; GEM.stand.position.y = -dn; gem.visible = GEM.stand.visible = GEM.down < 1; U.gemOn.value = clamp(1 - GEM.down * 3); if (!E.g.visible) return;
  for (const b of E.bars) { const T = b.times; while (b.ptr < T.length && T[b.ptr].t <= t) b.ptr++; const a = w - b.t, nx = playing && on.mallets && T[b.ptr] ? T[b.ptr].t - t : 9; b.heat *= Math.exp(-dt * 3.2); drawBar(b, a < 1 ? Math.sin(a * TAU * 17) * .05 * b.v * Math.exp(-a * 7) : 0, Math.min(ss(clamp(a / .12)), clamp(nx / .09) ** .6) * Math.min(nx < .8 ? .62 : .34, lerp(.16, .62, clamp((Math.abs(b.a - E.bow.a) / E.step - 1) / 4)))); }
  E.barMesh.instanceMatrix.needsUpdate = E.barMesh.heat.needsUpdate = E.hs.instanceMatrix.needsUpdate = E.ht.instanceMatrix.needsUpdate = true;
  // bow: travels while a string sounds, turns round on each new note, lifts off in the rests
  const S = neck.strings.strings, held = S.filter(s => s.end > t || s.live > w), low = held.at(-1) || E.last; if (held.length) E.last = low; E.up = lerp(E.up ?? 1, held.length ? 0 : 1, 1 - Math.exp(-dt * (held.length ? 26 : 5))); E.bx += E.dir * E.speed * dt * (held.length ? 1 : 0); if (Math.abs(E.bx) > 1.25) { E.bx = clamp(E.bx, -1.25, 1.25); E.dir *= -1; } E.br = lerp(E.br ?? 7.7, low ? low.r : 7.7, 1 - Math.exp(-dt * 14)); const [x, z] = pol(lerp(7.7, E.br, .35) + E.bx, E.bow.a); E.bow.position.set(x, .72 + E.rise * .77 + E.up * .7, z); E.bow.rotation.x = (E.br - 7.7) * .012 + E.up * .1; for (const s of held) { s.amp = Math.max(s.amp, .014); s.hot.value = Math.max(s.hot.value, 1.3); }
  // winds: the highest sounding note sets the fingering
  E.wind = (E.wind || []).filter(n => n.end > t || n.live > w); const n = E.wind.reduce((q, m) => !q || m.p > q.p ? m : q, null); if (n) { E.k = ((n.p - 58) % 12 + 12) % 12; E.uNode.value = 1 + Math.max(0, Math.floor((n.p - 58) / 12)); } E.uEnd.value = lerp(E.uEnd.value, E.hole(E.k ?? 0), 1 - Math.exp(-dt * 40)); E.uGlow.value = lerp(E.uGlow.value, n && playing || n?.live ? 1.1 + n.v * 1.3 : 0, 1 - Math.exp(-dt * (n ? 30 : 9)));
  for (const p of E.pads) { const down = n && p.k > (E.k ?? 0) ? 1 : 0; p.y = lerp(p.y, down ? .98 : 1.16, 1 - Math.exp(-dt * 34)); p.g.position.y = p.y; }
}

/* ───────── post: HDR scene → bloom → vignette → filmic ───────── */
const scenePass = pass(scene, cam, { samples: params.has('lite') ? 0 : 4 }), hdr = scenePass.getTextureNode(), glowN = bloom(min(hdr, vec4(20)), .16, .55, 1.5), post = new THREE.RenderPipeline(renderer);
{ const q = screenUV.sub(vec2(.38, .4)); post.outputNode = hdr.add(glowN).mul(float(1).sub(smoothstep(.45, 1.05, length(q)).mul(.42))); }

/* ───────── player ───────── */
let ctx, band, song = ({ midnight: composeDemo, band: composeCanonBand, ballad: composeCanon, kit: () => composeCanon({ kit: true }) }[params.get('song')] || composeBox)(), playing = false, t0 = 0, off = 0, lap = 0, sched = 0, ptr = 0, timer = 0, sources = [], loading = false;
const on = { vocals: 1, piano: 1, guitar: 1, bass: 1, drums: 1, strings: 1, winds: 1, mallets: 1 }, EXTRA = ['strings', 'winds', 'mallets'], label = { strings: 'Strings', winds: 'Winds', mallets: 'Bells', vocals: 'Vocals', piano: 'Piano', guitar: 'Guitar', bass: 'Bass', drums: 'Drums' };
const audio = () => {
  if (!ctx) { const c = new (window.AudioContext || webkitAudioContext)({ latencyHint: 'playback' }); try { band = new Band(c); } catch (e) { c.close(); msg('Sound could not start: ' + e.message); throw e; } ctx = c; c.onstatechange = () => { if (c.state === 'running' && /blocked/.test($('msg').textContent)) msg(''); }; applyVol(); }
  if (ctx.state !== 'running') { ctx.resume(); setTimeout(() => { if (ctx.state !== 'running') msg('The browser blocked the sound. Press play again.'); }, 1200); }
  return ctx;
};
const lat = () => ctx ? (ctx.outputLatency || ctx.baseLatency || 0) : 0;
const now = (late = 0) => { if (!playing) return off; const x = Math.max(0, ctx.currentTime - t0 - late); return song.loop ? x % song.dur : Math.min(x, song.dur); };      // a loop's clock runs on, its song time goes round
const applyVol = () => { if (band) { band.master.gain.setTargetAtTime(.72 * ($('vol').value / 80) ** 1.6, ctx.currentTime, .02); for (const k in on) for (const g of [band.bus[k], lanes[k]]) g?.gain.setTargetAtTime(on[k] ? 1 : 0, ctx.currentTime, .02); } };
const barOf = p => { while (p < ENS.P0) p += 12; while (p >= ENS.P0 + ENS.bars.length) p -= 12; return ENS.bars[p - ENS.P0]; };
function prep() { const N = song.notes, has = new Set(N.filter(n => !n.silent).map(n => n.inst)); for (const b of ENS.bars) b.times = N.filter(n => n.inst === 'mallets' && barOf(n.p) === b); ENS.want = EXTRA.some(k => has.has(k)) ? 1 : 0; fold(!ENS.want && (innerWidth / innerHeight > 1.5 || innerWidth / innerHeight < .72)); showParts(Object.keys(on).filter(k => has.has(k) || !(song.full || EXTRA.includes(k) || k === 'vocals' && N.some(n => n.silent)))); fit(); for (const k of DRUMS) kit[k].times = []; for (const n of N) if (n.inst === 'drums') kit[n.p].times.push(n); $('title').textContent = song.title; $('sub').textContent = song.sub; $('len').textContent = fmt(song.dur); VOX.list = N.filter(n => n.inst === 'vocals'); if (song.loop) { const on = a => a.push(...a.filter(n => n.t < 5).map(n => ({ ...n, t: n.t + song.dur }))); on(VOX.list); linkVocals(VOX.list); for (const b of ENS.bars) on(b.times); } /* the next round is already on its way in */ song.lo = Math.min(...VOX.list.map(n => n.p), 60); song.hi = Math.max(...VOX.list.map(n => n.p), song.lo + 12); if (VOX.list.length) { song.lo = Math.min(...VOX.list.map(n => n.p)); song.hi = Math.max(song.lo + 7, song.hi); } assignFrets(N); drawTrack(song.dur); reset(0); }
const fmt = s => `${s / 60 | 0}:${String(s % 60 | 0).padStart(2, '0')}`;
const lowB = (a, t) => { let l = 0, r = a.length; while (l < r) { const m = l + r >> 1; a[m].t < t ? l = m + 1 : r = m; } return l; };
// Pick a string and fret for each note: prefer a free string, keep the hand still
function assignFrets(N) {
  for (const inst of ['guitar', 'bass', 'strings']) { const nk = neck[inst], busy = nk.tune.map(() => -1); let pos = 4; for (const n of N) { if (n.inst !== inst) continue; let best = -1, bc = 1e9; nk.tune.forEach((o, i) => { const f = n.p - o; if (f < 0 || f > nk.frets) return; const c = (busy[i] > n.t + .02 ? 40 : 0) + (f ? Math.abs(f - pos) : 1.5) + f * .12; if (c < bc) { bc = c; best = i; } }); if (best < 0) best = n.p < nk.tune[0] ? 0 : nk.tune.length - 1; n.s = best; n.f = clamp(n.p - nk.tune[best], 0, nk.frets); busy[best] = n.t + Math.min(n.d, .3) - .03; if (n.f) pos = lerp(pos, n.f, .3); } }
}
function reset(t) { ptr = lowB(song.notes, t); VOX.ptr = 0; for (const k of DRUMS) { const d = kit[k]; d.ptr = lowB(d.times, t); d.t = -9; } for (const k of [...KEY.whites, ...KEY.blacks]) k.end = -1; for (const i of ['guitar', 'bass', 'strings']) for (const s of neck[i].strings) { s.end = -1; s.amp *= .2; } ENS.wind = []; for (const b of ENS.bars) b.ptr = lowB(b.times, t); }
function halt() { clearInterval(timer); band?.hush(); for (const s of sources) try { s.stop(); } catch { } sources = []; }
function start() {
  if (loading) return; audio(); if (off >= song.dur - .05) off = 0; halt(); t0 = ctx.currentTime + .08 - off; playing = true; lap = 0; sched = lowB(song.notes, off); reset(off);
  if (song.tracks) playTracks(ctx.currentTime + .08, off);
  else { const pump = () => { const h = ctx.currentTime - t0 + (document.hidden ? 1.6 : .22); for (const S = song.notes; S.length;) { if (sched >= S.length) { if (!song.loop) break; sched = 0; lap++; } const n = S[sched], T = n.t + lap * song.dur; if (T >= h) break; sched++; if (on[n.inst] && T + t0 > ctx.currentTime - .05) band.play(n, Math.max(ctx.currentTime, T + t0)); } }; pump(); timer = setInterval(pump, 50); }
  ui();
}
function pause(end) { off = end ? 0 : now(); playing = false; halt(); ui(); }
// Synthesised songs use the recorded instruments, about 7 MB that start loading with the page. A song with its own sound never waits.
let tuning = null; const toggle = () => { if (playing) return pause(); if (bank.z || song.tracks || tuning) return start(); audio(); msg('Tuning the instruments…'); const was = song; tuning = Promise.race([loadBank(), new Promise(r => setTimeout(r, 30000))]).then(() => { msg(''); if (!playing && song === was) start(); }); };
const seek = t => { const p = playing; if (p) pause(); off = clamp(t, 0, song.dur); reset(off); if (p) start(); };
function ui() { $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play'); $('ico').setAttribute('d', playing ? 'M6 4h4.5v16H6zM13.5 4H18v16h-4.500z' : 'M7 4l14 8-14 8z'); }

/* ───────── hits ───────── */
function hit(n, live) {                                       // live: played by hand, released by wall clock
  if (n.inst === 'piano') { const k = KEY.of[n.p]; if (!k) return; if (k.x > .5) k.x = .45; k.v = 6 + n.v * 14; k.end = live ? -1 : n.t + Math.max(.07, n.d - .03); k.live = live ? clock() + .25 : 0; k.heat = .75 + n.v * .35; }
  else if (n.inst === 'drums') { const d = kit[n.p]; d.t = clock(); d.v = n.v; d.uV.value = n.v; }
  else if (n.inst === 'mallets') { const b = barOf(n.p); b.t = clock(); b.v = n.v; b.heat = .75 + n.v * .5; }
  else if (n.inst === 'winds') (ENS.wind ||= []).push({ p: n.p, v: n.v, end: live ? -1 : n.t + n.d, live: live ? clock() + .6 : 0 });
  else if (n.inst === 'vocals') { const [x, z] = pol(voxR(n.p), GATE); VOX.rip.position.x = x; VOX.rip.position.z = z; VOX.age.value = n.from ? .06 : 0; VOX.glow.value = 1.3; }
  else { const nk = neck[n.inst], s = nk.strings[n.s]; s.fret = n.f; s.amp = (nk.r1 - nk.r0) / nk.tune.length * (n.inst === 'strings' ? .03 + .05 * n.v : .16 + .3 * n.v); s.tau = clamp(n.d * .9, .16, .9); s.end = live ? -1 : n.t + n.d; s.live = live ? clock() + .5 : 0; s.press = n.f ? 1 : 0; s.hot.value = .5 + 1.5 * n.v; if (n.inst === 'strings') { ENS.dir *= -1; ENS.speed = clamp(1.7 / Math.max(.12, n.d), .9, 9); } }
  burst(n); warm(n);
}
const J0 = x => { const q = x * x / 4; return 1 - q + q * q / 4 - q * q * q / 36 + q ** 4 / 576; };
// Beat count at time t: tracked beats for live recordings, a steady tempo otherwise
function beatAt(t) { const B = song.beats; if (!B) return t * (song.bpm || 120) / 60; if (t <= B[0]) return Math.max(0, 4 + (t - B[0]) / (B[1] - B[0])); let l = 0, h = B.length - 1; if (t >= B[h]) return 4 + h + (t - B[h]) / (B[h] - B[h - 1]); while (h - l > 1) { const m = l + h >> 1; B[m] <= t ? l = m : h = m; } return 4 + l + (t - B[l]) / (B[h] - B[l]); }
let gemA = 0, trainA = 0, sweep = 0, mote = 0;
function animate(dt, t, w) {
  if (playing) while (ptr < song.notes.length && song.notes[ptr].t <= t) { const n = song.notes[ptr++]; if (on[n.inst] && t - n.t < .25) hit(n); }
  let dirty = 0;
  for (const set of [KEY.whites, KEY.blacks]) for (const k of set) {
    const down = (k.end > t && (playing || off > 0)) || k.live > w; if (!down && k.x < .002 && k.heat < .004) { if (k.x || k.heat) { k.x = k.heat = 0; drawKey(k); dirty = 1; } continue; }
    if (down) { k.x = Math.min(1, k.x + dt * k.v * 3.2); k.heat = Math.max(k.heat * Math.exp(-dt * 1.6), .55); } else { k.x *= Math.exp(-dt * 22); k.heat *= Math.exp(-dt * 6); } drawKey(k); dirty = 1;
  }
  if (dirty) for (const m of [KEY.wm, KEY.bm]) m.instanceMatrix.needsUpdate = m.heat.needsUpdate = true;
  for (const i of ['guitar', 'bass', 'strings']) for (const s of neck[i].strings) {
    const held = s.end > t || s.live > w; s.amp *= Math.exp(-dt / (held ? s.tau : .06)); s.hot.value *= Math.exp(-dt / (held ? s.tau * 1.1 : .12)); if (!held) s.press *= Math.exp(-dt * 16);
    s.dot.scale.setScalar(Math.max(.001, s.press)); if (s.amp > .0012 || s.press > .01) { drawString(s, w); s.still = 0; } else if (!s.still) { s.amp = s.press = s.hot.value = 0; drawString(s, 0); s.still = 1; }
  }
  for (const k of DRUMS) {
    const d = kit[k], T = d.times; while (d.ptr < T.length && T[d.ptr].t <= t) d.ptr++;
    const a = w - d.t, nx = playing && on.drums && T[d.ptr] ? T[d.ptr].t - t : 9, amp = playing && T[d.ptr] ? .55 + .6 * T[d.ptr].v : .7, reb = clamp(a / .11), fall = clamp(nx / .1), ready = playing && on.drums && nx < 1.2 ? 1 : .55; d.uT.value = Math.min(a, 9);
    d.pv.rotation.x = Math.min(ss(reb) + .16 * Math.sin(PI * clamp(a / .06)), fall ** .55) * .7 * ready * amp - d.drop;
    if (d.cym) { const e = d.v * Math.exp(-a / (k === 'crash' ? .75 : k === 'ride' ? .5 : .16)) * (a > 3 ? 0 : 1), f = k === 'hat' ? 11 : 4.2, q = e * .2 * Math.sin(a * TAU * f * .5); d.top.rotation.x = q * Math.cos(d.a) + e * .03 * Math.sin(a * 31); d.top.rotation.z = q * Math.sin(d.a); if (d.low) d.top.position.y = d.y + .06 - .13 * Math.exp(-a / .1); }
    else if (a < .7) { const p = d.head.geometry.attributes.position, z = d.v * .2 * Math.exp(-a / .11), c = Math.cos(a * TAU * 15); p.setY(0, -z * c); for (let i = 1; i <= d.R; i++) { const y = -z * (c * J0(2.405 * i / d.R) + .4 * Math.cos(a * TAU * 26) * J0(5.52 * i / d.R) * (1 - (i / d.R) ** 4)); for (let j = 0; j < d.S; j++) p.setY(1 + (i - 1) * d.S + j, y); } p.needsUpdate = true; d.head.geometry.computeVertexNormals(); d.moving = 1; }
    else if (d.moving) { d.moving = 0; const p = d.head.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, 0); p.needsUpdate = true; d.head.geometry.computeVertexNormals(); }
  }
  const bt = playing || off ? beatAt(t) : 0; balance.amp = lerp(balance.amp || 0, playing ? (calm ? .5 : 1.5) : .12, 1 - Math.exp(-dt * 2.5)); const th = Math.sin((playing ? bt : w * .5) * PI) * balance.amp; balance.rotation.y = th; spiral.rotation.y = th * .5; spiral.scale.x = spiral.scale.z = 1 + th * .04;
  // The train is scenery: a slow, even sweep (one tooth every four beats, tempo folded into 70..140), eased in and out with playback
  let tempo = song.bpm || 120; while (tempo >= 140) tempo /= 2; while (tempo < 70) tempo *= 2; sweep = lerp(sweep, playing ? 1 : 0, 1 - Math.exp(-dt * 1.6)); trainA += dt * sweep * tempo / 60 / 4 * TAU / MAIN.n * (calm ? .3 : 1); turnTrain(trainA); turnDeep(dt); wheelA.array[0] = w1.a; wheelA.array[1] = w2.a; wheelA.array[2] = w5.a; wheelA.array[3] = w3.a;
  gemA += dt * (calm ? .02 : .06); U.gemRot.value = gem.rotation.y = gemA; hub.intensity *= Math.exp(-dt * 7);
  U.photon.value = lerp(U.photon.value, 1 + clamp(hub.intensity / 40) * 1.1, 1 - Math.exp(-dt * 16)); sunSway(w); hand.rotation.y = lerp(hand.rotation.y, -(A0 + ARC * clamp(t / song.dur)), 1 - Math.exp(-dt * 9));      // flies back when a loop starts again
  pulses.forEach((p, i) => { p.r += dt * 34; p.a *= Math.exp(-dt * 1.7); pulseR.array[i] = p.r; pulseA.array[i].set(p.c.r, p.c.g, p.c.b).multiplyScalar(p.r < 80 ? p.a : 0); });
  if ((mote += dt * (playing ? 14 : 7) * FX) > 1) { mote -= 1; const a = lerp(deg(88), deg(184), Math.random()), [x, z] = pol(rnd(3, 30), a); spark(x, rnd(.5, 4), z, rnd(.5), rnd(.1, .6), rnd(.5), rnd(3, 6), Math.random() > .6 ? TINT.bass : TINT.piano, .8, rnd(.06, .16)); }
  animEnsemble(dt, t, w); drawVox(t, dt); U.time.value = w - base; if (qDirty) { PA.needsUpdate = PB.needsUpdate = PC.needsUpdate = true; qDirty = 0; }
}
const sunSway = w => { const s = calm ? 0 : Math.sin(w * .21) * .09, c = calm ? 0 : Math.cos(w * .17) * .07; U.sun.value.set(sunDir.x + s, sunDir.y, sunDir.z + c).normalize(); };

/* ───────── view: the arbor stays pinned to the top-left corner ───────── */
const view = { yaw: .16, pitch: .5, zoom: 1, ty: .16, tp: .5, tz: 1, px: 0, py: 0, dist: 60 }, V3 = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ray = new THREE.Raycaster(), V2 = new THREE.Vector2(), P = new THREE.Vector3();
function place(yaw, pitch, d) {
  const s = Math.sin(pitch); cam.position.set(Math.sin(yaw) * s * d, Math.cos(pitch) * d, Math.cos(yaw) * s * d); cam.up.set(-Math.sin(yaw), .001, -Math.cos(yaw)); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  ray.setFromCamera(V2.set(-1.015, 1.03), cam); plane.constant = 0; if (ray.ray.intersectPlane(plane, P)) cam.position.sub(P).add(V3.set(1.2, 0, 1.2)); cam.updateMatrixWorld();
}
function fit() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); let lo = 15, hi = 260;
  for (let i = 0; i < 26; i++) { const d = (lo + hi) / 2; place(.16, .5, d); let ok = 1; for (let k = 0; k <= 12; k++) { const [x, z] = pol(w / h < 1.35 && w > 560 ? 27.5 : 26.7, lerp(A0, A1, k / 12)); V3.set(x, 0, z).project(cam); if (V3.x > .985 || V3.y < -.985) ok = 0; } if (ENS.want) { dialAt(); if (Math.hypot(ENS.C.x, ENS.C.z) < 44.4) ok = 0; } ok ? hi = d : lo = d; } view.dist = hi; place(.16, .5, hi); dialAt(); ENS.gemOut = Math.hypot(ENS.C.x - GEM.seats[0].x, ENS.C.z - GEM.seats[0].z) < 14.8;
  DEEP.seen = DEEP.list.filter(g => { V3.set(g.x, g.top, g.z).project(cam); return Math.abs(V3.x) < 1.1 && Math.abs(V3.y) < 1.1 && Math.hypot(g.x, g.z) + g.r > 34 && !(ENS.want && Math.hypot(g.x - ENS.C.x, g.z - ENS.C.z) + g.r < 14); }); if (!DEEP.seen.length) DEEP.seen = DEEP.list;
  const hud = $('hud').style, phone = w <= 560; if (ENS.want && !phone) { V3.set(ENS.C.x - ENS.R - .4, ENS.y, ENS.C.z - 1).project(cam); hud.right = 'auto'; hud.left = Math.max(12, (V3.x + 1) / 2 * w - $('hud').offsetWidth - 10) + 'px'; } else hud.right = hud.left = '';
}
// where the second dial's centre goes: just outside the lower right corner (above the panel on phones)
function dialAt() { const y = innerWidth <= 560 ? -1 + 2 * ($('hud').offsetHeight + 14) / innerHeight : -1; ray.setFromCamera(V2.set(1, y), cam); plane.constant = -ENS.y; if (ray.ray.intersectPlane(plane, P)) ENS.C.set(P.x + .9, 0, P.z + .9); }
addEventListener('resize', fit); fit();
function look(dt) { const e = 1 - Math.exp(-dt * 7); view.yaw = lerp(view.yaw, view.ty + (calm ? 0 : view.px * .05), e); view.pitch = lerp(view.pitch, clamp(view.tp + (calm ? 0 : view.py * .035), .02, 1.05), e); view.zoom = lerp(view.zoom, view.tz, e); place(view.yaw, view.pitch, view.dist * view.zoom); U.right.value.setFromMatrixColumn(cam.matrixWorld, 0); U.up.value.setFromMatrixColumn(cam.matrixWorld, 1); }
function pick(e) {
  ray.setFromCamera(V2.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam); const at = y => { plane.constant = -y; return ray.ray.intersectPlane(plane, P) && { x: P.x, z: P.z, r: Math.hypot(P.x, P.z), a: (Math.atan2(P.x, -P.z) + TAU) % TAU }; };
  if (ENS.want) { const e = at(ENS.y + .6), x = e.x - ENS.g.position.x, z = e.z - ENS.g.position.z, r = Math.hypot(x, z); let a = Math.atan2(x, -z); if (r < 13) { if (a < ENS.B0 || a > ENS.B1) return; if (r > 9.4) return { inst: 'mallets', p: ENS.P0 + clamp((a - ENS.B0) / ENS.step | 0, 0, ENS.bars.length - 1) }; if (r > 6.1) { const nk = neck.strings; let s = nk.strings[0]; for (const q of nk.strings) if (Math.abs(q.r - r) < Math.abs(s.r - r)) s = q; let f = 0; while (f < nk.frets && nk.at(f) < a) f++; if (f > 21) f = 0; return { inst: 'strings', s: s.i, f, p: s.p + f }; } if (r > 3.1) { let k = 0; while (k < 11 && ENS.hole(k) < a) k++; return { inst: 'winds', p: 70 + k }; } return; } }
  let q = at(1.35); if (!q) return; for (const k of DRUMS) { const d = kit[k]; if (Math.hypot(q.x - d.x, q.z - d.z) < d.r) return { inst: 'drums', p: k }; }
  q = at(.62); if (q.a < A0 || q.a > A1) return; if (q.r > Rg.t0 && q.r < Rg.t1 + .2) return { seek: (q.a - A0) / ARC }; if (q.r > Rg.v0 && q.r < Rg.v1) return { inst: 'vocals', p: Math.round(lerp(song.lo, song.hi, clamp((q.r - Rg.v0 - .35) / (Rg.v1 - Rg.v0 - .7)))) };
  if (q.r > KEY.r0 && q.r < KEY.r1) { if (q.r < Rg.p0 + 2.85) for (const k of KEY.blacks) if (Math.abs(q.a - k.a) < KEY.step * .3) return { inst: 'piano', p: k.p }; return { inst: 'piano', p: KEY.whites[clamp((q.a - A0) / KEY.step | 0, 0, 51)].p }; }
  for (const inst of ['guitar', 'bass']) { const nk = neck[inst]; if (q.r > nk.r0 - .1 && q.r < nk.r1 + .1) { let s = nk.strings[0]; for (const x of nk.strings) if (Math.abs(x.r - q.r) < Math.abs(s.r - q.r)) s = x; let f = 0; while (f < nk.frets && fretA(f) < q.a) f++; if (q.a > fretA(nk.frets)) f = 0; return { inst, s: s.i, f, p: s.p + f }; } }
}
function strike(h, v = .82) { audio(); const n = { d: h.inst === 'piano' ? .9 : h.inst === 'vocals' ? .45 : h.inst === 'strings' || h.inst === 'winds' ? .7 : 1.1, v, drive: 0, ...h, t: 0 }; band.play(n.inst === 'vocals' && VOX.list.some(q => q.silent) ? { ...n, inst: 'mallets' } : n); hit(n, true); }
const downs = new Map();
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); const h = pick(e), d = { x: e.clientX, y: e.clientY, h, key: '' }; downs.set(e.pointerId, d); if (h?.inst) { strike(h); d.key = h.inst + h.p + (h.s ?? ''); } else if (h) seek(h.seek * song.dur); });
canvas.addEventListener('pointermove', e => {
  const d = downs.get(e.pointerId); view.px = e.clientX / innerWidth * 2 - 1; view.py = e.clientY / innerHeight * 2 - 1; if (!d) { canvas.classList.toggle('play', !!pick(e)); return; }
  if (d.h?.inst && downs.size === 1) { const h = pick(e), key = h?.inst && h.inst + h.p + (h.s ?? ''); if (key && key !== d.key && h.inst === d.h.inst) strike(h, .7); if (key) d.key = key; }
});
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => downs.delete(e.pointerId));

/* ───────── panel ───────── */
const showParts = keys => { $('parts').innerHTML = keys.map(k => `<button id="p-${k}" data-k="${k}" aria-pressed="${!!on[k]}" style="--k:#${TINT[k].clone().getHexString()}">${label[k]}</button>`).join(''); $('parts').style.gridTemplateColumns = `repeat(${keys.length > 5 ? 4 : keys.length},minmax(0,1fr))`; };
$('parts').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k; on[k] = on[k] ? 0 : 1; b.setAttribute('aria-pressed', !!on[k]); if (song.tracks && !song.tracks.some(t => t.role === k)) msg(on[k] ? '' : `${label[k]} has no track of its own here, so only its motion stops.`); applyVol(); };
$('play').onclick = toggle; $('vol').oninput = applyVol; $('jskip').onclick = () => { stopSplit(); $('sub').textContent = song.sub = 'Rough version'; }; $('open').onclick = () => $('file').click(); $('ask').onclick = () => $('help').showModal();
const fold = open => { $('extra').hidden = !open; $('more').textContent = open ? 'Less' : 'More'; $('more').setAttribute('aria-expanded', open); fit(); }; $('more').onclick = () => fold($('extra').hidden);   // start folded where the panel would cover the vocal ring
let drag = false; $('seek').oninput = e => { drag = true; $('now').textContent = fmt(e.target.value / 1000 * song.dur); }; $('seek').onchange = e => { drag = false; seek(e.target.value / 1000 * song.dur); };
addEventListener('keydown', e => { if ($('help').open || e.ctrlKey || e.metaKey) return; if (e.code === 'Space' && !/BUTTON/.test(e.target.tagName)) { e.preventDefault(); toggle(); } else if (/^Arrow(Left|Right)$/.test(e.code) && e.target.type !== 'range') seek(now() + (e.code === 'ArrowRight' ? 5 : -5)); });
$('file').onchange = e => { load([...e.target.files]); e.target.value = ''; };
addEventListener('dragover', e => { e.preventDefault(); $('drop').classList.add('on'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').classList.remove('on'); });
addEventListener('drop', e => { e.preventDefault(); $('drop').classList.remove('on'); load([...e.dataTransfer.files]); });
// .repeater: 'RPTR', uint32 header length, JSON { title, sub, files: [{ name, size }] }, then the files back to back
async function unpack(f) {
  const head = await f.slice(0, 8).arrayBuffer(), v = new DataView(head); if (head.byteLength < 8 || v.getUint32(0) !== 0x52505452) throw Error('That is not a Repeater pack.');
  const n = v.getUint32(4, true), meta = JSON.parse(await f.slice(8, 8 + n).text()); let o = 8 + n; return { meta, files: meta.files.map(q => { const x = new File([f.slice(o, o + q.size)], q.name); o += q.size; return x; }) };
}
// One mixed song. It starts playing at once from a quick listen; the crew of workers splits it behind the scenes, and the finished parts take over mid-song.
let splitter, busy = false, jobId = 0;
const stopSplit = () => { splitMix.calm?.(); jobId++; if (busy) { splitter?.terminate(); splitter = null; } busy = false; $('job').hidden = true; };
// Six parts on this computer's own graphics card. Only tools/repeater_local.mjs turns it on; the published page never loads the worker or a model. See CLAUDE.md, `misc/repeater/`.
const SPLIT = window.REPEATER?.split ? window.REPEATER : null; let restTimer = 0;
async function splitMix(buffer) {
  clearTimeout(restTimer); const n = Math.ceil(buffer.duration * 44100), off = new OfflineAudioContext(2, n, 44100), src = off.createBufferSource(); src.buffer = buffer; src.connect(off.destination); src.start(); const id = jobId, pcm = await off.startRendering(); if (id !== jobId) throw Error('stopped'); const L = pcm.getChannelData(0).slice(), R = pcm.getChannelData(1).slice();
  splitter ||= new Worker(new URL('./split6-worker.js', import.meta.url), { type: 'module' }); const w = splitter, say = { split: 'Splitting into six parts', notes: 'Finding the notes' }; let t0 = 0, quiet = 0, seen = performance.now(), where = 'starting'; $('job').hidden = false; $('jskip').hidden = false; $('jbar').style.width = '0'; $('jtext').textContent = 'Getting ready';
  return new Promise((ok, no) => {
    const fail = text => { clearInterval(dog); if (splitter === w) splitter = null; w.terminate(); no(Error(text)); };
    // a watchdog: three silent minutes mean it is stuck. Time asleep does not count.
    const dog = setInterval(() => { const q = performance.now(); if (q - seen < 15000) quiet += q - seen; seen = q; if (quiet > 180000) fail(`no progress for 3 minutes (${where})`); }, 5000); splitMix.calm = () => clearInterval(dog);
    w.onerror = e => { e.preventDefault(); fail(e.message || 'the splitter did not start'); };
    w.onmessage = ({ data: d }) => { quiet = 0; if (d.error) fail(d.error); else if (d.result) { clearInterval(dog); restTimer = setTimeout(() => { if (splitter === w && !busy) { w.terminate(); splitter = null; } }, 180000); ok(d.result); }      // three idle minutes give the graphics memory back
      else if (d.load !== undefined) { $('jbar').style.width = d.load * 100 + '%'; $('jtext').textContent = `Loading the model, ${Math.round(d.load * d.mb)} of ${Math.round(d.mb)} MB`; } else if (d.warm) $('jtext').textContent = 'Warming up the graphics card'; else { where = say[d.stage]; t0 ||= performance.now(); const s = (performance.now() - t0) / 1000, left = d.p > .05 ? s / d.p * (1 - d.p) : 0; $('jbar').style.width = d.p * 100 + '%'; $('jtext').textContent = where + (left > 2 ? `, about ${left < 90 ? Math.ceil(left / 5) * 5 + ' s' : Math.round(left / 60) + ' min'}` : ''); } };
    w.postMessage({ song: { L, R, models: new URL(SPLIT.models, location.href).href } }, [L.buffer, R.buffer]);
  });
}
if (SPLIT) { const h = [...document.querySelectorAll('#help h3')].find(q => q.textContent === 'Your own song'); if (h) h.nextElementSibling.textContent = 'Open an mp3, flac, MP4 or similar. It plays at once from a quick listen. Meanwhile your graphics card separates vocals, drums, bass, guitar, piano and the rest, finds the notes in each, and the full version takes over mid-song. Each part can then be muted.'; }
// Swap song data under the playhead: new sources start on the same sample the old ones fade out
function adopt(next, sound = true) {
  if (!playing || !sound) { const at = off, was = playing; song = next; if (!was) { prep(); off = at; reset(at); } else { prep(); reset(now()); } return; }
  const T = ctx.currentTime + .15, old = sources; song = next; prep(); reset(now()); sources = []; playTracks(T, T - t0); for (const s of old) { s.fade.gain.setValueAtTime(1, T); s.fade.gain.linearRampToValueAtTime(0, T + .03); s.stop(T + .04); }
}
// Recordings go straight to the output: the instruments' own channels add a hall, a place and a level that are already in the recording
const lanes = {}, lane = k => { if (!(k in on)) return band.bus.other; if (!lanes[k]) { lanes[k] = ctx.createGain(); lanes[k].gain.value = on[k] ? 1 : 0; lanes[k].connect(band.bus.other); } return lanes[k]; };
function playTracks(T, from) { for (const tr of song.tracks) { if (from >= tr.buffer.duration) continue; const s = ctx.createBufferSource(), g = s.fade = ctx.createGain(); s.buffer = tr.buffer; g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(1, T + .03); s.connect(g); g.connect(lane(tr.role)); s.start(T, from); sources.push(s); } }
// Finished transcriptions are remembered (notes only, a few hundred kB each), so the same file is ready at once next time
const shelf = () => new Promise((ok, no) => { const q = indexedDB.open('repeater', 1); q.onupgradeneeded = () => q.result.createObjectStore('songs'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const songKey = b => { const x = b.getChannelData(0); let h = 2166136261; for (let i = 0; i < x.length; i += Math.max(1, x.length / 20000 | 0)) h = Math.imul(h ^ (x[i] * 32767 | 0), 16777619); return `4:${x.length}:${h >>> 0}`; };
async function recall(key) { try { const db = await shelf(); return await new Promise(ok => { const q = db.transaction('songs').objectStore('songs').get(key); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); }); } catch { return null; } }
async function remember(key, val) { try { const db = await shelf(), st = db.transaction('songs', 'readwrite').objectStore('songs'); st.put({ ...val, at: Date.now() }, key); const q = st.getAllKeys(), v = st.getAll(); v.onsuccess = () => { const all = q.result.map((k, i) => [k, v.result[i].at || 0]).sort((a, b) => b[1] - a[1]); for (const [k] of all.slice(40)) st.delete(k); }; } catch { } }
const heardAs = q => { const names = []; for (const n of q.names) if (!names.some(m => m.toLowerCase().includes(n.toLowerCase()) || n.toLowerCase().includes(m.toLowerCase()))) names.push(n); return `${names.length ? names.slice(0, 3).join(', ') : 'Split into parts'}${q.beats ? ` · ${Math.round(q.bpm)} BPM` : ''}`.replace(/^./, c => c.toUpperCase()); };
const plain = N => N.map(({ inst, t, d, p, v }) => ({ inst, t, d, p, v }));
async function playMix(buffer, title) {
  const id = ++jobId, key = songKey(buffer), known = await recall(key), base = { title, dur: buffer.duration, tracks: [{ role: 'mix', buffer }] }, full = q => { const notes = plain(q.notes).sort((a, b) => a.t - b.t); linkVocals(notes); return { ...base, notes, sub: heardAs(q), bpm: q.bpm, beats: q.beats }; };
  let why = !SPLIT ? '' : !(isGPU || params.has('ep')) ? 'this browser is not using a WebGPU graphics card' : buffer.duration < 6 ? 'it is shorter than 6 seconds' : buffer.duration > 780 ? 'it is longer than 13 minutes' : '';
  song = known ? full(known) : { ...base, notes: [], sub: 'First listen…', bpm: 120 }; off = 0; prep(); loading = false; start(); let done = !!known;
  if (!known) analyse(buffer, 'mix').then(notes => { if (id !== jobId || done) return; notes.sort((a, b) => a.t - b.t); adopt({ ...base, notes, sub: SPLIT && !why ? 'Rough version for now' : 'Full mix · rough transcription', bpm: tempoOf(notes) }, false); }).catch(() => { });
  if (!SPLIT || why) { if (why) msg(`Not split into parts: ${why}. This is the rough version.`); return; }
  busy = true;
  try {
    const o = await splitMix(buffer); if (id !== jobId) return; done = true; const next = full(o); next.tracks = Object.keys(o.stems).map(k => { const ch = o.stems[k], b = ctx.createBuffer(ch.length, ch[0].length, 44100); ch.forEach((x, c) => b.copyToChannel(x, c)); delete o.stems[k]; return { role: k === 'other' ? o.leadInst || k : k, buffer: b }; });
    adopt(next); remember(key, { notes: plain(o.notes), names: o.names, bpm: o.bpm, beats: o.beats }); window.__took = o.took; $('jtext').textContent = `Ready in ${Math.round(o.took)} s${o.bits === 16 ? '' : ' (full precision)'}`; $('jbar').style.width = '100%'; $('jskip').hidden = true; setTimeout(() => { if (id === jobId) $('job').hidden = true; $('jskip').hidden = false; }, 4000);
  } catch (e) { if (id === jobId) { why = 'failed'; if (!known) $('sub').textContent = song.sub = 'Full mix · rough transcription'; $('job').hidden = true; msg(known ? '' : `Could not split this one (${e.message}), so this is the rough version.`); } } finally { if (id === jobId) busy = false; }
}
async function load(files) {
  if (!files.length || loading) return; stopSplit(); if (playing) pause(true); loading = true; let meta; const base = f => f.name.replace(/\.[^.]+$/, '');
  try {
    const pack = files.find(f => /\.repeater$/i.test(f.name)); if (pack) { msg(`Opening ${pack.name}…`); ({ files, meta } = await unpack(pack)); }
    const mids = files.filter(f => /\.midi?$/i.test(f.name)), auds = files.filter(f => !mids.includes(f)); let next = mids.length ? parseMidi(await mids[0].arrayBuffer(), base(mids[0])) : null;
    if (auds.length) {
      audio(); const tracks = [], notes = []; let bad = 0;
      for (const [i, f] of auds.entries()) {
        msg(`Listening to ${f.name} (${i + 1} of ${auds.length})…`); let buffer; try { buffer = await ctx.decodeAudioData(await f.arrayBuffer()); } catch { bad++; continue; }
        const role = roleOf(f.name);
        if (!next && auds.length === 1 && role === 'mix') { msg(''); await playMix(buffer, base(f)); return; }
        tracks.push({ role, buffer }); if (!next) notes.push(...await analyse(buffer, role));
      }
      if (!tracks.length) throw Error('That audio could not be decoded. It may have no sound track. Try mp3, wav or flac.');
      notes.sort((a, b) => a.t - b.t); linkVocals(notes); const dur = Math.max(...tracks.map(t => t.buffer.duration)), nm = auds.length > 1 && !next ? 'Stems' : base(auds[0]);
      next = next ? { ...next, title: base(auds[0]), sub: 'Audio with MIDI motion', dur: Math.max(dur, next.dur), tracks } : { title: nm, sub: tracks.length > 1 ? `${tracks.length} stems · transcribed` : 'Full mix · rough transcription', dur, bpm: tempoOf(notes), notes, tracks };
      msg(bad ? `${bad} file(s) could not be decoded and were skipped.` : '');
    } else msg('');
    if (meta) { if (Array.isArray(meta.beats) && meta.beats.length > 8) { next.beats = meta.beats.map(Number); next.grid = false; } next.title = String(meta.title || next.title); next.sub = String(meta.sub || next.sub); }
    song = next; off = 0; prep(); loading = false; start();
  } catch (e) { msg(e.message || 'That file could not be opened.'); } finally { loading = false; }
}
function tempoOf(notes) { const d = notes.filter(n => n.inst === 'drums').map(n => n.t); if (d.length < 16) return 120; let best = 120, bs = -1; for (let b = 80; b <= 190; b++) { const p = 60 / b; let re = 0, im = 0; for (const t of d) { re += Math.cos(t / p * TAU); im += Math.sin(t / p * TAU); } const s = Math.hypot(re, im); if (s > bs) { bs = s; best = b; } } return best; }

/* ───────── loop ───────── */
prep(); let last = clock(), lastT = 0, shown = -1, slow = 0, fr = 0;
if (params.has('test')) window.__w = { deep: DEEP, GLASS, setEco, photons, sun, adopt, ENS, fit, gearOutline, train, MAIN, turnTrain, GEM, U, glowN, sun, hub, scene, cam, post, get song() { return song; }, seek, start, pause, now, view, kit, KEY, neck, renderer, load, hit, look, animate, pick, THREE, get band() { return band; }, get ctx() { return ctx; } };
// While a song is being split the picture steps back: fewer pixels, fewer frames, a quarter of the photons, shadows every fourth frame.
// A paused dial barely redraws at all, so nearly the whole GPU goes to the splitter.
let drawn = 0, eco = false, keepRatio = 1, touched = -9, frames = 0;
const stir = () => { touched = clock(); }; for (const t of ['pointerdown', 'keydown']) addEventListener(t, stir, true); addEventListener('resize', stir);
function setEco(on) { eco = on; if (on) keepRatio = renderer.getPixelRatio(); renderer.setPixelRatio(on ? Math.min(keepRatio, 1) : keepRatio); for (const [i, m] of photons.entries()) m.geometry.instanceCount = on ? NP[i] >> 2 : NP[i]; U.eco.value = on ? 4 : 1; sun.shadow.autoUpdate = !on; sun.shadow.needsUpdate = true; slow = 0; fr = 0; fit(); stir(); }
renderer.setAnimationLoop(() => {
  if (busy !== eco) setEco(busy);
  if (eco) { const q = performance.now(), lively = playing || clock() - touched < 1.5; if (q - drawn < (lively ? 40 : 700)) return; drawn = q; if (++frames % 4 === 0) sun.shadow.needsUpdate = true; }
  const w = clock(), raw = w - last, dt = Math.min(.05, raw); last = w; let t = now(playing ? lat() : 0); if (playing && !song.loop && now() >= song.dur) { pause(true); reset(0); t = 0; } if (song.loop && t < lastT - song.dur / 2) reset(0); lastT = t;
  if (!params.has('test') && !document.hidden && !busy && ++fr > 90) { slow = raw > .026 ? slow + 1 : Math.max(0, slow - 1); const pr = renderer.getPixelRatio(); if (slow > 50 && pr > .8) { renderer.setPixelRatio(Math.max(.8, pr * .8)); fit(); slow = 0; } else if (slow > 50 && DEEP.on) { DEEP.set(0); slow = 0; } }   // keep it smooth on weak GPUs
  look(dt); animate(dt, t, w); post.render();
  const s = t * 4 | 0; if (s !== shown && !drag) { shown = s; $('now').textContent = fmt(t); $('seek').value = t / song.dur * 1000; }
});
msg('');
loadBank();
