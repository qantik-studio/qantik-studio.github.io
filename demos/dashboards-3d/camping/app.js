// Camping Les Pins Bleus : 66 hébergements et emplacements sur une saison (1er avril – 30 septembre 2027).
// Trois lectures : occupation (gérant), ménage (équipes), vue client (réservation directe sans commission).
import { THREE, createStage, mat, rbox, box, at, mesh, merged, canvasTex, person, forest, rng, clamp, lerp, nf, eur, keur, esc, $, toast, tip, setHTML, segmented, timeline, kpis, badge, legend, mob, mergeGeometries } from '../kit/kit.js';

const G = '#1f7a4d', CS = { occ: '#2fa36b', arr: '#3a7bf6', dep: '#f08a24', rot: '#e5484d', free: '#efe7d2' }, CM = { fait: '#2fa36b', cours: '#3a7bf6', afaire: '#f08a24' };
const TYPES = { cottage: ['Cottage vue lac', 189, 6, 40], mh: ['Mobil-home 3 chambres', 129, 6, 32], lodge: ['Lodge toilé', 99, 5, 28], empl: ['Emplacement 100 m²', 42, 6, 100] };
const ALLEYS = [-30, 14, 44], ROWS = [[-36.5, 'cottage'], [-23.5, 'mh'], [7.5, 'mh'], [20.5, 'lodge'], [37.5, 'empl'], [50.5, 'empl']], XS = Array.from({ length: 11 }, (_, i) => -52.5 + i * 10.5);
const D0 = new Date(2027, 3, 1), NDAYS = 183, dayDate = d => { const x = new Date(D0); x.setDate(x.getDate() + d); return x; };
const fd = (d, o = { weekday: 'short', day: 'numeric', month: 'short' }) => dayDate(d).toLocaleDateString('fr-FR', o);
const occTarget = d => { const m = dayDate(d).getMonth(); return [0, 0, 0, .34, .5, .72, .97, .99, .55][m]; };
const seasonK = d => { const m = dayDate(d).getMonth(); return m === 6 || m === 7 ? 1.35 : m === 5 ? .95 : m === 8 ? .85 : .7; };
const NAMES = ['Famille Durand', 'Famille Müller', 'M. et Mme Petit', 'Famille Janssen', 'Famille Rossi', 'Groupe Leroy', 'Famille Smith', 'Famille Bonnet', 'Famille Vermeer', 'M. Garcia', 'Famille Klein', 'Famille Roux', 'Famille Schmidt', 'Famille Martin', 'Famille De Vries', 'Famille Blanc'];
const SRCS = [['Direct', .38], ['Booking', .3], ['Comparateur', .2], ['Téléphone', .12]];

// ---------- Hébergements et séjours (déterministes) ----------
const r = rng(31), plots = [];
ROWS.forEach(([z, type], ri) => XS.forEach((x, ci) => { const n = plots.length; plots.push({ id: n, code: 'ABCDEF'[ri] + String(ci + 1).padStart(2, '0'), x, z, type, ri, stays: [] }); }));
for (const p of plots) { let t = Math.floor(r() * 6); const weekly = p.type !== 'empl';
  while (t < NDAYS) { if (r() > occTarget(t) + .06) { t += 1 + Math.floor(r() * 4); continue; }
    if (weekly) { const sat = (6 - dayDate(t).getDay() + 7) % 7; t += sat; }
    const len = weekly ? (r() < .7 ? 7 : 14) : 2 + Math.floor(r() * 12); if (t + len > NDAYS) break;
    let x = r(), src = SRCS.find(s => (x -= s[1]) < 0)?.[0] ?? 'Direct';
    p.stays.push({ s: t, e: t + len, who: NAMES[Math.floor(r() * NAMES.length)], pax: 2 + Math.floor(r() * 5), src, kind: ['tent', 'caravan', 'van'][Math.floor(r() * 3)], col: ['#e5484d', '#3a7bf6', '#f5b301', '#f1f3f5', '#2b2f36', '#7fd1c7'][Math.floor(r() * 6)] });
    t += len; if (r() > occTarget(t)) t += 1 + Math.floor(r() * 5); } }
function state(p, d) { const a = p.stays.find(s => s.s === d), b = p.stays.find(s => s.e === d), in_ = p.stays.find(s => s.s < d && s.e > d);
  if (a && b) return ['rot', a, b]; if (a) return ['arr', a]; if (b) return ['dep', null, b]; if (in_) return ['occ', in_]; return ['free']; }
const occAt = d => plots.filter(p => p.stays.some(s => s.s <= d && s.e > d)).length / plots.length;
const revDay = d => plots.reduce((a, p) => { const s = p.stays.find(x => x.s <= d && x.e > d); return a + (s ? TYPES[p.type][1] * seasonK(d) : 0); }, 0);
const free = (p, d, n) => !p.stays.some(s => s.s < d + n && s.e > d);

// ---------- Scène ----------
const st = createStage({ canvas: $('#c'), size: 75, fog: '#eef0e4', fogNear: 170, fogFar: 420, cam: mob ? { tx: -2, ty: 0, tz: 6, th: 1.4, ph: .78, r: 175 } : { tx: 0, ty: 0, tz: 6, th: 1.2, ph: .8, r: 140 }, rMax: 260 });
const { scene } = st;
scene.add(mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), mat('#c9dca0'), false));
const grassTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#bcd68f'; g.fillRect(0, 0, w, h); const rr = rng(2); for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${70 + rr() * 50},${120 + rr() * 40},${40 + rr() * 20},.16)`; g.fillRect(rr() * w, rr() * h, 3, 3); } g.fillStyle = 'rgba(160,120,60,.12)'; for (let i = 0; i < 300; i++) g.fillRect(rr() * w, rr() * h, 2, 2); }, [10, 8]);
scene.add(mesh(at(box(130, .2, 104), 0, -.08, 8), [mat('#bcd68f'), mat('#bcd68f'), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }), mat('#bcd68f'), mat('#bcd68f'), mat('#bcd68f')], false));
// lac et plage
scene.add(mesh(at(box(200, .1, 40), 0, -.02, -68), new THREE.MeshStandardMaterial({ color: '#58b9d6', roughness: .1, metalness: .1, emissive: new THREE.Color('#1d7c9c'), emissiveIntensity: .2 }), false));
scene.add(mesh(at(box(200, .16, 6), 0, .02, -46), mat('#f3dfb3'), false));
// allées en sable
const sandM = mat('#ecd9ae', { rough: 1 }), al = [];
for (const z of ALLEYS) al.push(at(box(124, .1, 4.2), 0, .05, z)); for (const x of [-58, 0, 58]) al.push(at(box(4.2, .1, 98), x, .05, 7));
al.push(at(box(12, .1, 4.2), -64, .05, 14)); scene.add(merged(al, sandM, false));
// route d'accès et parking de l'accueil
scene.add(mesh(at(box(14, .08, 140), -76, 0, 0), mat('#9ea4ad', { rough: 1 }), false));
// parcelles : socles instanciés (couleur selon l'état), haies fusionnées
const padGeo = rbox(9.6, .12, 8.6, .4), pads = new THREE.InstancedMesh(padGeo, new THREE.MeshStandardMaterial({ roughness: .95 }), plots.length); pads.receiveShadow = true;
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V1 = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
plots.forEach((p, i) => { pads.setMatrixAt(i, M4.compose(P.set(p.x, .06, p.z), Q, V1)); pads.setColorAt(i, new THREE.Color(CS.free)); }); scene.add(pads);
const hedge = []; plots.forEach(p => { const side = p.z < (ALLEYS.find(a => Math.abs(a - p.z) < 8)) ? -1 : 1; hedge.push(at(rbox(10.4, .8, .6, .25), p.x, .4, p.z + side * 4.6)); hedge.push(at(rbox(.5, .7, 7.6, .22), p.x - 5.1, .35, p.z)); });
scene.add(merged(hedge, mat('#7fb069', { flat: true })));
// hébergements fixes, instanciés par type
function inst(geo, m, list) { const im = new THREE.InstancedMesh(geo, m, list.length); im.castShadow = im.receiveShadow = true; list.forEach((p, i) => im.setMatrixAt(i, M4.compose(P.set(p.x, 0, p.z), Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot || 0), V1))); scene.add(im); return im; }
const byType = t => plots.filter(p => p.type === t).map(p => ({ ...p, rot: p.z < ALLEYS.find(a => Math.abs(a - p.z) < 8) ? 0 : Math.PI }));
const cot = byType('cottage'), mh = byType('mh'), lod = byType('lodge');
inst(mergeGeometries([at(rbox(7.6, 2.7, 4.2, .2), 0, 1.6, -1.2).toNonIndexed()]), mat('#f4efe5'), cot);
inst(mergeGeometries([at(box(8.2, .25, 5), 0, 3.05, -1.2).toNonIndexed(), at(box(4, .18, 2.4), 1.5, .45, 2.2).toNonIndexed()]), mat('#b98a5e'), cot);
inst(mergeGeometries([at(box(7.4, .35, .12), 0, 2, .87).toNonIndexed()]), mat('#2a4a5e', { rough: .1 }), cot);
inst(mergeGeometries([at(rbox(8, 2.5, 3.4, .18), 0, 1.5, -1.4).toNonIndexed()]), mat('#ffffff'), mh);
inst(mergeGeometries([at(box(8.04, .45, 3.44), 0, 1.15, -1.4).toNonIndexed(), at(box(3.2, .2, 2.2), 1.8, .4, 1.4).toNonIndexed()]), mat('#2fa36b'), mh);
inst(mergeGeometries([at(new THREE.CylinderGeometry(2.4, 2.4, 6.4, 3, 1, false), 0, 1.25, -1, 0, 0, Math.PI / 2).toNonIndexed()]), mat('#f1e6cf', { flat: true }), lod).position.y = .2;
inst(mergeGeometries([at(box(7.2, .3, 6), 0, .25, -.4).toNonIndexed()]), mat('#a77b52'), lod);
// éléments variables : voitures, tentes, caravanes, vans (instanciés, repositionnés chaque jour)
const N = plots.length, hide = new THREE.Matrix4().makeScale(0, 0, 0);
const mk = (g, m) => { const im = new THREE.InstancedMesh(g, m, N); im.castShadow = true; im.receiveShadow = true; for (let i = 0; i < N; i++) im.setMatrixAt(i, hide); scene.add(im); return im; };
const carBody = mk(rbox(4.1, .8, 1.8, .26).clone().translate(0, .72, 0), new THREE.MeshStandardMaterial({ roughness: .35, metalness: .2 }));
const carTop = mk(rbox(2, .5, 1.5, .14).clone().translate(-.2, 1.3, 0), mat('#34485c', { rough: .15, metal: .4 }));
const tent = mk(new THREE.ConeGeometry(1.9, 1.9, 4).rotateY(Math.PI / 4).translate(0, .95, 0), new THREE.MeshStandardMaterial({ roughness: .8, flatShading: true }));
const carav = mk(rbox(5, 2.2, 2.2, .5).clone().translate(0, 1.4, 0), mat('#fbfaf6'));
const van = mk(rbox(5.6, 2.5, 2.1, .35).clone().translate(0, 1.5, 0), mat('#f3f0e8'));
// piscine, toboggan, snack, accueil, sanitaires
const poolM = new THREE.MeshStandardMaterial({ color: '#3cc6e6', roughness: .06, emissive: new THREE.Color('#0d8fb2'), emissiveIntensity: .25 });
scene.add(mesh(at(rbox(36, .35, 16, .3), 0, .1, -8), mat('#f2ece0'), false));
scene.add(mesh(at(box(22, .2, 9), -4, .26, -8), poolM, false), mesh(at(box(7, .2, 6), 11, .26, -10), poolM, false));
const slideM = mat('#ff7a59', { rough: .4 }), sl = []; for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 1.6; sl.push(at(box(1.2, .35, 2.2), 13 + Math.cos(a) * 2.5, 5.6 - i * .3, -3 + Math.sin(a) * 2.5, -a)); }
sl.push(at(box(.4, 6, .4), 15.2, 3, -3), at(box(.4, 6, .4), 10.8, 3, -3)); scene.add(merged(sl, slideM));
scene.add(merged([at(rbox(9, 3, 5, .2), -26, 1.5, -10)], mat('#ffffff')), merged([at(box(10, .2, 7), -26, 3.1, -9)], mat('#f5b301')));
scene.add(merged([at(rbox(10, 3.4, 6, .2), -64, 1.7, 22), at(box(11, .25, 7.4), -64, 3.5, 22)], mat('#ffffff')));
scene.add(mesh(at(box(11.2, .6, 7.6), -64, 3.9, 22), mat(G)));
for (const [x, z] of [[-46, -6], [46, -6], [29, 29]]) scene.add(merged([at(rbox(8, 2.8, 5, .2), x, 1.4, z)], mat('#e9eef2')), merged([at(box(8.6, .3, 5.6), x, 2.9, z)], mat('#5b8fb0')));
const play = [at(new THREE.SphereGeometry(1.2, 10, 8), 24, 1, -12), at(new THREE.ConeGeometry(1, 2.4, 6), 27, 1.2, -9), at(rbox(3, 1, 1, .3), 22, .5, -6)]; scene.add(merged(play, mat('#f5b301')));
const umb = [[], []]; for (let i = 0; i < 6; i++) umb[i % 2].push(at(new THREE.ConeGeometry(1.2, .45, 8), -13 + i * 3.8, 2.5, -1.8), at(new THREE.CylinderGeometry(.05, .05, 2.4, 5), -13 + i * 3.8, 1.2, -1.8)); scene.add(merged(umb[0], mat('#ffffff')), merged(umb[1], mat('#ff7a59')));
// pins parasols autour des parcelles
const tp = [], rt = rng(77); plots.forEach(p => { if (rt() < .5) tp.push([p.x + 5 + (rt() - .5), p.z + (rt() - .5) * 6]); });
for (let i = 0; i < 70; i++) { const x = -66 + rt() * 132, z = -44 + rt() * 104; if (Math.abs(x) < 20 && z > -18 && z < 2) continue; if (plots.some(p => Math.abs(p.x - x) < 4 && Math.abs(p.z - z) < 4)) continue; tp.push([x, z]); }
for (let i = 0; i < 40; i++) tp.push([-70 + rt() * 140, 62 + rt() * 14]);
const pines = forest(tp, 'round', { color: '#6aa55a', trunk: '#8a5a3a', seed: 5, scale: .95 }); pines.children[1].geometry = new THREE.IcosahedronGeometry(1.7, 1).scale(1.45, .5, 1.45).translate(0, 4.9, 0); scene.add(pines);
// vacanciers qui se promènent
const walkers = Array.from({ length: mob ? 8 : 16 }, (_, i) => { const p = person(['#ff7a59', '#3a7bf6', '#f5b301', '#ffffff', '#e5484d', '#7c5cff'][i % 6]); p.scale.setScalar(1.25); scene.add(p); return { p, a: ALLEYS[i % 3], x0: -55 + (i * 37) % 110, v: (i % 2 ? 1 : -1) * (1.1 + (i % 5) * .2) }; });
// zones de saisie (une boîte invisible par parcelle)
plots.forEach(p => { const h = mesh(at(box(10, 4, 9), p.x, 2, p.z), new THREE.MeshBasicMaterial({ visible: false }), false); h.userData.hitOnly = true; scene.add(h); st.addPick({ kind: 'plot', p }, h, false); });

// ---------- État ----------
let D = 105, mode = 'occ', sel = null, nights = 7, fType = 'all';
const tl = timeline($('#tl'), { min: 0, max: NDAYS - 1, step: 1, value: D, speed: 6, aria: 'Jour de la saison', format: d => [fd(Math.round(d), { weekday: 'long', day: 'numeric', month: 'long' }), Math.round(occAt(Math.round(d)) * 100) + ' % occupé'], onChange: d => { D = Math.round(d); update(); }, ticks: ['avril', 'mai', 'juin', 'juil.', 'août', 'sept.'] });
tl.setStrip(Array.from({ length: 61 }, (_, i) => `color-mix(in srgb, ${G} ${Math.round(occAt(i * 3) * 100)}%, #f3f0e4)`));
const HOME = mob ? { tx: -2, tz: 6, th: 1.4, ph: .78, r: 175 } : { tx: 0, tz: 6, th: 1.2, ph: .8, r: 140 };
function go(m) { mode = m; sel = null; st.ring(null); tl.play(false); st.flyTo(HOME);
  if (m === 'client' && plots.filter(p => free(p, D, nights)).length < 6) { let d = 65; while (dayDate(d).getDay() !== 6) d++; tl.set(d, true); D = d; }
  update(); }
const setMode = segmented($('#modes'), [['occ', 'Occupation'], ['menage', 'Ménage'], ['client', 'Vue client']], mode, go);
st.onFrame.push((dt, t) => { tl.tick(dt); walkers.forEach(w => { let x = w.x0 + w.v * t * 1.6; x = ((x + 60) % 120 + 120) % 120 - 60; w.p.position.set(x, 0, w.a + (w.v > 0 ? -1 : 1)); w.p.rotation.y = w.v > 0 ? 0 : Math.PI; w.p.position.y = Math.abs(Math.sin(t * 6 + w.x0)) * .08; }); });

function cleanPlan(d) { const L = plots.map(p => ({ p, s: state(p, d) })).filter(x => x.s[0] === 'dep' || x.s[0] === 'rot').sort((a, b) => (b.s[0] === 'rot') - (a.s[0] === 'rot') || a.p.x - b.p.x);
  const AG = ['Inès', 'Paulo', 'Marie', 'Yanis']; L.forEach((x, i) => { x.ag = AG[i % 4]; const k = i / Math.max(1, L.length); x.st = i < 4 + Math.floor(L.length * .35) && i >= 4 ? 'fait' : i < 4 ? 'cours' : 'afaire'; if (x.s[0] === 'rot' && x.st === 'afaire') x.st = 'cours'; }); return { L, AG }; }
function update() {
  const d = D, c = new THREE.Color(), plan = mode === 'menage' ? cleanPlan(d) : null;
  let ci = 0;
  plots.forEach((p, i) => { const [s, cur] = state(p, d); let col = CS[s] || CS.free;
    if (mode === 'occ' && s === 'rot') col = CS.arr;
    if (mode === 'menage') { const x = plan.L.find(y => y.p === p); col = x ? CM[x.st] : '#f3efe2'; }
    if (mode === 'client') col = (fType === 'all' || p.type === fType) && free(p, d, nights) ? '#58c48b' : '#e9e4d6';
    pads.setColorAt(i, c.set(col));
    const live = s === 'occ' || s === 'arr' || s === 'rot' ? cur : null;
    const side = p.z < ALLEYS.find(a => Math.abs(a - p.z) < 8) ? 1 : -1;
    if (live) { carBody.setMatrixAt(i, M4.compose(P.set(p.x + 2.4, 0, p.z + side * 2.4), Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), V1)); carBody.setColorAt(i, c.set(live.col)); carTop.setMatrixAt(i, M4); }
    else { carBody.setMatrixAt(i, hide); carTop.setMatrixAt(i, hide); }
    const k = p.type === 'empl' && live ? live.kind : null;
    tent.setMatrixAt(i, k === 'tent' ? M4.compose(P.set(p.x - 1.5, 0, p.z - side * 1), Q.identity(), V1) : hide); if (k === 'tent') tent.setColorAt(i, c.set(['#ff7a59', '#3a7bf6', '#f5b301', '#2fa36b'][p.id % 4]));
    carav.setMatrixAt(i, k === 'caravan' ? M4.compose(P.set(p.x - 1, 0, p.z - side * 1), Q.identity(), V1) : hide);
    van.setMatrixAt(i, k === 'van' ? M4.compose(P.set(p.x - 1, 0, p.z - side * 1), Q.identity(), V1) : hide); });
  for (const im of [pads, carBody, carTop, tent, carav, van]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  // étiquettes
  st.clearLabels();
  if (mode === 'client') plots.filter(p => (fType === 'all' || p.type === fType) && free(p, d, nights)).slice(0, mob ? 8 : 26).forEach(p => st.label(`${Math.round(TYPES[p.type][1] * seasonK(d))} €`, new THREE.Vector3(p.x, 3.6, p.z), 'dot').el.style.setProperty('--c', '#2fa36b'));
  else if (!mob) [['Cottages vue lac', -36.5], ['Mobil-homes', -23.5], ['Mobil-homes', 7.5], ['Lodges', 20.5], ['Emplacements', 44]].forEach(([t, z]) => st.label(esc(t), new THREE.Vector3(-58, 2.5, z)));
  if (!mob && mode !== 'client') { st.label('Espace aquatique', new THREE.Vector3(0, 6.5, -8)); st.label('Accueil', new THREE.Vector3(-64, 5.5, 22)); }
  // indicateurs
  const today = plots.map(p => state(p, d)), arr = today.filter(s => s[0] === 'arr' || s[0] === 'rot').length, dep = today.filter(s => s[0] === 'dep' || s[0] === 'rot').length, rot = today.filter(s => s[0] === 'rot').length;
  if (mode === 'occ') kpis($('#kpis'), [['Occupation', Math.round(occAt(d) * 100) + ' %', Math.round(occAt(d) * 66) + ' sur 66'], ['Arrivées', arr, 'aujourd’hui']]);
  if (mode === 'menage') { const f = plan.L.filter(x => x.st === 'fait').length; kpis($('#kpis'), [['Ménages', `${f}<span style="font-size:.6em;color:var(--mute)"> / ${plan.L.length}</span>`, 'faits à 11 h 30'], ['Urgents', rot, 'avant 16 h', rot ? 'dn' : '']]); }
  if (mode === 'client') { const L = plots.filter(p => (fType === 'all' || p.type === fType) && free(p, d, nights)); kpis($('#kpis'), [['Disponibles', L.length, nights + ' nuits'], ['À partir de', L.length ? Math.round(Math.min(...L.map(p => TYPES[p.type][1])) * seasonK(d)) + ' €' : '–', 'la nuit']]); }
  legend($('#legend'), mode === 'occ' ? [[CS.occ, 'Occupé'], [CS.arr, 'Arrivée'], [CS.dep, 'Départ'], [CS.free, 'Libre']] : mode === 'menage' ? [[CM.fait, 'Fait'], [CM.cours, 'En cours'], [CM.afaire, 'À faire']] : [['#58c48b', 'Disponible'], ['#e9e4d6', 'Indisponible']]);
  if (sel) detail(); else side(plan);
}

// ---------- Panneau ----------
const sideEl = $('#side'); sideEl._redo = () => update();
function side(plan) {
  const d = D; let h;
  if (mode === 'occ') { const L = plots.map(p => ({ p, s: state(p, d) })), arr = L.filter(x => x.s[0] === 'arr' || x.s[0] === 'rot');
    const byT = Object.keys(TYPES).map(t => [t, plots.filter(p => p.type === t), plots.filter(p => p.type === t && p.stays.some(s => s.s <= d && s.e > d)).length]);
    h = `<h2>${fd(d, { weekday: 'long', day: 'numeric', month: 'long' })}</h2><p class="sub">${arr.length} arrivées · ${L.filter(x => x.s[0] === 'dep' || x.s[0] === 'rot').length} départs</p>
      <ul class="todo">${arr.slice(0, 4).map(x => `<li><button data-p="${x.p.id}"><span class="ic" style="background:#e8f0ff;color:${CS.arr}">${x.p.code}</span><span><b>${esc(x.s[1].who)}</b><span>${TYPES[x.p.type][0]} · ${x.s[1].e - x.s[1].s} nuits</span></span></button></li>`).join('') || '<li class="note">Aucune arrivée.</li>'}</ul>`; }
  if (mode === 'menage') { const L = plan.L;
    h = `<h2>Ménage du ${fd(d, { day: 'numeric', month: 'long' })}</h2><p class="sub">${L.length} logements à préparer</p>
      <p class="sec">Urgent : un client arrive à 16 h</p><ul class="todo">${L.filter(x => x.s[0] === 'rot').slice(0, 4).map(x => `<li><button data-p="${x.p.id}"><span class="ic" style="background:#fdecec;color:${CS.rot}">${x.p.code}</span><span><b>${TYPES[x.p.type][0]}</b><span>${x.ag} · ${x.st === 'fait' ? 'fait' : x.st === 'cours' ? 'en cours' : 'à faire'}</span></span></button></li>`).join('') || '<li class="note">Rien d’urgent aujourd’hui.</li>'}</ul>
      <div class="acts"><button class="btn pri" id="send">Envoyer le planning aux équipes</button></div>`; }
  if (mode === 'client') { h = `<h2>Choisissez votre hébergement</h2><p class="sub">Arrivée le ${fd(d, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      <p class="sec">Durée</p><div class="pills" id="nights">${[3, 7, 14].map(n => `<button data-n="${n}" class="${n === nights ? 'on' : ''}">${n} nuits</button>`).join('')}</div>
      <p class="sec">Type</p><div class="pills" id="types">${[['all', 'Tous'], ...Object.entries(TYPES).map(([k, v]) => [k, v[0].split(' ')[0]])].map(([k, l]) => `<button data-t="${k}" class="${k === fType ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="note">Touchez un hébergement vert pour réserver.</p>`; }
  if (!setHTML(sideEl, h)) return;
  sideEl.querySelectorAll('[data-p]').forEach(b => b.onclick = () => pick({ kind: 'plot', p: plots[+b.dataset.p] }, true));
  const s = $('#send'); if (s) s.onclick = () => toast('Planning envoyé sur le téléphone des 4 agents, rotations en tête', '✉');
  const nn = $('#nights'); if (nn) nn.onclick = e => { const b = e.target.closest('button'); if (b) { nights = +b.dataset.n; update(); } };
  const tt = $('#types'); if (tt) tt.onclick = e => { const b = e.target.closest('button'); if (b) { fType = b.dataset.t; update(); } };
}
function pick(ent, fly) { sel = ent; if (!ent) { st.ring(null); if (fly !== false) st.flyTo(HOME); return update(); } const p = ent.p; st.ring(new THREE.Vector3(p.x, 0, p.z), 6);
  if (fly) st.flyTo({ tx: p.x, tz: p.z, r: mob ? 70 : 52, ph: .78 }); update(); }
function detail() { const p = sel.p, d = D, [s, a, b] = state(p, d), T = TYPES[p.type], cur = p.stays.find(x => x.s <= d && x.e > d); let h;
  if (mode === 'client') { const ok = free(p, d, nights), price = Math.round(T[1] * seasonK(d)) * nights;
    h = `<h2>${T[0]}</h2><p class="sub">Parcelle ${p.code} · ${T[2]} couchages · ${T[3]} m²${p.type === 'cottage' ? ' · vue sur le lac' : ''}</p>${badge(ok ? 'Disponible' : 'Déjà réservé', ok ? '#2fa36b' : '#9aa1ab')}
      <dl class="rows"><dt>Arrivée</dt><dd>${fd(d)}</dd><dt>Départ</dt><dd>${fd(d + nights)}</dd><dt>${nights} nuits</dt><dd>${eur(price)}</dd><dt>Taxe de séjour</dt><dd>${eur(nights * 2 * .66)}</dd></dl>
      <div class="acts"><button class="btn pri" id="book" ${ok ? '' : 'disabled'}>Réserver ${ok ? eur(price) : ''}</button><button class="btn" id="back">Retour</button></div>
`; }
  else { h = `<h2>${T[0]} · ${p.code}</h2><p class="sub">${T[2]} couchages · ${T[3]} m² · ${Math.round(T[1] * seasonK(d))} € la nuit en ce moment</p>${badge({ occ: 'Occupé', arr: 'Arrivée aujourd’hui', dep: 'Départ aujourd’hui', rot: 'Départ et arrivée', free: 'Libre' }[s], CS[s])}
      ${cur || a ? `<dl class="rows"><dt>Client</dt><dd>${esc((a || cur).who)}</dd><dt>Séjour</dt><dd>${fd((a || cur).s, { day: 'numeric', month: 'short' })} → ${fd((a || cur).e, { day: 'numeric', month: 'short' })}</dd><dt>Personnes</dt><dd>${(a || cur).pax}</dd></dl>` : '<p class="note">Prochaine réservation : ' + ((p.stays.find(x => x.s > d) || {}).s != null ? fd(p.stays.find(x => x.s > d).s) : 'aucune') + '</p>'}
      <div class="acts"><button class="btn" id="back">Retour</button></div>`; }
  if (!setHTML(sideEl, '<button class="x" aria-label="Fermer">×</button>' + h)) return;
  sideEl.querySelector('.x').onclick = () => pick(null); $('#back').onclick = () => pick(null);
  const bk = $('#book'); if (bk) bk.onclick = () => { p.stays.push({ s: d, e: d + nights, who: 'Vous', pax: 4, src: 'Direct', kind: 'tent', col: '#ff7a59' }); p.stays.sort((x, y) => x.s - y.s); toast(`Réservé : ${T[0]} ${p.code}, ${nights} nuits dès le ${fd(d, { day: 'numeric', month: 'long' })}`); sel._h = 0; update(); };
}
st.onPick = ent => { tl.play(false); pick(ent, false); };
st.onHover = (ent, xy) => { if (!ent || !xy) return tip(null); const p = ent.p, [s, a] = state(p, D), cur = a || p.stays.find(x => x.s <= D && x.e > D);
  tip(`<b>${TYPES[p.type][0]}</b> · ${p.code}<br><span>${mode === 'client' ? (free(p, D, nights) ? Math.round(TYPES[p.type][1] * seasonK(D)) + ' € la nuit' : 'Déjà réservé') : cur ? esc(cur.who) + ' · ' + cur.pax + ' pers.' : 'Libre'}</span>`, xy.x, xy.y); };
update(); $('.loading')?.remove();
window.__demo = { st, plots, pick, set d(v) { tl.play(false); tl.set(v); }, mode: m => { setMode(m); go(m); } };
