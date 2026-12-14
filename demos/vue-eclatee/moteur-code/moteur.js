// Moteur 4 cylindres en ligne, générique (aucune marque), construit en géométries three.js pour la vue éclatée.
// Unité : 1 = 10 cm. Axe X = vilebrequin (avant = +X, côté distribution), Y = haut, Z+ = admission, Z- = échappement.
import { THREE, mergeGeometries, toCreasedNormals, createExplodedView } from '../shell/shell.js';

const { Shape, Path, Vector2, Vector3 } = THREE;
const PI = Math.PI;
const XS = [-1.38, -.46, .46, 1.38];          // axes des cylindres
const JX = [-1.84, -.92, 0, .92, 1.84];       // paliers
const PH = [1, -1, -1, 1], THROW = .45, ROD = 1.45, CAMY = 3.46, CAMZ = .38, TX = 2.45;
const pinY = i => PH[i] * THROW, gudY = i => pinY(i) + ROD;

// ---------- Textures procédurales (grain de fonderie, micro-rayures), sans fichier ----------
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function noiseTex(size, octs, lo, hi, seed, rep) {
  const r = rng(seed), c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), im = g.createImageData(size, size);
  const acc = new Float32Array(size * size); let amp = 1, tot = 0;
  for (const per of octs) { const grid = Float32Array.from({ length: per * per }, r);
    for (let y = 0; y < size; y++) { const gy = y / size * per, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy), y1 = (y0 + 1) % per;
      for (let x = 0; x < size; x++) { const gx = x / size * per, x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx), x1 = (x0 + 1) % per;
        const a = grid[y0 * per + x0], b = grid[y0 * per + x1], cc = grid[y1 * per + x0], d = grid[y1 * per + x1];
        acc[y * size + x] += amp * ((a + (b - a) * sx) + ((cc + (d - cc) * sx) - (a + (b - a) * sx)) * sy); } }
    tot += amp; amp *= .62; }
  for (let i = 0; i < acc.length; i++) { const v = (lo + (hi - lo) * acc[i] / tot) * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 4; return t;
}
const TX_CAST = noiseTex(256, [16, 48, 128, 256], .62, 1, 11, 1.4);
const TX_FINE = noiseTex(256, [32, 128, 256], .78, 1, 23, 2.5);

// ---------- Matériaux PBR ----------
const phys = o => new THREE.MeshPhysicalMaterial(o);
const M = {
  fonte: phys({ color: '#5a5d62', metalness: .62, roughness: .7, bumpMap: TX_CAST, bumpScale: .9, roughnessMap: TX_CAST }),
  fonteU: phys({ color: '#9a9ea4', metalness: .9, roughness: .3, bumpMap: TX_FINE, bumpScale: .4 }),
  alu: phys({ color: '#b3b7bc', metalness: .92, roughness: .44, bumpMap: TX_CAST, bumpScale: .45, roughnessMap: TX_CAST }),
  aluU: phys({ color: '#dfe2e6', metalness: 1, roughness: .2, bumpMap: TX_FINE, bumpScale: .25 }),
  acier: phys({ color: '#8b8f95', metalness: 1, roughness: .36, bumpMap: TX_FINE, bumpScale: .6 }),
  poli: phys({ color: '#e4e6e9', metalness: 1, roughness: .1 }),
  sombre: phys({ color: '#34373b', metalness: .85, roughness: .4, bumpMap: TX_FINE, bumpScale: .5 }),
  caout: phys({ color: '#18181a', metalness: 0, roughness: .78, bumpMap: TX_FINE, bumpScale: 1.2 }),
  plast: phys({ color: '#202124', metalness: 0, roughness: .52, bumpMap: TX_CAST, bumpScale: .35, clearcoat: .25, clearcoatRoughness: .5 }),
  laque: phys({ color: '#2b2e34', metalness: .55, roughness: .38, clearcoat: 1, clearcoatRoughness: .14, bumpMap: TX_FINE, bumpScale: .3 }),
  echap: phys({ color: '#ffffff', vertexColors: true, metalness: 1, roughness: .34, bumpMap: TX_CAST, bumpScale: .35 }),
  ceram: phys({ color: '#efeae0', metalness: 0, roughness: .26, clearcoat: .7, clearcoatRoughness: .1 }),
  joint: phys({ color: '#868a90', metalness: .92, roughness: .34, bumpMap: TX_FINE, bumpScale: .5 }),
  filtre: phys({ color: '#1e3150', metalness: .35, roughness: .34, clearcoat: 1, clearcoatRoughness: .1 }),
  aluL: phys({ color: '#b9bdc2', metalness: .92, roughness: .36 }),
  jaune: phys({ color: '#e3a72a', metalness: 0, roughness: .4, clearcoat: .5 }),
};

// ---------- Outils de géométrie ----------
function rr(p, w, h, r, cx = 0, cy = 0) { const x = cx - w / 2, y = cy - h / 2;
  p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.absarc(x + w - r, y + r, r, -PI / 2, 0); p.lineTo(x + w, y + h - r); p.absarc(x + w - r, y + h - r, r, 0, PI / 2);
  p.lineTo(x + r, y + h); p.absarc(x + r, y + h - r, r, PI / 2, PI); p.lineTo(x, y + r); p.absarc(x + r, y + r, r, PI, PI * 1.5); return p; }
const rrS = (...a) => rr(new Shape(), ...a), rrP = (...a) => rr(new Path(), ...a);
const circN = r => Math.round(clampN(r * 110, 14, 56));
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
function hull(pts) { pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = []; for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of pts.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1)); }
const circPts = (cx, cy, r, n = 64, a0 = 0, a1 = PI * 2) => Array.from({ length: n }, (_, i) => { const a = a0 + (a1 - a0) * i / (a1 - a0 >= PI * 2 - 1e-6 ? n : n - 1); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
const polyS = pts => { const s = new Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return s; };
const polyP = pts => { const s = new Path(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return s; };
// cercles en polygones réguliers : finesse selon le rayon, indépendante des arrondis des rectangles
const circP = (cx, cy, r, n = circN(r)) => polyP(circPts(cx, cy, r, n));
const circS = (cx, cy, r, n = circN(r)) => polyS(circPts(cx, cy, r, n));
function gearS(rRoot, rTip, n, hole) { const s = new Shape(), pts = [];
  for (let i = 0; i < n; i++) { const a = i / n * PI * 2, w = PI * 2 / n;
    for (const [f, r] of [[0, rRoot], [.18, rRoot], [.32, rTip], [.58, rTip], [.72, rRoot]]) pts.push([Math.cos(a + f * w) * r, Math.sin(a + f * w) * r]); }
  pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); if (hole) s.holes.push(circP(0, 0, hole)); return s; }
// extrusion biseautée, épaisseur exacte [0, depth] le long de Z, normales lissées sur les arrondis et vives sur les arêtes
function ext(shape, depth, b = .02, cs = 6, bs = 2) { cs = Math.min(cs, 6); bs = Math.min(bs, 3);
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(.002, depth - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: bs, curveSegments: cs });
  g.translate(0, 0, b); return toCreasedNormals(g, 34 * PI / 180); }
const upY = (g, y0 = 0) => g.rotateX(-PI / 2).translate(0, y0, 0);     // forme (x, -z), épaisseur vers +Y
const alongX = (g, x0 = 0) => g.rotateY(PI / 2).translate(x0, 0, 0);   // forme (-z, y), épaisseur vers +X
// tour (profil [rayon, hauteur]) avec micro-chanfreins pour accrocher la lumière sur les arêtes
function crisp(pts, b = .012) { const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], [cx, cy] = pts[i + 1];
    const l1 = Math.hypot(bx - ax, by - ay), l2 = Math.hypot(cx - bx, cy - by), u1 = [(bx - ax) / l1, (by - ay) / l1], u2 = [(cx - bx) / l2, (cy - by) / l2];
    const turn = Math.abs(u1[0] * u2[1] - u1[1] * u2[0]); const bb = Math.min(b, l1 / 4.5, l2 / 4.5);
    if (turn < .25 || bb < .0025) { out.push(pts[i]); continue; }
    out.push([bx - u1[0] * bb * 2, by - u1[1] * bb * 2], [bx - u1[0] * bb, by - u1[1] * bb], [bx + u2[0] * bb, by + u2[1] * bb], [bx + u2[0] * bb * 2, by + u2[1] * bb * 2]); }
  out.push(pts[pts.length - 1]); return out; }
const lathe = (pts, seg = 48, b = .012) => new THREE.LatheGeometry(crisp(pts, b).map(([r, y]) => new Vector2(Math.max(0, r), y)), seg);
const latheX = (pts, seg, b) => lathe(pts, seg, b).rotateZ(-PI / 2);   // axe du tour = X (la « hauteur » du profil devient x)
const hex = (r, h, y = 0) => toCreasedNormals(new THREE.CylinderGeometry(r, r, h, 6).translate(0, y, 0), .5);
const tube = (pts, r, seg = 40, rs = 16) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new Vector3(...p))), seg, r, rs, false);
function prep(g, color) { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (color && !g.attributes.color) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(color, i * 3); g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); }
  if (!color && g.attributes.color) g.deleteAttribute('color'); return g; }
// un groupe = une maille fusionnée par matériau (peu d'appels de dessin)
function grp(...pairs) { const o = new THREE.Group(); for (const [m, list] of pairs) { if (!list.length) continue; const col = m.vertexColors;
  o.add(new THREE.Mesh(mergeGeometries(list.map(g => prep(g, col ? (g.userData.col || [.6, .6, .62]) : null))), m)); } return o; }
// répétitions instanciées (pistons, bielles, bougies, bobines)
function inst(geoms, m, pos) { const g = mergeGeometries(geoms.map(x => prep(x))), im = new THREE.InstancedMesh(g, m, pos.length), m4 = new THREE.Matrix4();
  pos.forEach((p, i) => im.setMatrixAt(i, m4.makeTranslation(...p))); im.computeBoundingBox(); im.computeBoundingSphere(); return im; }
const group = (...ch) => { const o = new THREE.Group(); ch.forEach(c => o.add(c)); return o; };

// ================= Pièces =================
function bloc() {
  const cast = [], mach = [], st = [], ylw = [];
  const up = rrS(4.1, 1.56, .14); XS.forEach(x => up.holes.push(circP(x, 0, .45)));
  cast.push(upY(ext(up, 1.85, .035), .25));                                                  // fût des cylindres, alésages traversants
  for (const x of XS) for (const s of [-1, 1]) cast.push(lathe([[0, .42], [.34, .42], [.42, .52], [.42, 1.98], [.36, 2.06], [0, 2.06]], 32).scale(1, 1, .4).translate(x, 0, s * .78)); // bossages des chemises d'eau
  const dk = rrS(4.16, 1.62, .12); XS.forEach(x => dk.holes.push(circP(x, 0, .43)));
  JX.forEach(x => [-1, 1].forEach(s => dk.holes.push(circP(x, s * .64, .055))));
  [-.92, 0, .92].forEach(x => [-1, 1].forEach(s => dk.holes.push(circP(x, s * .44, .04))));
  mach.push(upY(ext(dk, .15, .018), 2.1));                                                  // plan de joint usiné
  XS.forEach(x => mach.push(lathe([[.455, 2.1], [.43, 2.1], [.43, .25], [.455, .25]], 48, .004).translate(x, 0, 0))); // chemises
  for (const s of [-1, 1]) cast.push(alongX(ext(polyS([[.7 * s, .3], [.95 * s, .3], [.95 * s, .36], [.78 * s, .64], [.7 * s, .64]]), 4.1, .015), -2.05));
  const sk = rrS(4.16, 1.9, .16); sk.holes.push(rrP(3.86, 1.6, .1)); cast.push(upY(ext(sk, .9, .03), -.6)); // carter-cylindres
  const rail = rrS(4.3, 2.06, .18); rail.holes.push(rrP(3.86, 1.6, .1)); mach.push(upY(ext(rail, .08, .015), -.6));
  JX.forEach(x => { const s = new Shape(); s.moveTo(-.82, 0); s.lineTo(-.27, 0); s.absarc(0, 0, .27, PI, 0, true); s.lineTo(.82, 0); s.lineTo(.82, .32); s.lineTo(-.82, .32); s.closePath();
    cast.push(alongX(ext(s, .18, .012), x - .09)); });                                         // cloisons de paliers
  const a = new Vector3(0, -.45, 1).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), a);
  cast.push(lathe([[0, 0], [.32, 0], [.32, .14], [.27, .2], [0, .2]], 36).applyQuaternion(q).translate(-1.0, .1, .86)); // support de filtre
  for (const x of [-1.6, -.8, .8, 1.6]) cast.push(upY(ext(rrS(.08, .12, .03), .78, .012), -.5).translate(x, 0, 1.0), upY(ext(rrS(.08, .12, .03), .78, .012), -.5).translate(x, 0, -1.0)); // nervures
  st.push(tube([[-1.9, -.3, -.98], [-1.9, 1.0, -1.03], [-1.92, 2.3, -1.12], [-1.92, 3.05, -1.16]], .035, 40, 10));  // jauge à huile
  ylw.push(new THREE.TorusGeometry(.09, .03, 10, 28).translate(-1.92, 3.17, -1.16), lathe([[0, 3.02], [.05, 3.02], [.05, 3.1], [0, 3.1]], 16).translate(-1.92, 0, -1.16));
  return grp([M.fonte, cast], [M.fonteU, mach], [M.acier, st], [M.jaune, ylw]);
}
function chapeaux() { const c = [], b = [];
  JX.forEach(x => { const s = new Shape(); s.moveTo(-.5, -.45); s.lineTo(.5, -.45); s.lineTo(.5, 0); s.lineTo(.27, 0); s.absarc(0, 0, .27, 0, PI, true); s.lineTo(-.5, 0); s.closePath();
    c.push(alongX(ext(s, .18, .014), x - .09)); [-1, 1].forEach(z => b.push(hex(.055, .07, -.485).translate(x, 0, z * .37))); });
  return grp([M.fonteU, c], [M.acier, b]);
}
function joint() { const s = rrS(4.12, 1.6, .12); XS.forEach(x => s.holes.push(circP(x, 0, .455))); JX.forEach(x => [-1, 1].forEach(z => s.holes.push(circP(x, z * .64, .06))));
  [-.92, 0, .92].forEach(x => [-1, 1].forEach(z => s.holes.push(circP(x, z * .44, .045))));
  const g = [upY(ext(s, .045, .008), 2.25)]; XS.forEach(x => g.push(new THREE.TorusGeometry(.47, .018, 8, 56).rotateX(PI / 2).scale(1, .6, 1).translate(x, 2.295, 0)));
  return grp([M.joint, g]);
}
function culasse() { const al = [], mu = [];
  const s = rrS(4.0, 1.6, .1); XS.forEach(x => s.holes.push(circP(x, 0, .12))); al.push(upY(ext(s, .85, .035), 2.3));
  for (const z of [-1, 1]) al.push(upY(ext(rrS(3.92, .08, .03), .07, .015), 2.42).translate(0, 0, z * .8), upY(ext(rrS(3.92, .08, .03), .07, .015), 2.88).translate(0, 0, z * .8));
  const rl = rrS(3.96, 1.56, .1); rl.holes.push(rrP(3.72, 1.32, .08)); mu.push(upY(ext(rl, .04, .01), 3.15));
  for (const c of [-CAMZ, CAMZ]) for (const x of JX) { const t = new Shape(); t.moveTo(-.2, 0); t.lineTo(.2, 0); t.lineTo(.2, .27); t.lineTo(.17, .27); t.absarc(0, .27, .17, 0, PI, true); t.lineTo(-.2, .27); t.closePath();
    mu.push(alongX(ext(t, .16, .012), x - .08).translate(0, 3.19, c)); }
  for (const c of [-CAMZ, CAMZ]) mu.push(latheX([[0, 2.0], [.18, 2.0], [.18, 2.07], [0, 2.07]], 28).translate(0, CAMY, c));
  return grp([M.alu, al], [M.aluU, mu]);
}
function cames() { const g = [];
  for (const c of [CAMZ, -CAMZ]) {
    const pr = [[0, -1.98], [.1, -1.98]]; for (const x of JX) pr.push([.1, x - .1], [.17, x - .085], [.17, x + .085], [.1, x + .1]); pr.push([.1, 2.66], [0, 2.66]);
    g.push(latheX(pr, 32, .006).translate(0, CAMY, c));
    const lobe = polyS(hull(circPts(0, 0, .17, 48).concat(circPts(0, .16, .085, 32))));
    XS.forEach((x, i) => [-1, 1].forEach(s => { const ph = [0, 1.5 * PI, .5 * PI, PI][i] + (c > 0 ? 0 : 1.9);
      g.push(alongX(ext(lobe, .13, .01, 40, 2), x + s * .2 - .065).rotateX(ph).translate(0, CAMY, c)); }));
  }
  return grp([M.poli, g]);
}
function cache() { const lq = [], mu = [];
  const w = rrS(3.9, 1.56, .2); w.holes.push(rrP(3.6, 1.36, .14)); lq.push(upY(ext(w, .7, .025), 3.19));
  const f = rrS(3.98, 1.64, .22); f.holes.push(rrP(3.6, 1.36, .14)); lq.push(upY(ext(f, .07, .015), 3.19));
  const t = rrS(3.9, 1.56, .2); XS.forEach(x => t.holes.push(circP(x, 0, .15))); lq.push(upY(ext(t, .12, .05, 28, 4), 3.89));
  for (const z of [-.56, -.42, .42, .56]) mu.push(upY(ext(rrS(3.0, .045, .02), .065, .012), 4.0).translate(0, 0, z));
  mu.push(lathe([[0, 0], [.13, 0], [.13, .08], [.115, .11], [0, .11]], 36).translate(-1.74, 4.0, .44), upY(ext(rrS(.2, .04, .018), .05, .01), 4.1).translate(-1.74, 0, .44));
  XS.forEach(x => mu.push(lathe([[.15, 4.0], [.19, 4.0], [.19, 4.025], [.15, 4.025]], 32, .004).translate(x, 0, 0)));
  return grp([M.laque, lq], [M.aluU, mu]);
}
function bougies() { const met = [], cer = [];
  const thr = [[0, 0], [.058, 0]]; for (let j = 0; j < 11; j++) thr.push([j % 2 ? .058 : .066, .012 + j * .02]); thr.push([.062, .23], [.078, .23], [.078, .25], [0, .25]);
  met.push(lathe(thr, 16, 0), hex(.1, .11, .305), lathe([[0, .36], [.082, .36], [.078, .42], [.07, .44], [0, .44]], 18, .006),
    lathe([[0, .975], [.035, .975], [.035, 1.0], [.045, 1.01], [.045, 1.05], [.035, 1.07], [0, 1.08]], 14, 0), new THREE.BoxGeometry(.02, .05, .03).translate(.045, -.02, 0));
  const ce = [[0, .43], [.072, .43], [.072, .52]]; for (let j = 0; j < 9; j++) ce.push([j % 2 ? .068 : .06, .54 + j * .04]); ce.push([.055, .93], [.036, .975], [0, .975]);
  cer.push(lathe(ce, 20, 0));
  const pos = XS.map(x => [x, 2.45, 0]);
  return group(inst(met, M.acier, pos), inst(cer, M.ceram, pos));
}
function bobines() { const g = [];
  g.push(lathe([[0, 0], [.075, 0], [.09, .04], [.09, .4], [.1, .44], [.1, .5], [0, .5]], 28, .008));
  g.push(upY(ext(rrS(.3, .5, .08), .26, .045, 20, 3), .49), upY(ext(rrS(.14, .16, .03), .13, .02), .55).translate(0, 0, .3));
  return group(inst(g, M.plast, XS.map(x => [x, 3.53, 0])));
}
function pistons() {
  const pr = [[0, .1], [.36, .1], [.36, -.5], [.405, -.5], [.405, .12], [.395, .125], [.395, .15], [.41, .155], [.41, .185], [.395, .19], [.395, .215], [.41, .22], [.41, .245], [.395, .25], [.395, .275], [.41, .28], [.41, .305], [.38, .335], [.2, .343], [0, .345]];
  const body = [lathe(pr, 40, .006)];
  const rings = [[.127, .148], [.192, .213], [.252, .273]].map(([a, b]) => lathe([[.39, a], [.413, a], [.413, b], [.39, b]], 40, 0));
  rings.push(new THREE.CylinderGeometry(.085, .085, .7, 20).rotateZ(PI / 2));
  const pos = XS.map((x, i) => [x, gudY(i), 0]);
  return group(inst(body, M.aluL, pos), inst(rings, M.sombre, pos));
}
// éclatés, les quatre pistons (et leurs bielles) s'alignent à la même hauteur et s'écartent : on les compte d'un coup d'œil
const GMAX = Math.max(...XS.map((x, i) => gudY(i)));
const rangee = base => (obj, k) => { const m4 = new THREE.Matrix4(); obj.traverse(im => { if (!im.isInstancedMesh) return;
  XS.forEach((x, i) => im.setMatrixAt(i, m4.makeTranslation(x * (1 + .3 * k), base(i) + (GMAX - gudY(i)) * k, 0))); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.computeBoundingBox(); }); };
function bielles() {
  const s = polyS(hull(circPts(0, 0, .31, 48).concat(circPts(0, 1.45, .15, 32)))); s.holes.push(circP(0, 0, .19), circP(0, 1.45, .085));
  const g = [alongX(ext(s, .18, .02, 40, 3), -.09)];
  // nervure en I : deux flancs en relief sur le fût
  for (const x of [-.1, .08]) g.push(alongX(ext(polyS([[-.09, .32], [.09, .32], [.06, 1.28], [-.06, 1.28]]), .02, .006), x));
  [-1, 1].forEach(z => g.push(new THREE.CylinderGeometry(.04, .04, .26, 12).translate(0, -.16, z * .235), hex(.065, .06, -.32).translate(0, 0, z * .235)));
  return group(inst(g, M.acier, XS.map((x, i) => [x, pinY(i), 0])));
}
function vilebrequin() { const fo = [], po = [];
  const web = polyS(hull(circPts(0, .45, .28, 40).concat(circPts(0, 0, .3, 40), circPts(0, 0, .62, 24, 200 * PI / 180, 340 * PI / 180))));
  XS.forEach((x, i) => [-.33, .13].forEach(o => { const g = alongX(ext(web, .2, .025, 40, 3), x + o); if (PH[i] < 0) g.rotateX(PI); fo.push(g); }));
  JX.forEach(x => po.push(latheX([[0, x - .13], [.26, x - .13], [.26, x + .13], [0, x + .13]], 40, .006)));
  XS.forEach((x, i) => po.push(latheX([[0, x - .13], [.185, x - .13], [.185, x + .13], [0, x + .13]], 32, .004).translate(0, pinY(i), 0)));
  po.push(latheX([[0, 1.97], [.2, 1.97], [.2, 2.95], [.17, 2.98], [0, 2.98]], 32));
  fo.push(latheX([[0, -2.2], [.44, -2.2], [.44, -1.97], [0, -1.97]], 44));
  return grp([M.acier, fo], [M.poli, po]);
}
function carter() { const al = [], st = [];
  const f = rrS(4.3, 2.06, .18); f.holes.push(rrP(3.86, 1.6, .1)); al.push(upY(ext(f, .07, .015), -.67));
  const w = rrS(4.08, 1.86, .22); w.holes.push(rrP(3.86, 1.64, .15)); al.push(upY(ext(w, .72, .02), -1.39));
  al.push(upY(ext(rrS(4.08, 1.86, .22), .1, .045, 28, 3), -1.49));
  for (const z of [-.6, -.3, 0, .3, .6]) al.push(upY(ext(rrS(3.5, .05, .02), .07, .012), -1.56).translate(0, 0, z));
  for (const x of [-1.6, -.8, 0, .8, 1.6]) for (const z of [-1, 1]) al.push(upY(ext(rrS(.06, .1, .025), .66, .012), -1.37).translate(x, 0, z * .95));
  st.push(hex(.07, .06, -1.52).translate(-1.4, 0, .8));
  return grp([M.alu, al], [M.acier, st]);
}
function admission() { const pl = [], st = [];
  pl.push(ext(rrS(3.5, .5, .1), .08, .02).translate(0, 2.72, .8));
  XS.forEach(x => pl.push(tube([[x, 2.72, .84], [x, 2.76, 1.3], [x * .97, 2.58, 1.75], [x * .93, 2.15, 1.98]], .15, 32, 18)));
  pl.push(latheX([[0, -1.9], [.3, -1.9], [.4, -1.82], [.42, -1.7], [.42, 1.7], [.4, 1.82], [.3, 1.9], [0, 1.9]], 40, .02).translate(0, 2.0, 1.98));
  for (const x of [-1.65, -.86, 0, .86, 1.65]) pl.push(new THREE.TorusGeometry(.425, .022, 8, 40).rotateY(PI / 2).translate(x, 2.0, 1.98));
  st.push(latheX([[0, -1.85], [.06, -1.85], [.06, 1.95], [0, 1.95]], 20).translate(0, 3.08, 1.05));
  XS.forEach(x => st.push(lathe([[0, 2.84], [.045, 2.84], [.045, 3.02], [.06, 3.03], [.06, 3.1], [0, 3.1]], 18, .006).translate(x, 0, 1.05)));
  return grp([M.plast, pl], [M.acier, st]);
}
function papillon() { const al = [], dk = [], pl = [];
  al.push(latheX([[.22, 1.9], [.36, 1.9], [.36, 1.96], [.29, 1.96], [.29, 2.3], [.22, 2.3]], 44, .006).translate(0, 2.0, 1.98));
  dk.push(new THREE.CylinderGeometry(.215, .215, .018, 40).rotateZ(PI / 2).rotateZ(.28).translate(2.12, 2.0, 1.98));
  dk.push(new THREE.CylinderGeometry(.018, .018, .64, 10).rotateX(PI / 2).translate(2.12, 2.0, 1.98));
  pl.push(ext(rrS(.36, .3, .07), .2, .04, 20, 3).translate(2.12, 2.0, 2.25));
  return grp([M.aluU, al], [M.sombre, dk], [M.plast, pl]);
}
function echappement() { const g = [];
  const tint = t => { const c0 = [.66, .52, .36], c1 = [.44, .43, .58], c2 = [.64, .65, .68]; const m = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
    return t < .45 ? m(c0, c1, t / .45) : m(c1, c2, Math.min(1, (t - .45) / .45)); };
  const fl = ext(rrS(3.5, .5, .1), .08, .02).translate(0, 2.72, -.88); fl.userData.col = [.62, .58, .52]; g.push(fl);
  XS.forEach(x => { const segs = 56, rs = 18, t = tube([[x, 2.72, -.84], [x, 2.72, -1.2], [x * .78, 2.45, -1.55], [x * .42, 1.85, -1.78], [x * .12, 1.3, -1.82]], .115, segs, rs);
    const n = t.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i <= segs; i++) for (let j = 0; j <= rs; j++) col.set(tint(i / segs), (i * (rs + 1) + j) * 3);
    t.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.push(t); });
  const cone = lathe([[0, .5], [.3, .5], [.3, .56], [.2, .58], [.2, .72], [.25, .76], [.33, 1.22], [.3, 1.42], [0, 1.45]], 40, .01).translate(0, 0, -1.82); cone.userData.col = [.5, .5, .55]; g.push(cone);
  const o2 = lathe([[0, 0], [.06, 0], [.06, .12], [.04, .2], [0, .2]], 16).rotateX(-PI / 2.6).translate(.3, .95, -2.02); o2.userData.col = [.62, .6, .55]; g.push(o2);
  return grp([M.echap, g]);
}
function rimRing(r, w) { return lathe([[r - .07, -w / 2], [r + .025, -w / 2], [r + .025, -w / 2 + .015], [r, -w / 2 + .02], [r, w / 2 - .02], [r + .025, w / 2 - .015], [r + .025, w / 2], [r - .07, w / 2]], 56, .004); }
function poulies() { const al = [], dk = [], st = [];
  const pulley = (r, y, z) => { al.push(rimRing(r, .22).rotateZ(-PI / 2).translate(TX, y, z));
    const d = circS(0, 0, r - .06); d.holes.push(circP(0, 0, .1)); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2 + .3; d.holes.push(circP(Math.cos(a) * r * .56, Math.sin(a) * r * .56, r * .2)); }
    al.push(alongX(ext(d, .06, .01), TX - .03).translate(0, y, z)); al.push(latheX([[.1, -.15], [.15, -.15], [.15, .15], [.1, .15]], 32, .006).translate(TX, y, z));
    st.push(hex(.07, .05, 0).rotateZ(-PI / 2).translate(TX + .17, y, z)); };
  pulley(.32, CAMY, CAMZ); pulley(.32, CAMY, -CAMZ); pulley(.2, 1.5, .62);
  dk.push(alongX(ext(gearS(.235, .262, 22, .2), .22, .008, 12, 1), TX - .11));
  al.push(latheX([[.06, -.1], [.16, -.1], [.16, .1], [.06, .1]], 32, .008).translate(TX, 1.55, -.62));
  dk.push(alongX(ext(polyS(hull(circPts(.62, 1.55, .1, 24).concat(circPts(.32, 1.0, .08, 24)))), .16, .015), 2.12));
  st.push(latheX([[0, 2.06], [.26, 2.06], [.26, 2.2], [.16, 2.3], [0, 2.3]], 32).translate(0, 1.5, .62));
  return grp([M.aluU, al], [M.sombre, dk], [M.aluL, st]);
}
function beltShape(circles, t) { const z2s = ([z, y, r], k) => circPts(-z, y, r + k, 72);
  const outer = polyS(hull(circles.flatMap(c => z2s(c, t)))); outer.holes.push(polyP(hull(circles.flatMap(c => z2s(c, 0))))); return outer; }
function courroie() { return grp([M.caout, [alongX(ext(beltShape([[0, 0, .262], [.62, 1.5, .2], [CAMZ, CAMY, .32], [-CAMZ, CAMY, .32], [-.62, 1.55, .16]], .055), .2, .01, 12, 2), TX - .1)]]); }
function damper() { const dk = [], rb = [], st = [];
  dk.push(latheX([[.2, 2.6], [.27, 2.6], [.27, 2.95], [.2, 2.95]], 48, .006), latheX([[.27, 2.7], [.38, 2.7], [.38, 2.77], [.27, 2.77]], 48, .004));
  const pr = [[.38, 2.64], [.445, 2.64]]; for (let j = 0; j < 12; j++) pr.push([j % 2 ? .44 : .456, 2.66 + j * .019]); pr.push([.445, 2.9], [.38, 2.9]);
  dk.push(latheX(pr, 64, .003)); rb.push(latheX([[.355, 2.65], [.385, 2.65], [.385, 2.88], [.355, 2.88]], 48, .004));
  st.push(hex(.09, .06, 0).rotateZ(-PI / 2).translate(2.98, 0, 0), latheX([[0, 2.93], [.13, 2.93], [.13, 2.95], [0, 2.95]], 24));
  return grp([M.sombre, dk], [M.caout, rb], [M.acier, st]);
}
function accessoires() { return grp([M.caout, [alongX(ext(beltShape([[0, 0, .456], [1.4, .95, .2]], .05), .22, .01, 12, 2), 2.66)]]); }
function alternateur() { const al = [], dk = [], st = [];
  const y = .95, z = 1.4;
  al.push(latheX([[0, 1.12], [.3, 1.12], [.38, 1.16], [.42, 1.24], [.42, 1.86], [.4, 1.92], [.34, 1.96], [0, 1.96]], 48).translate(0, y, z));
  for (const x of [1.36, 1.52, 1.68]) dk.push(latheX([[.36, x], [.425, x], [.425, x + .06], [.36, x + .06]], 48, .003).translate(0, y, z));
  dk.push(alongX(ext(gearS(.25, .37, 11, .08), .08, .008, 8, 1), 1.96).translate(0, y, z));
  const pr = [[.06, 2.64], [.19, 2.64]]; for (let j = 0; j < 12; j++) pr.push([j % 2 ? .185 : .2, 2.66 + j * .019]); pr.push([.19, 2.9], [.06, 2.9]);
  dk.push(latheX(pr, 40, .003).translate(0, y, z));
  st.push(latheX([[0, 1.96], [.06, 1.96], [.06, 2.95], [0, 2.95]], 16).translate(0, y, z), hex(.07, .05, 0).rotateZ(-PI / 2).translate(2.93, y, z));
  al.push(latheX([[0, 1.18], [.09, 1.18], [.09, 1.9], [0, 1.9]], 20).translate(0, .52, 1.08));
  dk.push(ext(rrS(.16, .16, .04), .12, .02).rotateY(PI / 2).translate(1.0, y + .12, z + .1));
  return grp([M.aluL, al], [M.sombre, dk], [M.acier, st]);
}
function volant() { const fo = [], dk = [], po = [];
  const d = circS(0, 0, .96); d.holes.push(circP(0, 0, .16)); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; d.holes.push(circP(Math.cos(a) * .3, Math.sin(a) * .3, .045)); }
  for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * PI * 2; d.holes.push(circP(Math.cos(a) * .64, Math.sin(a) * .64, .085)); }
  fo.push(alongX(ext(d, .12, .02, 48, 3), -2.32));
  po.push(latheX([[.5, -2.335], [.88, -2.335], [.88, -2.32], [.5, -2.32]], 72, .003));
  dk.push(alongX(ext(gearS(.975, 1.03, 72, .93), .1, .006, 6, 1), -2.31));
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; po.push(hex(.06, .05, 0).rotateZ(-PI / 2).translate(-2.355, Math.sin(a) * .3, -Math.cos(a) * .3)); }
  return grp([M.acier, fo], [M.sombre, dk], [M.poli, po]);
}
function filtre() { const pt = [], st = [];
  const a = new Vector3(0, -.45, 1).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), a), o = new Vector3(-1.0, .1, .86).addScaledVector(a, .2);
  st.push(lathe([[0, 0], [.37, 0], [.37, .05], [0, .05]], 48));
  pt.push(lathe([[0, .05], [.38, .05], [.4, .08], [.4, .66], [.385, .7], [.36, .76], [.22, .8], [0, .8]], 56, .015));
  for (const y of [.18, .55]) pt.push(lathe([[.4, y], [.408, y + .01], [.408, y + .04], [.4, y + .05]], 56, .003));
  const f = g => g.applyQuaternion(q).translate(o.x, o.y, o.z);
  return grp([M.filtre, pt.map(f)], [M.acier, st.map(f)]);
}

// ================= Catalogue de la vue éclatée =================
const pieces = [
  { id: 'bloc', nom: 'Bloc-cylindres', groupe: 'Bloc et embiellage', objet: bloc(), direction: [0, 1, 0], distance: 0, ordre: 0,
    role: 'La colonne vertébrale du moteur : il abrite les quatre cylindres et porte toutes les autres pièces.', caracteristiques: [['Matériau', 'Fonte grise'], ['Masse', '38,4 kg'], ['Alésage', '84 mm']] },
  { id: 'pistons', nom: 'Pistons', groupe: 'Bloc et embiellage', objet: pistons(), direction: [0, 1, 0], distance: 3.15, ordre: 7, ancre: [0, GMAX + .95, 0],
    role: 'Ils reçoivent la poussée de la combustion et la transmettent aux bielles : une explosion par piston tous les deux tours.', caracteristiques: [['Nombre', '4'], ['Matériau', 'Alu forgé'], ['Diamètre', '83,9 mm']] },
  { id: 'bielles', nom: 'Bielles', groupe: 'Bloc et embiellage', objet: bielles(), direction: [0, 1, 0], distance: 3.15, ordre: 7,
    role: 'Elles relient chaque piston au vilebrequin et changent le va-et-vient en rotation.', caracteristiques: [['Nombre', '4'], ['Matériau', 'Acier forgé'], ['Entraxe', '145 mm']] },
  { id: 'vilebrequin', nom: 'Vilebrequin', groupe: 'Bloc et embiellage', objet: vilebrequin(), direction: [0, -1, 0], distance: 1.65, ordre: 8,
    role: 'Il transforme la poussée des pistons en rotation et l’envoie vers la boîte de vitesses.', caracteristiques: [['Matériau', 'Acier forgé'], ['Course', '90 mm'], ['Paliers', '5']] },
  { id: 'chapeaux', nom: 'Chapeaux de paliers', groupe: 'Bloc et embiellage', objet: chapeaux(), direction: [0, -1, 0], distance: 2.0, ordre: 1,
    role: 'Ils maintiennent le vilebrequin contre le bloc, sur cinq paliers lubrifiés.', caracteristiques: [['Matériau', 'Fonte GS'], ['Nombre', '5'], ['Serrage', '65 N·m']] },
  { id: 'carter', nom: 'Carter d’huile', groupe: 'Bloc et embiellage', objet: carter(), direction: [0, -1, 0], distance: 2.6, ordre: 0,
    role: 'Le réservoir d’huile du moteur, refroidi par l’air grâce à ses ailettes.', caracteristiques: [['Matériau', 'Aluminium'], ['Capacité', '4,5 L'], ['Ailettes', '5']] },
  { id: 'volant', nom: 'Volant moteur', groupe: 'Bloc et embiellage', objet: volant(), direction: [-1, 0, 0], distance: 2.4, ordre: 2,
    role: 'Il régularise la rotation et porte la couronne dentée qu’entraîne le démarreur.', caracteristiques: [['Matériau', 'Acier'], ['Dents', '72'], ['Masse', '7,8 kg']] },
  { id: 'joint', nom: 'Joint de culasse', groupe: 'Haut moteur', objet: joint(), direction: [0, 1, 0], distance: 4.35, ordre: 6,
    role: 'Il rend étanche la jonction entre bloc et culasse : gaz, huile et liquide de refroidissement.', caracteristiques: [['Matériau', 'Acier multicouche'], ['Épaisseur', '0,9 mm'], ['Pression', '160 bar']] },
  { id: 'culasse', nom: 'Culasse', groupe: 'Haut moteur', objet: culasse(), direction: [0, 1, 0], distance: 4.75, ordre: 5,
    role: 'Elle ferme le haut des cylindres, loge les seize soupapes et guide l’air et les gaz brûlés.', caracteristiques: [['Matériau', 'Alu coulé'], ['Soupapes', '16'], ['Masse', '11,2 kg']] },
  { id: 'cames', nom: 'Arbres à cames', groupe: 'Haut moteur', objet: cames(), direction: [0, 1, 0], distance: 5.15, ordre: 4,
    role: 'Deux arbres, admission et échappement, ouvrent et ferment les soupapes au bon moment.', caracteristiques: [['Matériau', 'Acier trempé'], ['Levée', '9,8 mm'], ['Vitesse', '½ moteur']] },
  { id: 'cache', nom: 'Cache-culbuteurs', groupe: 'Haut moteur', objet: cache(), direction: [0, 1, 0], distance: 5.9, ordre: 2,
    role: 'Il couvre la distribution, retient l’huile et atténue le bruit des soupapes.', caracteristiques: [['Matériau', 'Alu laqué'], ['Masse', '2,1 kg'], ['Ailettes', 'Usinées']] },
  { id: 'bougies', nom: 'Bougies d’allumage', groupe: 'Haut moteur', objet: bougies(), direction: [0, 1, 0], distance: 7.6, ordre: 1,
    role: 'L’étincelle qui enflamme le mélange air-carburant, au sommet de chaque cylindre.', caracteristiques: [['Nombre', '4'], ['Électrode', 'Iridium'], ['Écartement', '0,8 mm']] },
  { id: 'bobines', nom: 'Bobines d’allumage', groupe: 'Haut moteur', objet: bobines(), direction: [0, 1, 0], distance: 7.9, ordre: 0,
    role: 'Elles élèvent les 12 volts de la batterie à des dizaines de milliers pour créer l’étincelle.', caracteristiques: [['Tension', '35 kV'], ['Montage', 'Sur bougie'], ['Nombre', '4']] },
  { id: 'poulies', nom: 'Poulies de distribution', groupe: 'Distribution', objet: poulies(), direction: [1, 0, 0], distance: 1.7, ordre: 3,
    role: 'Elles entraînent les arbres à cames et la pompe à eau, le galet maintient la courroie tendue.', caracteristiques: [['Rapport', '2 : 1'], ['Matériau', 'Alu usiné'], ['Éléments', '5']] },
  { id: 'courroie', nom: 'Courroie de distribution', groupe: 'Distribution', objet: courroie(), direction: [1, 0, 0], distance: 2.6, ordre: 2,
    role: 'Elle synchronise vilebrequin et arbres à cames, au degré près.', caracteristiques: [['Matériau', 'HNBR'], ['Largeur', '22 mm'], ['Entretien', '160 000 km']] },
  { id: 'damper', nom: 'Poulie de vilebrequin', groupe: 'Distribution', objet: damper(), direction: [1, 0, 0], distance: 3.5, ordre: 1,
    role: 'Elle entraîne les accessoires et amortit les vibrations de torsion du vilebrequin.', caracteristiques: [['Diamètre', '182 mm'], ['Gorges', '6'], ['Amortisseur', 'Élastomère']] },
  { id: 'accessoires', nom: 'Courroie d’accessoires', groupe: 'Distribution', objet: accessoires(), direction: [1, 0, 0], distance: 4.4, ordre: 0,
    role: 'Elle transmet la rotation du moteur à l’alternateur.', caracteristiques: [['Profil', 'Poly-V 6'], ['Matériau', 'EPDM'], ['Longueur', '1 120 mm']] },
  { id: 'admission', nom: 'Collecteur d’admission', groupe: 'Air et échappement', objet: admission(), direction: [0, 0, 1], distance: 2.8, ordre: 1,
    role: 'Il répartit l’air entre les quatre cylindres et porte la rampe d’injection.', caracteristiques: [['Matériau', 'Composite'], ['Volume', '2,4 L'], ['Injecteurs', '4']] },
  { id: 'papillon', nom: 'Boîtier papillon', groupe: 'Air et échappement', objet: papillon(), direction: [.45, 0, 1], distance: 4.1, ordre: 0,
    role: 'Il dose l’air qui entre dans le moteur selon l’appui sur l’accélérateur.', caracteristiques: [['Diamètre', '60 mm'], ['Commande', 'Électrique'], ['Corps', 'Aluminium']] },
  { id: 'echappement', nom: 'Collecteur d’échappement', groupe: 'Air et échappement', objet: echappement(), direction: [0, 0, -1], distance: 2.8, ordre: 1,
    role: 'Il rassemble les gaz brûlés des quatre cylindres vers une sortie unique.', caracteristiques: [['Matériau', 'Inox'], ['Architecture', '4 en 1'], ['Temp. max', '950 °C']] },
  { id: 'alternateur', nom: 'Alternateur', groupe: 'Périphériques', objet: alternateur(), direction: [.3, -.2, 1], distance: 2.8, ordre: 2,
    role: 'Il produit l’électricité de bord et recharge la batterie pendant que le moteur tourne.', caracteristiques: [['Courant', '150 A'], ['Tension', '14,4 V'], ['Masse', '5,6 kg']] },
  { id: 'filtre', nom: 'Filtre à huile', groupe: 'Périphériques', objet: filtre(), direction: [-.5, -.3, 1], distance: 3.6, ordre: 1,
    role: 'Il retient les impuretés de l’huile avant qu’elle ne graisse le moteur.', caracteristiques: [['Filtration', '20 µm'], ['Débit', '30 L/min'], ['Clapet', 'Anti-retour']] },
];

{ const pp = pieces.find(p => p.id === 'pistons'), pb = pieces.find(p => p.id === 'bielles');
  const ap = rangee(gudY), ab = rangee(pinY); pp.anime = k => ap(pp.objet, k); pb.anime = k => ab(pb.objet, k); }

createExplodedView({
  titre: 'Moteur 4 cylindres en ligne',
  sousTitre: '4 pistons · 16 soupapes · vue éclatée interactive · données fictives',
  sousTitreCourt: '4 pistons · 16 soupapes · données fictives',
  accent: '#ff7a3d',
  marque: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="3.5" width="12" height="9" rx="2.5"/><path d="M8 7.5h8M12 12.5v4"/><circle cx="12" cy="18.5" r="2"/></svg>',
  pieces,
});
