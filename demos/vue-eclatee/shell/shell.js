// Vue éclatée : interface commune réutilisable (moteur, voiture, montre, machine…).
// createExplodedView({ titre, sousTitre, marque, accent, pieces }) où chaque pièce vaut
//   { id, nom, role, objet: THREE.Object3D, direction: [x,y,z], distance, groupe, caracteristiques?: [[intitulé, valeur]×3], ordre? }
// La pièce est posée à sa place (objet.position) ; éclatée, elle glisse de `distance` le long de `direction`.
// `ordre` règle le décalage de l'animation (petit = part en premier à l'éclatement, revient en dernier).
// Le shell gère scène, studio, caméra orbitale, éclatement décalé, sélection simple ou multiple, fiche, isoler,
// vol de caméra en arc, tour 360°, liste des pièces et étiquettes. Crochet de test : window.__demo.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
export { THREE, mergeGeometries, toCreasedNormals };

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const easeIO = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; // accélère puis ralentit, fondu
const easeSine = k => -(Math.cos(Math.PI * k) - 1) / 2;
const TAU = Math.PI * 2, DEG = Math.PI / 180;
const wrapPi = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const I = (d, w = 1.8) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  explode: I('<g class="ex" style="transform-origin:12px 12px"><path d="M12 2.8v4.4M12 16.8v4.4M2.8 12h4.4M16.8 12h4.4"/></g><rect x="9" y="9" width="6" height="6" rx="1.6"/>'),
  tour: I('<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v4.5h-4.5"/>'),
  multi: I('<rect x="3.5" y="3.5" width="10" height="10" rx="2.5"/><path d="M17.5 8.5h.5a2.5 2.5 0 0 1 2.5 2.5v7a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 8.5 18v-.5"/>'),
  list: I('<path d="M8.5 6.5h11M8.5 12h11M8.5 17.5h11"/><circle cx="4.5" cy="6.5" r=".9" fill="currentColor"/><circle cx="4.5" cy="12" r=".9" fill="currentColor"/><circle cx="4.5" cy="17.5" r=".9" fill="currentColor"/>'),
  home: I('<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/><circle cx="12" cy="12" r="2.6"/>'),
  x: I('<path d="M6 6l12 12M18 6 6 18"/>', 2.2),
  prev: I('<path d="m14.5 6-6 6 6 6"/>', 2.2), next: I('<path d="m9.5 6 6 6-6 6"/>', 2.2),
  back: I('<path d="M4 12h12M10 6l-6 6 6 6"/>'), out: I('<path d="M20 12H8M14 6l6 6-6 6"/>'),
  iso: I('<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21"/>'),
  all: I('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>'),
};

// ---------- Studio : environnement doux pour les reflets (boîtes à lumière), PMREM ----------
// RoomEnvironment n'est pas dans le dossier local des addons : studio équivalent construit ici, pensé pour le métal.
function studioEnvironment(renderer) {
  const sc = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(.018, .019, .021), side: THREE.BackSide }));
  room.scale.set(30, 16, 30); room.position.y = 4; sc.add(room);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: new THREE.Color(.05, .05, .055) }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -3.9; sc.add(floor);
  const box = (w, h, k, col, p, look) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...p); m.lookAt(...look); sc.add(m); };
  box(11, 7, 3.2, 0xffffff, [0, 11.8, 0], [0, 0, 0]);            // grande boîte à lumière au plafond
  box(3.2, 9, 5.5, 0xfff0e0, [-13, 4, 5], [0, 2, 0]);             // bande principale, chaude, à gauche
  box(4.5, 7, 1.3, 0xe6eeff, [13, 3, 6], [0, 2, 0]);              // débouchage froid à droite
  box(1.3, 12, 7, 0xdde8ff, [-6, 4, -13.5], [0, 2, 0]);           // deux bandes de contre-jour
  box(1.3, 12, 7, 0xdde8ff, [6.5, 4, -13.5], [0, 2, 0]);
  box(16, 1.2, 2.2, 0xffffff, [0, 1.5, 14], [0, 2, 0]);           // liseré bas en face, pour dessiner les arêtes
  const pm = new THREE.PMREMGenerator(renderer); const rt = pm.fromScene(sc, .035); pm.dispose();
  sc.traverse(o => { o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); });
  return rt.texture;
}
function radialTex(stops, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); stops.forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, size, size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Contour discret : liseré de Fresnel ajouté à l'émission, piloté par pièce (survol, sélection, fantôme)
function rimPatch(mat, rimU, hvU) {
  const m = mat.clone();
  m.onBeforeCompile = sh => { sh.uniforms.uRim = rimU; sh.uniforms.uHv = hvU;
    sh.fragmentShader = 'uniform vec3 uRim;\nuniform float uHv;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float fr = 1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0); totalEmissiveRadiance += uRim * (0.008 + pow(fr, 4.0)) + uRim * uHv * (0.06 + 0.5 * pow(fr, 1.6)); }`); };
  m.customProgramCacheKey = () => 'xv-rim';
  return m;
}

export function createExplodedView(o) {
  const { titre = 'Vue éclatée', sousTitre = '', sousTitreCourt = sousTitre, marque = '', accent = '#ff7a3d', pieces } = o;
  document.documentElement.style.setProperty('--accent', accent);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const narrow = () => innerWidth <= 900;

  // ---------- Interface ----------
  const canvas = document.createElement('canvas'); canvas.className = 'xv-c'; canvas.setAttribute('aria-label', 'Vue 3D éclatée : glisser pour tourner, pincer ou molette pour zoomer'); canvas.tabIndex = 0;
  document.body.prepend(canvas); const halo = document.createElement('div'); halo.className = 'xv-halo'; halo.setAttribute('aria-hidden', 'true'); document.body.prepend(halo);
  const hud = document.createElement('div'); hud.className = 'xv-hud';
  hud.innerHTML = `
  <header class="xv-brand xv-glass"><div class="xv-mark">${marque}</div><div class="xv-bt"><b>${esc(titre)}</b><span class="lg">${esc(sousTitre)}</span><span class="sh">${esc(sousTitreCourt)}</span></div></header>
  <button class="xv-btn ico xv-home xv-glass" data-act="home" aria-label="Recentrer la vue">${ICON.home}</button>
  <aside class="xv-list xv-glass" aria-label="Liste des pièces"><div class="xv-lh"><b>Pièces</b><span class="xv-count"></span><button class="xv-x" data-act="list" aria-label="Fermer la liste">${ICON.x}</button></div><div class="xv-lb"></div></aside>
  <section class="xv-card xv-glass" aria-live="polite" aria-hidden="true"></section>
  <nav class="xv-tools xv-glass" aria-label="Commandes">
    <button class="xv-btn pri" data-act="explode">${ICON.explode}<span class="xv-exl">Éclater</span></button>
    <button class="xv-btn" data-act="tour" aria-pressed="false">${ICON.tour}<span class="lab1">Tour 360°</span><span class="lab2">360°</span></button>
    <button class="xv-btn" data-act="multi" aria-pressed="false" title="Sélection multiple (ou Maj + clic)">${ICON.multi}<span class="lab1">Plusieurs</span><span class="lab2">Multi</span></button>
    <button class="xv-btn" data-act="list" aria-pressed="false">${ICON.list}<span class="lab1">Pièces</span><span class="lab2">Pièces</span></button>
    <button class="xv-btn ico xv-home2" data-act="home" aria-label="Recentrer la vue" title="Recentrer la vue">${ICON.home}</button>
  </nav>
  <div class="xv-hint">${coarse ? 'Touchez une pièce pour l’explorer' : 'Cliquez une pièce pour l’explorer · <kbd>Maj</kbd> + clic pour en choisir plusieurs'}</div>
  <div class="xv-lbls" aria-hidden="true"></div>`;
  document.body.append(hud);
  const $ = s => hud.querySelector(s);
  const elList = $('.xv-list'), elCard = $('.xv-card'), elTools = $('.xv-tools'), elBrand = $('.xv-brand'), elHint = $('.xv-hint'), elLbls = $('.xv-lbls');
  const bExplode = $('[data-act="explode"]'), bTour = $('[data-act="tour"]'), bMulti = $('[data-act="multi"]'), bList = $('[data-act="list"]');

  // ---------- Rendu ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.environment = studioEnvironment(renderer); scene.environmentIntensity = 1.0;
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 500);
  const root = new THREE.Group(); scene.add(root);
  const key = new THREE.DirectionalLight(0xfff3e6, 2.2); key.castShadow = true;
  const sr = narrow() ? 1024 : 2048; key.shadow.mapSize.set(sr, sr); key.shadow.bias = -.0005; key.shadow.normalBias = .02; key.shadow.radius = 5; key.shadow.blurSamples = 12;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xcfe0ff, .9); scene.add(rim, rim.target);

  // ---------- Pièces ----------
  const P = pieces.map((d, i) => {
    const p = { ...d, i, dir: new THREE.Vector3(...d.direction).normalize(), dist: d.distance, ordre: d.ordre ?? i, k: 0, goal: 0, anim: null,
      rimU: { value: new THREE.Color(0, 0, 0) }, hvU: { value: 0 }, rim: 0, rimT: 0, hv: 0, ghost: 0, ghostT: 0, meshes: [], mats: [], trans: false };
    const ob = d.objet; root.add(ob); p.obj = ob; p.base = ob.position.clone();
    ob.traverse(m => { if (!m.isMesh) return; m.castShadow = true; m.receiveShadow = true; m.userData.part = p;
      m.material = Array.isArray(m.material) ? m.material.map(x => rimPatch(x, p.rimU, p.hvU)) : rimPatch(m.material, p.rimU, p.hvU);
      [].concat(m.material).forEach(x => { p.mats.push(x); x.userData.op0 = x.opacity; }); p.meshes.push(m); });
    ob.updateMatrixWorld(true); p.box0 = new THREE.Box3().setFromObject(ob);
    // point d'ancrage de l'étiquette : le sommet de la pièce le plus proche du centre de sa boîte (toujours sur la matière)
    const c = p.box0.getCenter(new THREE.Vector3()), v = new THREE.Vector3(), m4 = new THREE.Matrix4(); let best = Infinity; p.anchor0 = c.clone();
    for (const m of p.meshes) { const pos = m.geometry.attributes.position, n = m.isInstancedMesh ? m.count : 1, step = Math.max(1, Math.floor(pos.count / 4000));
      for (let k = 0; k < n; k++) { if (m.isInstancedMesh) m.getMatrixAt(k, m4); else m4.identity(); m4.premultiply(m.matrixWorld);
        for (let j = 0; j < pos.count; j += step) { v.fromBufferAttribute(pos, j).applyMatrix4(m4); const d = v.distanceToSquared(c); if (d < best) { best = d; p.anchor0.copy(v); } } } }
    if (d.ancre) p.anchor0.set(...d.ancre);
    return p;
  });
  const byId = id => P.find(p => p.id === id);
  const pickables = P.flatMap(p => p.meshes);
  const box0All = new THREE.Box3(); P.forEach(p => box0All.union(p.box0));
  const floorY = box0All.min.y - .005;
  const sizeAll = box0All.getSize(new THREE.Vector3()).length();

  // Sol : ombre portée réelle + ombre de contact douce + halo du studio
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .55, transparent: true }));
  shadowPlane.position.y = floorY; shadowPlane.receiveShadow = true; shadowPlane.renderOrder = -2; scene.add(shadowPlane);
  const c0 = box0All.getCenter(new THREE.Vector3()), s0 = box0All.getSize(new THREE.Vector3());
  const aoMat = new THREE.MeshBasicMaterial({ map: radialTex([[0, 'rgba(0,0,0,.92)'], [.45, 'rgba(0,0,0,.55)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false, toneMapped: false });
  const ao = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), aoMat); ao.scale.set(s0.x * 1.35, 1, s0.z * 1.5);
  ao.position.set(c0.x, floorY + .004, c0.z); ao.renderOrder = -1; scene.add(ao);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: radialTex([[0, 'rgba(255,214,186,.17)'], [.45, 'rgba(255,214,186,.06)'], [1, 'rgba(255,214,186,0)']]), transparent: true, depthWrite: false, toneMapped: false }));
  pool.scale.set(sizeAll * 3, 1, sizeAll * 3); pool.position.set(c0.x, floorY + .002, c0.z); pool.renderOrder = -3; scene.add(pool);

  // ---------- État et géométrie de l'éclaté ----------
  const _v = new THREE.Vector3(), _b = new THREE.Box3();
  const offY = (p, k) => p.box0.min.y + p.dir.y * p.dist * k;
  const liftFor = useGoal => { let lo = Infinity; for (const p of P) lo = Math.min(lo, offY(p, useGoal ? p.goal : p.k)); return Math.max(0, floorY - lo) * 1.12; };
  const partBox = (p, useGoal, lift, out = new THREE.Box3()) => { const k = useGoal ? p.goal : p.k; out.copy(p.box0).translate(_v.copy(p.dir).multiplyScalar(p.dist * k)); out.min.y += lift; out.max.y += lift; return out; };
  const boxOf = (list, useGoal) => { const lift = liftFor(useGoal), b = new THREE.Box3(); list.forEach(p => b.union(partBox(p, useGoal, lift, _b))); return b; };
  const boxesOf = (list, useGoal) => { const lift = liftFor(useGoal); return list.map(p => partBox(p, useGoal, lift)); };
  const anyOut = () => P.some(p => p.goal > 0);
  let sel = [], isolated = false, multi = false, hover = null, listOpen = false, tour = null, flight = null;

  function animatePart(p, to, delay = 0, dur = 1.0) { if (reduced) { delay = 0; dur = .35; }
    p.anim = { from: p.k, to, t0: performance.now() + delay * 1000, dur: dur * 1000 }; p.goal = to; wake(); }
  function setExplode(on, { camera: cam = true } = {}) {
    const ord = [...new Set(P.map(p => p.ordre))].sort((a, b) => a - b), rank = new Map(ord.map((v, i) => [v, i])), n = ord.length - 1;
    for (const p of P) { const r = rank.get(p.ordre); const want = on ? 1 : 0; if (p.goal === want && !p.anim) continue;
      animatePart(p, want, (on ? r : n - r) * .065, 1.0); }
    if (cam) { if (sel.length) frameParts(isolated ? sel : sel.slice(-1), { arc: false, k: isolated ? 1.3 : 2.0, dur: 1.9 }); else home({ drift: on ? .3 : -.3, dur: 2.0 }); }
    syncUI();
  }

  // ---------- Caméra orbitale (souris, tactile, pincer) ----------
  const S = { tx: 0, ty: 0, tz: 0, th: .78, ph: 1.08, r: 20 }, T = { ...S };
  const ins = { l: 0, r: 0, t: 0, b: 0 }, insT = { ...ins };
  let W = innerWidth, H = innerHeight, rMin = 2, rMax = 80;
  function measure() {
    W = innerWidth; H = innerHeight; const nar = narrow();
    const vis = e => e.classList.contains('on');
    const tb = elBrand.offsetTop + elBrand.offsetHeight, toolsTop = elTools.offsetTop;
    insT.t = tb + 6; insT.l = 0; insT.r = 0; insT.b = H - toolsTop + 6;
    if (nar) { for (const e of [elCard, elList]) if (vis(e)) insT.b = Math.max(insT.b, H - e.offsetTop + 6); }
    else { if (vis(elList)) insT.l = elList.offsetLeft + elList.offsetWidth + 8; if (vis(elCard)) insT.r = W - elCard.offsetLeft + 8; }
    insT.t = Math.min(insT.t, H * .3); insT.b = Math.min(insT.b, H * .62);
  }
  function resize() { W = innerWidth; H = innerHeight; renderer.setSize(W, H, false); camera.aspect = W / H; camera.fov = W / H < .8 ? 40 : 30; measure(); Object.assign(ins, insT); applyView(); wake(); }
  function applyView() { camera.setViewOffset(W, H, (ins.r - ins.l) / 2, (ins.b - ins.t) / 2, W, H); camera.updateProjectionMatrix(); }
  const later = () => { measure(); setTimeout(measure, 60); setTimeout(() => { measure(); wake(); }, 600); };
  addEventListener('resize', () => { resize(); later(); });

  function basis(th, ph) { const back = new THREE.Vector3(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th));
    const right = new THREE.Vector3(Math.cos(th), 0, -Math.sin(th)); const up = new THREE.Vector3().crossVectors(back, right); return { back, right, up }; }
  // distance qui fait tenir la boîte dans la zone libre (hors panneaux), pour une orientation donnée
  function fitR(boxes, th, ph, tgt, insets = insT) { if (!Array.isArray(boxes)) boxes = [boxes];
    const { back, right, up } = basis(th, ph); const t = Math.tan(camera.fov * DEG / 2);
    const fw = Math.max(.25, (W - insets.l - insets.r) / W), fh = Math.max(.25, (H - insets.t - insets.b) / H);
    const tanV = t * fh, tanH = t * (W / H) * fw; let need = 0;
    for (const box of boxes) for (let i = 0; i < 8; i++) { _v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(tgt);
      const z = _v.dot(back); need = Math.max(need, Math.abs(_v.dot(right)) / tanH + z, Math.abs(_v.dot(up)) / tanV + z); }
    return need;
  }
  function startFlight(to, dur, arcBump = 0) {
    tour = null; syncUI();
    if (reduced) dur = Math.min(dur, .45);
    flight = { from: { ...S }, to: { ...to }, t0: performance.now(), dur: dur * 1000, bump: reduced ? 0 : arcBump }; wake();
  }
  function home({ drift = 0, dur = 1.7, intro = false } = {}) {
    measure(); const b = boxOf(P, true), c = b.getCenter(new THREE.Vector3());
    const th = (intro ? T.th : S.th) + drift, ph = anyOut() ? .97 : 1.08;
    const r = fitR(boxesOf(P, true), th, ph, c) * 1.03; rMax = Math.max(r * 2.2, 20);
    startFlight({ tx: c.x, ty: c.y, tz: c.z, th, ph, r }, dur, drift ? .06 : 0);
  }
  // Vol vers une ou plusieurs pièces : arc de 120 à 180° autour de la cible, accélère puis ralentit (ease in-out cubique)
  function frameParts(list, { arc = true, k = 2.0, dur } = {}) {
    measure(); const b = boxOf(list, true), c = b.getCenter(new THREE.Vector3());
    const d = new THREE.Vector3(); list.forEach(p => d.addScaledVector(p.dir, p.goal ? 1 : 0)); const hl = Math.hypot(d.x, d.z);
    const thOut = hl > .35 ? Math.atan2(d.x, d.z) : null;
    let th1 = S.th, sweep = 0;
    if (arc && !reduced) {
      let best = null; const offs = thOut === null ? null : [35, -35, 55, -55, 15, -15, 0, 75, -75].map(x => x * DEG);
      if (offs) for (const lim of [[120, 200], [100, 300]]) { for (const of of offs) for (const kk of [-1, 0, 1]) {
          const del = wrapPi(thOut + of - S.th) + kk * TAU, a = Math.abs(del) / DEG; if (a < lim[0] || a > lim[1]) continue;
          const sc = Math.abs(a - 150) + Math.abs(Math.abs(of) - 35 * DEG) * 20; if (!best || sc < best.sc) best = { sc, del }; } if (best) break; }
      sweep = best ? best.del : (wrapPi(S.th - T.th) >= 0 ? 1 : 1) * 140 * DEG;
      th1 = S.th + sweep;
    } else if (thOut !== null) th1 = S.th + clamp(wrapPi(thOut + 30 * DEG - S.th), -.7, .7);
    const ph1 = clamp(S.ph, .88, 1.25);
    const r = clamp(fitR(boxesOf(list, true), th1, ph1, c) * k, 3.2, rMax);
    const a = Math.abs(sweep) / DEG; const t = dur ?? (arc ? clamp(1.8 + (a - 120) / 165 * .6, 1.8, 2.4) : 1.5);
    startFlight({ tx: c.x, ty: c.y, tz: c.z, th: th1, ph: ph1, r }, t, arc ? .16 : .04);
  }

  // entrées
  const ptrs = new Map(); let down = null, moved = 0, pinch0 = 0, mode = 'rot', hoverXY = null, tDown = 0;
  const ndc = new THREE.Vector2(), ray = new THREE.Raycaster();
  const stopAuto = () => { if (flight) { Object.assign(T, S); flight = null; } if (tour) { tour = null; syncUI(); } };
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); stopAuto(); hint(false);
    if (ptrs.size === 1) { down = { x: e.clientX, y: e.clientY }; moved = 0; tDown = performance.now(); mode = (e.button === 2 || e.button === 1) ? 'pan' : 'rot'; }
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); moved += 99; } canvas.classList.add('drag'); wake(); });
  canvas.addEventListener('pointermove', e => { hoverXY = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null; const p = ptrs.get(e.pointerId);
    if (!p) { if (hoverXY) wake(); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], dd = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0) T.r = clamp(T.r * pinch0 / dd, rMin, rMax); pinch0 = dd; pan(dx / 2, dy / 2); wake(); return; }
    if (moved < 4) return;
    if (mode === 'pan') pan(dx, dy); else { T.th -= dx * .0062; T.ph = clamp(T.ph - dy * .0052, .22, 1.62); } wake(); });
  const up = e => { const was = ptrs.has(e.pointerId); ptrs.delete(e.pointerId);
    if (was && down && ptrs.size === 0 && moved < 7 && performance.now() - tDown < 650 && e.type === 'pointerup') tap(e.clientX, e.clientY, e.shiftKey || e.ctrlKey || e.metaKey);
    if (ptrs.size === 0) { down = null; canvas.classList.remove('drag'); } pinch0 = 0; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { hoverXY = null; setHover(null); });
  canvas.addEventListener('wheel', e => { e.preventDefault(); stopAuto(); hint(false); T.r = clamp(T.r * Math.exp(e.deltaY * .0011), rMin, rMax); wake(); }, { passive: false });
  function pan(dx, dy) { const { right, up } = basis(T.th, T.ph), k = T.r * .0013;
    T.tx += (-dx * right.x + dy * up.x) * k; T.ty += (-dx * right.y + dy * up.y) * k; T.tz += (-dx * right.z + dy * up.z) * k;
    const b = boxOf(P, false); b.expandByScalar(2); T.tx = clamp(T.tx, b.min.x, b.max.x); T.ty = clamp(T.ty, b.min.y, b.max.y); T.tz = clamp(T.tz, b.min.z, b.max.z); }
  function hit(x, y) { ndc.set(x / W * 2 - 1, -y / H * 2 + 1); ray.setFromCamera(ndc, camera);
    const hs = ray.intersectObjects(pickables, false); let ghostHit = null;
    for (const h of hs) { const p = h.object.userData.part; if (p.ghostT > .5) { ghostHit = ghostHit || p; continue; } return p; } return ghostHit; }
  function tap(x, y, add) { const p = hit(x, y); if (p) select(p, { add: add || multi }); else if (!multi && sel.length) clearSel(); }
  function setHover(p) { if (p === hover) return; hover = p; canvas.classList.toggle('hot', !!p); wake(); }
  addEventListener('keydown', e => { if (e.target.closest && e.target.closest('input,textarea')) return;
    if (e.key === 'Escape') { if (sel.length) clearSel(); else if (listOpen) toggleList(false); }
    else if (e.key === 'e' || e.key === 'E') setExplode(!anyOut());
    else if (e.key === 'ArrowRight' && sel.length) step(1); else if (e.key === 'ArrowLeft' && sel.length) step(-1); });

  // ---------- Sélection, fiche, isoler, remettre ----------
  function select(p, { add = false, fly = true } = {}) {
    hint(false); let flyArc = true;
    if (add && sel.length) { if (sel.includes(p)) { sel = sel.filter(q => q !== p); flyArc = false; if (!sel.length) return clearSel(); } else { sel.push(p); flyArc = false; } }
    else sel = [p];
    if (!anyOut()) setExplode(true, { camera: false });
    else if (!p.goal && sel.includes(p) && !add) { /* pièce remise en place : on la laisse où elle est */ }
    if (fly) { if (flyArc) frameParts([p]); else frameParts(isolated ? sel : sel.slice(-1), { arc: false, k: isolated ? 1.3 : 2.0 }); }
    if (narrow() && listOpen) toggleList(false, true);
    renderCard(true); syncUI();
  }
  function clearSel({ fly = true } = {}) { sel = []; isolated = false; renderCard(); syncUI(); if (fly) setTimeout(() => home({ dur: 1.6 }), 30); }
  function step(d) { const cur = sel[sel.length - 1]; const n = P[(cur.i + d + P.length) % P.length]; select(n); }
  function setIsolate(on) { isolated = !!on && sel.length > 0; renderCard(); syncUI(); if (sel.length) frameParts(isolated ? sel : sel.slice(-1), { arc: false, k: isolated ? 1.3 : 2.0 }); }
  function putBack(p) { animatePart(p, p.goal ? 0 : 1, 0, 1.0); renderCard(); syncUI(); setTimeout(() => frameParts(sel, { arc: false, k: 2.2, dur: 1.4 }), 20); }

  function renderCard(fresh = false) {
    const p = sel[sel.length - 1]; const on = !!p && !(narrow() && listOpen);
    elCard.classList.toggle('on', on); elCard.setAttribute('aria-hidden', on ? 'false' : 'true'); elCard.inert = !on;
    if (!on) { later(); return; }
    const specs = (p.caracteristiques || []).slice(0, 3).map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('');
    const chips = sel.length > 1 ? `<div class="xv-sel"><span>Sélection · ${sel.length}</span>${sel.map(q => `<span class="xv-chip${q === p ? ' cur' : ''}"><button data-act="focus" data-id="${q.id}">${esc(q.nom)}</button><b role="button" tabindex="0" data-act="drop" data-id="${q.id}" aria-label="Retirer ${esc(q.nom)}">×</b></span>`).join('')}</div>` : '';
    elCard.innerHTML = `<div class="xv-ch"><span class="xv-grp">${esc(p.groupe)}</span><span class="xv-idx">${String(p.i + 1).padStart(2, '0')} / ${P.length}</span>
      <div class="xv-nav"><button class="xv-x" data-act="prev" aria-label="Pièce précédente">${ICON.prev}</button><button class="xv-x" data-act="next" aria-label="Pièce suivante">${ICON.next}</button><button class="xv-x" data-act="close" aria-label="Fermer la fiche">${ICON.x}</button></div></div>
      <h2>${esc(p.nom)}</h2><p class="xv-role">${esc(p.role)}</p>${specs ? `<dl class="xv-specs">${specs}</dl>` : ''}${chips}
      <div class="xv-acts"><button class="xv-btn sm" data-act="back">${p.goal ? ICON.back + 'Remettre' : ICON.out + 'Ressortir'}</button>
      <button class="xv-btn sm${isolated ? ' on' : ''}" data-act="iso">${isolated ? ICON.all + 'Tout afficher' : ICON.iso + (sel.length > 1 ? `Isoler (${sel.length})` : 'Isoler')}</button></div>`;
    if (fresh && !reduced) { elCard.classList.remove('fresh'); void elCard.offsetWidth; elCard.classList.add('fresh'); }
    later();
  }
  function renderList() {
    const groups = [...new Set(P.map(p => p.groupe))];
    $('.xv-count').textContent = P.length;
    $('.xv-lb').innerHTML = groups.map(g => `<div class="xv-g"><h3>${esc(g)}</h3>${P.filter(p => p.groupe === g).map(p => `<button class="xv-it" data-act="item" data-id="${p.id}"><i></i><span>${esc(p.nom)}</span><em></em></button>`).join('')}</div>`).join('');
  }
  function toggleList(on = !listOpen, quiet = false) { listOpen = on; elList.classList.toggle('on', on); elList.inert = !on;
    if (narrow()) renderCard();
    syncUI(); later(); if (!quiet && !sel.length) setTimeout(() => home({ dur: 1.3 }), 40); }
  function syncUI() {
    const out = anyOut(); bExplode.classList.toggle('out', out); bExplode.querySelector('.xv-exl').textContent = out ? 'Rassembler' : 'Éclater';
    bTour.classList.toggle('on', !!tour); bTour.setAttribute('aria-pressed', !!tour);
    bMulti.classList.toggle('on', multi); bMulti.setAttribute('aria-pressed', multi);
    bList.classList.toggle('on', listOpen); bList.setAttribute('aria-pressed', listOpen);
    hud.querySelectorAll('.xv-it').forEach(b => { const p = byId(b.dataset.id); b.classList.toggle('on', sel.includes(p)); b.querySelector('em').textContent = out && !p.goal ? 'en place' : ''; });
    for (const p of P) { p.rimT = sel.includes(p) ? 1 : 0; p.ghostT = isolated && !sel.includes(p) ? 1 : 0; }
    wake();
  }
  function hint(on) { elHint.classList.toggle('gone', !on); }
  setTimeout(() => hint(false), 9000);

  hud.addEventListener('pointermove', e => { const b = e.target.closest('.xv-btn'); if (!b) return; const r = b.getBoundingClientRect(); b.style.setProperty('--mx', (e.clientX - r.left) + 'px'); b.style.setProperty('--my', (e.clientY - r.top) + 'px'); });
  hud.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act, cur = sel[sel.length - 1]; hint(false);
    if (a === 'explode') setExplode(!anyOut());
    else if (a === 'tour') toggleTour();
    else if (a === 'multi') { multi = !multi; syncUI(); }
    else if (a === 'list') toggleList();
    else if (a === 'home') { stopAuto(); if (sel.length) frameParts(isolated ? sel : sel.slice(-1), { arc: false, k: isolated ? 1.3 : 2.0 }); else home(); }
    else if (a === 'item') { const p = byId(b.dataset.id); select(p, { add: multi && sel.length > 0 }); }
    else if (a === 'close') clearSel();
    else if (a === 'prev') step(-1); else if (a === 'next') step(1);
    else if (a === 'back' && cur) putBack(cur);
    else if (a === 'iso') setIsolate(!isolated);
    else if (a === 'focus') { const p = byId(b.dataset.id); sel = sel.filter(q => q !== p).concat(p); renderCard(); syncUI(); frameParts([p]); }
    else if (a === 'drop') { const p = byId(b.dataset.id); sel = sel.filter(q => q !== p); if (!sel.length) clearSel(); else { if (sel.length < 2 && isolated) isolated = sel.length > 0; renderCard(); syncUI(); } } });
  function toggleTour() {
    if (tour) { tour = null; Object.assign(T, S); syncUI(); return; }
    if (flight) { Object.assign(T, S); flight = null; }
    tour = { t0: performance.now(), th0: S.th, dur: reduced ? 30000 : 16000 }; hint(false); syncUI();
  }

  // ---------- Étiquettes (jamais hors de la zone libre, sans chevauchement) ----------
  const LB = P.map(p => { const e = document.createElement('div'); e.className = 'xv-lbl'; e.innerHTML = `<i></i><span>${esc(p.nom)}</span>`; elLbls.append(e);
    return { p, e, s: e.querySelector('span'), w: 100, h: 24, on: false, x: 0, y: 0, occ: false }; });
  const measureLabels = () => LB.forEach(l => { l.w = l.s.offsetWidth || l.w; l.h = l.s.offsetHeight || l.h; });
  document.fonts && document.fonts.ready.then(measureLabels); measureLabels();
  const _c = new THREE.Vector3(), occRay = new THREE.Raycaster(); let occI = 0;
  const anchorOf = (p, lift, out) => out.copy(p.anchor0).addScaledVector(p.dir, p.dist * p.k).add(_v.set(0, lift, 0));
  function occlusionStep(lift) { // une vérification par image : l'étiquette d'une pièce cachée derrière une autre s'efface
    const l = LB[occI++ % LB.length]; anchorOf(l.p, lift, _c); const d = camera.position.distanceTo(_c);
    occRay.set(camera.position, _c.clone().sub(camera.position).normalize()); occRay.far = Math.max(0, d - .02);
    const hs = occRay.intersectObjects(pickables, false); const h = hs.find(x => x.object.userData.part.ghost < .5);
    l.occ = !!h && h.object.userData.part !== l.p; }
  function updateLabels(explodedAmt) {
    const all = !narrow() && explodedAmt > .85 && !sel.length && !tour && !flight;
    const lift = liftFor(false), placed = [];
    const L = ins.l + 10, R = W - ins.r - 10, Tp = ins.t + 8, B = H - ins.b - 8;
    if (all) occlusionStep(lift);
    const cand = LB.filter(l => sel.includes(l.p) || l.p === hover || (all && !hover && l.p.ghost < .5 && !l.occ));
    const pri = l => (sel.includes(l.p) ? 0 : l.p === hover ? 1 : 2);
    cand.sort((a, b) => pri(a) - pri(b) || a.p.box0.max.y - b.p.box0.max.y);
    const show = new Set();
    for (const l of cand) {
      anchorOf(l.p, lift, _c).project(camera);
      if (_c.z > 1) continue; const x = (_c.x + 1) / 2 * W, y = (1 - _c.y) / 2 * H;
      if (x < L || x > R || y < Tp || y > B) continue;
      let dx = 12, dy = -l.h / 2; if (x + dx + l.w > R) dx = -12 - l.w; if (x + dx < L) dx = L - x;
      dy = clamp(y + dy, Tp, B - l.h) - y;
      const rc = { x0: x + dx - 4, y0: y + dy - 3, x1: x + dx + l.w + 4, y1: y + dy + l.h + 3 };
      const strong = pri(l) < 2;
      if (!strong && placed.some(q => rc.x0 < q.x1 && rc.x1 > q.x0 && rc.y0 < q.y1 && rc.y1 > q.y0)) continue;
      placed.push(rc); show.add(l);
      l.e.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; l.s.style.transform = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)`;
      l.e.classList.toggle('st', strong); l.e.classList.toggle('hv', l.p === hover && !sel.includes(l.p)); l.e.classList.toggle('dim', !strong && !!hover && l.p !== hover);
    }
    for (const l of LB) { const on = show.has(l); if (on !== l.on) { l.on = on; l.e.classList.toggle('on', on); } }
  }

  // ---------- Boucle ----------
  const st = { renderer, scene, camera, root, frames: 0, target: T, state: S, parts: P };
  let last = performance.now(), awake = 0, hoverDirty = 0, _hx = -1, _hy = -1; const _hp = new THREE.Vector3();
  function wake(ms = 700) { awake = Math.max(awake, performance.now() + ms); }
  const _col = new THREE.Color(), _c2 = new THREE.Color(), coolC = new THREE.Color(.75, .8, .9), accentC = new THREE.Color(accent);
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    // pièces
    let busy = false, expl = 0;
    for (const p of P) {
      if (p.anim) { const t = (now - p.anim.t0) / p.anim.dur; if (t >= 0) { p.k = lerp(p.anim.from, p.anim.to, easeIO(clamp(t, 0, 1))); if (t >= 1) p.anim = null; } busy = true; }
      const hvT = p === hover && !sel.includes(p) && !reduced ? 1 : 0; p.hv += (hvT - p.hv) * (1 - Math.exp(-dt * 12)); if (Math.abs(p.hv - hvT) > .002) busy = true;
      if (p.anime && p.k !== p._ka) { p._ka = p.k; p.anime(p.k); }
      p.obj.position.copy(p.base).addScaledVector(p.dir, p.dist * p.k + .14 * p.hv * (p.dist > 0 ? 1 : 0)); if (!p.dist) p.obj.position.y += .1 * p.hv; expl += p.k / P.length;
      const kr = 1 - Math.exp(-dt * 10); p.rim += (p.rimT - p.rim) * kr; p.ghost += (p.ghostT - p.ghost) * (1 - Math.exp(-dt * 7));
      if (Math.abs(p.rim - p.rimT) > .002 || Math.abs(p.ghost - p.ghostT) > .002) busy = true;
      const hv = p === hover && !sel.includes(p) && reduced ? .22 : 0;
      _col.copy(accentC).multiplyScalar(.7 * p.rim + .55 * p.hv).add(_c2.copy(coolC).multiplyScalar(hv + .12 * p.hv + .3 * p.ghost));
      p.rimU.value.copy(_col); p.hvU.value = Math.max(.6 * p.hv, p.rim);
      const trans = p.ghost > .01;
      if (trans !== p.trans) { p.trans = trans; for (const m of p.mats) { m.transparent = trans; m.depthWrite = !trans; m.opacity = m.userData.op0; m.needsUpdate = true; } for (const m of p.meshes) m.castShadow = !trans; }
      if (trans) for (const m of p.mats) m.opacity = lerp(m.userData.op0, .1, p.ghost);
    }
    const lift = liftFor(false); root.position.y = lift;
    aoMat.opacity = clamp(1 - lift / 1.2, .12, 1);
    // caméra
    if (flight) { const t = clamp((now - flight.t0) / flight.dur, 0, 1), e = easeIO(t), a = flight.from, b = flight.to, s = Math.sin(Math.PI * e);
      S.tx = lerp(a.tx, b.tx, e); S.ty = lerp(a.ty, b.ty, e); S.tz = lerp(a.tz, b.tz, e); S.th = lerp(a.th, b.th, e);
      S.ph = lerp(a.ph, b.ph, e) - flight.bump * .55 * s; S.r = Math.exp(lerp(Math.log(a.r), Math.log(b.r), e)) * (1 + flight.bump * s);
      if (t >= 1) { flight = null; Object.assign(T, S); } busy = true; }
    else if (tour) { const t = clamp((now - tour.t0) / tour.dur, 0, 1); T.th = S.th = tour.th0 + TAU * easeSine(t); if (t >= 1) { tour = null; syncUI(); } busy = true;
      const kk = 1 - Math.exp(-dt * 6); for (const q of ['tx', 'ty', 'tz', 'ph', 'r']) S[q] += (T[q] - S[q]) * kk; }
    else { const kk = 1 - Math.exp(-dt * 9); let mv = 0; for (const q of ['tx', 'ty', 'tz', 'th', 'ph', 'r']) { const d = T[q] - S[q]; S[q] += d * kk; mv += Math.abs(d); } if (mv > 1e-4) busy = true; }
    let insMv = 0; for (const q of ['l', 'r', 't', 'b']) { const d = insT[q] - ins[q]; ins[q] += d * (1 - Math.exp(-dt * 7)); insMv += Math.abs(d); } if (insMv > .3) { busy = true; }
    applyView();
    const { back } = basis(S.th, S.ph);
    camera.position.set(S.tx, S.ty, S.tz).addScaledVector(back, S.r); camera.lookAt(S.tx, S.ty, S.tz);
    camera.near = Math.max(.05, S.r / 60); camera.far = S.r * 8 + sizeAll * 4; camera.updateProjectionMatrix();
    // lumière clé et ombre suivent l'emprise de l'éclaté
    const bc = boxOf(P, false), cc = bc.getCenter(_v), rad = bc.getSize(new THREE.Vector3()).length() / 2 + 1;
    key.target.position.copy(cc); { const h = 1 - .75 * expl; key.position.set(cc.x - rad * .55 * h, cc.y + rad * 1.8, cc.z + rad * .75 * h); shadowPlane.material.opacity = .55 - .25 * expl; }
    const sc = key.shadow.camera; sc.left = sc.bottom = -rad; sc.right = sc.top = rad; sc.near = .5; sc.far = rad * 5; sc.updateProjectionMatrix();
    rim.target.position.copy(cc); rim.position.set(cc.x + rad, cc.y + rad * .5, cc.z - rad * 1.4);
    // halo du studio : suit le moteur à l'écran (variables CSS écrites seulement quand elles bougent)
    { const q = _hp.copy(cc).project(camera), hx = Math.round((q.x + 1) * 50), hy = Math.round((1 - q.y) * 50);
      if (hx !== _hx || hy !== _hy) { _hx = hx; _hy = hy; halo.style.transform = `translate3d(${hx}vw,${hy}vh,0)`; } }
    if (busy) wake(120);
    // survol (souris)
    if (hoverXY && !ptrs.size && now - hoverDirty > 40) { hoverDirty = now; setHover(hit(hoverXY.x, hoverXY.y)); }
    if (now > awake && st.frames > 2) return;
    renderer.render(scene, camera); st.frames++;
    updateLabels(expl);
  }

  // ---------- Démarrage ----------
  renderList(); elList.inert = true; elCard.inert = true; resize(); syncUI();
  if (!narrow() && innerWidth >= 1280) toggleList(true, true);
  measure(); Object.assign(ins, insT); applyView();
  { const b = boxOf(P, true), c = b.getCenter(new THREE.Vector3()); const r = fitR(boxesOf(P, true), S.th, S.ph, c) * 1.03;
    Object.assign(S, { tx: c.x, ty: c.y, tz: c.z, th: S.th - .9, ph: .92, r: r * 1.45 }); Object.assign(T, S); rMin = Math.max(1.5, sizeAll * .12); rMax = r * 2.4;
    setTimeout(() => { measure(); const b2 = boxOf(P, true), c2 = b2.getCenter(new THREE.Vector3()); const th = .78, ph = 1.08;
      startFlight({ tx: c2.x, ty: c2.y, tz: c2.z, th, ph, r: fitR(boxesOf(P, true), th, ph, c2) * 1.03 }, 2.4, 0); }, 120); }
  requestAnimationFrame(frame);
  document.querySelector('.loading')?.remove();

  const api = {
    explode: (on = true) => setExplode(!!on),
    pick: id => { if (id == null) return clearSel(); const p = byId(id); if (p) select(p); },
    add: id => { const p = byId(id); if (p) select(p, { add: true }); },
    select: ids => { sel = []; ids.forEach((id, i) => { const p = byId(id); if (p) select(p, { add: i > 0 }); }); },
    isoler: (on = true) => setIsolate(on), remettre: id => { const p = byId(id); if (p) putBack(p); },
    tour: () => toggleTour(), home: () => home(), liste: on => toggleList(on), multi: on => { multi = !!on; syncUI(); },
    parts: P.map(p => p.id), st,
    busy: () => !!flight || P.some(p => p.anim),
  };
  window.__demo = api;
  return api;
}
