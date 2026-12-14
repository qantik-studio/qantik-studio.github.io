// Kit commun des démos « dashboard 3D » : scène, caméra orbitale, sélection, étiquettes, objets low-poly, UI.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export { THREE, mergeGeometries };

export const mob = matchMedia('(max-width:760px),(max-height:520px)').matches;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const ease = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
export const nf = n => Math.round(n).toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0'); // l'espace fine n'existe pas dans toutes les polices : espace insécable
export const eur = n => nf(n) + '\u00a0€'; // espace insécable : le symbole ne passe jamais seul à la ligne
export const keur = n => n >= 1e6 ? (n / 1e6).toFixed(2).replace('.', ',') + '\u00a0M€' : n >= 1e4 ? (n / 1e3).toFixed(1).replace('.', ',') + '\u00a0k€' : eur(n);
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const $ = (s, r = document) => r.querySelector(s);
export function rng(seed = 7) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- Matériaux et géométries ----------
const MC = new Map();
export function mat(color, o = {}) {
  const k = color + JSON.stringify(o); if (MC.has(k)) return MC.get(k);
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? .78, metalness: o.metal ?? 0, transparent: !!o.opacity && o.opacity < 1, opacity: o.opacity ?? 1, emissive: o.emissive ?? 0x000000, emissiveIntensity: o.ei ?? 1, flatShading: !!o.flat, side: o.side ?? THREE.FrontSide });
  MC.set(k, m); return m;
}
const GC = new Map();
export function rbox(w, h, d, r = .08) {
  const k = [w, h, d, r].join(); if (GC.has(k)) return GC.get(k);
  r = Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001); const b = r * .6, iw = w - 2 * b, ih = h - 2 * b, rr = Math.max(.001, Math.min(r - b + .02, iw / 2 - .001, ih / 2 - .001));
  const s = new THREE.Shape(), x = -iw / 2, y = -ih / 2;
  s.moveTo(x + rr, y); s.lineTo(x + iw - rr, y); s.quadraticCurveTo(x + iw, y, x + iw, y + rr); s.lineTo(x + iw, y + ih - rr); s.quadraticCurveTo(x + iw, y + ih, x + iw - rr, y + ih);
  s.lineTo(x + rr, y + ih); s.quadraticCurveTo(x, y + ih, x, y + ih - rr); s.lineTo(x, y + rr); s.quadraticCurveTo(x, y, x + rr, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.001, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 3 });
  g.translate(0, 0, -(d - 2 * b) / 2); g.computeVertexNormals(); GC.set(k, g); return g;
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export function at(g, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) { g = g.clone(); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; }
export function mesh(geo, m, shadow = true) { const o = new THREE.Mesh(geo, m); o.castShadow = shadow; o.receiveShadow = true; return o; }
export const merged = (list, m, shadow = true) => mesh(mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g)), m, shadow);
export function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; }

// Voiture stylisée, longueur selon x (4,3 m)
export function car(color, o = {}) {
  const g = new THREE.Group(), L = o.L ?? 4.3, W = o.W ?? 1.85, H = o.H ?? .78;
  g.add(mesh(at(rbox(L, H, W, .28), 0, .32 + H / 2, 0), mat(color, { rough: .35, metal: .25 })));
  g.add(mesh(at(rbox(L * .5, .46, W * .84, .14), -L * .06, .32 + H + .2, 0), mat('#3b4a5c', { rough: .12, metal: .5 })));
  g.add(mesh(at(rbox(L * .44, .1, W * .8, .05), -L * .07, .32 + H + .46, 0), mat(color, { rough: .35, metal: .25 })));
  const wh = new THREE.CylinderGeometry(.36, .36, .26, 14).rotateX(Math.PI / 2), ws = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) ws.push(at(wh, sx * L * .32, .36, sz * (W / 2 - .1)));
  g.add(merged(ws, mat('#1b1d22', { rough: .9 })));
  g.add(mesh(at(box(.06, .16, W * .7), L / 2 + .01, .78, 0), mat('#fff6d8', { emissive: 0xfff2c0, ei: .6 }), false));
  g.add(mesh(at(box(.06, .14, W * .7), -L / 2 - .01, .8, 0), mat('#d33', { emissive: 0xaa1111, ei: .5 }), false));
  return g;
}
export function person(color = '#3a7bf6', skin = '#f1c7a5') {
  const g = new THREE.Group();
  g.add(mesh(at(new THREE.CapsuleGeometry(.22, .72, 4, 10), 0, .6, 0), mat(color)));
  g.add(mesh(at(new THREE.SphereGeometry(.17, 14, 10), 0, 1.33, 0), mat(skin)));
  return g;
}
// Arbres instanciés : kind = 'pine' | 'round' | 'olive' | 'palm'
export function forest(pts, kind = 'round', o = {}) {
  const r = rng(o.seed ?? 3), n = pts.length, grp = new THREE.Group();
  const trunk = new THREE.CylinderGeometry(.12, .18, 1, 6).translate(0, .5, 0);
  let crown, cCol = o.color ?? '#5f9e57', tCol = o.trunk ?? '#8a6a4f';
  if (kind === 'pine') crown = mergeGeometries([new THREE.ConeGeometry(1.4, 2.2, 7).translate(0, 2.2, 0), new THREE.ConeGeometry(1.05, 1.8, 7).translate(0, 3.2, 0), new THREE.ConeGeometry(.7, 1.4, 7).translate(0, 4.1, 0)]);
  else if (kind === 'olive') crown = new THREE.IcosahedronGeometry(1.25, 1).scale(1.25, .8, 1.25).translate(0, 2.1, 0);
  else if (kind === 'palm') crown = mergeGeometries([0, 1, 2, 3, 4, 5].map(i => new THREE.BoxGeometry(2.2, .06, .45).translate(1.05, 0, 0).rotateZ(-.35).rotateY(i * 1.05).translate(0, 4.2, 0)));
  else crown = new THREE.IcosahedronGeometry(1.3, 1).translate(0, 2.4, 0);
  const th = kind === 'palm' ? 4.3 : kind === 'pine' ? 1.4 : 1.6;
  const it = new THREE.InstancedMesh(trunk, mat(tCol), n), ic = new THREE.InstancedMesh(crown, mat(cCol, { flat: true, rough: .9 }), n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(cCol);
  pts.forEach((p, i) => { const s = (o.scale ?? 1) * (.75 + r() * .5); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28);
    m4.compose(new THREE.Vector3(p[0], p[2] ?? 0, p[1]), q, new THREE.Vector3(s, th * s, s)); it.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(p[0], p[2] ?? 0, p[1]), q, new THREE.Vector3(s, s, s)); ic.setMatrixAt(i, m4);
    ic.setColorAt(i, c.clone().offsetHSL((r() - .5) * .03, 0, (r() - .5) * .08)); });
  for (const m of [it, ic]) { m.castShadow = true; m.receiveShadow = true; grp.add(m); }
  return grp;
}

// ---------- Scène, caméra, interaction ----------
export function createStage({ canvas, size = 60, fog = '#f3efe8', fogNear = 120, fogFar = 320, cam = { tx: 0, ty: 0, tz: 0, th: .6, ph: .9, r: 70 }, rMin = 8, rMax = 200, shadowRes, maxDpr, idle = false }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, maxDpr ?? (mob ? 2 : 1.75))); renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog(fog, fogNear, fogFar);
  const camera = new THREE.PerspectiveCamera(mob ? 46 : 36, 1, .5, 900);
  const hemi = new THREE.HemisphereLight(0xeaf3ff, 0xb9a58c, 1.15); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.4); sun.castShadow = true; const sr = shadowRes ?? (mob ? 1024 : 2048);
  sun.shadow.mapSize.set(sr, sr); const sc = sun.shadow.camera; sc.left = sc.bottom = -size; sc.right = sc.top = size; sc.near = 1; sc.far = size * 5; sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  scene.add(sun, sun.target);
  const S = { ...cam }, T = { ...cam }; let fly = null;
  function setSun(az, el, int = 2.4, col = 0xfff1dc) { const d = size * 2.2; sun.position.set(Math.cos(el) * Math.cos(az) * d, Math.sin(el) * d, Math.cos(el) * Math.sin(az) * d); sun.intensity = int; sun.color.set(col); }
  setSun(-.9, .95);
  const ins = { t: 0, r: 0, b: 0, l: 0 }, insT = { ...ins };
  function measure() { const R = s => { const e = document.querySelector(s); return e && e.offsetParent !== null ? e.getBoundingClientRect() : null; }; const w = innerWidth, h = innerHeight;
    const top = R('.top'), dock = R('.dock'); insT.t = top ? top.bottom : 0; insT.l = insT.r = 0; insT.b = dock ? Math.max(0, h - dock.top) : 0; }
  function applyView() { const w = innerWidth, h = innerHeight; camera.setViewOffset(w, h, (ins.r - ins.l) / 2, (ins.b - ins.t) / 2 * .9, w, h); }
  function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; measure(); Object.assign(ins, insT); applyView(); camera.updateProjectionMatrix(); }
  // rendu à la demande (option idle) : quand plus rien ne bouge depuis 1,5 s, on cesse de dessiner (batterie, chauffe)
  let act = performance.now(); const wake = () => { act = performance.now(); };
  addEventListener('resize', () => { wake(); resize(); }); resize();
  function flyTo(p, dur = 1.3) { const from = { ...S }, to = { ...S, ...p }; let d = to.th - from.th; d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; to.th = from.th + d; fly = { from, to, t: 0, dur }; }
  // entrées
  const ptrs = new Map(); let down = null, moved = 0, pinch0 = 0, hoverXY = null, mode = 'rot';
  const ndc = new THREE.Vector2(), ray = new THREE.Raycaster(), picks = []; let hovered = null, selected = null;
  const api = { scene, camera, renderer, sun, hemi, setSun, flyTo: (p, d) => { wake(); flyTo(p, d); }, state: S, target: T, picks, onPick: null, onHover: null, onFrame: [], busy: [], labels: [], wake, get idle() { return idleNow; } }; let idleNow = false;
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => { wake(); canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); fly = null;
    if (ptrs.size === 1) { down = { x: e.clientX, y: e.clientY }; moved = 0; mode = (e.button === 2 || e.shiftKey) ? 'pan' : 'rot'; }
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); } });
  canvas.addEventListener('pointermove', e => { wake(); const p = ptrs.get(e.pointerId); hoverXY = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null;
    if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0) T.r = clamp(T.r * pinch0 / d, rMin, rMax); pinch0 = d; pan(dx / 2, dy / 2); return; }
    if (mode === 'pan') pan(dx, dy); else { T.th += dx * .0065; T.ph = clamp(T.ph - dy * .005, .18, 1.42); } });
  const up = e => { ptrs.delete(e.pointerId); if (down && ptrs.size === 0 && moved < 7) pick(e.clientX, e.clientY, true); if (ptrs.size === 0) down = null; pinch0 = 0; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { wake(); hoverXY = null; setHover(null); });
  canvas.addEventListener('wheel', e => { e.preventDefault(); wake(); fly = null; T.r = clamp(T.r * Math.exp(e.deltaY * .0011), rMin, rMax); }, { passive: false });
  function pan(dx, dy) { const k = T.r * .0016, s = Math.sin(T.th), c = Math.cos(T.th); T.tx += (-dx * s - dy * c) * k; T.tz += (dx * c - dy * s) * k; }
  function hit(x, y) { ndc.set(x / innerWidth * 2 - 1, -y / innerHeight * 2 + 1); ray.setFromCamera(ndc, camera); const h = ray.intersectObjects(picks, false).find(i => i.object.visible !== false || i.object.userData.hitOnly); return h ? h.object.userData.ent : null; }
  function setHover(ent) { if (ent === hovered) return; if (hovered && hovered !== selected) glow(hovered, 0); hovered = ent; if (ent && ent !== selected) glow(ent, .55); canvas.style.cursor = ent ? 'pointer' : 'grab'; api.onHover && api.onHover(ent, hoverXY); }
  // surbrillance discrète : l'anneau signale la sélection, la teinte ne doit pas délaver les matériaux
  function glow(ent, k) { for (const m of ent.mats || []) { m.emissive.setRGB(k * .1, k * .09, k * .07); } }
  function pick(x, y, click) { const ent = hit(x, y); if (click) api.select(ent, true); }
  api.select = (ent, fromClick) => { wake(); if (selected) glow(selected, 0); selected = ent; if (ent) glow(ent, .35); if (fromClick && api.onPick) api.onPick(ent, true); };
  api.selected = () => selected;
  // Rend une entité cliquable : chaque maille reçoit son propre matériau (pour la surbrillance)
  api.addPick = (ent, obj, own = true) => { ent.mats = ent.mats || []; obj.traverse(o => { if (!o.isMesh) return; if (own && !o.userData.shared) { o.material = o.material.clone(); ent.mats.push(o.material); } o.userData.ent = ent; picks.push(o); }); return ent; };
  // étiquettes HTML ancrées
  // Les étiquettes identiques d'une mise à jour à l'autre sont réutilisées : pas de clignotement, l'animation d'apparition ne joue qu'une fois
  let pool = [];
  const same = (a, b) => a && b && a.isVector3 && b.isVector3 && a.distanceToSquared(b) < .01;
  api.label = (html, pos, cls = '') => { wake(); let i = pool.findIndex(L => L.html === html && L.cls === cls), L;
    if (i < 0) i = pool.findIndex(L => L.cls === cls && same(L.pos, pos)); // même place, texte qui change : on réécrit sans rejouer l'apparition
    if (i >= 0) { L = pool.splice(i, 1)[0]; L.pos = pos; L.on = true; if (L.html !== html) { L.html = html; L.el.firstChild.innerHTML = html; L.w = 0; } }
    else { const el = document.createElement('div'); el.className = 'lbl ' + cls; el.innerHTML = '<span>' + html + '</span>'; document.body.appendChild(el); L = { el, pos, on: true, html, cls }; }
    api.labels.push(L); return L; };
  api.clearLabels = () => { wake(); pool.push(...api.labels); api.labels.length = 0; };
  const v = new THREE.Vector3();
  // le style n'est écrit que s'il change (pas d'invalidation de mise en page à chaque image)
  const vis = (L, on) => { if (L.vis !== on) { L.vis = on; L.el.style.display = on ? '' : 'none'; } };
  const poses = [];
  function placeLabels() { if (pool.length) { for (const L of pool) L.el.remove(); pool = []; } poses.length = 0; for (const L of api.labels) { if (!L.on) { vis(L, false); continue; } const p = typeof L.pos === 'function' ? L.pos() : L.pos; if (!p) { vis(L, false); continue; }
    v.copy(p).project(camera); if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) { vis(L, false); continue; }
    // une étiquette qui déborderait de l'écran ou passerait sous la barre haute ou le tiroir est masquée plutôt que coupée
    const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; if (!L.w) { vis(L, true); L.w = L.el.firstChild.offsetWidth || 1; }
    if (x - L.w / 2 < 6 || x + L.w / 2 > innerWidth - 6 || y - 34 < insT.t || y > innerHeight - insT.b) { vis(L, false); continue; }
    const g = x - L.w / 2 - 4, d = x + L.w / 2 + 4, h = y - 34, b = y + 2;
    if (poses.some(q => g < q[1] && d > q[0] && h < q[3] && b > q[2])) { vis(L, false); continue; } poses.push([g, d, h, b]);
    vis(L, true); const tr = `translate(${x | 0}px,${y | 0}px) translate(-50%,-100%)`; if (L.tr !== tr) { L.tr = tr; L.el.style.transform = tr; } } }
  // anneau de sélection
  // anneau de sélection franc, à la couleur d'accent de la démo (les matériaux de l'objet gardent leurs couleurs)
  const acc = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#ffffff';
  // deux bagues : la seconde sert aux comparaisons (deux objets côte à côte)
  const rings = [0, 1].map(() => { const g = new THREE.Mesh(new THREE.RingGeometry(.84, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(acc), transparent: true, opacity: .9, depthWrite: false })); g.visible = false; g.renderOrder = 3; scene.add(g); return g; });
  const ring = rings[0]; api.ring = (p, r = 3, n = 0) => { wake(); const g = rings[n]; if (!p) { g.visible = false; return; } g.visible = true; g.position.set(p.x, (p.y || 0) + .06, p.z); g.userData.r = r; };
  let last = performance.now(), time = 0; const clock = { t: 0 };
  function frame(now) { const dt = Math.min(.05, (now - last) / 1000); last = now; time += dt; clock.t = time;
    if (fly) { fly.t += dt / fly.dur; const k = ease(clamp(fly.t, 0, 1)); for (const key of ['tx', 'ty', 'tz', 'th', 'ph', 'r']) T[key] = lerp(fly.from[key], fly.to[key], k); if (fly.t >= 1) fly = null; }
    const a = fly ? 1 : 1 - Math.pow(.0009, dt); for (const key of ['tx', 'ty', 'tz', 'th', 'ph', 'r']) S[key] = lerp(S[key], T[key], a);
    camera.position.set(S.tx + S.r * Math.sin(S.ph) * Math.cos(S.th), S.ty + S.r * Math.cos(S.ph), S.tz + S.r * Math.sin(S.ph) * Math.sin(S.th)); camera.lookAt(S.tx, S.ty, S.tz);
    for (const f of api.onFrame) f(dt, time);
    if (idle) { let mv = fly || ptrs.size; for (const key of ['tx', 'ty', 'tz', 'th', 'ph']) if (Math.abs(S[key] - T[key]) > 1e-4) mv = 1; if (Math.abs(S.r - T.r) > S.r * 1e-4) mv = 1;
      for (const b of api.busy) if (b()) mv = 1; for (const k in ins) if (Math.abs(insT[k] - ins[k]) > .5) mv = 1; if (mv) act = now;
      idleNow = now - act > 1500 && api.frames > 3; if (idleNow) { if (now - (api.lastMeasure || 0) > 500) { api.lastMeasure = now; measure(); for (const k in ins) if (Math.abs(insT[k] - ins[k]) > .5) act = now; } requestAnimationFrame(frame); return; } }
    if (hoverXY && !ptrs.size) setHover(hit(hoverXY.x, hoverXY.y));
    for (const g of rings) if (g.visible) { const s = g.userData.r * (1 + .06 * Math.sin(time * 4)); g.scale.set(s, 1, s); g.material.opacity = .8 + .15 * Math.sin(time * 4); }
    if ((api.frames || 0) % 20 === 0) measure(); let ch = 0; for (const k in ins) { const d = insT[k] - ins[k]; if (Math.abs(d) > .5) { ins[k] += d * Math.min(1, dt * 6); ch = 1; } } if (ch) applyView();
    renderer.render(scene, camera); placeLabels(); api.frames = (api.frames || 0) + 1; requestAnimationFrame(frame); }
  requestAnimationFrame(frame); canvas.style.cursor = 'grab'; dock(); motion();
  return api;
}

// ---------- UI ----------
export function toast(msg, icon = '✓', col) { let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.innerHTML = `<i style="${col ? 'background:' + col : ''}">${icon}</i><span>${esc(msg)}</span>`; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3200); }
export function tip(html, x, y) { let t = $('.tip'); if (!t) { t = document.createElement('div'); t.className = 'tip'; document.body.appendChild(t); } if (!html) { t.hidden = true; return; } t.hidden = false; t.innerHTML = html; t.style.left = x + 'px'; t.style.top = y + 'px'; }
// Sélecteur de mode avec indicateur qui glisse d'un bouton à l'autre (ressort)
export function segmented(el, opts, value, onChange) { el.innerHTML = '<i class="ind"></i>' + opts.map(([k, l]) => `<button data-k="${k}" class="${k === value ? 'on' : ''}">${l}</button>`).join('');
  const ind = el.querySelector('.ind'), place = () => { const b = el.querySelector('button.on'); if (!b) return; ind.style.width = b.offsetWidth + 'px'; ind.style.transform = `translateX(${b.offsetLeft}px)`; };
  const setK = k => { el.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.k === k)); place(); };
  el.onclick = e => { const b = e.target.closest('button'); if (!b) return; setK(b.dataset.k); onChange(b.dataset.k); };
  addEventListener('resize', place); document.fonts?.ready.then(place); requestAnimationFrame(place); setTimeout(place, 400);
  return setK; }
const PLAY = '<svg viewBox="0 0 16 16"><path d="M4 2.5v11l9.5-5.5z" fill="currentColor"/></svg>', PAUSE = '<svg viewBox="0 0 16 16"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z" fill="currentColor"/></svg>';
// Frise temporelle : min..max, avec bande de couleurs (strip) et lecture automatique
export function timeline(el, o) {
  el.innerHTML = `<button class="play" aria-label="Lecture">${PLAY}</button><div class="body"><div class="head"><b></b><span></span></div><div class="track"><div class="strip"></div><input type="range" aria-label="${esc(o.aria || 'Temps')}"><div class="knob"></div></div><div class="ticks"></div></div>`;
  const inp = el.querySelector('input'), knob = el.querySelector('.knob'), btn = el.querySelector('.play'); let playing = false;
  const T = { value: o.value, set, setStrip, setTicks, play: p => { playing = p; btn.innerHTML = p ? PAUSE : PLAY; el.classList.toggle('playing', p); btn.setAttribute('aria-label', p ? 'Pause' : 'Lecture'); }, get playing() { return playing; } };
  function set(v, quiet) { T.value = clamp(v, o.min, o.max); inp.value = T.value; knob.style.left = ((T.value - o.min) / (o.max - o.min) * 100) + '%'; el.style.setProperty('--p', ((T.value - o.min) / (o.max - o.min) * 100) + '%'); const [a, b] = o.format(T.value); el.querySelector('.head b').textContent = a; el.querySelector('.head span').textContent = b || ''; if (!quiet) o.onChange(T.value); }
  function setStrip(cols) { el.querySelector('.strip').innerHTML = cols.map(c => `<i style="background:${c}"></i>`).join(''); }
  // repères : libellés seuls (répartis régulièrement) ou paires [libellé, valeur] placées à leur vraie position sur la frise
  function setTicks(t) { const k = el.querySelector('.ticks'), abs = Array.isArray(t[0]); k.classList.toggle('abs', abs);
    k.innerHTML = t.map(x => { if (!abs) return `<span>${esc(x)}</span>`; const p = (x[1] - o.min) / (o.max - o.min) * 100; return `<span style="left:${p}%;transform:translateX(${p < 4 ? 0 : p > 96 ? -100 : -50}%)">${esc(x[0])}</span>`; }).join(''); }
  function reconf(n) { Object.assign(o, n); inp.min = o.min; inp.max = o.max; inp.step = o.step ?? 'any'; set(o.value ?? T.value, true); }
  T.reconf = reconf; reconf({}); inp.oninput = () => { T.play(false); set(+inp.value); }; btn.onclick = () => T.play(!playing);
  T.tick = dt => { if (!playing) return; let v = T.value + dt * o.speed; if (v >= o.max) { v = o.loop ? o.min : o.max; if (!o.loop) T.play(false); } set(v); };
  // bouton « aimanté » : il suit légèrement le pointeur quand on s'en approche
  el.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const r = btn.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy);
    btn.style.transform = d < 70 ? `translate(${dx * .22}px,${dy * .22}px)` : ''; });
  el.addEventListener('pointerleave', () => btn.style.transform = '');
  if (o.ticks) setTicks(o.ticks); if (o.strip) setStrip(o.strip); return T;
}
// Chiffres clés : seules les valeurs qui changent sont réécrites, avec un rebond si le changement est ponctuel (pas pendant une lecture)
export function kpis(el, list) { const key = list.map(k => k[0]).join('|');
  if (el._key !== key) { el._key = key; el.innerHTML = list.map(() => '<div class="kpi glass"><small></small><b></b><i></i></div>').join(''); }
  [...el.children].forEach((d, n) => { const k = list[n], [s, b, i] = d.children;
    if (s.textContent !== k[0]) s.textContent = k[0];
    if (b._v !== String(k[1])) { const now = performance.now(), first = b._v === undefined, old = b._v; b._v = String(k[1]);
      if (!first && now - (b._t || 0) > 700) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); count(b, old, b._v); } else { cancelAnimationFrame(b._raf); b.innerHTML = k[1]; } b._t = now; }
    const it = k[2] ? String(k[2]) : ''; if (i.textContent !== it) { i.textContent = it; d.title = it; } i.className = k[3] || ''; i.hidden = !it; }); }
// Compteur animé : le nombre en tête de la valeur défile de l'ancienne à la nouvelle valeur (0,7 s, décélération)
const NUM = /^([\d\s\u202f\u00a0]*\d(?:,\d+)?)([\s\S]*)$/;
const num = t => parseFloat(t.replace(/[^\d,]/g, '').replace(',', '.'));
function count(b, from, to) { cancelAnimationFrame(b._raf); const A = NUM.exec(from || ''), B = NUM.exec(to);
  if (!A || !B || matchMedia('(prefers-reduced-motion:reduce)').matches) { b.innerHTML = to; return; }
  const a = num(A[1]), z = num(B[1]), dec = (B[1].split(',')[1] || '').length, t0 = performance.now();
  const step = now => { const k = Math.min(1, (now - t0) / 700), e = 1 - Math.pow(1 - k, 3), v = a + (z - a) * e;
    b.innerHTML = (k < 1 ? v.toLocaleString('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : B[1]) + B[2]; if (k < 1) b._raf = requestAnimationFrame(step); };
  b._raf = requestAnimationFrame(step); }
export function badge(text, col) { return `<span class="badge" style="color:${col};background:color-mix(in srgb,${col} 14%,transparent)"><span style="color:var(--ink)">${esc(text)}</span></span>`; }
export function legend(el, items) { el.innerHTML = items.map(([c, l]) => `<span><i style="background:${c}"></i>${esc(l)}</span>`).join(''); }
export const ICON = {
  car: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14M3 13l2-5a2 2 0 0 1 2-1h10a2 2 0 0 1 2 1l2 5v4H3z"/><circle cx="7.5" cy="17" r="1.6"/><circle cx="16.5" cy="17" r="1.6"/></svg>',
  villa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h18M5 20V9h9v11M14 13h5v7M3 9h13"/><path d="M8 13h3v3H8z"/></svg>',
  tent: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20 12 4l9 16zM12 4v16M9 20l3-6 3 6"/></svg>',
  houses: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20h20M4 20v-8l5-4 5 4v8M14 20v-6l4-3 4 3v6M8 20v-4h2v4"/></svg>'
};
// Remplace le contenu seulement s'il a changé, et jamais pendant un clic (sinon le bouton disparaît sous le doigt)
export function setHTML(el, html) {
  // une écriture refusée pendant le clic n'est pas perdue : au relâchement, la démo redessine son panneau (el._redo)
  if (!el._lk) { el._lk = 1; el.addEventListener('pointerdown', () => el._lock = true); addEventListener('pointerup', () => setTimeout(() => { el._lock = false; if (el._pend) { el._pend = false; el._redo && el._redo(); } }, 60)); }
  if (el._h === html) return false; if (el._lock) { el._pend = true; return false; }
  // l'entrée en cascade ne joue que pour un nouveau panneau (titre différent), pas pour une valeur qui défile
  const ttl = (html.match(/<h2[^>]*>(.*?)<\/h2>/) || [])[1] || '', now = performance.now(), fresh = ttl !== el._ttl && now - (el._t || 0) > 450;
  el._ttl = ttl; el._t = now; el._h = html; el.innerHTML = html; el.classList.toggle('fresh', fresh); if (fresh) el.scrollTop = 0;
  el.querySelectorAll('.todo li').forEach((li, i) => li.style.setProperty('--i', i));
  // chaque paire intitulé / valeur d'une liste .rows est groupée (div.kv) : la grille peut alors passer à la ligne par paire
  el.querySelectorAll('dl.rows').forEach(dl => dl.querySelectorAll(':scope>dt').forEach(dt => { const kv = document.createElement('div'), dd = dt.nextElementSibling; kv.className = 'kv'; dl.insertBefore(kv, dt); kv.append(dt); if (dd && dd.tagName === 'DD') kv.append(dd); }));
  if (el.id === 'side') arrange(el); queueMicrotask(() => el.dispatchEvent(new CustomEvent('content'))); return true;
}
// Range le panneau en deux zones : réglages et notes à gauche, listes, chiffres et actions à droite (en grille sur grand écran)
function arrange(el) { if (el.querySelector(':scope>.ca,:scope>.cb')) { el.classList.add('two'); return; } const kids = [...el.children], ca = document.createElement('div'), cb = document.createElement('div'); ca.className = 'ca'; cb.className = 'cb';
  const B = '.todo,.rows,.acts,.cards,.form,.cmp'; kids.forEach((k, i) => { if (k.matches('h2,.sub,.x')) return; const nx = kids[i + 1];
    (k.matches(B) || (k.matches('.sec') && nx && nx.matches(B)) ? cb : ca).appendChild(k); });
  if (ca.children.length) el.appendChild(ca); if (cb.children.length) el.appendChild(cb); el.classList.toggle('two', !!(ca.children.length && cb.children.length));
}

// Tiroir bas : se replie et se déplie, porte le titre du panneau, s'ouvre seul quand une fiche détaillée apparaît
// openSheet(false, true) replie le tiroir et l'empêche de se rouvrir seul pendant une demi-seconde (fiche qui arrive juste après)
let sheetSet = null, sheetHold = 0; export const openSheet = (on, hold) => { if (hold) sheetHold = performance.now() + 600; sheetSet && sheetSet(on); };
const CHEV = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 4 4 4-4"/></svg>';
function dock() { const sh = $('.sheet'), side = $('#side'), g = sh && sh.querySelector('.grab'); if (!g || g._ok) return; g._ok = 1;
  if (!g.querySelector('.ttl')) g.insertAdjacentHTML('afterbegin', '<span class="ttl"></span>'); if (!g.querySelector('.chev')) g.insertAdjacentHTML('beforeend', `<span class="chev">${CHEV}</span>`);
  if (!g.querySelector('.sum')) g.querySelector('.ttl').insertAdjacentHTML('afterend', '<span class="sum"></span>');
  const ttl = g.querySelector('.ttl'), sum = g.querySelector('.sum'), set = open => { sh.classList.toggle('closed', !open); sh.classList.toggle('open', open); g.setAttribute('aria-expanded', open); };
  set(!mob || sh.hasAttribute('data-mob-open')); g.onclick = () => set(sh.classList.contains('closed')); sheetSet = set;
  // fondu en bas du tiroir quand il reste du contenu à faire défiler
  const more = () => side.classList.toggle('more', side.scrollHeight - side.scrollTop - side.clientHeight > 8); side.addEventListener('scroll', more, { passive: true }); addEventListener('resize', more); side.addEventListener('content', () => requestAnimationFrame(more)); side.addEventListener('transitionend', more);
  // le titre du panneau et sa croix de fermeture montent dans la barre du tiroir
  // deux mises à jour dans la même tâche donnent deux événements : on se fie au contenu courant (side._h), pas à l'ordre des événements
  let hadX = false; side.addEventListener('content', () => { const h = side.querySelector('h2'), sb = side.querySelector('.sub'); ttl.textContent = h ? h.textContent : ''; sum.textContent = sb ? sb.textContent : '';
    const x = side.querySelector('.x'), want = /class="x"/.test(side._h || '');
    if (x || !want) sh.querySelectorAll(':scope>.x').forEach(o => o.remove()); if (x) sh.appendChild(x); if (want && !hadX && performance.now() > sheetHold) set(true); hadX = want; }); }

// Micro-interactions : onde au clic, projecteur qui suit le pointeur sur les cartes
function motion() { if (motion.ok) return; motion.ok = 1; const red = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const f = $('.foot'); if (f) { if (matchMedia('(pointer:coarse)').matches) f.textContent = 'Glisser pour tourner · pincer pour zoomer'; const gone = () => f.classList.add('gone'); addEventListener('pointerdown', gone, { once: true }); setTimeout(gone, 3500); }
  addEventListener('pointerdown', e => { const g = e.target.closest && e.target.closest('.btn'); if (g) { const r = g.getBoundingClientRect(); g.style.setProperty('--mx', e.clientX - r.left + 'px'); g.style.setProperty('--my', e.clientY - r.top + 'px'); } if (red) return; const b = e.target.closest('.pills button,.todo li button,.modes button,.grab'); if (!b) return; // les boutons de verre ont leur propre reflet
    const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2.2;
    const d = document.createElement('span'); d.className = 'rip'; d.style.cssText = `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;width:${s}px;height:${s}px`; if (getComputedStyle(b).position === 'static') b.style.position = 'relative'; b.style.overflow = 'hidden'; b.appendChild(d); setTimeout(() => d.remove(), 650); });
  addEventListener('pointermove', e => { const c = e.target.closest && e.target.closest('.todo li button,.spot,.btn'); if (!c) return; const r = c.getBoundingClientRect(); c.style.setProperty('--mx', e.clientX - r.left + 'px'); c.style.setProperty('--my', e.clientY - r.top + 'px'); }, { passive: true }); }
