// Villa Solenne : villa de location saisonnière. Trois lectures de la même maquette : réservations, énergie, entretien.
import { THREE, createStage, mat, rbox, box, at, mesh, merged, canvasTex, car, person, forest, rng, clamp, lerp, smooth, nf, eur, keur, esc, $, toast, tip, setHTML, segmented, timeline, kpis, badge, legend, mob } from '../kit/kit.js';
// Outil interne : module de pilotage visuel branché sur l'outil métier existant (CRM, channel manager), pas un CRM de plus.

const A = '#0f8b8d', SRC = { Direct: '#0f8b8d', Airbnb: '#ff7a59', Agence: '#7c5cff' }, FREE = '#e7e2d8';
const ROOMS = [['Spa', -20, -15], ['Chambre 4', -15, -10], ['Séjour', -10, 0], ['Cuisine', 0, 5], ['Chambre 3', 5, 10], ['Chambre 2', 10, 15], ['Suite parentale', 15, 22]];
const Z0 = -9, Z1 = 0, H = 3.2;

// ---------- Réservations 2027 (fictives) ----------
const r = rng(21), WEEKS = [];
const CL = [['Famille Andersen', 'Norvège'], ['M. et Mme Keller', 'Suisse'], ['Famille Rossi', 'Italie'], ['Groupe Martin', 'France'], ['Famille Okafor', 'Royaume-Uni'], ['M. Van Dijk', 'Pays-Bas'], ['Famille Schneider', 'Allemagne'], ['Mme Duval', 'France'], ['Famille García', 'Espagne'], ['M. Lindqvist', 'Suède'], ['Famille Nakamura', 'Japon'], ['M. et Mme Moreau', 'Belgique']];
for (let w = 0; w < 52; w++) { const season = w >= 26 && w <= 34 ? 3 : (w >= 18 && w <= 38) ? 2 : (w >= 12 && w <= 42) ? 1 : 0;
  const price = [4200, 8400, 13900, 21500][season] + Math.round(r() * 8) * 250, p = [.22, .7, .92, 1][season];
  const booked = r() < p || w === 51 || w === 0; const x = r(), src = x < .46 ? 'Direct' : x < .8 ? 'Airbnb' : 'Agence', c = CL[Math.floor(r() * CL.length)];
  WEEKS.push({ w, price, booked, src, client: c[0], country: c[1], guests: 4 + Math.floor(r() * 8), season, comm: src === 'Airbnb' ? .155 : src === 'Agence' ? .2 : 0 }); }
// la semaine du 17 juillet est celle de la prochaine arrivée (les Keller), la précédente part samedi à 10 h
Object.assign(WEEKS[28], { booked: true, client: 'M. et Mme Keller', country: 'Suisse', guests: 8, src: 'Direct', comm: 0 }); WEEKS[27].booked = true;
const D0 = new Date(2027, 0, 2); const wDate = w => { const d = new Date(D0); d.setDate(d.getDate() + w * 7); return d; };
const fmtD = d => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const booked = WEEKS.filter(w => w.booked), rev = booked.reduce((a, w) => a + w.price, 0), direct = booked.filter(w => w.src === 'Direct');
const saved = direct.reduce((a, w) => a + w.price * .155, 0);

// ---------- Énergie : une journée de juillet ----------
const prod = h => Math.max(0, Math.sin((h - 6.2) / 14.6 * Math.PI)) ** 1.25 * 9.6; // kW, 12 kWc sur la pergola et le toit
const roomLoad = (i, h) => { const n = ROOMS[i][0], night = h < 7 || h > 22, eve = h > 18.5 && h < 23.5;
  if (n === 'Spa') return 1.6 + (h > 17 && h < 22 ? 1.4 : 0); if (n === 'Séjour') return .25 + (eve ? 1.1 : 0) + (h > 13 && h < 17 ? 1.2 : 0); if (n === 'Cuisine') return .3 + ((h > 7.5 && h < 9) || (h > 12 && h < 13.5) || (h > 19 && h < 21) ? 2.6 : 0);
  if (n === 'Chambre 3') return .1 + (h > 12 && h < 18 ? 2.2 : 0) + (night ? .5 : 0); return .1 + (night ? .7 : 0) + (h > 14 && h < 16.5 ? .9 : 0); };
const poolLoad = h => (h > 10 && h < 18 ? 1.8 : .2);
const cons = h => ROOMS.reduce((a, _, i) => a + roomLoad(i, h), 0) + poolLoad(h);
function dayTotals(upto) { let P = 0, Cn = 0, self = 0; for (let h = 0; h < upto; h += .25) { const p = prod(h), c = cons(h); P += p * .25; Cn += c * .25; self += Math.min(p, c) * .25; } return { P, Cn, self }; }

// ---------- Interventions (tickets) ----------
// « Aujourd'hui » : jeudi 15 juillet 2027, 9 h 40. Arrivée des Keller samedi 17 à 16 h, ménage entre 10 h et 14 h.
const EQUIP = [
  { id: 'clim', t: 'Climatisation chambre 3', c: 'Clim ch. 3', pos: [7.5, 3.6, -4.5], etat: 'Chambre à 27 °C pour une consigne de 22 °C', presta: 'clim' },
  { id: 'linge', t: 'Linge et ménage', c: 'Linge', pos: [2.5, 3.6, -6], etat: 'Stock : 9 parures sur 12', presta: 'concierge' },
  { id: 'piscine', t: 'Piscine', c: 'Piscine', pos: [0, .6, 6.5], etat: 'pH 7,2 · chlore 1,4 mg/L', presta: 'aqua' },
  { id: 'pac', t: 'Pompe à chaleur', c: 'PAC', pos: [-22.5, 1.6, -6], etat: 'Révision annuelle due en septembre', presta: 'thermi' },
  { id: 'spa', t: 'Spa', c: 'Spa', pos: [-17.5, 3.6, -4.5], etat: 'Eau changée il y a 12 jours', presta: 'aqua' },
  { id: 'jardin', t: 'Jardin et arrosage', c: 'Jardin', pos: [-14, .6, 9], etat: 'Arrosage auto 5 h 30, 18 min', presta: 'eole' }];
const PEO = { sophie: ['Sophie Lambert', 'gestionnaire'], karim: ['Karim Benali', 'technicien'], clim: ['Clim Services 13', 'prestataire'], aqua: ['Aqua Azur', 'prestataire'], thermi: ['Thermi Sud', 'prestataire'], concierge: ['Conciergerie Solenne', 'prestataire'], eole: ['Les Jardins d’Éole', 'prestataire'] };
const ROLES = { gest: ['Gestionnaire', 'sophie'], tech: ['Technicien', 'karim'], presta: ['Prestataire', 'clim'] };
const STK = { ouvert: ['Ouvert', '#e8a200'], assigne: ['Assigné', '#3a7bf6'], en_cours: ['En cours', '#7c5cff'], fait: ['Fait, à valider', '#1f9d61'], clos: ['Clos', '#8a919c'] };
const TICKETS = [
  { ref: 'T-1041', eq: 'clim', titre: 'Filtre encrassé, rendement −22 %', prio: 'urgente', critique: 1, statut: 'ouvert', who: null, ech: null, cost: 145, hist: [['jeu. 8 h 12', 'karim', 'Signalé : filtre encrassé, rendement −22 %, chambre à 27 °C']] },
  { ref: 'T-1039', eq: 'linge', titre: 'Il manque 3 parures pour 12 couchages', prio: 'normale', critique: 1, statut: 'en_cours', who: 'concierge', ech: [2, '10 h'], cost: 390, hist: [['mar. 17 h 05', 'sophie', 'Signalé : 9 parures sur 12'], ['mar. 17 h 06', 'sophie', 'Assigné à Conciergerie Solenne, échéance samedi 10 h'], ['mer. 11 h 30', 'concierge', 'Commande de 3 parures, livraison vendredi']] },
  { ref: 'T-1040', eq: 'piscine', titre: 'Contrôle de l’eau avant l’arrivée', prio: 'normale', critique: 0, statut: 'assigne', who: 'aqua', ech: [1, '8 h'], cost: 180, hist: [['lun. 9 h 00', 'sophie', 'Contrôle hebdomadaire, assigné à Aqua Azur']] },
  { ref: 'T-1036', eq: 'pac', titre: 'Révision annuelle', prio: 'faible', critique: 0, statut: 'assigne', who: 'thermi', ech: [62, ''], cost: 260, hist: [['3 juil.', 'sophie', 'Révision planifiée en septembre, assignée à Thermi Sud']] },
  { ref: 'T-1033', eq: 'spa', titre: 'Vidange et désinfection', prio: 'faible', critique: 0, statut: 'ouvert', who: null, ech: [18, ''], cost: 120, hist: [['1er juil.', 'karim', 'Signalé : vidange à prévoir début août']] },
  { ref: 'T-1030', eq: 'jardin', titre: 'Goutteur cassé, massif des oliviers', prio: 'normale', critique: 0, statut: 'clos', who: 'karim', ech: [-2, '12 h'], cost: 0, hist: [['lun. 7 h 50', 'sophie', 'Signalé par les voyageurs sortants'], ['lun. 8 h 02', 'sophie', 'Assigné à Karim Benali'], ['mar. 10 h 15', 'karim', 'Goutteur remplacé'], ['mar. 18 h 40', 'sophie', 'Clôturé']] }];
const EQ = id => EQUIP.find(e => e.id === id);
const done = K => K.statut === 'fait' || K.statut === 'clos';
const blocks = K => K.critique && !done(K);
const DAY0 = new Date(2027, 6, 15);
const fDay = d => d === 0 ? 'aujourd’hui' : d === 1 ? 'demain' : d === 2 ? 'samedi' : (() => { const x = new Date(DAY0); x.setDate(x.getDate() + d); return x.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }); })();
const fEch = e => e ? (fDay(e[0]) + (e[1] ? ' ' + e[1] : '')) : 'à fixer';
const late = K => K.ech && (K.ech[0] > 2 || (K.ech[0] === 2 && parseInt(K.ech[1]) >= 16));
let clockM = 9 * 60 + 40; const stamp = () => { clockM += 3 + Math.floor(Math.random() * 4); return `jeu. ${Math.floor(clockM / 60)} h ${String(clockM % 60).padStart(2, '0')}`; };
let role = 'gest'; const me = () => ROLES[role][1];
const visibleT = () => TICKETS.filter(K => role !== 'presta' || K.who === me());
const eqColor = E => { const L = TICKETS.filter(K => K.eq === E.id && !done(K)); return L.some(blocks) ? '#e5484d' : L.length ? '#e8a200' : '#1f9d61'; };

// ---------- Scène ----------
const st = createStage({ canvas: $('#c'), idle: true, size: 40, fog: '#f2ebe0', fogNear: 140, fogFar: 380, cam: mob ? { tx: 0, ty: 0, tz: 2, th: 1.32, ph: .9, r: 112 } : { tx: 0, ty: 0, tz: 1, th: 1.18, ph: .92, r: 74 }, rMax: 160 });
const { scene } = st;
scene.add(mesh(new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2), mat('#e8dcc6'), false));
const lawnTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#b5d48c'; g.fillRect(0, 0, w, h); const rr = rng(5); for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${60 + rr() * 40},${110 + rr() * 50},${40 + rr() * 30},.18)`; g.fillRect(rr() * w, rr() * h, 3, 3); } }, [6, 4]);
scene.add(mesh(at(box(70, .2, 46), 0, -.05, 2), [mat('#b5d48c'), mat('#b5d48c'), new THREE.MeshStandardMaterial({ map: lawnTex, roughness: 1 }), mat('#b5d48c'), mat('#b5d48c'), mat('#b5d48c')], false));
// terrasse en bois, plage de piscine en pierre, allée en gravier
const deckTex = canvasTex(512, 256, (g, w, h) => { for (let y = 0; y < h; y += 16) { g.fillStyle = y % 32 ? '#c79a6b' : '#bf9161'; g.fillRect(0, y, w, 15); g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, y + 15, w, 1); } }, [8, 3]);
scene.add(mesh(at(box(46, .25, 14), 0, .1, 7), [mat('#d9cbb2'), mat('#d9cbb2'), new THREE.MeshStandardMaterial({ map: deckTex, roughness: .8 }), mat('#d9cbb2'), mat('#d9cbb2'), mat('#d9cbb2')], false));
scene.add(mesh(at(rbox(20, .3, 7.4, .1), 0, .14, 6.6), mat('#efe9df'), false));
const poolM = new THREE.MeshStandardMaterial({ color: '#3fc1e0', roughness: .08, metalness: .1, emissive: new THREE.Color('#0a8fb0'), emissiveIntensity: .25 });
const pool = mesh(at(box(17, .2, 5), 0, .22, 6.6), poolM, false); scene.add(pool);
scene.add(mesh(at(box(4, .16, 46), -28, .02, 4), mat('#d7ccba', { rough: 1 }), false));
// villa : maçonnerie blanche, bardage bois, grandes baies
const wallM = mat('#f7f4ee'), woodM = mat('#b98a5e', { rough: .7 }), glassM = new THREE.MeshStandardMaterial({ color: '#cde7f2', roughness: .05, metalness: .2, transparent: true, opacity: .38, emissive: new THREE.Color('#ffc27a'), emissiveIntensity: 0 });
const villa = new THREE.Group(); scene.add(villa);
const ext = [at(box(42.4, H, .35), 1, H / 2, Z0), at(box(.35, H, 9), -20, H / 2, -4.5), at(box(.35, H, 9), 22, H / 2, -4.5)];
for (const x of [-15, -10, 0, 5, 10, 15]) ext.push(at(box(.18, H, 9), x, H / 2, -4.5));
for (const x of [-20, -15, -10, 0, 5, 10, 15, 22]) ext.push(at(box(.45, H, .45), x, H / 2, Z1));
villa.add(merged(ext, wallM));
villa.add(merged([at(box(5, H, .3), -17.5, H / 2, Z1), at(box(7, 1, .3), 18.5, H - .5, Z1)], woodM));
const glass = mesh(at(box(36.8, H - .15, .08), 1.2, H / 2, Z1 - .05), glassM, false); villa.add(glass);
const roof = new THREE.Group(); villa.add(roof);
roof.add(merged([at(rbox(43.6, .4, 10.4, .08), 1, H + .2, -4.4)], mat('#ffffff')));
roof.add(merged([at(box(43.6, .14, .5), 1, H + .45, .6)], woodM));
// pergola photovoltaïque devant le séjour
const pvTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#1c2d4a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8fa6c8'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke(); } }, [6, 2]);
const pvM = new THREE.MeshStandardMaterial({ map: pvTex, roughness: .25, metalness: .4, emissive: new THREE.Color('#ffd25a'), emissiveIntensity: 0 });
const perg = new THREE.Group(); scene.add(perg);
perg.add(merged([-9.6, -5, -.4].flatMap(x => [at(box(.22, 2.9, .22), x, 1.45, 3.4)]), mat('#2a2f37')));
perg.add(mesh(at(box(10, .12, 3.8), -5, 3, 1.6, 0, -.06), pvM));
const pvRoof = mesh(at(box(20, .1, 6), 10, H + .48, -4.6), pvM); roof.add(pvRoof);
// mobilier : lits, canapé, îlot, transats, parasols
const furn = [], fM = mat('#e9e2d6'), fD = mat('#6b5847');
const bed = (x, z, w = 2.1) => { furn.push(at(rbox(w, .55, 2.3, .12), x, .3, z)); furn.push(at(rbox(w, .9, .2, .06), x, .45, z - 1.2)); };
bed(-12.5, -6.4); bed(7.5, -6.4); bed(12.5, -6.4); bed(18.5, -6.4, 2.4);
furn.push(at(rbox(4.2, .7, 1.1, .2), -5, .35, -7.6), at(rbox(1.1, .7, 2.4, .2), -7.6, .35, -6.3), at(rbox(3.4, .95, 1.2, .1), 2.5, .48, -4.5), at(rbox(2.6, .5, 1.3, .1), -17.5, .25, -5.5));
scene.add(merged(furn, fM)); scene.add(merged([at(rbox(2.4, .45, 1.2, .1), -4.5, .22, -4.6)], fD));
const lou = []; for (let i = 0; i < 5; i++) lou.push(at(rbox(.8, .35, 2, .12), -7 + i * 2.2, .45, 11.2));
scene.add(merged(lou, mat('#ffffff')));
const paras = new THREE.Group(); for (const x of [-9.2, 9.2]) { paras.add(mesh(at(new THREE.CylinderGeometry(.05, .05, 2.6, 6), x, 1.5, 11.5), mat('#6b5847'))); paras.add(mesh(at(new THREE.ConeGeometry(1.8, .55, 10), x, 2.8, 11.5), mat('#f1e3c8'))); } scene.add(paras);
// végétation : oliviers, cyprès, palmiers, haie
const tr = rng(12), ol = [], cy = [], pa = [];
for (let i = 0; i < 14; i++) ol.push([-32 + tr() * 64, 15 + tr() * 8]); for (let i = 0; i < 8; i++) ol.push([-34 + tr() * 6, -14 + tr() * 28]);
for (let i = 0; i < 16; i++) cy.push([-26 + i * 3.4, -15.5 + tr()]);
pa.push([-23.5, 3], [25, 2.5], [24, 10]);
scene.add(forest(ol, 'olive', { color: '#8fa86b', seed: 2 }));
const cyp = forest(cy, 'round', { color: '#6a9f5c', seed: 4 }); cyp.children[1].geometry = new THREE.ConeGeometry(.9, 5, 8).translate(0, 4, 0); scene.add(cyp);
scene.add(forest(pa, 'palm', { color: '#6aa35c', trunk: '#a08060', seed: 8 }));
// voiture des hôtes et hôtes sur la terrasse
const guestCar = car('#e9e9e4'); guestCar.position.set(-28, 0, 12); guestCar.rotation.y = -Math.PI / 2; scene.add(guestCar);
const guests = [[-6, 10.5], [-3.6, 11.4], [3, 10.2], [5.6, 11.3], [-2, 6.6], [1.4, 3.2], [-4.5, 2.6], [8, 9.6]].map(([x, z], i) => { const p = person(['#ff7a59', '#0f8b8d', '#f5b301', '#7c5cff', '#ffffff', '#e5484d', '#3a7bf6', '#ff7a59'][i]); p.position.set(x, .22, z); scene.add(p); return p; });
const swim = guests[4]; swim.position.y = -.4;
// pièces cliquables (sols colorés en mode énergie)
const roomFloors = ROOMS.map(([n, x0, x1], i) => { const m = mesh(at(box(x1 - x0 - .3, .06, 8.6), (x0 + x1) / 2, .04, -4.5), new THREE.MeshStandardMaterial({ color: '#f1ece3', roughness: .9 }), false); villa.add(m);
  const hit = mesh(at(box(x1 - x0, H, 9), (x0 + x1) / 2, H / 2, -4.5), new THREE.MeshBasicMaterial({ visible: false }), false); hit.userData.hitOnly = true; villa.add(hit); st.addPick({ kind: 'room', i }, hit, false); return m; });
// repères d'entretien
const pins = EQUIP.map(E => { const g = new THREE.Group(); g.position.set(...E.pos);
  E.ball = mesh(at(new THREE.SphereGeometry(.55, 18, 12), 0, 1.4, 0), new THREE.MeshStandardMaterial({ color: '#1f9d61', roughness: .4 }), false); g.add(E.ball);
  g.add(mesh(at(new THREE.CylinderGeometry(.06, .06, 1.2, 6), 0, .6, 0), mat('#14161a'), false)); scene.add(g); E.ent = st.addPick({ kind: 'eq', E }, g); return g; });
const villaHit = mesh(at(box(43, H + 1, 10), 1, H / 2, -4.5), new THREE.MeshBasicMaterial({ visible: false }), false); villaHit.userData.hitOnly = true; scene.add(villaHit); st.addPick({ kind: 'villa' }, villaHit, false);

// ---------- État et modes ----------
let mode = 'entretien', W = 28, HOUR = 15.5, sel = null;
const tlEl = $('#tl'); const tl = timeline(tlEl, { min: 0, max: 51, step: 1, value: W, speed: 2.2, loop: true, aria: 'Semaine', format: v => fmtW(v), onChange: v => { if (mode === 'resa') W = Math.round(v); else HOUR = v; update(); } });
function fmtW(v) { const w = WEEKS[Math.round(v)]; return [`Semaine du ${fmtD(wDate(w.w))}`, w.booked ? `${w.client} · ${eur(w.price)}` : 'Libre']; }
function fmtH(v) { const h = Math.floor(v), m = Math.round((v - h) * 60) % 60; return [`${h} h ${String(m).padStart(2, '0')}`, 'samedi 17 juillet 2027']; }
const resaStrip = () => WEEKS.map(w => w.booked ? SRC[w.src] : FREE);
// les modes visibles dépendent du rôle : le prestataire ne voit que ses interventions
const MODES = { gest: [['entretien', 'Interventions'], ['resa', 'Réservations'], ['energie', 'Énergie']], tech: [['entretien', 'Interventions'], ['energie', 'Énergie']], presta: [['entretien', 'Interventions']] };
let setMode = segmented($('#modes'), MODES[role], mode, m => go(m));
function setRole(r) { role = r; setMode = segmented($('#modes'), MODES[r], 'entretien', m => go(m)); sel = null; go('entretien'); }
st.busy.push(() => tl.playing);
function go(m) { mode = m; sel = null; st.select(null); st.ring(null); tl.play(false);
  if (m === 'resa') { tl.reconf({ min: 0, max: 51, step: 1, value: W, speed: 2.2, loop: true, format: fmtW }); tl.setStrip(resaStrip()); tl.setTicks(['janv.', 'mars', 'mai', 'juil.', 'sept.', 'nov.']); }
  if (m === 'energie') { tl.reconf({ min: 0, max: 23.99, step: 'any', value: HOUR, speed: 1.6, loop: true, format: fmtH }); tl.setStrip(Array.from({ length: 48 }, (_, i) => { const h = i / 2 + .25, p = prod(h); return p > 0.05 ? `color-mix(in srgb,#f5b301 ${Math.round(p / 9.6 * 100)}%,#fff7dc)` : '#2b3a55'; })); tl.setTicks(['0 h', '6 h', '12 h', '18 h', '24 h']); }
  tlEl.hidden = m === 'entretien';
  st.flyTo(m === 'resa' ? (mob ? { tx: 0, tz: 2, th: 1.32, ph: .9, r: 112 } : { tx: 0, tz: 1, th: 1.18, ph: .92, r: 74 }) : m === 'energie' ? (mob ? { tx: 1, tz: -2, th: 1.45, ph: .62, r: 112 } : { tx: 1, tz: -2, th: 1.3, ph: .7, r: 66 }) : (mob ? { tx: 0, tz: 0, th: 1.25, ph: .85, r: 96 } : { tx: 0, tz: 0, th: 1.1, ph: .86, r: 72 }));
  update(); if (m === 'energie') side(); }
st.onFrame.push((dt, time) => { tl.tick(dt); swim.position.x = -2 + Math.sin(time * .5) * 5.5; swim.position.y = -.42 + Math.sin(time * 3) * .04; poolM.emissiveIntensity = (mode === 'energie' && (HOUR < 6.5 || HOUR > 21) ? 1.1 : .25) + Math.sin(time * 2) * .03; });

const SKY = [[0, '#0e1730', '#1b2742', '#0e1730', .25], [5.5, '#2a3b66', '#f0a87a', '#3a4060', .45], [7.5, '#cfe4f7', '#f8e6cf', '#f2ebe0', 1], [17.5, '#d6e8f8', '#f6ead8', '#f2ebe0', 1], [20.3, '#7a8fc4', '#f5a46f', '#d9b49a', .6], [21.6, '#1d2b52', '#40486e', '#1d2440', .3], [24, '#0e1730', '#1b2742', '#0e1730', .25]];
function sky(h) { let i = 0; while (SKY[i + 1][0] < h) i++; const a = SKY[i], b = SKY[i + 1], k = (h - a[0]) / (b[0] - a[0]); const c = j => new THREE.Color(a[j]).lerp(new THREE.Color(b[j]), k);
  document.body.style.setProperty('--sky1', '#' + c(1).getHexString()); document.body.style.setProperty('--sky2', '#' + c(2).getHexString()); scene.fog.color.copy(c(3)); return lerp(a[4], b[4], k); }
function update() {
  const resa = mode === 'resa', en = mode === 'energie', ent = mode === 'entretien', wk = WEEKS[W];
  roof.visible = !en && !ent; pins.forEach(p => p.visible = ent); villaHit.visible = villaHit.userData.hitOnly = roof.visible;
  // lumière : après-midi fixe, ou heure réelle en mode énergie
  const h = en ? HOUR : 15.5, day = sky(h), el = Math.max(.04, Math.sin((h - 6.2) / 14.6 * Math.PI)) * 1.05, az = -Math.PI * .5 + (h - 13.4) / 12 * Math.PI;
  st.setSun(az, el, day > .5 ? 2.5 * smooth(.04, .3, el) + .15 : .25, day > .6 ? 0xfff1dc : 0xffb27a); st.hemi.intensity = .25 + .9 * day; st.renderer.toneMappingExposure = .85 + .25 * day;
  const night = en ? 1 - smooth(5.8, 7.2, h) + smooth(20.2, 21.6, h) : 0; glassM.emissiveIntensity = night * 1.6; glassM.opacity = .38 + night * .3; pvM.emissiveIntensity = en ? prod(h) / 9.6 * .25 : 0;
  // occupation
  const occ = resa ? wk.booked : en; guests.forEach((g, i) => g.visible = occ && i < (resa ? Math.min(8, wk.guests) : 6) && !(en && night > .5 && i < 4)); guestCar.visible = occ; paras.visible = occ;
  roomFloors.forEach((m, i) => { if (en) { const k = clamp(roomLoad(i, h) / 3, 0, 1); m.material.color.set(new THREE.Color('#fff4cf').lerp(new THREE.Color('#e5484d'), k)); } else m.material.color.set('#f1ece3');
    m.material.emissive.set('#ffb35a'); m.material.emissiveIntensity = night * (roomLoad(i, h) > .3 ? .9 : .25); });
  st.clearLabels();
  if (en && !mob) ROOMS.forEach(([n, x0, x1], i) => st.label(`${esc(n)} <span style="font-weight:500">${roomLoad(i, h).toFixed(1).replace('.', ',')} kW</span>`, new THREE.Vector3((x0 + x1) / 2, 1.2, -4.5)));
  if (ent) { EQUIP.forEach(E => { const c = eqColor(E); E.ball.material.color.set(c); const L = TICKETS.filter(K => K.eq === E.id && !done(K));
    st.label(esc(E.c) + (L.some(blocks) ? (mob ? '' : ' · bloque l’arrivée') : L.length && !mob ? ' · ' + L.length + ' ticket' + (L.length > 1 ? 's' : '') : ''), new THREE.Vector3(E.pos[0], E.pos[1] + 2.4, E.pos[2]), 'dot').el.style.setProperty('--c', c); }); }
  if (resa) { if (wk.booked) st.label(`${esc(wk.client)} · ${wk.guests} pers.`, new THREE.Vector3(0, 4.4, 10), 'dot big').el.style.setProperty('--c', SRC[wk.src]); else st.label('Semaine libre', new THREE.Vector3(0, 4.4, 10), 'dot big').el.style.setProperty('--c', '#9aa1ab'); }
  // indicateurs
  if (resa) kpis($('#kpis'), [['Occupation 2027', Math.round(booked.length / 52 * 100) + ' %', booked.length + ' semaines louées'], ['Revenu locatif', keur(rev), 'net ' + keur(rev - booked.reduce((a, w) => a + w.price * w.comm, 0))], ['Réservations directes', Math.round(direct.length / booked.length * 100) + ' %', keur(saved) + ' de commission évités']]);
  if (en) { const d = dayTotals(24); kpis($('#kpis'), [['Production solaire', nf(d.P) + ' kWh', 'aujourd’hui'], ['Autoconsommation', Math.round(d.self / d.P * 100) + ' %', 'de la production'], ['Économie du jour', eur(d.self * .2516), 'au tarif de 0,25 €/kWh']]); }
  if (ent) { const V = visibleT(), b = V.filter(blocks).length, o = V.filter(K => !done(K)); kpis($('#kpis'), [['Prochaine arrivée', 'sam. 16 h', role === 'presta' ? '8 voyageurs' : 'M. et Mme Keller'], ['Bloque l’arrivée', b ? b + ' point' + (b > 1 ? 's' : '') : 'rien', 'avant samedi 16 h', b ? 'dn' : ''], [role === 'presta' ? 'Vos interventions' : 'Tickets ouverts', o.length, o.filter(K => !K.who).length + ' non assigné']]); }
  legend($('#legend'), resa ? [[SRC.Direct, 'Directe'], [SRC.Airbnb, 'Airbnb'], [SRC.Agence, 'Agence'], [FREE, 'Libre']] : en ? [['#fff4cf', 'Faible conso'], ['#e5484d', 'Forte conso'], ['#f5b301', 'Production']] : [['#e5484d', 'Bloque l’arrivée'], ['#e8a200', 'Ticket ouvert'], ['#1f9d61', 'Rien à signaler']]);
  if (sel) detail(); else if (mode !== 'energie') side();
}

// ---------- Panneau ----------
const sideEl = $('#side'); sideEl._redo = () => update();
function side() {
  if (mode === 'resa') { const wk = WEEKS[W], free = WEEKS.filter(w => !w.booked && w.season >= 1);
    const html = `<h2>${wk.booked ? esc(wk.client) : 'Semaine libre'}</h2><p class="sub">${fmtD(wDate(W))} → ${fmtD(wDate(W + 1))} 2027${wk.booked ? ' · ' + esc(wk.country) : ''}</p>
      ${wk.booked ? badge('Réservation ' + (wk.src === 'Direct' ? 'directe' : wk.src), SRC[wk.src]) + `<dl class="rows"><dt>Voyageurs</dt><dd>${wk.guests} personnes</dd><dt>Prix de la semaine</dt><dd>${eur(wk.price)}</dd><dt>Commission</dt><dd>${wk.comm ? '− ' + eur(wk.price * wk.comm) : 'aucune'}</dd><dt>Ménage et linge</dt><dd>samedi 10 h – 14 h</dd><dt>Accueil</dt><dd>samedi 16 h, conciergerie</dd></dl>`
      : badge('À vendre', '#9aa1ab') + `<dl class="rows"><dt>Prix conseillé</dt><dd>${eur(wk.price)}</dd><dt>Semaines voisines</dt><dd>${[W - 1, W + 1].filter(x => WEEKS[x]).map(x => WEEKS[x].booked ? 'louée' : 'libre').join(' · ')}</dd></dl><div class="acts"><button class="btn pri" id="promo">Proposer −15 % aux anciens clients</button></div>`}
      <p class="sec">Calendrier 2027</p>${cal()}
      <p class="sec">Semaines encore libres en saison</p><div class="pills">${free.slice(0, 8).map(w => `<button data-w="${w.w}" class="${w.w === W ? 'on' : ''}">${fmtD(wDate(w.w))}</button>`).join('') || '<span class="note">Tout est loué.</span>'}</div>
      <p class="note">Calendrier et frise colorent les 52 semaines par canal de vente. Touchez une semaine pour son détail.</p>`;
    if (!setHTML(sideEl, html)) return;
    sideEl.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { tl.play(false); tl.set(+b.dataset.w); });
    const p = $('#promo'); if (p) p.onclick = () => toast(`Offre −15 % sur la semaine du ${fmtD(wDate(W))} envoyée à 214 anciens clients`, '✉');
  }
  if (mode === 'energie') { const d = dayTotals(HOUR), p = prod(HOUR), c = cons(HOUR);
    const html = `<h2>${p > c ? 'La villa s’autoalimente' : p > .3 ? 'Soleil insuffisant, réseau en appoint' : 'Nuit : la villa tire sur le réseau'}</h2><p class="sub">Production ${p.toFixed(1).replace('.', ',')} kW · consommation ${c.toFixed(1).replace('.', ',')} kW</p>
      <div class="ca"><div class="fig" id="ech" style="height:150px;position:relative"></div>
      <div class="legend" style="padding:6px 0 0"><span><i style="background:#f5b301"></i>Production</span><span><i style="background:#0f8b8d"></i>Consommation</span></div></div>
      <div class="cb"><dl class="rows"><dt>Produit depuis minuit</dt><dd>${nf(d.P)} kWh</dd><dt>Consommé</dt><dd>${nf(d.Cn)} kWh</dd><dt>Acheté au réseau</dt><dd>${nf(d.Cn - d.self)} kWh</dd></dl>
      <p class="sec">Conseil du jour</p><ul class="todo"><li><button id="adv"><span class="ic" style="background:#fdecec;color:#b32135">!</span><span><b>Chambre 3 climatisée porte-fenêtre ouverte</b><span>13 h – 18 h · environ 9 kWh perdus</span></span></button></li></ul></div>`;
    sideEl.innerHTML = html; sideEl._h = html; sideEl.classList.add('two'); sideEl.classList.remove('fresh'); sideEl.dispatchEvent(new CustomEvent('content')); chart(); $('#adv').onclick = () => { tl.play(false); pick({ kind: 'room', i: 4 }, true); };
  }
  if (mode === 'entretien') { const V = visibleT(), B = V.filter(blocks), O = V.filter(K => !done(K) && !blocks(K)), C = V.filter(done), mine = role !== 'gest';
    const item = K => { const E = EQ(K.eq), c = blocks(K) ? '#e5484d' : done(K) ? '#8a919c' : STK[K.statut][1];
      return `<li><button data-k="${K.ref}"><span class="ic" style="background:color-mix(in srgb,${c} 15%,#fff);color:${c}">${blocks(K) ? '!' : done(K) ? '✓' : '•'}</span><span><b>${esc(E.c)} · ${esc(K.titre)}</b><span>${K.ref} · ${K.who ? esc(PEO[K.who][0]) : '<em style="color:#b32135;font-style:normal">non assigné</em>'} · ${done(K) ? STK[K.statut][0].toLowerCase() : 'échéance ' + fEch(K.ech)}</span></span></button></li>`; };
    const sub = role === 'presta' ? `Clim Services 13 · ${V.length ? V.length + ' intervention' + (V.length > 1 ? 's' : '') + ' à votre nom' : 'aucune intervention à votre nom'}` : B.length ? `${B.length} point${B.length > 1 ? 's' : ''} à régler avant l’arrivée des Keller, samedi 16 h` : 'Rien ne bloque l’arrivée des Keller, samedi 16 h';
    const html = `<h2>${role === 'presta' ? 'Vos interventions' : B.length ? 'Ce qui bloque la prochaine arrivée' : 'La villa est prête pour samedi'}</h2><p class="sub">${sub}</p>
      <p class="sec">Vue</p><div class="pills" id="role">${Object.entries(ROLES).map(([k, [n]]) => `<button data-r="${k}" class="${k === role ? 'on' : ''}">${n}</button>`).join('')}</div>
      <p class="note">${role === 'gest' ? 'Sophie Lambert : assigne, fixe les échéances, clôture.' : role === 'tech' ? 'Karim Benali : voit tout, traite ses tickets, signale.' : 'Clim Services 13 : ne voit que ses interventions, sans les données des voyageurs.'}</p>
      ${B.length ? `<p class="sec" style="color:#b32135">Bloque l’arrivée</p><ul class="todo">${B.map(item).join('')}</ul>` : ''}
      ${O.length ? `<p class="sec">${mine ? 'Autres tickets' : 'À suivre'}</p><ul class="todo">${O.map(item).join('')}</ul>` : ''}
      ${C.length ? `<p class="sec">Terminés</p><ul class="todo">${C.map(item).join('')}</ul>` : ''}
      ${!V.length ? '<p class="note">Quand le gestionnaire vous assigne une intervention, elle apparaît ici avec son repère sur la maquette.</p>' : ''}`;
    if (!setHTML(sideEl, html)) return;
    sideEl.querySelectorAll('[data-k]').forEach(b => b.onclick = () => openT(TICKETS.find(K => K.ref === b.dataset.k), true));
    $('#role').onclick = e => { const b = e.target.closest('[data-r]'); if (b && b.dataset.r !== role) { setRole(b.dataset.r); toast(`Vue ${ROLES[role][0].toLowerCase()} : ${PEO[me()][0]}`, '👤'); } };
  }
}
// calendrier des réservations : un mois par ligne, une case par semaine (couleur du canal)
function cal() { const M = Array.from({ length: 12 }, () => []); WEEKS.forEach(w => M[wDate(w.w).getMonth()].push(w));
  return `<div class="cal">${M.map((L, m) => `<div class="calm"><span>${new Date(2027, m, 1).toLocaleDateString('fr-FR', { month: 'short' })}</span><div>${L.map(w => `<button data-w="${w.w}" class="${w.w === W ? 'on' : ''}" style="background:${w.booked ? SRC[w.src] : FREE}" aria-label="Semaine du ${fmtD(wDate(w.w))}, ${w.booked ? 'louée' : 'libre'}" title="${fmtD(wDate(w.w))} · ${w.booked ? esc(w.client) : 'libre'}"></button>`).join('')}</div></div>`).join('')}</div>`; }
function chart() { const el = $('#ech'); if (!el) return; const w = el.clientWidth || 300, h = 150, pl = 26, pb = 18, X = v => pl + v / 24 * (w - pl - 16), Y = v => 6 + (1 - v / 10) * (h - pb - 6);
  let pp = `M${X(0)} ${Y(0)}`, cc = ''; for (let x = 0; x <= 24; x += .25) { pp += `L${X(x).toFixed(1)} ${Y(prod(x)).toFixed(1)}`; cc += (x ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(cons(x)).toFixed(1); } pp += `L${X(24)} ${Y(0)}Z`;
  el.innerHTML = `<svg width="${w}" height="${h}" style="position:absolute;inset:0;font-size:11px;fill:#5d6470">${[0, 5, 10].map(v => `<line x1="${pl}" x2="${w - 6}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(0,0,0,.08)"/><text x="${pl - 5}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    ${[0, 6, 12, 18, 24].map(v => `<text x="${X(v)}" y="${h - 3}" text-anchor="${v === 24 ? 'end' : 'middle'}">${v} h</text>`).join('')}<path d="${pp}" fill="#f5b301" fill-opacity=".35" stroke="#f5b301" stroke-width="2"/><path d="${cc}" fill="none" stroke="#0f8b8d" stroke-width="2" stroke-linejoin="round"/>
    <line x1="${X(HOUR)}" x2="${X(HOUR)}" y1="4" y2="${h - pb}" stroke="#14161a" stroke-width="1.5"/><circle cx="${X(HOUR)}" cy="${Y(prod(HOUR))}" r="4" fill="#f5b301" stroke="#fff" stroke-width="1.5"/><circle cx="${X(HOUR)}" cy="${Y(cons(HOUR))}" r="4" fill="#0f8b8d" stroke="#fff" stroke-width="1.5"/>
    <text x="${pl}" y="10" style="fill:#5d6470">kW</text></svg>`; }
function openT(K, fly) { pick({ kind: 'ticket', K }, fly); }
function pick(ent, fly) { sel = ent; if (!ent) { st.select(null); st.ring(null); update(); if (mode === 'energie') side(); return; }
  if (ent.kind === 'eq') { const L = visibleT().filter(K => K.eq === ent.E.id && !done(K)).sort((a, b) => blocks(b) - blocks(a)); if (L.length) ent = sel = { kind: 'ticket', K: L[0] }; }
  if ((ent.kind === 'ticket' || ent.kind === 'eq') && mode !== 'entretien') { setMode('entretien'); go('entretien'); sel = ent; }
  if (ent.kind === 'room' && mode === 'resa') { setMode('energie'); go('energie'); sel = ent; }
  const E = ent.kind === 'ticket' ? EQ(ent.K.eq) : ent.kind === 'eq' ? ent.E : null; st.select(E ? E.ent : ent);
  if (fly) { const p = E ? new THREE.Vector3(...E.pos) : ent.kind === 'room' ? new THREE.Vector3((ROOMS[ent.i][1] + ROOMS[ent.i][2]) / 2, 0, -4.5) : new THREE.Vector3(0, 0, 0); st.flyTo({ tx: p.x, tz: p.z, r: mob ? 50 : 34, ph: .78 }); }
  update(); }
// Fiche d'un ticket : ouvrir, assigner, fixer l'échéance, démarrer, terminer, clôturer ; chaque geste écrit l'historique
function act(K, what) { K.hist.push([stamp(), me(), what]); update(); }
function ticketHTML(K) { const E = EQ(K.eq), g = role === 'gest', mineT = K.who === me(), bl = blocks(K);
  const pillsA = Object.keys(PEO).filter(k => k !== 'sophie').map(k => `<button data-a="${k}" class="${K.who === k ? 'on' : ''}">${esc(PEO[k][0].replace('Conciergerie Solenne', 'Conciergerie').replace('Les Jardins d’Éole', 'Jardins d’Éole'))}</button>`).join('');
  const ECH = [[0, '17 h', 'Aujourd’hui 17 h'], [1, '12 h', 'Demain 12 h'], [2, '10 h', 'Samedi 10 h'], [10, '', 'Sous 10 jours']];
  const pillsE = ECH.map(([d, h, t]) => `<button data-e="${d}|${h}" class="${K.ech && K.ech[0] === d && K.ech[1] === h ? 'on' : ''}">${t}</button>`).join('');
  const acts = [];
  if (mineT && K.statut === 'assigne') acts.push('<button class="btn pri" data-s="en_cours">Démarrer l’intervention</button>');
  if (mineT && K.statut === 'en_cours') acts.push('<button class="btn pri" data-s="fait">Marquer comme fait</button>');
  if (g && K.statut !== 'clos') acts.push(`<button class="btn ${K.statut === 'fait' || (K.who && K.ech) ? 'pri' : ''}" data-s="clos">${K.statut === 'fait' ? 'Valider et clôturer' : 'Clôturer'}</button>`);
  if (g && K.statut === 'clos') acts.push('<button class="btn" data-s="ouvert">Rouvrir</button>');
  acts.push('<button class="btn" id="back">Retour</button>');
  const rights = g ? '' : `<p class="note">${mineT ? 'Vous pouvez démarrer, terminer et commenter ce ticket.' : 'Lecture et commentaires seulement : l’assignation et l’échéance sont réservées au gestionnaire.'}</p>`;
  return `<h2>${K.ref} · ${esc(E.t)}</h2><p class="sub">${esc(K.titre)}</p>${badge(STK[K.statut][0], STK[K.statut][1])} ${bl ? badge('Bloque l’arrivée', '#e5484d') : ''}
    ${g && !done(K) ? `<p class="sec">Assigner à</p><div class="pills" id="asg">${pillsA}</div><p class="sec">Échéance</p><div class="pills" id="ech">${pillsE}</div>` : ''}
    ${bl && late(K) ? `<p class="note" style="color:#b32135;font-weight:700">Échéance après l’arrivée des Keller : ${esc(E.c)} ne serait pas prêt à leur arrivée.</p>` : ''}${rights}
    <dl class="rows"><dt>Assigné à</dt><dd>${K.who ? esc(PEO[K.who][0]) : 'personne'}</dd><dt>Échéance</dt><dd>${fEch(K.ech)}</dd><dt>Priorité</dt><dd>${K.prio}</dd>${role !== 'presta' && K.cost ? `<dt>Coût habituel</dt><dd>${eur(K.cost)}</dd>` : ''}</dl>
    <div class="acts">${acts.join('')}</div>
    <p class="sec">Historique</p><ul class="todo hist">${[...K.hist].reverse().map(([w, who, t]) => `<li><span class="hi"><b>${esc(t)}</b><span>${w} · ${esc(PEO[who][0])}</span></span></li>`).join('')}</ul>
    <div class="acts addnote"><textarea id="nt" rows="1" placeholder="Ajouter une note au fil"></textarea><button class="btn" id="addn">Ajouter</button></div>`; }
function detail() { let h = '';
  if (sel.kind === 'ticket') { const K = sel.K, E = EQ(K.eq); st.ring(new THREE.Vector3(E.pos[0], E.pos[1] > 2 ? 3.3 : 0, E.pos[2]), 1.6); h = ticketHTML(K); }
  else if (sel.kind === 'eq') { const E = sel.E, C = TICKETS.filter(K => K.eq === E.id), other = role === 'presta' && C.some(K => !done(K)); st.ring(new THREE.Vector3(E.pos[0], E.pos[1] > 2 ? 3.3 : 0, E.pos[2]), 1.6);
    h = `<h2>${esc(E.t)}</h2><p class="sub">${esc(E.etat)}</p>${badge(other ? 'Hors de vos interventions' : 'Rien à signaler', other ? '#8a919c' : '#1f9d61')}
      <dl class="rows"><dt>Prestataire habituel</dt><dd>${esc(PEO[E.presta][0])}</dd><dt>Derniers tickets</dt><dd>${role === 'presta' ? '—' : C.length ? C.map(K => K.ref).join(', ') : 'aucun'}</dd></dl>
      <div class="acts">${role !== 'presta' ? '<button class="btn pri" id="new">Signaler un problème</button>' : ''}<button class="btn" id="back">Retour</button></div>`; }
  else if (sel.kind === 'room') { const i = sel.i, [n, x0, x1] = ROOMS[i]; st.ring(new THREE.Vector3((x0 + x1) / 2, 0, -4.5), Math.min(4, (x1 - x0) / 2));
    let tot = 0; for (let x = 0; x < 24; x += .25) tot += roomLoad(i, x) * .25;
    h = `<h2>${esc(n)}</h2><p class="sub">${(x1 - x0) * 9} m² · ${n.startsWith('Ch') || n.startsWith('Suite') ? 'climatisation réversible' : n === 'Spa' ? 'jacuzzi et hammam' : 'pièce de vie'}</p>${badge(roomLoad(i, HOUR).toFixed(1).replace('.', ',') + ' kW à ' + fmtH(HOUR)[0], A)}
      <dl class="rows"><dt>Sur la journée</dt><dd>${tot.toFixed(1).replace('.', ',')} kWh</dd><dt>Coût</dt><dd>${eur(tot * .2516)}</dd><dt>Température</dt><dd>${n === 'Chambre 3' ? '27 °C, consigne 22 °C' : '24 °C'}</dd></dl>
      ${n === 'Chambre 3' ? '<div class="acts"><button class="btn pri" id="eco">Couper la clim si fenêtre ouverte</button><button class="btn" id="tk">Voir le ticket clim</button></div>' : ''}<div class="acts"><button class="btn" id="back">Retour</button></div>`; }
  else { h = `<h2>Villa Solenne</h2><p class="sub">7 pièces · 380 m² · piscine 17 × 5 m · 12 personnes</p><dl class="rows"><dt>Prix moyen la semaine</dt><dd>${eur(rev / booked.length)}</dd><dt>Note des voyageurs</dt><dd>4,9 sur 5 (86 avis)</dd><dt>Délai moyen de réservation</dt><dd>94 jours</dd></dl><div class="acts"><button class="btn" id="back">Retour</button></div>`; }
  if (!setHTML(sideEl, '<button class="x" aria-label="Fermer">×</button>' + h)) return;
  sideEl.querySelector('.x').onclick = () => pick(null); const b = $('#back'); if (b) b.onclick = () => pick(null);
  const ec = $('#eco'); if (ec) ec.onclick = () => toast('Règle activée : la clim de la chambre 3 se coupe quand la porte-fenêtre est ouverte', '✓');
  const tk = $('#tk'); if (tk) tk.onclick = () => openT(TICKETS[0], true);
  const nw = $('#new'); if (nw) nw.onclick = () => { const E = sel.E, K = { ref: 'T-' + (1036 + TICKETS.length), eq: E.id, titre: 'Problème signalé, à qualifier', prio: 'normale', critique: 0, statut: 'ouvert', who: null, ech: null, cost: 0, hist: [[stamp(), me(), 'Signalé depuis la maquette']] }; TICKETS.push(K); toast(`Ticket ${K.ref} ouvert sur ${E.t}`, '＋'); openT(K, false); };
  if (sel.kind !== 'ticket') return; const K = sel.K;
  const asg = $('#asg'); if (asg) asg.onclick = e => { const x = e.target.closest('[data-a]'); if (!x || K.who === x.dataset.a) return; K.who = x.dataset.a; if (K.statut === 'ouvert') K.statut = 'assigne'; act(K, 'Assigné à ' + PEO[K.who][0]); toast(`${K.ref} assigné à ${PEO[K.who][0]}, prévenu par SMS et e-mail`, '✉'); };
  const ech = $('#ech'); if (ech) ech.onclick = e => { const x = e.target.closest('[data-e]'); if (!x) return; const [d, h] = x.dataset.e.split('|'); K.ech = [+d, h]; act(K, 'Échéance fixée : ' + fEch(K.ech)); };
  sideEl.querySelectorAll('[data-s]').forEach(x => x.onclick = () => { const s2 = x.dataset.s; K.statut = s2; act(K, { en_cours: 'Intervention démarrée', fait: 'Intervention terminée, à valider', clos: 'Clôturé', ouvert: 'Rouvert' }[s2]);
    if (s2 === 'clos') toast(`${K.ref} clôturé${TICKETS.some(blocks) ? '' : ' : plus rien ne bloque l’arrivée de samedi'}`, '✓'); });
  $('#addn').onclick = () => { const t = $('#nt').value.trim(); if (t) act(K, t); };
}
st.onPick = ent => { tl.play(false); pick(ent, !!ent && ent.kind !== 'villa'); };
st.onHover = (ent, xy) => { if (!ent || !xy) return tip(null);
  if (ent.kind === 'room') tip(`<b>${esc(ROOMS[ent.i][0])}</b>${mode === 'energie' ? ' · ' + roomLoad(ent.i, HOUR).toFixed(1).replace('.', ',') + ' kW' : ''}<br><span>Cliquer pour le détail</span>`, xy.x, xy.y);
  else if (ent.kind === 'eq') { const L = visibleT().filter(K => K.eq === ent.E.id && !done(K)); tip(`<b>${esc(ent.E.t)}</b>${L.length ? ' · ' + L.map(K => K.ref).join(', ') : ''}<br><span>${esc(L.length ? L[0].titre : ent.E.etat)}</span>`, xy.x, xy.y); }
  else tip(`<b>Villa Solenne</b><br><span>${mode === 'resa' ? (WEEKS[W].booked ? esc(WEEKS[W].client) : 'Semaine libre') : 'Cliquer une pièce'}</span>`, xy.x, xy.y); };
let lastE = 0; st.onFrame.push(() => { if (mode === 'energie' && !sel && performance.now() - lastE > 350) { lastE = performance.now(); side(); } });
go('entretien'); $('.loading')?.remove();
window.__demo = { st, go: m => { setMode(m); go(m); }, pick, set w(v) { tl.play(false); tl.set(v); }, set h(v) { tl.play(false); tl.set(v); }, TICKETS, openT, setRole };
