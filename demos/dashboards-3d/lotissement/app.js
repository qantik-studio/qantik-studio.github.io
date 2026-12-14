// Domaine des Oliviers : 22 maisons neuves le long d'une rue courbe. Commercialisation, ensoleillement, chantier.
const kp = p => Math.round(p / 1000) + '\u00a0k€';
import { THREE, mergeGeometries, createStage, mat, rbox, box, at, mesh, merged, canvasTex, car, person, forest, rng, clamp, lerp, smooth, nf, eur, keur, esc, $, toast, tip, setHTML, segmented, timeline, kpis, badge, legend, mob, openSheet } from '../kit/kit.js';
// deux publics, une seule page : la version publique (acquéreurs) par défaut, l'espace promoteur avec ?vue=pro
const PRO = new URLSearchParams(location.search).get('vue') === 'pro';

const A = '#d9653b', SC = { dispo: '#2fa36b', option: '#f5a524', reserve: '#3a7bf6', vendu: '#8a919c' }, SL = { dispo: 'Disponible', option: 'Option', reserve: 'Réservé', vendu: 'Vendu' };
const MODELS = { olivier: ['Olivier', 'Plain-pied', 3, 92], cypres: ['Cyprès', 'À étage', 4, 118], lavande: ['Lavande', 'Contemporaine, piscine', 5, 142] };
// Plans schématiques (mètres) : le jardin est en haut du plan, la rue en bas. Les surfaces affichées sont celles des
// rectangles dessinés, et la surface du modèle est leur somme : le plan et la fiche ne peuvent pas se contredire.
const PLANS = {
  olivier: { w: 11, h: 10.5, out: [[5.2, 0, 5.8, 4.2, 'Terrasse']], niv: [{ nom: 'Plain-pied', r: [[0, 0, 3.2, 4.2, 'Ch. 1'], [3.2, 0, 1.8, 2.8, 'SdB'], [3.2, 2.8, 1.8, 1.4, 'WC'], [0, 4.2, 3.4, 3.4, 'Ch. 2'], [0, 7.6, 3.4, 2.9, 'Ch. 3'], [3.4, 4.2, 1.8, 6.3, 'Entrée'], [5.2, 4.2, 5.8, 6.3, 'Séjour, cuisine']] }] },
  cypres: { w: 9, h: 6.6, niv: [{ nom: 'Rez-de-chaussée', r: [[0, 0, 5.8, 6.6, 'Séjour, cuisine'], [5.8, 0, 3.2, 2.2, 'Buanderie'], [5.8, 2.2, 1.4, 1.2, 'WC'], [7.2, 2.2, 1.8, 1.2, 'Placard'], [5.8, 3.4, 1.3, 3.2, 'Entrée'], [7.1, 3.4, 1.9, 3.2, 'Escalier']] },
    { nom: 'Étage', r: [[0, 0, 3.6, 3.6, 'Ch. 1'], [3.6, 0, 2.7, 3.4, 'Ch. 3'], [6.3, 0, 2.7, 3.4, 'Ch. 4'], [0, 3.6, 3.6, 3, 'Ch. 2'], [3.6, 3.4, 2.4, 3.2, 'SdB'], [6, 3.4, 1.1, 3.2, 'Palier'], [7.1, 3.4, 1.9, 3.2, 'Escalier']] }] },
  lavande: { w: 14, h: 10.2, out: [[2.4, -4.2, 7, 3.2, 'Piscine', 1]], niv: [{ nom: 'Plain-pied', r: [[0, 0, 7.6, 5.6, 'Séjour, cuisine'], [7.6, 0, 4.2, 4, 'Suite'], [11.8, 0, 2.2, 4, 'SdE'], [7.6, 4, 6.4, 1.6, 'Dégagement'], [0, 5.6, 3.2, 4.6, 'Ch. 2'], [3.2, 5.6, 3, 4.6, 'Ch. 3'], [6.2, 5.6, 1.4, 4.6, 'Entrée'], [7.6, 5.6, 3, 4.6, 'Ch. 4'], [10.6, 5.6, 3.4, 2.6, 'Ch. 5'], [10.6, 8.2, 3.4, 2, 'SdB']] }] } };
for (const k in PLANS) MODELS[k][3] = Math.round(PLANS[k].niv.reduce((a, n) => a + n.r.reduce((b, r) => b + r[2] * r[3], 0), 0));
const STAGES = ['Terrain viabilisé', 'Fondations', 'Murs', 'Hors d’eau', 'Finitions', 'Livrée'];
const GRP = [['Terrain', '#b9a57e'], ['Gros œuvre, hors d’eau', '#d9653b'], ['Finitions', '#f5a524'], ['Livrée', '#5fa052']], grpOf = s => s === 0 ? 0 : s <= 3 ? 1 : s === 4 ? 2 : 3;
const STN = [['terrain prêt', 'terrains prêts'], ['en fondations', 'en fondations'], ['en murs', 'en murs'], ['hors d’eau', 'hors d’eau'], ['en finitions', 'en finitions'], ['livrée', 'livrées']];
const road = x => 5 * Math.sin(x / 26), droad = x => 5 / 26 * Math.cos(x / 26);
const M0 = new Date(2026, 0, 1), mDate = m => { const d = new Date(M0); d.setMonth(d.getMonth() + Math.floor(m)); return d; }, fm = m => mDate(m).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

// ---------- Lots (fictifs) ----------
const r = rng(44), lots = []; const STAT = ['vendu', 'vendu', 'reserve', 'dispo', 'vendu', 'option', 'dispo', 'reserve', 'vendu', 'dispo', 'dispo', 'vendu', 'reserve', 'dispo', 'vendu', 'option', 'dispo', 'vendu', 'dispo', 'reserve', 'dispo', 'vendu'];
for (let i = 0; i < 22; i++) { const side = i < 11 ? -1 : 1, k = i % 11, x = -70 + k * 14, ang = Math.atan(droad(x)), z = road(x) + side * 16;
  const model = ['olivier', 'cypres', 'lavande'][(i * 7 + (side > 0 ? 1 : 0)) % 3], terr = 380 + Math.round(r() * 26) * 10, M = MODELS[model];
  const price = Math.round((M[3] * (2350 + r() * 300) + terr * 160 + (model === 'lavande' ? 28000 : 0)) / 1000) * 1000;
  lots.push({ id: i, n: i + 1, x, z, side, rot: -ang + (side > 0 ? Math.PI : 0), model, terr, price, status: STAT[i], start: 3 + (k < 4 ? 0 : k < 8 ? 6 : 12) + Math.floor(r() * 3), dur: 11 + Math.floor(r() * 4) }); }
const stageAt = (l, m) => m < l.start ? 0 : Math.min(5, 1 + Math.floor((m - l.start) / l.dur * 5));
const stageK = (l, m) => clamp((m - l.start) / l.dur, 0, 1);
// orientation du jardin (arrière du lot) : angle par rapport au sud, heures de soleil estimées
const gardenDir = l => { const a = Math.atan2(-l.side * Math.cos(Math.atan(droad(l.x))), l.side * Math.sin(Math.atan(droad(l.x)))); return a; };
const south = l => (l.side > 0 ? 'sud' : 'nord') + (Math.abs(droad(l.x)) > .1 ? (droad(l.x) * l.side > 0 ? '\u2011ouest' : '\u2011est') : ''); // trait d'union insécable
// azimut du jardin en degrés (0 = nord, 90 = est) ; dans la scène le nord est -z et l'est +x
const bearing = l => { const d = droad(l.x), n = Math.hypot(d, 1); return (Math.atan2(l.side * -d / n, -l.side / n) * 180 / Math.PI + 360) % 360; };
const sunHours = (l, season) => { const base = [4.6, 8.2, 11.4][season], f = l.side > 0 ? 1 : .58, tilt = 1 - Math.abs(droad(l.x)) * (season ? .5 : .9), deep = .86 + (l.terr - 380) / 260 * .2, low = l.model === 'cypres' ? .95 : 1;
  return Math.round(base * f * tilt * deep * low * 10) / 10; };

// ---------- Scène ----------
// vue d'accueil ; sur téléphone la rue file vers le haut de l'écran, ce qui remplit le format portrait
const HOME = mob ? { tx: 0, tz: 2, th: .5, ph: .8, r: 165 } : { tx: 0, tz: 9, th: 1.25, ph: .82, r: 160 };
const st = createStage({ canvas: $('#c'), size: 95, fog: '#efe7da', fogNear: 200, fogFar: 480, cam: { ty: 0, ...HOME }, rMax: 300, maxDpr: mob ? 1.6 : undefined, idle: true });
if (PRO) $('.brand span').textContent = '22 maisons · espace promoteur · données fictives';
const { scene } = st;
scene.add(mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), mat('#d8cba8'), false));
const fieldTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#c8d9a0'; g.fillRect(0, 0, w, h); const rr = rng(3); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${90 + rr() * 50},${130 + rr() * 40},${50 + rr() * 30},.15)`; g.fillRect(rr() * w, rr() * h, 3, 3); } }, [12, 6]);
scene.add(mesh(at(box(200, .2, 90), 0, -.08, 0), [mat('#c8d9a0'), mat('#c8d9a0'), new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 1 }), mat('#c8d9a0'), mat('#c8d9a0'), mat('#c8d9a0')], false));
// rue courbe (ruban), trottoirs
function ribbon(off, w, y, col) { const pos = [], idx = []; for (let i = 0; i <= 120; i++) { const x = -92 + i * 184 / 120, z = road(x), a = Math.atan(droad(x)), nx = -Math.sin(a), nz = Math.cos(a);
  pos.push(x + nx * (off - w / 2), y, z + nz * (off - w / 2), x + nx * (off + w / 2), y, z + nz * (off + w / 2)); if (i) { const b = (i - 1) * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = mesh(g, mat(col, { rough: .95, side: THREE.DoubleSide }), false); scene.add(m); return m; }
ribbon(0, 8, .06, '#a3a8ae'); ribbon(-5.2, 2.4, .1, '#e8e1d3'); ribbon(5.2, 2.4, .1, '#e8e1d3'); ribbon(0, .25, .08, '#ffffff');
// parc et aire de jeux à l'est, entrée et panneau à l'ouest
scene.add(mesh(at(rbox(24, .25, 30, .5), 88, .05, 0), mat('#b5d48c'), false));
const signTex = canvasTex(512, 256, (g, w, h) => { g.fillStyle = '#fbf6ee'; g.fillRect(0, 0, w, h); g.fillStyle = A; g.fillRect(0, 0, 20, h); g.fillStyle = '#14161a'; g.font = '700 56px "Plus Jakarta Sans", sans-serif'; g.fillText('Domaine', 52, 104); g.fillText('des Oliviers', 52, 168); g.fillStyle = '#5d6470'; g.font = '500 28px "Plus Jakarta Sans", sans-serif'; g.fillText('22 maisons · livraison 2027-2028', 52, 216); });
scene.add(mesh(at(box(8, 4, .4), -96, 3.6, -9), [mat('#fbf6ee'), mat('#fbf6ee'), mat('#fbf6ee'), mat('#fbf6ee'), new THREE.MeshStandardMaterial({ map: signTex, roughness: .6 }), mat('#fbf6ee')]), mesh(at(box(.4, 2, .4), -96, 1, -9), mat('#14161a')));
const ot = [], rt = rng(8); for (let i = 0; i < 26; i++) ot.push([78 + rt() * 20, -13 + rt() * 26]); for (let i = 0; i < 60; i++) { const x = -100 + rt() * 200; ot.push([x, (rt() < .5 ? -1 : 1) * (40 + rt() * 10)]); }
scene.add(forest(ot, 'olive', { color: '#93ab6c', seed: 4 }));
const cy = []; for (let i = 0; i < 26; i++) cy.push([-100 + i * 8, -36]); const cyp = forest(cy, 'round', { color: '#6a9f5c', seed: 6 }); cyp.children[1].geometry = new THREE.ConeGeometry(1, 6, 8).translate(0, 4.5, 0); scene.add(cyp);

// ---------- Maisons par étapes ----------
const tileTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#c8643a'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) { g.fillStyle = y % 32 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.06)'; g.fillRect(0, y, w, 6); } }, [3, 3]);
const M = { pad: '#d4e2b0', slab: '#b9b5ad', block: '#c9c3b8', render: '#fbf6ee', tile: tileTex, wood: '#9c7350', win: '#35506a', hedge: '#7fb069', drive: '#d9d2c4' };
function gable(w, d, h) { const s = new THREE.Shape(); s.moveTo(-w / 2 - .4, 0); s.lineTo(0, h); s.lineTo(w / 2 + .4, 0); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: d + .8, bevelEnabled: false }); g.translate(0, 0, -(d + .8) / 2); return g; }
// Les éléments répétés d'un lot à l'autre (terrain, haie, dalle, fenêtres, arbre, voiture, grue, piscine) sont des mailles
// instanciées : une seule commande de dessin pour les 22 lots au lieu de 22. On masque une instance en l'écrasant à l'échelle 0.
const Y = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Matrix4().makeScale(0, 0, 0), q4 = new THREE.Quaternion();
const lotM = (l, x, y, z, ry = 0, sc = [1, 1, 1]) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z).applyAxisAngle(Y, l.rot).add(new THREE.Vector3(l.x, 0, l.z)), q4.setFromAxisAngle(Y, l.rot + ry), new THREE.Vector3(...sc));
function inst(geo, m, shadow = true, n = 22) { const im = new THREE.InstancedMesh(geo, m, n); im.castShadow = shadow; im.receiveShadow = true; im.M = Array(n).fill(ZERO); im.on = Array(n).fill(false);
  for (let i = 0; i < n; i++) im.setMatrixAt(i, ZERO); scene.add(im); return im; }
const show = (im, i, on) => { if (im.on[i] === on) return; im.on[i] = on; im.setMatrixAt(i, on ? im.M[i] : ZERO); im.instanceMatrix.needsUpdate = true; };
const tint = (geo, c) => { const g = geo.index ? geo.toNonIndexed() : geo.clone(), col = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = col.r; a[i + 1] = col.g; a[i + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const WD = { olivier: [11, 3, 8], cypres: [9, 5.8, 8], lavande: [11.4, 3.3, 9] };
const winGeo = model => { const W = WD[model], L = []; for (let i = -1; i <= 1; i++) L.push(at(box(1.6, 1.4, .1), i * 3, 1.9, W[2] / 2 + .02)); if (W[1] > 4) for (let i = -1; i <= 1; i += 2) L.push(at(box(1.4, 1.2, .1), i * 2.4, 4.6, W[2] / 2 + .02));
  L.push(at(box(3.4, 2.3, .1), 1.5, 1.5, -W[2] / 2 - .02)); return mergeGeometries([...L.map(g => tint(g, M.win)), tint(at(box(1.1, 2.2, .12), -3.6, 1.45, W[2] / 2 + .03), M.wood)]); };
const vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 });
const IM = { pad: inst(at(rbox(13.4, .14, 21, .4), 0, .07, -1), new THREE.MeshStandardMaterial({ color: '#fff', roughness: .85 }), false),
  hedge: inst(mergeGeometries([at(rbox(13.4, 1, .5, .2), 0, .5, -11.2), at(rbox(.5, 1, 20, .2), -6.7, .5, -1.4), at(rbox(.5, 1, 20, .2), 6.7, .5, -1.4)].map(g => g.index ? g.toNonIndexed() : g)), mat(M.hedge)),
  slab: inst(box(1, 1, 1), mat(M.slab)), crane: inst(mergeGeometries([at(box(.5, 9, .5), 6.5, 4.5, 7), at(box(8, .4, .4), 4, 9, 7)]), mat('#f5b301')),
  pool: inst(at(box(7, .15, 3.2), 1.5, .2, -7.4), new THREE.MeshStandardMaterial({ color: '#3fc1e0', roughness: .06, emissive: new THREE.Color('#0d8fb2'), emissiveIntensity: .2 }), false),
  win: Object.fromEntries(Object.keys(WD).map(k => [k, inst(winGeo(k), vc, false)])) };
const trees = forest(lots.map(l => { const p = new THREE.Vector3(4.5, 0, -9).applyAxisAngle(Y, l.rot); return [l.x + p.x, l.z + p.z]; }), 'olive', { color: '#8fa86b', seed: 9 }); scene.add(trees);
IM.tree = trees.children.map(im => { im.M = lots.map((_, i) => { const m = new THREE.Matrix4(); im.getMatrixAt(i, m); return m; }); im.on = lots.map(() => true); return im; });
// voiture : chaque pièce du modèle devient une maille instanciée, la carrosserie prend la couleur de chaque instance
const carT = car('#ffffff'), CARC = ['#f1f3f5', '#2b2f36', '#3a7bf6', '#e5484d', '#7a8b3a'];
IM.car = carT.children.map((c, k) => inst(c.geometry, k === 0 || k === 2 ? new THREE.MeshStandardMaterial({ color: '#fff', roughness: .35, metalness: .25 }) : c.material, k < 3));
const driveG = [];
function house(l) { const g = new THREE.Group(), P = {}, i = l.id, W = WD[l.model]; g.position.set(l.x, 0, l.z); g.rotation.y = l.rot; scene.add(g);
  const own = c => typeof c === 'string' ? new THREE.MeshStandardMaterial({ color: c, roughness: .8 }) : new THREE.MeshStandardMaterial({ map: c, roughness: .7 });
  driveG.push(at(box(3.2, .1, 8), -4.4, .16, 6.4).applyMatrix4(lotM(l, 0, 0, 0)));
  IM.pad.M[i] = lotM(l, 0, 0, 0); IM.hedge.M[i] = lotM(l, 0, 0, 0); IM.crane.M[i] = lotM(l, 0, 0, 0); IM.pool.M[i] = lotM(l, 0, 0, 0); IM.win[l.model].M[i] = lotM(l, 0, 0, 0);
  IM.slab.M[i] = lotM(l, 0, .2, 0, 0, [W[0] + .6, .3, W[2] + .6]); show(IM.pad, i, true);
  IM.car.forEach((im, k) => { im.M[i] = lotM(l, -4.4, .1, 6.6, Math.PI / 2); if (k === 0 || k === 2) im.setColorAt(i, new THREE.Color(CARC[l.id % 5])); });
  // murs (et aile pour le plain-pied) : géométrie centrée, pour monter les murs par mise à l'échelle verticale pendant le chantier
  const c0 = W[1] / 2 + .35, wg = [at(box(W[0], W[1], W[2]), 0, 0, 0)]; if (l.model === 'olivier') wg.push(at(box(5, 3, 4.5), -3, 1.85 - c0, -5.8));
  P.walls = merged(wg, own(M.block)); P.walls.position.y = c0; g.add(P.walls);
  P.roof = l.model === 'lavande' ? mesh(at(rbox(W[0] + 1.2, .4, W[2] + 1.2, .1), 0, W[1] + .55, 0), own('#f2ede4'))
    : merged([at(gable(W[2], W[0], 2.2), 0, W[1] + .35, 0, Math.PI / 2), ...(l.model === 'olivier' ? [at(gable(5, 4.5, 1.6), -3, 3.35, -5.8, 0)] : [])], own(M.tile)); g.add(P.roof);
  const hit = mesh(at(box(13.4, 8, 21), 0, 4, -1), new THREE.MeshBasicMaterial({ visible: false }), false); hit.userData.hitOnly = true; g.add(hit);
  const ent = { kind: 'lot', l }; st.addPick(ent, g, false); ent.mats = [P.walls.material, P.roof.material]; l.ent = ent; l.P = P; l.g = g; l.W = W; }
lots.forEach(house);
IM.car.forEach(im => im.instanceColor && (im.instanceColor.needsUpdate = true));
scene.add(merged(driveG, mat(M.drive), false));
const padC = new THREE.Color(), padCol = (l, c) => { IM.pad.setColorAt(l.id, padC.set(c)); IM.pad.instanceColor.needsUpdate = true; };
// promeneurs
const people = Array.from({ length: mob ? 5 : 10 }, (_, i) => { const p = person(['#d9653b', '#3a7bf6', '#ffffff', '#7a8b3a', '#f5a524'][i % 5]); p.scale.setScalar(1.3); scene.add(p); return { p, o: (i % 2 ? 1 : -1) * 5.2, x0: -80 + i * 17, v: (i % 2 ? 1 : -1) * 1.4 }; });

// ---------- État ----------
const TODAY = 22; // novembre 2027, « aujourd'hui » dans la démo
let mode = 'vente', MON = TODAY, HOUR = 15, SEASON = 0, sel = null, budget = 520000, beds = 0;
// parcours client : comparaison de deux lots, puis demande de visite (view = null | 'cmp' | 'form' | 'ok')
let cmp = [], view = null; const form = { lots: [], nom: '', tel: '', mail: '', jour: 'sam', cren: 'matin', msg: '', err: '' };
const tlEl = $('#tl'); const tl = timeline(tlEl, { min: 0, max: 35, step: 'any', value: MON, speed: 2.4, aria: 'Mois', format: v => [fm(v), 'chantier'], onChange: v => { if (mode === 'soleil') HOUR = v; else MON = v; update(); } });
const fmH = v => [`${Math.floor(v)} h ${String(Math.round((v % 1) * 60) % 60).padStart(2, '0')}`, ['21 décembre', '21 mars', '21 juin'][SEASON]];
const setMode = segmented($('#modes'), [['vente', 'Commercialisation'], ['soleil', 'Ensoleillement'], ['chantier', 'Chantier']], mode, m => go(m));
function go(m, keep) { mode = m; if (!keep) { sel = null; view = null; st.ring(null); st.ring(null, 3, 1); st.select(null); st.flyTo(HOME); } tl.play(false);
  if (m === 'soleil') { tl.reconf({ min: 7, max: 20.5, step: 'any', value: HOUR, speed: 1.2, loop: true, format: fmH }); tl.setStrip(Array.from({ length: 28 }, (_, i) => `color-mix(in srgb,#f5b301 ${Math.round(Math.sin((i / 27) * Math.PI) * 100)}%,#fff4d6)`)); tl.setTicks([['7 h', 7], ['10 h', 10], ['13 h', 13], ['16 h', 16], ['19 h', 19]]); }
  else { tl.reconf({ min: 0, max: 35, step: 'any', value: m === 'vente' ? TODAY : MON, speed: 2.4, loop: false, format: v => [fm(v), m === 'vente' ? 'état du chantier à cette date' : stageSummary(v)] }); MON = tl.value;
    tl.setStrip(Array.from({ length: 36 }, (_, i) => { const k = lots.reduce((a, l) => a + stageAt(l, i) / 5, 0) / 22; return `color-mix(in srgb,${A} ${Math.round(k * 100)}%,#fbeee6)`; })); tl.setTicks([['janv. 2026', 0], ['janv. 2027', 12], ['janv. 2028', 24], ['déc. 2028', 35]]); }
  tlEl.hidden = m === 'vente'; if (m === 'chantier' && !keep) { const w = lots.filter(l => { const s = stageAt(l, MON); return s > 0 && s < 5; });
    if (w.length) st.flyTo({ tx: w.reduce((a, l) => a + l.x, 0) / w.length, tz: w.reduce((a, l) => a + l.z, 0) / w.length, r: mob ? 120 : 115 }); }
  update(); }
const stageSummary = v => { const d = lots.filter(l => stageAt(l, v) === 5).length; return d + ' maison' + (d > 1 ? 's' : '') + ' livrée' + (d > 1 ? 's' : ''); };
st.busy.push(() => tl.playing);
st.onFrame.push((dt, t) => { tl.tick(dt); people.forEach(w => { let x = w.x0 + w.v * t * 1.5; x = ((x + 85) % 170 + 170) % 170 - 85; const a = Math.atan(droad(x)); w.p.position.set(x - Math.sin(a) * w.o, .1, road(x) + Math.cos(a) * w.o); w.p.rotation.y = w.v > 0 ? -a : Math.PI - a; }); });

const match = l => l.price <= budget && (!beds || MODELS[l.model][2] === beds);
function applyStage(l, m) { const s = stageAt(l, m), k = stageK(l, m), P = l.P, i = l.id;
  show(IM.slab, i, s >= 1); P.walls.visible = s >= 2; P.walls.scale.y = s === 2 ? clamp((k * 5 - 2) * .9 + .15, .15, 1) : 1;
  P.roof.visible = s >= 3; show(IM.win[l.model], i, s >= 4); P.walls.material.color.set(s >= 4 ? M.render : M.block);
  show(IM.hedge, i, s >= 5); IM.tree.forEach(im => show(im, i, s >= 5)); IM.car.forEach(im => show(im, i, s >= 5 && l.status === 'vendu')); show(IM.crane, i, s >= 1 && s <= 3); show(IM.pool, i, s >= 5 && l.model === 'lavande');
  padCol(l, s >= 5 ? M.pad : '#d8c9a8'); }
function update() {
  const sale = mode === 'vente', sun = mode === 'soleil', ch = mode === 'chantier', m = sale ? 35 : sun ? 35 : MON;
  lots.forEach(l => { applyStage(l, sale || sun ? 35 : m); if (ch) padCol(l, new THREE.Color(GRP[grpOf(stageAt(l, m))][1]).lerp(new THREE.Color('#eef3e0'), .45)); if (sale) { const ok = match(l); padCol(l, ok ? new THREE.Color(SC[l.status]).lerp(new THREE.Color('#eef3e0'), .18) : '#ddd6c8'); } });
  // soleil
  if (sun) { const el0 = [.42, .74, 1.08][SEASON], span = [8.4, 12, 15.4][SEASON], k = (HOUR - (13.5 - span / 2)) / span, el = Math.max(.02, Math.sin(clamp(k, 0, 1) * Math.PI) * el0), az = Math.PI / 2 + (k - .5) * Math.PI * ([.75, .95, 1.15][SEASON]);
    st.setSun(az, el, 2.6 * smooth(0, .12, el) + .2, el < .2 ? 0xffc28a : 0xfff1dc); st.hemi.intensity = .7 + el * .5; }
  else { st.setSun(Math.PI * .62, .9, 2.5); st.hemi.intensity = 1.15; }
  st.clearLabels();
  if (view === 'cmp') cmp.forEach(id => { const l = lots[id]; st.label(`Lot ${l.n} · ${MODELS[l.model][0]}`, new THREE.Vector3(l.x, 9, l.z), 'dot big').el.style.setProperty('--c', SC[l.status]); });
  else if (sale) lots.filter(l => match(l) && l.status === 'dispo').forEach(l => st.label(`Lot ${l.n} · ${kp(l.price)}`, new THREE.Vector3(l.x, 8.5, l.z), 'dot').el.style.setProperty('--c', SC.dispo));
  if (ch) lots.filter(l => { const s = stageAt(l, MON); return s > 0 && s < 5; }).forEach(l => { const s = stageAt(l, MON); st.label(`Lot ${l.n} · ${STAGES[s]}`, new THREE.Vector3(l.x, 10, l.z), 'dot').el.style.setProperty('--c', GRP[grpOf(s)][1]); });
  if (sun && !sel) [...lots].sort((a, b) => sunHours(b, SEASON) - sunHours(a, SEASON)).slice(0, 5).forEach(l => st.label(`Lot ${l.n} · ${sunHours(l, SEASON).toFixed(1).replace('.', ',')} h`, new THREE.Vector3(l.x, 8.5, l.z), 'dot').el.style.setProperty('--c', '#f5b301'));
  if (sun && sel) st.label(`${sunHours(sel.l, SEASON).toFixed(1).replace('.', ',')} h de soleil au jardin`, new THREE.Vector3(sel.l.x, 9, sel.l.z), 'dot big').el.style.setProperty('--c', '#f5b301');
  // indicateurs
  const sold = lots.filter(l => l.status === 'vendu' || l.status === 'reserve'), ca = sold.reduce((a, l) => a + l.price, 0), m2 = lots.reduce((a, l) => a + l.price, 0) / lots.reduce((a, l) => a + MODELS[l.model][3], 0);
  const dsp = lots.filter(l => l.status === 'dispo'), sh = m => mDate(m).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' });
  if (sale && !PRO) kpis($('#kpis'), [['Lots disponibles', `${dsp.length}<span style="font-size:.6em;color:var(--mute)"> / 22</span>`, '3 modèles de maison'], ['À partir de', kp(Math.min(...dsp.map(l => l.price))), 'terrain compris'], (() => { const ready = dsp.filter(l => l.start + l.dur <= TODAY).length; return ready ? ['Livraison', 'immédiate', ready + ' maison' + (ready > 1 ? 's' : '') + ' déjà construite' + (ready > 1 ? 's' : '')] : ['Livraison', '<span style="font-size:.6em;color:var(--mute)">dès </span>' + sh(Math.min(...dsp.map(l => l.start + l.dur))), 'lots disponibles']; })()]);
  if (sale && PRO) kpis($('#kpis'), [['Vendus ou réservés', `${sold.length}<span style="font-size:.6em;color:var(--mute)"> / 22</span>`, lots.filter(l => l.status === 'option').length + ' options en cours'], ['Chiffre sécurisé', keur(ca), Math.round(ca / lots.reduce((a, l) => a + l.price, 0) * 100) + ' % du programme'], ['Prix moyen', nf(m2) + ' €/m²', 'terrain compris']]);
  if (sun) kpis($('#kpis'), [['Saison', ['Hiver', 'Équinoxe', 'Été'][SEASON], ['21 décembre', '21 mars', '21 juin'][SEASON]], ['Jardins plein sud', lots.filter(l => l.side > 0).length + ' / 22', 'côté sud de la rue'], ['Soleil moyen', (lots.reduce((a, l) => a + sunHours(l, SEASON), 0) / 22).toFixed(1).replace('.', ',') + ' h', 'par jardin et par jour']]);
  if (ch) { const done = lots.filter(l => stageAt(l, MON) === 5).length, prog = lots.reduce((a, l) => a + stageK(l, MON), 0) / 22; kpis($('#kpis'), [['Livrées', `${done}<span style="font-size:.6em;color:var(--mute)"> / 22</span>`, fm(MON)], ['En chantier', lots.filter(l => { const s = stageAt(l, MON); return s > 0 && s < 5; }).length, 'maisons'], ['Avancement', Math.round(prog * 100) + ' %', 'du programme']]); }
  legend($('#legend'), sale ? Object.keys(SC).map(k => [SC[k], SL[k]]) : sun ? [['#f5b301', 'Soleil'], ['#5d6470', 'Ombre portée']] : GRP.map(([t, c]) => [c, t]));
  if (view === 'form') formPanel(); else if (view === 'ok') okPanel(); else if (view === 'cmp' && cmp.length === 2) cmpPanel(); else if (sel) detail(); else side();
  st.wake();
}

// ---------- Panneau ----------
const sideEl = $('#side'); sideEl._redo = () => update();
const fr1 = x => x.toFixed(1).replace('.', ',');
const avail = l => l.status === 'dispo' || l.status === 'option';
const delivery = l => l.start + l.dur;
const PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.3"/></svg>';
// bandeau de comparaison en attente d'un second lot
const cmpBar = () => cmp.length === 1 ? `<div class="cmpbar"><span>Lot ${lots[cmp[0]].n} à comparer : choisissez un second lot</span><button class="lk" id="cmpx">Annuler</button></div>` : '';
function side() { let h;
  if (mode === 'vente') { const L = lots.filter(l => l.status === 'dispo' && match(l)).sort((a, b) => a.price - b.price);
    h = `<h2>Trouver sa maison</h2><p class="sub">${L.length} lot${L.length > 1 ? 's' : ''} disponible${L.length > 1 ? 's' : ''} · touchez un lot pour sa fiche et son plan</p>${cmpBar()}
      <p class="sec">Budget maximum : <b style="color:var(--ink)">${kp(budget)}</b></p><input class="range" id="bud" type="range" min="300000" max="520000" step="10000" value="${budget}" aria-label="Budget maximum">
      <p class="sec">Chambres</p><div class="pills" id="beds">${[[0, 'Toutes'], [3, '3'], [4, '4'], [5, '5']].map(([v, t]) => `<button data-b="${v}" class="${v === beds ? 'on' : ''}">${t}</button>`).join('')}</div>
      <ul class="todo" style="margin-top:14px">${L.map(l => `<li class="${mob ? 'pinrow' : ''}"><button data-l="${l.id}"><span class="ic" style="background:#e6f5ec;color:${SC.dispo}">${l.n}</span><span><b>${MODELS[l.model][0]} · ${kp(l.price)}</b><span>${MODELS[l.model][2]} ch. · ${MODELS[l.model][3]} m² · jardin ${south(l)}</span></span></button>${mob ? `<button class="pin" data-p="${l.id}" aria-label="Voir le lot ${l.n} sur le plan">${PIN}<small>Plan</small></button>` : ''}</li>`).join('') || '<li class="note">Aucun lot : augmentez le budget.</li>'}</ul>`; }
  if (mode === 'soleil') h = `<h2>Le soleil, lot par lot</h2><p class="sub">Faites défiler la journée : les ombres sont celles du ${['21 décembre', '21 mars', '21 juin'][SEASON]}.</p>
      <div class="pills" id="season">${['Hiver', 'Équinoxe', 'Été'].map((t, i) => `<button data-s="${i}" class="${i === SEASON ? 'on' : ''}">${t}</button>`).join('')}</div>
      <p class="sec">Jardins les plus ensoleillés</p><ul class="todo">${[...lots].sort((a, b) => sunHours(b, SEASON) - sunHours(a, SEASON)).slice(0, 5).map(l => `<li><button data-l="${l.id}"><span class="ic" style="background:#fff4d6;color:#b07d00">${l.n}</span><span><b>${fr1(sunHours(l, SEASON))} h de soleil</b><span>Lot ${l.n} · jardin ${south(l)} · ${SL[l.status].toLowerCase()}</span></span></button></li>`).join('')}</ul>
      <p class="note">Estimation à partir de l’orientation du jardin et de la hauteur du soleil, à confirmer par l’étude d’ensoleillement de l’architecte.</p>`;
  if (mode === 'chantier') { const nx = lots.filter(l => stageAt(l, MON) < 5).map(l => [l, delivery(l)]).sort((a, b) => a[1] - b[1]).slice(0, 3);
    h = `<h2>Chantier en ${fm(MON)}</h2><p class="sub">${STN.map((w, i) => [lots.filter(l => stageAt(l, MON) === i).length, w]).filter(([n]) => n).map(([n, w]) => n + ' ' + w[n > 1 ? 1 : 0]).join(' · ')}</p>
      <p class="sec">Prochaines livraisons</p><ul class="todo">${nx.map(([l, e]) => `<li><button data-l="${l.id}"><span class="ic" style="background:#fbeee6;color:${A}">${l.n}</span><span><b>${fm(e)}</b><span>Lot ${l.n} · ${STAGES[stageAt(l, MON)]} · ${Math.round(stageK(l, MON) * 100)} %</span></span></button></li>`).join('') || '<li class="note">Tout est livré.</li>'}</ul>
      ${PRO ? '<div class="acts"><button class="btn pri" id="news">Envoyer l’avancement aux acquéreurs</button></div>' : ''}`; }
  if (!setHTML(sideEl, h)) return;
  sideEl.querySelectorAll('[data-l]').forEach(b => b.onclick = () => pick(lots[+b.dataset.l].ent, true));
  sideEl.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { pick(lots[+b.dataset.p].ent, true); onMap(); });
  const bu = $('#bud'); if (bu) { bu.oninput = () => { budget = +bu.value; update(); }; bu.onchange = () => setTimeout(update, 90); }
  const be = $('#beds'); if (be) be.onclick = e => { const b = e.target.closest('button'); if (b) { beds = +b.dataset.b; update(); } };
  const se = $('#season'); if (se) se.onclick = e => { const b = e.target.closest('button'); if (b) { SEASON = +b.dataset.s; tl.reconf({ format: fmH }); update(); } };
  const nw = $('#news'); if (nw) nw.onclick = () => toast(`Lettre d’avancement de ${fm(MON)} envoyée aux ${lots.filter(l => l.status === 'vendu' || l.status === 'reserve').length} acquéreurs, avec la maquette à jour`, '✉');
  const cx = $('#cmpx'); if (cx) cx.onclick = () => { cmp = []; update(); };
}
// téléphone : « Voir sur le plan » replie le tiroir pour laisser la maquette entière
function onMap() { if (mob) openSheet(false, true); }
function pick(ent, fly) { sel = ent; view = null; st.select(ent); st.ring(null, 3, 1); if (!ent) { st.ring(null); if (fly) st.flyTo(HOME); return update(); } const l = ent.l; st.ring(new THREE.Vector3(l.x, .35, l.z), 8);
  if (fly) { const [th, d] = arc(l); st.flyTo({ tx: l.x, tz: l.z, r: mob ? 80 : 58, ph: mode === 'soleil' ? .62 : .82, th }, 1.5 + .35 * d); } update(); }
// Vol vers un lot : la caméra tourne autour de la maison pendant l'approche (accélère, puis ralentit à l'arrivée) et se pose
// de trois quarts face à la façade. Des deux trois-quarts possibles, on garde celui dont l'arc est le plus proche de 125°.
function arc(l) { const front = Math.PI / 2 - l.rot, from = st.state.th, sweep = t => { let d = t - from; d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return Math.abs(d); };
  const c = [front - .55, front + .55].map(t => [t, sweep(t)]).sort((a, b) => Math.abs(a[1] - 2.2) - Math.abs(b[1] - 2.2)); return c[0]; }
// vue d'ensemble des deux lots comparés
function frameBoth() { const [a, b] = cmp.map(i => lots[i]), d = Math.hypot(a.x - b.x, a.z - b.z); st.flyTo({ tx: (a.x + b.x) / 2, tz: (a.z + b.z) / 2, r: clamp(d * (mob ? 2.2 : 1.5) + 50, 60, 230), ph: .8 }, 1.6); }
function showCmp() { view = 'cmp'; sel = null; st.select(null); const [a, b] = cmp.map(i => lots[i]); st.ring(new THREE.Vector3(a.x, .35, a.z), 8); st.ring(new THREE.Vector3(b.x, .35, b.z), 8, 1); frameBoth(); update(); }
function toggleCmp(l) { const i = cmp.indexOf(l.id);
  if (i >= 0) { cmp.splice(i, 1); update(); return; }
  if (cmp.length === 2) cmp.pop(); cmp.push(l.id);
  if (cmp.length === 2) showCmp(); else { toast(`Lot ${l.n} retenu : choisissez un second lot à comparer`, '⇄'); update(); } }
function visit(ids) { form.lots = ids; form.err = ''; view = 'form'; update(); }

// Plan de la maison en SVG : pièces et surfaces, jardin en haut, flèche du nord tournée selon le lot
function planSVG(l) { const P = PLANS[l.model], gap = 1.4, n = P.niv.length, top = P.out ? Math.min(0, ...P.out.map(o => o[1])) : 0, m = .9;
  const W = n * P.w + (n - 1) * gap, H = P.h - top, vb = `${-m} ${top - m - .9} ${W + 2 * m} ${H + 2 * m + 1.9}`;
  const room = (r, ox) => { const [x, y, w, h, t] = r, a = w * h, fs = Math.min(.6, w / (t.length * .56 + .4), h / 2.2), big = w >= 1.9 && h >= 1.9;
    return `<rect x="${ox + x}" y="${y}" width="${w}" height="${h}" class="rm"/><text x="${ox + x + w / 2}" y="${y + h / 2 + (big ? -.12 : .15)}" font-size="${fs.toFixed(2)}">${esc(t)}</text>${big ? `<text class="ar" x="${ox + x + w / 2}" y="${y + h / 2 + .5}" font-size="${Math.max(.4, fs * .82).toFixed(2)}">${Math.round(a)} m²</text>` : ''}`; };
  let g = ''; (P.out || []).forEach(([x, y, w, h, t, pool]) => { g += `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="${pool ? 'pool' : 'ter'}"/><text class="ar" x="${x + w / 2}" y="${y + h / 2 + .15}" font-size=".42">${t}</text>`; });
  P.niv.forEach((nv, k) => { const ox = k * (P.w + gap); g += nv.r.map(r => room(r, ox)).join(''); if (n > 1) g += `<text class="nv" x="${ox + P.w / 2}" y="${P.h + .75}" font-size=".46">${nv.nom}</text>`; });
  g += `<text class="cap" x="${W / 2}" y="${top - .35}" font-size=".46">▲ Jardin</text>${n === 1 ? `<text class="cap" x="${W / 2}" y="${P.h + .75}" font-size=".46">Rue ▼</text>` : ''}`;
  const b = bearing(l);
  return `<div class="plan"><svg viewBox="${vb}" role="img" aria-label="Plan du modèle ${MODELS[l.model][0]}">${g}</svg>
    <div class="nord" title="Orientation du lot"><svg viewBox="-12 -12 24 24"><circle r="11.5"/><g transform="rotate(${(-b).toFixed(0)})"><path d="M0-5.6 2.4 0H-2.4z" class="n"/><path d="M0 5.6 2.4 0H-2.4z"/></g><text x="${(Math.sin(-b * Math.PI / 180) * 8.3).toFixed(2)}" y="${(-Math.cos(-b * Math.PI / 180) * 8.3 + 2).toFixed(2)}" font-size="5.6">N</text></svg><span>Jardin<br><b>${south(l)}</b></span></div></div>`; }

function rowsOf(l) { const Md = MODELS[l.model], s = stageAt(l, mode === 'chantier' ? MON : TODAY), loan = l.price * 1.025 * .9, mens = loan * (.036 / 12) / (1 - Math.pow(1 + .036 / 12, -300));
  return { Md, s, mens }; }
function detail() { const l = sel.l, { Md, s, mens } = rowsOf(l), inCmp = cmp.includes(l.id), other = cmp.find(i => i !== l.id);
  const cmpLbl = inCmp ? 'Retirer de la comparaison' : other !== undefined && cmp.length === 1 ? `Comparer au lot ${lots[other].n}` : 'Comparer';
  const h = `<h2>Lot ${l.n} · ${Md[0]}</h2><p class="sub">${Md[1]} · ${Md[2]} ch. · ${Md[3]} m² · terrain ${l.terr} m²</p>${badge(SL[l.status], SC[l.status])}
    <p class="sec">Plan de la maison</p>${planSVG(l)}
    <dl class="rows"><dt>Prix</dt><dd>${eur(l.price)}</dd><dt>Mensualité</dt><dd>≈&nbsp;${eur(mens)}&nbsp;/&nbsp;mois</dd><dt>Frais de notaire</dt><dd>≈&nbsp;${eur(l.price * .025)}</dd><dt>Jardin orienté</dt><dd>${south(l)}</dd><dt>Soleil au jardin</dt><dd>${fr1(sunHours(l, 0))}&nbsp;h l’hiver, ${fr1(sunHours(l, 2))}&nbsp;h l’été</dd><dt>Livraison</dt><dd>${s < 5 ? fm(delivery(l)) : 'livrée'}</dd></dl>
    <div class="acts">${avail(l) ? `<button class="btn pri" id="visit">Demander une visite</button><button class="btn" id="cmpb">${cmpLbl}</button>` : `<button class="btn pri" id="others">Voir les lots disponibles</button>`}${mob ? '<button class="btn" id="map">Voir sur le plan</button>' : ''}${mode !== 'soleil' ? '<button class="btn" id="sun">Voir le soleil</button>' : ''}${PRO && l.status === 'dispo' ? '<button class="btn" id="opt">Poser une option 7 jours</button>' : ''}</div>
    <p class="note">${avail(l) ? '' : `Ce lot est ${SL[l.status].toLowerCase()}. `}Mensualité sur 25 ans à 3,6 %, apport de 10 %, hors assurance. Frais de notaire réduits du neuf. Exemple non contractuel.</p>`;
  if (!setHTML(sideEl, '<button class="x" aria-label="Fermer">×</button>' + h)) return;
  sideEl.querySelector('.x').onclick = () => pick(null);
  const on = (id, f) => { const b = $('#' + id); if (b) b.onclick = f; };
  on('visit', () => visit(cmp.length === 2 && inCmp ? [...cmp] : [l.id])); on('cmpb', () => toggleCmp(l)); on('others', () => { pick(null, true); });
  on('map', () => { onMap(); const [th] = arc(l); st.flyTo({ tx: l.x, tz: l.z, r: 80, ph: .82, th }, 1.4); });
  on('opt', () => { l.status = 'option'; toast(`Option posée sur le lot ${l.n} jusqu’au ${new Date(Date.now() + 7 * 864e5).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`); update(); });
  on('sun', () => { setMode('soleil'); go('soleil', true); st.flyTo({ tx: l.x, tz: l.z, r: mob ? 80 : 58, ph: .62 }); tl.play(true); });
}
// Comparaison côte à côte : la meilleure valeur de chaque ligne est mise en avant
function cmpPanel() { const [a, b] = cmp.map(i => lots[i]), A2 = rowsOf(a), B2 = rowsOf(b);
  const line = (t, va, vb, sa, sb, low) => { const best = sa === sb || sa == null ? 0 : (low ? sa < sb : sa > sb) ? 1 : 2; return `<tr><th>${t}</th><td class="${best === 1 ? 'best' : ''}">${va}</td><td class="${best === 2 ? 'best' : ''}">${vb}</td></tr>`; };
  const h = `<h2>Lot ${a.n} ou lot ${b.n} ?</h2><p class="sub">Comparaison côte à côte · en vert, l’avantage de chaque ligne</p>
    <table class="cmp"><thead><tr><th></th><th>Lot ${a.n} · ${A2.Md[0]}</th><th>Lot ${b.n} · ${B2.Md[0]}</th></tr></thead><tbody>
    ${line('Prix', eur(a.price), eur(b.price), a.price, b.price, 1)}${line('Mensualité', '≈&nbsp;' + eur(A2.mens), '≈&nbsp;' + eur(B2.mens), A2.mens, B2.mens, 1)}
    ${line('Maison', `${A2.Md[1]}`, `${B2.Md[1]}`)}${line('Chambres', A2.Md[2], B2.Md[2], A2.Md[2], B2.Md[2])}${line('Surface', A2.Md[3] + ' m²', B2.Md[3] + ' m²', A2.Md[3], B2.Md[3])}
    ${line('Terrain', a.terr + ' m²', b.terr + ' m²', a.terr, b.terr)}${line('Jardin', south(a), south(b))}${line('Soleil l’hiver', fr1(sunHours(a, 0)) + ' h', fr1(sunHours(b, 0)) + ' h', sunHours(a, 0), sunHours(b, 0))}
    ${line('Livraison', fm(delivery(a)), fm(delivery(b)), delivery(a), delivery(b), 1)}</tbody></table>
    <div class="acts"><button class="btn pri" id="visit2">Visiter les deux lots</button><button class="btn" data-f="${a.id}">Fiche du lot ${a.n}</button><button class="btn" data-f="${b.id}">Fiche du lot ${b.n}</button>${mob ? '<button class="btn" id="map2">Voir sur le plan</button>' : ''}</div>`;
  if (!setHTML(sideEl, '<button class="x" aria-label="Fermer la comparaison">×</button>' + h)) return;
  sideEl.querySelector('.x').onclick = () => { cmp = []; pick(null, true); };
  $('#visit2').onclick = () => visit([...cmp]); sideEl.querySelectorAll('[data-f]').forEach(x => x.onclick = () => pick(lots[+x.dataset.f].ent, true));
  const m2 = $('#map2'); if (m2) m2.onclick = () => { onMap(); frameBoth(); };
}
// Demande de visite : le ou les lots sont déjà renseignés ; démonstration, rien n'est envoyé
function formPanel() { const L = form.lots.map(i => lots[i]), pill = (k, v, t) => `<button type="button" data-k="${k}" data-v="${v}" class="${form[k] === v ? 'on' : ''}">${t}</button>`;
  const h = `<h2>Demander une visite</h2><p class="sub">${L.map(l => `Lot ${l.n} · ${MODELS[l.model][0]}`).join(' et ')} · un conseiller vous rappelle sous 24 h</p>
    <form class="form" id="vf" novalidate>
      <div class="chips">${L.map(l => `<span class="chip"><i style="background:${SC[l.status]}"></i>Lot ${l.n} · ${kp(l.price)}</span>`).join('')}</div>
      <label>Nom<input name="nom" autocomplete="name" value="${esc(form.nom)}" placeholder="Prénom et nom"></label>
      <label>Téléphone<input name="tel" type="tel" inputmode="tel" autocomplete="tel" value="${esc(form.tel)}" placeholder="Ex. 06 12 34 56 78"></label>
      <label class="wide">E-mail<input name="mail" type="email" inputmode="email" autocomplete="email" value="${esc(form.mail)}" placeholder="vous@exemple.fr"></label>
      <div class="fld"><span>Jour</span><div class="pills">${pill('jour', 'sem', 'En semaine')}${pill('jour', 'sam', 'Samedi')}</div></div>
      <div class="fld"><span>Créneau</span><div class="pills">${pill('cren', 'matin', 'Matin')}${pill('cren', 'am', 'Après-midi')}</div></div>
      <label class="wide">Message (facultatif)<textarea name="msg" rows="1" placeholder="Vos questions, votre projet">${esc(form.msg)}</textarea></label>
      <p class="err wide" role="alert">${esc(form.err)}</p>
      <p class="note wide">Démonstration : aucune donnée n’est envoyée ni conservée.</p>
    </form>
    <div class="acts"><button class="btn pri" id="send">Envoyer la demande</button><button class="btn" id="back">Retour</button></div>`;
  if (!setHTML(sideEl, '<button class="x" aria-label="Fermer">×</button>' + h)) return;
  const f = $('#vf'); f.oninput = e => { if (e.target.name) form[e.target.name] = e.target.value; if (form.err && valid()) { form.err = ''; const x = sideEl.querySelector('.err'); if (x) x.textContent = ''; } };
  f.onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; form[b.dataset.k] = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
  f.onsubmit = e => { e.preventDefault(); send(); };
  const back = () => { if (form.lots.length === 2) { cmp = [...form.lots]; showCmp(); } else pick(lots[form.lots[0]].ent, false); };
  sideEl.querySelector('.x').onclick = back; $('#back').onclick = back; $('#send').onclick = send;
}
const valid = () => form.nom.trim().length > 1 && (form.tel.replace(/\D/g, '').length >= 10 || /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(form.mail.trim()));
function send() { const ok = valid();
  if (!ok) { form.err = 'Indiquez votre nom et un téléphone ou un e-mail pour être rappelé.'; const e = sideEl.querySelector('.err'); if (e) e.textContent = form.err; sideEl.querySelector(form.nom.trim().length > 1 ? '[name=tel]' : '[name=nom]')?.focus(); return; }
  form.err = ''; form.ref = 'OLI-' + (1000 + Math.floor(Math.random() * 9000)); view = 'ok'; update(); }
function okPanel() { const L = form.lots.map(i => lots[i]);
  const h = `<h2>Demande envoyée</h2><p class="sub">Référence ${form.ref} · un conseiller vous rappelle sous 24 h</p>${badge('Visite demandée', SC.dispo)}
    <dl class="rows"><dt>Lot${L.length > 1 ? 's' : ''}</dt><dd>${L.map(l => 'Lot ' + l.n).join(' et ')}</dd><dt>Créneau souhaité</dt><dd>${form.jour === 'sam' ? 'Samedi' : 'En semaine'}, ${form.cren === 'matin' ? 'le matin' : 'l’après-midi'}</dd><dt>Contact</dt><dd>${esc(form.nom.trim())}</dd></dl>
    <div class="acts"><button class="btn pri" id="more">Voir les autres lots</button></div>
    <p class="note">Démonstration : aucune donnée n’a été envoyée. Dans la vraie version, un conseiller reçoit votre demande avec les lots choisis.</p>`;
  if (!setHTML(sideEl, '<button class="x" aria-label="Fermer">×</button>' + h)) return;
  const done = () => { cmp = []; view = null; pick(null, true); }; sideEl.querySelector('.x').onclick = done; $('#more').onclick = done;
}
st.onPick = ent => { tl.play(false); pick(ent, !!ent); };
st.onHover = (ent, xy) => { if (!ent || !xy) return tip(null); const l = ent.l; tip(`<b>Lot ${l.n} · ${MODELS[l.model][0]}</b> · ${SL[l.status]}<br><span>${kp(l.price)} · ${MODELS[l.model][2]} ch. · ${MODELS[l.model][3]} m² · jardin ${south(l)}</span>`, xy.x, xy.y); };
go('vente'); $('.loading')?.remove();
window.__demo = { st, lots, pick, go: m => { setMode(m); go(m); }, set v(x) { tl.play(false); tl.set(x); }, cmp: (a, b) => { cmp = [a, b]; showCmp(); }, visit: ids => visit(ids), get view() { return view; }, form };
