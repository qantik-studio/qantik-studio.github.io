// Garage Horizon : atelier de 6 ponts. La journée est une fonction pure du temps (la frise se rejoue dans les deux sens).
import { THREE, createStage, mat, rbox, box, at, mesh, merged, canvasTex, car, person, forest, rng, clamp, lerp, smooth, nf, eur, esc, $, toast, tip, setHTML, segmented, timeline, kpis, badge, legend, mob } from '../kit/kit.js';

const C = { libre: '#c3c9d2', attente: '#8b5cf6', cours: '#3a7bf6', piece: '#f5a524', prete: '#1f9d61', accent: '#ff6a2b' };
const BAYS = [-15, -9, -3, 3, 9, 15], BZ = -10, WAIT = [-18.5, -15.5, -12.5, -9.5, -6.5, -3.5], READY = [3.5, 6.5, 9.5, 12.5, 15.5, 18.5], PZ = 13;
const MECA = ['Karim', 'Julie', 'Théo', 'Nadia', 'Lucas', 'Sami'];
const hh = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.round(m % 60)).padStart(2, '0');
const hhm = m => Math.floor(m / 60) + ' h ' + String(Math.round(m % 60)).padStart(2, '0');

// ---------- Données fictives de la journée ----------
const J = [
  ['Mme Bernard', 'Renault Clio V', 'GH-218-PL', '#e5484d', 'Vidange + filtres', 0, 470, 485, 545, 690, 189],
  ['M. Lefèvre', 'Peugeot 308', 'FT-602-KD', '#f1f3f5', 'Freins avant', 1, 475, 490, 600, 1050, 486, { p: 'Plaquettes Brembo', eta: 540, ps: 520, pe: 545 }],
  ['M. Haddad', 'Tesla Model 3', 'HB-447-ZX', '#2b2f36', 'Pneus été → hiver', 2, 480, 492, 540, 600, 120],
  ['Mme Rossi', 'Fiat 500', 'EZ-905-LM', '#7fd1c7', 'Révision 30 000 km', 3, 490, 500, 640, 1080, 342],
  ['M. Garnier', 'Citroën C3', 'FL-331-WA', '#f5a524', 'Diagnostic voyant moteur', 4, 520, 530, 600, 980, 89],
  ['Mme Petit', 'Volkswagen Golf', 'GA-772-RT', '#3a7bf6', 'Distribution', 5, 465, 480, 760, 1110, 890, { p: 'Kit distribution', eta: 630, ps: 585, pe: 630 }],
  ['M. Moreau', 'Toyota Yaris', 'DS-114-BN', '#c8ccd2', 'Climatisation', 0, 560, 570, 640, 1020, 159],
  ['Mme Laurent', 'Dacia Duster', 'FK-509-CJ', '#7a8b3a', 'Amortisseurs arrière', 2, 590, 610, 720, 1060, 412],
  ['M. Faure', 'Renault Mégane', 'EP-260-HS', '#5b6b7a', 'Vidange', 4, 640, 650, 700, 760, 129],
  ['Mme Simon', 'Peugeot 2008', 'GD-118-XA', '#d9653b', 'Embrayage', 1, 650, 665, 900, 1140, 960],
  ['M. Roux', 'BMW Série 1', 'FN-847-QP', '#14161a', 'Plaquettes + disques', 3, 700, 715, 820, 1110, 540],
  ['Mme Girard', 'Renault Zoé', 'HC-603-MV', '#9ec5ff', 'Batterie 12 V', 0, 700, 710, 750, 830, 145],
  ['M. André', 'Skoda Octavia', 'FV-772-GE', '#e8e9eb', 'Révision 60 000 km', 4, 780, 790, 930, 1125, 395],
  ['Mme Mercier', 'Citroën C4', 'GJ-005-TB', '#8b5cf6', 'Géométrie + pneus', 2, 790, 800, 880, 1000, 310],
  ['M. Blanc', 'Kia Niro', 'GE-921-RD', '#1f9d61', 'Contrôle hybride', 0, 900, 910, 990, 1095, 175],
  ['Mme Chevalier', 'Opel Corsa', 'FS-338-YY', '#ffd34d', 'Vidange + essuie-glaces', 3, 950, 960, 1020, 1100, 159],
];
const AUTO = 30; // au-delà de 30 min, le SMS automatique est parti
const jobs = J.map((r, i) => ({ id: i, client: r[0], model: r[1], plate: r[2], color: r[3], svc: r[4], bay: r[5], arr: r[6], start: r[7], end: r[8], pick: r[9], price: r[10], part: r[11] || null, notified: false }));
// places : une place d'attente et une place « prête » par voiture, sans conflit dans le temps
function assign(key, slots, a, b) { const busy = slots.map(() => []); for (const j of [...jobs].sort((x, y) => x[a] - y[a])) { let k = busy.findIndex(l => l.every(([s, e]) => j[b] + 4 <= s || j[a] - 4 >= e)); if (k < 0) k = 0; busy[k].push([j[a] - 4, j[b] + 4]); j[key] = k; } }
assign('wSlot', WAIT, 'arr', 'start'); assign('rSlot', READY, 'end', 'pick');

function statusAt(j, t) {
  if (t < j.arr - 4) return 'prevu'; if (t < j.start) return 'attente'; if (t < j.end) return j.part && t >= j.part.ps && t < j.part.pe ? 'piece' : 'cours';
  if (t < j.pick) return 'prete'; return 'partie';
}
const LBL = { prevu: 'Rendez-vous', attente: 'À traiter', cours: 'En réparation', piece: 'Pièce attendue', prete: 'Prête', partie: 'Rendue au client' };
const COL = { prevu: '#9aa1ab', attente: C.attente, cours: C.cours, piece: C.piece, prete: C.prete, partie: '#9aa1ab' };
const warned = (j, t) => j.notified || t - j.end > AUTO;
function progress(j, t) { return clamp((t - j.start) / (j.end - j.start), 0, 1); }

// ---------- Scène ----------
const st = createStage({ canvas: $('#c'), size: 42, fog: '#f4efe6', cam: mob ? { tx: 0, ty: 0, tz: 0, th: 1.57, ph: .8, r: 92 } : { tx: 1, ty: 0, tz: 2, th: 1.25, ph: .9, r: 70 }, rMax: 150 });
const { scene } = st;
scene.add(mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), mat('#e9e3d8'), false));
// sol de l'atelier : résine claire, marquages orange des ponts
const floorTex = canvasTex(1600, 880, (g, w, h) => { g.fillStyle = '#e3e7ec'; g.fillRect(0, 0, w, h); const sx = w / 40, sz = h / 22;
  g.strokeStyle = 'rgba(0,0,0,.05)'; g.lineWidth = 2; for (let x = 0; x < w; x += sx * 2) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  g.fillStyle = '#ff6a2b'; BAYS.forEach(bx => { const x = (bx + 20) * sx, z = (BZ + 17) * sz; g.globalAlpha = .9; for (const [ox, oz, ww, hh_] of [[-2.6, -5, .18, 10], [2.42, -5, .18, 10], [-2.6, -5, 5.2, .18]]) g.fillRect(x + ox * sx, z + oz * sz, ww * sx, hh_ * sz); });
  g.globalAlpha = 1; g.font = `700 ${sz * 1.1}px 'Plus Jakarta Sans', sans-serif`; g.textAlign = 'center'; g.fillStyle = 'rgba(20,22,26,.55)'; BAYS.forEach((bx, i) => g.fillText('PONT ' + (i + 1), (bx + 20) * sx, (BZ + 17 + 6.4) * sz));
  g.fillStyle = 'rgba(245,165,36,.9)'; for (let x = 0; x < w; x += sx * 1.2) { g.save(); g.translate(x, (5 + 17 - .6) * sz); g.rotate(.6); g.fillRect(0, 0, sx * .5, sz * .25); g.restore(); } });
scene.add(mesh(at(box(40, .3, 22), 0, -.14, -6), [mat('#d9dde2'), mat('#d9dde2'), new THREE.MeshStandardMaterial({ map: floorTex, roughness: .55 }), mat('#d9dde2'), mat('#d9dde2'), mat('#d9dde2')], false));
// parking client : enrobé et places
const parkTex = canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#9ea4ad'; g.fillRect(0, 0, w, h); const sx = w / 44, sz = h / 22; g.strokeStyle = '#fff'; g.lineWidth = 5;
  [...WAIT, ...READY].forEach(x => { for (const e of [-1.45, 1.45]) { g.beginPath(); g.moveTo((x + e + 22) * sx, (PZ - 2.6 - 5) * sz); g.lineTo((x + e + 22) * sx, (PZ + 2.6 - 5) * sz); g.stroke(); } });
  g.font = `700 ${sz * 1.2}px 'Plus Jakarta Sans', sans-serif`; g.fillStyle = 'rgba(255,255,255,.85)'; g.textAlign = 'center'; g.fillText('ACCUEIL · À TRAITER', (-11 + 22) * sx, (PZ + 4.2 - 5) * sz); g.fillText('VÉHICULES PRÊTS', (11 + 22) * sx, (PZ + 4.2 - 5) * sz);
  g.strokeStyle = 'rgba(255,255,255,.7)'; g.setLineDash([30, 26]); g.lineWidth = 4; g.beginPath(); g.moveTo(0, (24 - 5) * sz); g.lineTo(w, (24 - 5) * sz); g.stroke(); });
scene.add(mesh(at(box(44, .1, 22), 0, .0, 16), [mat('#9ea4ad'), mat('#9ea4ad'), new THREE.MeshStandardMaterial({ map: parkTex, roughness: .9 }), mat('#9ea4ad'), mat('#9ea4ad'), mat('#9ea4ad')], false));
scene.add(mesh(at(box(120, .08, 7), 0, 0, 24.5), mat('#8d939b', { rough: .95 }), false));
// murs coupés : blanc, bandeau orange
const wallM = mat('#f6f5f2'), capM = mat(C.accent, { rough: .5 });
const walls = [at(box(40.4, 5, .4), 0, 2.5, -17), at(box(.4, 5, 22), -20, 2.5, -6), at(box(.4, 5, 22), 20, 2.5, -6)];
for (const x of [-20, -7.5, 7.5, 20]) walls.push(at(box(.6, 5, .6), x, 2.5, 5));
scene.add(merged(walls, wallM));
scene.add(merged([at(box(40.6, .35, .5), 0, 5.1, -17), at(box(.5, .35, 22.4), -20, 5.1, -6), at(box(.5, .35, 22.4), 20, 5.1, -6)], capM));
// bureaux d'accueil (verre) et magasin de pièces
scene.add(mesh(at(rbox(8, 2.6, 5.5, .1), -15.6, 1.3, 1.6), mat('#bfe3ff', { opacity: .35, rough: .1 }), false));
scene.add(merged([at(rbox(3.6, 1.05, 1, .12), -15.8, .55, 1.2), at(rbox(1.4, .8, .7, .15), -12.5, .4, 3.4), at(rbox(1.4, .8, .7, .15), -14.3, .4, 3.4)], mat('#2a2f37')));
scene.add(mesh(at(new THREE.CylinderGeometry(.35, .3, .7, 12), -18.6, .35, 3.6), mat('#ffffff')));
scene.add(mesh(at(new THREE.IcosahedronGeometry(.7, 1), -18.6, 1.2, 3.6), mat('#5f9e57', { flat: true })));
const shelves = []; for (let i = 0; i < 3; i++) shelves.push(at(box(5.5, 2.4, .7), 15.8, 1.2, -1.2 + i * 1.9));
scene.add(merged(shelves, mat('#cfd5dc')));
const bins = []; const rb = rng(4); for (let i = 0; i < 3; i++) for (let k = 0; k < 9; k++) bins.push(at(box(.5, .35, .5), 13.4 + k * .58, .6 + Math.floor(rb() * 3) * .75, -1.2 + i * 1.9));
scene.add(merged(bins, mat('#ffb489')));
// ponts élévateurs
const lifts = BAYS.map((bx, i) => { const g = new THREE.Group(); g.position.set(bx, 0, BZ);
  g.add(merged([at(rbox(.45, 3.4, .45, .08), -1.75, 1.7, 0), at(rbox(.45, 3.4, .45, .08), 1.75, 1.7, 0), at(box(.9, .12, .9), -1.75, .06, 0), at(box(.9, .12, .9), 1.75, .06, 0)], mat(C.accent, { rough: .45 })));
  const arms = new THREE.Group(); arms.add(merged([at(box(1.6, .12, .22), -1, 0, -1.1), at(box(1.6, .12, .22), 1, 0, -1.1), at(box(1.6, .12, .22), -1, 0, 1.1), at(box(1.6, .12, .22), 1, 0, 1.1)], mat('#3a3f47'))); arms.position.y = .2; g.add(arms);
  g.add(merged([at(rbox(1.2, 1.4, .6, .08), 2.6, .7, -5.2)], mat('#e5484d', { rough: .4 })));
  scene.add(g); const pad = mesh(at(new THREE.PlaneGeometry(5.2, 10).rotateX(-Math.PI / 2), 0, .025, 0), new THREE.MeshBasicMaterial({ color: C.libre, transparent: true, opacity: .0, depthWrite: false }), false); g.add(pad);
  const ent = { kind: 'bay', i }; const hitbox = mesh(at(box(5.2, 4, 10), 0, 2, 0), new THREE.MeshBasicMaterial({ visible: false }), false); hitbox.userData.hitOnly = true; g.add(hitbox); st.addPick(ent, hitbox, false);
  return { g, arms, pad, ent }; });
// totem et végétation
const signTex = canvasTex(512, 256, (g, w, h) => { g.fillStyle = '#14161a'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff6a2b'; g.fillRect(0, h - 26, w, 26); g.fillStyle = '#fff'; g.font = '700 74px "Plus Jakarta Sans", sans-serif'; g.textAlign = 'center'; g.fillText('HORIZON', w / 2, 128); g.font = '500 34px "Plus Jakarta Sans", sans-serif'; g.fillStyle = '#c9ced6'; g.fillText('Garage · Atelier', w / 2, 182); });
scene.add(mesh(at(box(5.2, 2.6, .4), -24, 3.4, 21), [mat('#14161a'), mat('#14161a'), mat('#14161a'), mat('#14161a'), new THREE.MeshStandardMaterial({ map: signTex, roughness: .5 }), mat('#14161a')]));
scene.add(mesh(at(box(.4, 2.2, .4), -24, 1.1, 21), mat('#14161a')));
const tp = []; const rt = rng(9); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28; const x = Math.cos(a) * 34 + (rt() - .5) * 5, z = Math.sin(a) * 26 - 3 + (rt() - .5) * 5; if (z > 19 && z < 30) continue; tp.push([x, z]); }
for (const x of [-30, -36, 28, 34, 40]) tp.push([x, 31]); scene.add(forest(tp, 'round', { color: '#6fae5f' }));
scene.add(merged([at(rbox(16, .9, 1.4, .4), -12, .45, 27.6), at(rbox(16, .9, 1.4, .4), 12, .45, 27.6)], mat('#7cb36a', { flat: true })));

// ---------- Voitures et mécaniciens ----------
const cars = jobs.map(j => { const g = car(j.color); g.visible = false; scene.add(g); j.g = g; st.addPick({ kind: 'car', j }, g); return g; });
const mecas = MECA.map((n, i) => { const p = person(['#ff6a2b', '#3a7bf6', '#ff6a2b', '#3a7bf6', '#ff6a2b', '#3a7bf6'][i]); scene.add(p); st.addPick({ kind: 'meca', i }, p); return p; });
const V = (x, z) => new THREE.Vector3(x, 0, z);
const pathCache = new Map();
function curve(key, pts) { if (!pathCache.has(key)) pathCache.set(key, new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1])), false, 'centripetal')); return pathCache.get(key); }
function onCurve(g, cv, k, rev) { k = smooth(0, 1, k); const p = cv.getPointAt(k), d = cv.getTangentAt(k); g.position.set(p.x, 0, p.z); g.rotation.y = rev ? Math.atan2(d.z, -d.x) : Math.atan2(-d.z, d.x); }
function placeCar(j, t) {
  const g = j.g, wx = WAIT[j.wSlot], rx = READY[j.rSlot], bx = BAYS[j.bay]; g.visible = t >= j.arr - 4 && t < j.pick + 4;
  if (!g.visible) return; g.position.y = 0;
  if (t < j.arr) onCurve(g, curve('a' + j.id, [[-40, 24.5], [wx - 6, 24.5], [wx, 19], [wx, PZ]]), (t - j.arr + 4) / 4);
  else if (t < j.start - 3) { g.position.set(wx, 0, PZ); g.rotation.y = Math.PI / 2; }
  else if (t < j.start) onCurve(g, curve('b' + j.id, [[wx, PZ], [wx, 8.5], [bx, 4], [bx, BZ]]), (t - j.start + 3) / 3);
  else if (t < j.end) { g.position.set(bx, liftH(j, t), BZ); g.rotation.y = Math.PI / 2; }
  else if (t < j.end + 4) onCurve(g, curve('c' + j.id, [[bx, BZ], [bx, 3], [(bx + rx) / 2, 8], [rx, 9.5], [rx, PZ]]), (t - j.end) / 4, true);
  else if (t < j.pick) { g.position.set(rx, 0, PZ); g.rotation.y = Math.PI / 2; }
  else { const k = (t - j.pick) / 4; if (k < .5) onCurve(g, curve('d' + j.id, [[rx, PZ], [rx, 19], [rx - 4, 24.5], [rx - 8, 24.5]]), k * 2, true); else onCurve(g, curve('e' + j.id, [[rx - 8, 24.5], [45, 24.5]]), (k - .5) * 2); }
}
function liftH(j, t) { let h = smooth(j.start, j.start + 6, t) * (1 - smooth(j.end - 6, j.end, t)); if (j.part) h *= 1 - smooth(j.part.ps - 3, j.part.ps, t) * (1 - smooth(j.part.pe, j.part.pe + 3, t)); return h * 1.75; }
const jobOnBay = (b, t) => jobs.find(j => j.bay === b && t >= j.start && t < j.end);

// ---------- État, UI ----------
let T0 = 610, mode = 'atelier', sel = null;
const tl = timeline($('#tl'), { min: 450, max: 1170, value: T0, speed: 5, aria: 'Heure de la journée', format: t => [hh(t), 'aujourd’hui'], onChange: t => { T0 = t; update(); }, ticks: [['7 h 30', 450], ['10 h', 600], ['12 h 30', 750], ['15 h', 900], ['17 h 30', 1050], ['19 h 30', 1170]] });
tl.setStrip(Array.from({ length: 48 }, (_, i) => { const t = 450 + i * 15 + 7; const n = BAYS.filter((_, b) => jobOnBay(b, t)).length; return `color-mix(in srgb, ${C.accent} ${Math.round(n / 6 * 100)}%, #ffffff)`; }));
tl.play(true);
const setMode = segmented($('#modes'), [['atelier', 'Atelier'], ['planning', 'Planning'], ['chiffre', 'Chiffre du jour']], mode, m => { mode = m; sel = null; st.select(null); update(true); });
st.onFrame.push(dt => tl.tick(dt));
// étiquettes de ponts
const bayLbl = BAYS.map((bx, i) => st.label('', new THREE.Vector3(bx, 4.6, BZ), 'dot'));
const legendEl = $('#legend');

function revenue(t) { let done = 0, all = 0; for (const j of jobs) { all += j.price; if (t >= j.end) done += j.price; } return [done, all]; }
function update(force) {
  const t = T0; jobs.forEach(j => placeCar(j, t));
  lifts.forEach((L, b) => { const j = jobOnBay(b, t); L.arms.position.y = .2 + (j ? liftH(j, t) : 0); const s = j ? statusAt(j, t) : 'libre';
    const col = mode === 'chiffre' ? heat(b) : (C[s === 'cours' ? 'cours' : s === 'piece' ? 'piece' : 'libre']); L.pad.material.color.set(col); L.pad.material.opacity = mode === 'chiffre' ? .85 : j ? .55 : .0;
    const lab = bayLbl[b]; lab.el.style.setProperty('--c', mode === 'chiffre' ? C.accent : j ? COL[s] : C.libre);
    if (mode === 'chiffre') lab.el.firstChild.innerHTML = mob ? `P${b + 1}` : `P${b + 1} · <span style="font-weight:500">${eur(bayRev(b))}</span>`;
    else if (mode === 'planning') { const nx = jobs.filter(x => x.bay === b && x.start > t).sort((a, c) => a.start - c.start)[0]; lab.el.firstChild.innerHTML = mob ? `P${b + 1}` : `P${b + 1} · <span style="font-weight:500">${nx ? 'suivant ' + hh(nx.start) : 'fini'}</span>`; }
    else lab.el.firstChild.innerHTML = mob ? `P${b + 1}` : `P${b + 1} · <span style="font-weight:500">${j ? (s === 'piece' ? 'pièce' : Math.round(progress(j, t) * 100) + ' %') : 'libre'}</span>`; });
  mecas.forEach((m, b) => { const j = jobOnBay(b, t), bx = BAYS[b]; const up = j && liftH(j, t) > 1.2; const tt = performance.now() / 1000;
    if (j) m.position.set(bx + (up ? .4 : 2.4), 0, BZ + (up ? .5 + Math.sin(tt * 1.3 + b) * .8 : 1.5)); else m.position.set(bx + 2.2, 0, BZ - 4); m.rotation.y = up ? 0 : -Math.PI / 2; });
  const busy = BAYS.filter((_, b) => jobOnBay(b, t)).length, ready = jobs.filter(j => statusAt(j, t) === 'prete'), toWarn = ready.filter(j => !warned(j, t)), [done, all] = revenue(t);
  kpis($('#kpis'), [['Ponts occupés', `${busy}<span style="font-size:.6em;color:var(--mute)"> / 6</span>`, busy === 6 ? 'complet' : (6 - busy) + ' libre' + (6 - busy > 1 ? 's' : '')], ['Voitures prêtes', ready.length, toWarn.length ? toWarn.length + ' client' + (toWarn.length > 1 ? 's' : '') + ' à prévenir' : 'tous prévenus', toWarn.length ? 'dn' : ''], ['Facturé', eur(done), 'sur ' + eur(all) + ' prévus']]);
  legend(legendEl, mode === 'chiffre' ? [['#ffe3d6', 'Peu rempli'], [C.accent, 'Très rempli']] : [[C.attente, 'À traiter'], [C.cours, 'En réparation'], [C.piece, 'Pièce attendue'], [C.prete, 'Prête']]);
  if (sel) showSel(); else side(); if (sel && sel.kind === 'car') st.ring(sel.j.g.visible ? sel.j.g.position : null, 3.2);
}
const bayRev = b => jobs.filter(j => j.bay === b && T0 >= j.end).reduce((a, j) => a + j.price, 0);
function bayOcc(b) { let m = 0; for (const j of jobs) if (j.bay === b) m += clamp(Math.min(T0, j.end) - j.start, 0, 1e9); return m / Math.max(1, T0 - 450); }
function heat(b) { const k = clamp(bayOcc(b), 0, 1); return new THREE.Color('#ffe3d6').lerp(new THREE.Color(C.accent), k).getStyle(); }

// ---------- Panneau latéral ----------
const sideEl = $('#side'); sideEl._redo = () => update();
function side() {
  const t = T0;
  if (mode === 'planning') return planning();
  if (mode === 'chiffre') return chiffre();
  const items = [];
  jobs.filter(j => statusAt(j, t) === 'prete' && !warned(j, t)).forEach(j => items.push([C.prete, '✓', `Prévenir ${j.client}`, `${j.model} prête depuis ${hh(j.end)} · ${eur(j.price)}`, { kind: 'car', j }]));
  jobs.filter(j => statusAt(j, t) === 'piece').forEach(j => items.push([C.piece, '!', `${j.part.p} pour la ${j.model.split(' ').slice(-1)[0]}`, `Livraison prévue ${hh(j.part.eta)} · pont ${j.bay + 1} en pause`, { kind: 'car', j }]));
  jobs.filter(j => statusAt(j, t) === 'attente').forEach(j => items.push([C.attente, '→', `${j.model} à monter sur le pont ${j.bay + 1}`, `${j.client} · ${j.svc} · ${hh(j.start)}`, { kind: 'car', j }]));
  const free = BAYS.map((_, b) => b).filter(b => !jobOnBay(b, t) && !jobs.some(j => j.bay === b && j.start > t && j.start < t + 60));
  free.forEach(b => items.push(['#9aa1ab', '+', `Pont ${b + 1} libre`, 'Aucun véhicule dans l’heure : proposer le créneau', { kind: 'bay', i: b }]));
  if (!setHTML(sideEl, `<h2>À faire maintenant</h2><p class="sub">${items.length ? items.length + ' action' + (items.length > 1 ? 's' : '') : 'rien en attente'}</p>
    <ul class="todo">${items.slice(0, 7).map((it, k) => `<li><button data-k="${k}"><span class="ic" style="background:color-mix(in srgb,${it[0]} 16%,#fff);color:${it[0]}">${it[1]}</span><span><b>${esc(it[2])}</b><span>${esc(it[3])}</span></span></button></li>`).join('')}</ul>
    <p class="note">Cliquez une voiture, un pont ou un mécanicien dans la maquette.</p>`)) return;
  sideEl.querySelectorAll('.todo button').forEach(b => b.onclick = () => { const it = items[+b.dataset.k]; tl.play(false); pick(it[4], true); });
}
function planning() {
  const t = T0, W = 100, x = m => ((m - 450) / 720 * W).toFixed(2) + '%';
  if (!setHTML(sideEl, `<h2>Planning des ponts</h2><p class="sub">Glissez la frise : les voitures suivent le planning.</p>
    <div style="position:relative;display:grid;gap:7px;margin-top:6px">${BAYS.map((_, b) => `<div style="display:flex;gap:8px;align-items:center"><span style="width:34px;font-size:12.5px;color:var(--mute)">P${b + 1}</span><div style="position:relative;flex:1;height:30px;border-radius:9px;background:repeating-linear-gradient(135deg,rgba(0,0,0,.04) 0 6px,rgba(0,0,0,.08) 6px 12px)">
      ${jobs.filter(j => j.bay === b).map(j => `<button class="blk" data-j="${j.id}" style="position:absolute;top:2px;bottom:2px;left:${x(j.start)};width:calc(${x(j.end)} - ${x(j.start)} - 2px);border-radius:7px;background:${j.color === '#f1f3f5' || j.color === '#e8e9eb' || j.color === '#c8ccd2' ? '#9aa1ab' : j.color};box-shadow:inset 0 0 0 1px rgba(0,0,0,.08)" aria-label="${esc(j.model + ' ' + j.svc)}"></button>`).join('')}</div></div>`).join('')}
      <div style="position:absolute;top:-4px;bottom:-4px;left:calc(42px + (100% - 42px) * ${(Math.round((t - 450) / 5) * 5) / 720});width:2px;background:var(--ink);border-radius:2px"></div></div>
    <div class="ticks" style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--mute);margin:6px 0 0 42px"><span>7 h 30</span><span>13 h 30</span><span>19 h 30</span></div>
    <p class="sec">Créneaux libres cet après-midi</p><div class="pills" id="slots"></div><p class="note">Les bandes hachurées sont des heures de pont non vendues.</p>`)) return;
  const slots = []; BAYS.forEach((_, b) => { const L = jobs.filter(j => j.bay === b).sort((a, c) => a.start - c.start); let cur = Math.max(t, 780);
    for (const j of L) { if (j.start - cur >= 90) slots.push([b, cur, j.start]); cur = Math.max(cur, j.end); } if (1140 - cur >= 90) slots.push([b, cur, 1140]); });
  $('#slots').innerHTML = slots.slice(0, 6).map(([b, a, e], k) => `<button data-k="${k}">P${b + 1} · ${hh(a)}–${hh(e)}</button>`).join('') || '<span class="note">Aucun créneau de 1 h 30 ou plus.</span>';
  $('#slots').onclick = e => { const bt = e.target.closest('button'); if (!bt) return; const [b, a, en] = slots[+bt.dataset.k]; bt.classList.add('on'); toast(`Créneau pont ${b + 1}, ${hh(a)}–${hh(en)}, proposé aux 4 clients en liste d’attente`, '✉'); };
  sideEl.querySelectorAll('.blk').forEach(bt => { const j = jobs[+bt.dataset.j]; bt.onmousemove = e => tip(`<b>${esc(j.model)}</b> · ${esc(j.svc)}<br><span>${hh(j.start)}–${hh(j.end)} · ${esc(j.client)} · ${eur(j.price)}</span>`, e.clientX, e.clientY); bt.onmouseleave = () => tip(null); bt.onclick = () => { tip(null); pick({ kind: 'car', j }, true); }; });
}
function chiffre() {
  const t = T0, [done, all] = revenue(t), fin = jobs.filter(j => t >= j.end), avg = fin.length ? done / fin.length : 0;
  const cats = {}; jobs.forEach(j => { const k = /pneu|géom/i.test(j.svc) ? 'Pneus et géométrie' : /frein|plaquette/i.test(j.svc) ? 'Freinage' : /vidange|révision|filtre|essuie/i.test(j.svc) ? 'Entretien' : /distri|embray|amort/i.test(j.svc) ? 'Grosse mécanique' : 'Diagnostic et électricité'; cats[k] = (cats[k] || 0) + j.price; });
  const mx = Math.max(...Object.values(cats));
  setHTML(sideEl, `<h2>${eur(done)} facturés</h2><p class="sub">à ${hh(Math.floor(t / 15) * 15)}, sur ${eur(all)} de rendez-vous aujourd’hui</p><div class="bar" style="height:12px"><i style="width:${done / all * 100}%"></i></div>
    <dl class="rows"><dt>Voitures rendues</dt><dd>${jobs.filter(j => t >= j.pick).length} / ${jobs.length}</dd><dt>Panier moyen</dt><dd>${eur(avg)}</dd><dt>Heures de pont vendues</dt><dd>${Math.round(BAYS.reduce((a, _, b) => a + bayOcc(b), 0) / 6 * 100)} %</dd></dl>
    <p class="sec">Chiffre prévu par famille de prestation</p>${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div style="display:grid;grid-template-columns:1fr auto;gap:2px 10px;margin:8px 0;font-size:13.5px"><span>${k}</span><b>${eur(v)}</b><div class="bar" style="grid-column:1/-1;margin:0"><i style="width:${v / mx * 100}%"></i></div></div>`).join('')}
    <p class="note">Dans la maquette, la couleur des ponts montre leur taux d’occupation depuis l’ouverture.</p>`);
}
function pick(ent, fly) { sel = ent; st.select(ent); if (!ent) { st.ring(null); side(); return; }
  if (fly) { const p = ent.kind === 'car' ? ent.j.g.position : ent.kind === 'bay' ? new THREE.Vector3(BAYS[ent.i], 0, BZ) : mecas[ent.i].position; st.flyTo({ tx: p.x, tz: p.z, r: mob ? 42 : 30, ph: .95 }); }
  showSel(); }
function showSel() {
  const t = T0; let h = '';
  if (sel.kind === 'car') { const j = sel.j, s = statusAt(j, t), p = progress(j, t);
    st.ring(j.g.visible ? j.g.position : null, 3.2);
    h = `<h2>${esc(j.model)}</h2><p class="sub">${esc(j.client)} · ${esc(j.plate)}</p>${badge(LBL[s], COL[s])}
      <dl class="rows"><dt>Prestation</dt><dd>${esc(j.svc)}</dd><dt>Pont</dt><dd>${j.bay + 1} · ${MECA[j.bay]}</dd><dt>Créneau</dt><dd>${hh(j.start)} – ${hh(j.end)}</dd><dt>Montant</dt><dd>${eur(j.price)}</dd>
      ${j.part ? `<dt>Pièce</dt><dd>${esc(j.part.p)}${t < j.part.eta ? ' · livrée à ' + hh(j.part.eta) : ' · reçue'}</dd>` : ''}<dt>Récupération</dt><dd>${hh(j.pick)}</dd></dl>
      <div class="bar"><i style="width:${(s === 'prete' || s === 'partie' ? 1 : s === 'attente' || s === 'prevu' ? 0 : p) * 100}%"></i></div>
      <div class="acts">${s === 'prete' ? `<button class="btn pri" id="warn" ${warned(j, t) ? 'disabled' : ''}>${warned(j, t) ? 'Client prévenu' : 'Prévenir le client'}</button>` : ''}<button class="btn" id="back">Retour à la liste</button></div>
      ${s === 'prete' ? `<p class="note">${warned(j, t) && !j.notified ? 'SMS automatique parti à ' + hh(j.end + AUTO) + ' avec le montant et le lien de paiement (simulé).' : 'Sans action, un SMS automatique part 30 min après la fin des travaux (simulé).'}</p>` : ''}`;
  } else if (sel.kind === 'bay') { const b = sel.i, j = jobOnBay(b, t), L = jobs.filter(x => x.bay === b);
    st.ring(new THREE.Vector3(BAYS[b], 0, BZ), 4.6);
    h = `<h2>Pont ${b + 1}</h2><p class="sub">Mécanicien : ${MECA[b]} · ${L.length} véhicules aujourd’hui</p>${badge(j ? (statusAt(j, t) === 'piece' ? 'En pause, pièce attendue' : 'En réparation') : 'Libre', j ? COL[statusAt(j, t)] : '#9aa1ab')}
      <ul class="todo" style="margin-top:14px">${L.map(x => `<li><button data-j="${x.id}"><span class="ic" style="background:${x.color};box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)"></span><span><b>${hh(x.start)} · ${esc(x.model)}</b><span>${esc(x.svc)} · ${LBL[statusAt(x, t)]}</span></span></button></li>`).join('')}</ul>
      <div class="acts"><button class="btn" id="back">Retour à la liste</button></div>`;
  } else { const b = sel.i, j = jobOnBay(b, t); st.ring(mecas[b].position, 1.4);
    const done = jobs.filter(x => x.bay === b && t >= x.end);
    h = `<h2>${MECA[b]}</h2><p class="sub">Mécanicien · pont ${b + 1}</p>${badge(j ? 'Sur ' + j.model : 'Disponible', j ? C.cours : C.prete)}
      <dl class="rows"><dt>Véhicules terminés</dt><dd>${done.length}</dd><dt>Facturé</dt><dd>${eur(done.reduce((a, x) => a + x.price, 0))}</dd><dt>Horaires</dt><dd>7 h 30 – 12 h · 13 h 30 – 18 h</dd></dl>
      <div class="acts"><button class="btn" id="back">Retour à la liste</button></div>`; }
  if (!setHTML(sideEl, '<button class="x" aria-label="Fermer">×</button>' + h)) return;
  sideEl.querySelector('.x').onclick = () => pick(null); const bk = $('#back'); if (bk) bk.onclick = () => pick(null);
  const w = $('#warn'); if (w) w.onclick = () => { sel.j.notified = true; toast(`SMS envoyé à ${sel.j.client} : « Votre ${sel.j.model} est prête, ${eur(sel.j.price)}. »`); update(); };
  sideEl.querySelectorAll('[data-j]').forEach(b => b.onclick = () => pick({ kind: 'car', j: jobs[+b.dataset.j] }, true));
}
st.onPick = (ent) => { if (ent && ent.kind === 'car' && !ent.j.g.visible) return; tl.play(false); pick(ent, false); };
st.onHover = (ent, xy) => { if (!ent || !xy) return tip(null); const t = T0;
  if (ent.kind === 'car') { const j = ent.j, s = statusAt(j, t); tip(`<b>${esc(j.model)}</b> · ${LBL[s]}<br><span>${esc(j.client)} · ${esc(j.svc)}</span>`, xy.x, xy.y); }
  else if (ent.kind === 'bay') { const j = jobOnBay(ent.i, t); tip(`<b>Pont ${ent.i + 1}</b> · ${MECA[ent.i]}<br><span>${j ? esc(j.model + ' · ' + j.svc) : 'Libre'}</span>`, xy.x, xy.y); }
  else tip(`<b>${MECA[ent.i]}</b><br><span>Mécanicien, pont ${ent.i + 1}</span>`, xy.x, xy.y); };
let acc = 0; st.onFrame.push(dt => { acc += dt; if (acc > .25 && !tl.playing) { acc = 0; mecas.forEach((m, b) => { const j = jobOnBay(b, T0); if (j && liftH(j, T0) > 1.2) m.position.z = BZ + .5 + Math.sin(performance.now() / 770 + b) * .8; }); } });
update(); $('.loading')?.remove();
window.__demo = { st, jobs, get t() { return T0; }, set t(v) { tl.play(false); tl.set(v); }, pick, setMode: m => { setMode(m); mode = m; sel = null; st.select(null); update(); } };
