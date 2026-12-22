/* Gravitik · rendu commun des tableaux de bord 3D (ville, bâtiment, usine), version « réalisme » du 22/12/2026.
   Image en virgule flottante, MSAA, occlusion ambiante GTAO, halo discret, tone mapping neutre (les blancs restent blancs).
   Tout est procédural : ciel et soleil de l'heure, reflets avec silhouette de ville, vitrages avec pièces en profondeur,
   façades, grain des sols, arbres, voitures. Aucun modèle ni texture tiers.
   Qualité adaptative : si l'appareil ralentit, l'occlusion puis la résolution baissent toutes seules. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const Q = new URLSearchParams(location.search);
export const MOBILE = Q.get('q') === 'leger' || matchMedia('(pointer:coarse)').matches || Math.min(screen.width, screen.height) < 700;
const FIXE = Q.get('q') === 'fixe';                       // captures et mesures : pas de qualité adaptative

// le tone mapping « neutre » retire 4 % de lumière dans les ombres et bleuit l'asphalte : on n'en garde qu'un quart
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('color -= offset;', 'color -= offset * 0.25;');
// un éclat de lampe sur un pare-brise peut valoir mille fois le blanc : le halo noierait l'image, on le plafonne
THREE.ShaderChunk.opaque_fragment = 'outgoingLight = min(outgoingLight, vec3(9.0));\n' + THREE.ShaderChunk.opaque_fragment;

/* ---------- choisir un lieu ---------- */
/** Appui franc sur la maquette : un seul doigt (ou le bouton gauche), sans glisser, sans rester posé. Ni un zoom à deux doigts ni un aller-retour de la vue ne choisissent un lieu. */
export function appui(el, fn) {
  const doigts = new Set(); let d = null, fait = -1e9;
  const loin = e => Math.hypot(e.clientX - d.x, e.clientY - d.y) > (e.pointerType === 'touch' ? 12 : 5);      // un doigt tremble plus qu'une souris
  el.addEventListener('pointerdown', e => {
    if (e.isPrimary) doigts.clear(); doigts.add(e.pointerId);
    d = doigts.size === 1 && e.button === 0 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
  });
  el.addEventListener('pointermove', e => { if (d && doigts.has(e.pointerId) && loin(e)) d = null; });
  el.addEventListener('pointerup', e => {
    const a = d && !loin(e) ? d : null; d = null; doigts.delete(e.pointerId);
    if (!a || e.pointerType === 'touch' && e.timeStamp - a.t > 700 || a.t - fait < 350) return;               // le deuxième appui d'un double appui ne défait pas le premier
    fait = e.timeStamp; fn(e);
  });
  el.addEventListener('pointercancel', e => { doigts.delete(e.pointerId); d = null; });
}

/** Le visiteur prend la main sur la caméra : un vrai glissé, un pincement ou la molette. Un simple appui n'interrompt jamais un déplacement en cours. */
export function prise(el, fn) {
  const P = new Map();
  el.addEventListener('pointerdown', e => P.set(e.pointerId, [e.clientX, e.clientY]));
  el.addEventListener('pointermove', e => { const p = P.get(e.pointerId); if (p && Math.hypot(e.clientX - p[0], e.clientY - p[1]) > (e.pointerType === 'touch' ? 12 : 5)) { P.delete(e.pointerId); fn(); } });
  for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, e => P.delete(e.pointerId));
  el.addEventListener('wheel', fn, { passive: true });
}

/* ---------- chaîne d'image ---------- */
const densite = () => Math.min(devicePixelRatio, MOBILE ? 2 : 1.5);
export function moteur(host, w, h) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.setPixelRatio(densite());
  renderer.setSize(w, h);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  host.appendChild(renderer.domElement);
  return renderer;
}

export function chaine(o) {
  const { renderer, scene, camera } = o;
  const rt = new THREE.WebGLRenderTarget(o.w, o.h, { type: THREE.HalfFloatType, samples: MOBILE ? 0 : 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(o.w, o.h);
  composer.addPass(new RenderPass(scene, camera));
  let ao = null, W = o.w, H = o.h;
  if (o.ao !== false && !MOBILE && Q.get('ao') !== '0') {
    ao = new GTAOPass(scene, camera, o.w, o.h);
    ao.output = GTAOPass.OUTPUT.Default;
    const a = o.ao || {};
    ao.updateGtaoMaterial({ radius: a.radius ?? 2.2, distanceExponent: 1.4, thickness: a.thickness ?? 2, scale: 1.1, samples: 16, distanceFallOff: 1, screenSpaceRadius: false });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    ao.blendIntensity = a.intensity ?? 0.9;
    ao.gtaoMaterial.fragmentShader = ao.gtaoMaterial.fragmentShader.replace('ao = pow(ao, scale);', 'ao = mix(pow(ao, scale), 1.0, smoothstep(330.0, 620.0, -viewPos.z));');        // au loin, l'ombre de contact ne ferait que des points sur les crêtes
    const cache = o.cache || [], rendre = ao.render.bind(ao);
    ao.render = (...args) => {                             // le ciel et les effets additifs n'assombrissent pas le décor
      const vis = cache.map(x => x.visible); cache.forEach(x => x.visible = false);
      rendre(...args); cache.forEach((x, i) => x.visible = vis[i]);
    };
    composer.addPass(ao);
  }
  const b = o.bloom || {};
  const bloom = new UnrealBloomPass(new THREE.Vector2(o.w, o.h), (b.force ?? 0.22) * (MOBILE ? 0.8 : 1), b.rayon ?? 0.5, b.seuil ?? 1.4);
  composer.addPass(bloom); composer.addPass(new OutputPass());

  o.miroir?.taille(o.w, o.h);
  // qualité adaptative : la netteté passe avant la fluidité. Un écran bridé à 30 images par seconde (économie d'énergie) n'est pas une machine lente :
  // on n'allège qu'en dessous de 24, deux mesures de suite, après 3 s de chargement. La lenteur peut venir d'ailleurs et passer : la pleine qualité revient donc
  // une fois, une seule, après 15 s fluides (7 s si alléger n'avait rien changé). Si la machine rame de nouveau, reflets et ombres de contact restent coupés.
  let R0 = densite(); const cran = p => p < 2 ? R0 : Math.max(Math.min(R0, 1), R0 * (p === 2 ? 0.85 : 0.72));
  const AO = ao ? ao.blendIntensity : 0;
  let n = 0, t0 = 0, palier = 0, voulu = 0, part = 1, avant = 0, debut = 0, lent = 0, bon = 0, neuf = false, suffit = false, revenu = false, net = false, aTailler = null;
  const regle = () => {                                    // toujours juste avant de dessiner : changer la taille de la toile l'efface
    if (aTailler) { [W, H] = aTailler; aTailler = null; renderer.setSize(W, H); composer.setSize(W, H); if (part) o.miroir?.taille(W, H); }
    if (palier === voulu && R0 === densite()) return; palier = voulu; R0 = densite();      // fenêtre passée sur un autre écran, zoom du navigateur : la netteté suit
    const r = cran(palier); if (r !== renderer.getPixelRatio()) { renderer.setPixelRatio(r); composer.setPixelRatio(r); }
  };
  const hote = renderer.domElement.parentElement, ajuste = () => {        // le menu se plie : la toile suit à chaque image, sans bande vide au bord
    const w = hote.clientWidth, h = hote.clientHeight, [a, b] = aTailler || [W, H]; if (w && h && (w !== a || h !== b)) { aTailler = [w, h]; camera.aspect = w / h; camera.updateProjectionMatrix(); }
  };
  const fondu = dt => {                                    // reflets et ombres de contact s'effacent ou reviennent en une seconde, jamais d'un coup
    const but = voulu === 0 ? 1 : 0; if (part === but) return;
    if (part === 0) { if (ao) ao.enabled = true; o.miroir?.reprend(); o.miroir?.taille(W, H); }
    part = but ? Math.min(1, part + dt) : Math.max(0, part - dt); if (ao) ao.blendIntensity = AO * part; o.miroir?.force(part);
    if (part === 0) { if (ao) ao.enabled = false; o.miroir?.stop(); }
    t0 = 0;                                                // la mesure reprend une fois le fondu fini
  };
  document.addEventListener('visibilitychange', () => { t0 = 0; lent = 0; });      // le temps passé sur un autre onglet n'est pas de la lenteur
  const mesure = t => {
    if (document.hidden || !t0 || t - t0 > 4000) { t0 = t; n = 0; return; }
    n++;
    if (t - t0 < 1500) return;
    const ips = n / (t - t0) * 1000; n = 0; t0 = t;
    debut ||= t; if (FIXE || t - debut < 3000) return;
    if (neuf) { neuf = false; suffit = ips >= 24; }
    if (ips < 24) { bon = 0; if (++lent >= 2 && palier < 3) { voulu = palier + 1; lent = 0; neuf = true; t0 = 0; } return; }
    lent = 0; bon = palier && ips >= 28 ? bon + 1 : 0; if (bon < (suffit && !revenu ? 10 : 5)) return; bon = 0;                                      // 30 images par seconde suffisent pour revenir
    if (!revenu) { voulu = 0; revenu = true; } else if (palier > 1 && !net) { voulu = 1; net = true; }          // sinon, au moins la pleine netteté
  };
  return {
    composer, ao, bloom,
    /** À attendre avant la première image : la carte graphique prépare toutes les matières en parallèle. Sinon elle les prépare une à une et la page fige plusieurs secondes. */
    async prepare() {
      const avec = renderer.getRenderTarget(); renderer.setRenderTarget(composer.renderTarget1);      // mêmes réglages que le vrai rendu, sinon tout serait préparé deux fois
      const fait = renderer.compileAsync(scene, camera).catch(() => {}); renderer.setRenderTarget(avec);
      await Promise.race([fait, new Promise(r => setTimeout(r, 8000))]);
    },
    taille(w, h) { aTailler = [w, h]; },                   // la toile aussi : la page n'appelle plus renderer.setSize
    rendre() { const t = performance.now(); ajuste(); regle(); fondu(Math.min(0.1, (t - avant) / 1000)); avant = t; o.miroir?.maj(renderer, scene, camera); composer.render(); mesure(performance.now()); },
    get palier() { return palier; },
  };
}

/** L'écran change de forme (téléphone tourné, fenêtre étirée) : la caméra avance ou recule juste assez pour garder le même cadrage. */
export const recule = (position, cible, r) => position.sub(cible).multiplyScalar(r).add(cible);

/* ---------- cadrage : la maquette reste centrée dans la partie libre de l'écran ---------- */
export function cadreur(camera, id, VW, VH) {
  let x = null, y = 0, tx = 0, ty = 0;
  const lire = () => {
    const el = document.getElementById(id), w = VW(), h = VH();
    const libre = !el || el.classList.contains('gk-reduit') || !el.offsetWidth;
    const cote = !el || el.offsetWidth < w * 0.6;                                       // panneau à côté de la maquette, ou en dessous (téléphone debout)
    if (cote) { tx = libre ? 0 : (el.offsetWidth + 14) / 2 * (id !== 'recit' || h <= 520 || el.classList.contains('ouvert') && el.offsetHeight > h * 0.55 ? 1 : 0.3); ty = id === 'recit' ? 0 : h > 520 ? -h * 0.022 : 0; }       // le bandeau du haut est plus épais que la barre du bas
    else { tx = 0; ty = libre ? 0 : id === 'recit' ? el.offsetHeight * (el.offsetHeight > h * 0.5 ? (el.classList.contains('choisi') ? 0.45 : 0.36) : 0.3) : (el.offsetHeight + 40) / 2; }
  };
  setInterval(lire, 200); addEventListener('resize', lire); lire();
  return dt => {
    if (x === null) { x = tx; y = ty; }
    const k = Math.min(1, dt * 7); x += (tx - x) * k; y += (ty - y) * k;
    const w = VW(), h = VH(); camera.setViewOffset(w, h, Math.round(x * 4) / 4, Math.round(y * 4) / 4, w, h);
  };
}

/* ---------- ciel, soleil, heure ---------- */
/** Lever et coucher à Paris, heure légale : 8 h 36 et 17 h à la mi-décembre, 5 h 45 et 21 h 55 en juin. Sans date, la mi-décembre. */
export const soleil = d => {
  if (!d) return [8.6, 17]; const an = d.getUTCFullYear(), n = (d - Date.UTC(an, 0, 1)) / 864e5 + 1, de = -0.4093 * Math.cos((n + 10) * 2 * Math.PI / 365), w = 0.07 + Math.acos((-0.0145 - 0.753 * Math.sin(de)) / (0.658 * Math.cos(de))) * 12 / Math.PI;
  const dim = m => { const x = new Date(Date.UTC(an, m + 1, 0)); return x - x.getUTCDay() * 864e5; }, midi = d >= dim(2) && d < dim(9) ? 13.8 : 12.8;                      // heure d'été : du dernier dimanche de mars au dernier dimanche d'octobre
  return [midi - w, midi + w];
};
const C = h => new THREE.Color(h);
const CIEL = { topN: C(0x030818), topD: C(0x6d9ccf), topG: C(0x5d7fb8), horN: C(0x15275a), horD: C(0xe3edf6), horG: C(0xd9c3cf), basG: C(0xffc08a), sunD: C(0xffefd9), sunG: C(0xffb877) };
const CU = { nuit: { value: 0 }, top: { value: C(0) }, hor: { value: C(0) }, bas: { value: C(0) } };       // couleurs du ciel de l'heure, partagées avec ce qui le reflète
export function ciel(renderer, scene, camera, o = {}) {
  const R = o.rayon ?? 700, demi = o.ombre ?? 90;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { ...CU, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: C(0) } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 top, hor, sunCol, sunDir, bas; uniform float nuit; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.);
        vec3 c = mix(hor, top, 1. - exp(-h * mix(3.2, 7., nuit))) + bas * exp(-h * 13.);
        float s = max(dot(d, sunDir), 0.);
        c += sunCol * (pow(s, 8.) * .16 + pow(s, 90.) * .5 + pow(s, 2200.) * 14.);
        gl_FragColor = vec4(c, 1.);
      }` }));
  sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);
  const hemi = new THREE.HemisphereLight(0xeaf3ff, 0xc9b6a2, 0.3); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(MOBILE ? 2048 : 4096); sun.shadow.radius = 3.2; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -demi, right: demi, top: demi, bottom: -demi, near: 10, far: demi * 5 }); sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);
  const cielEnv = sky.material.clone(), env = reflets(renderer, scene, cielEnv), dir = new THREE.Vector3(), tmp = C(0);
  let envH = -9, envL = 0, derniere = 14, derniereD;
  const etat = { jour: 1, or: 0, nuit: 0 };
  const meteo = {
    sky, sun, hemi, dir, etat,
    maj(hour, date) {
      derniere = hour; derniereD = date;
      const [lever, coucher] = soleil(date), x = (hour - lever) / (coucher - lever), el = x > -0.5 && x < 1.5 ? Math.sin(x * Math.PI) : -1, elev = Math.max(-0.25, el) * 0.5 + 0.06;      // au cœur de la nuit la courbe ne remonte pas
      const th = -2.45 + (14.5 - hour) * 0.2;
      dir.set(Math.sin(th) * Math.cos(elev), Math.sin(elev), -Math.cos(th) * Math.cos(elev)).normalize();
      const j = THREE.MathUtils.smoothstep(el, -0.12, 0.45), or = Math.exp(-((el - 0.12) ** 2) / 0.05), nuit = 1 - THREE.MathUtils.smoothstep(el, -0.2, 0.15);
      Object.assign(etat, { jour: j, or, nuit });
      const u = sky.material.uniforms;
      u.top.value.copy(CIEL.topN).lerp(CIEL.topD, j).lerp(CIEL.topG, or * 0.5);
      u.hor.value.copy(CIEL.horN).lerp(CIEL.horD, j).lerp(CIEL.horG, or * 0.55);
      u.bas.value.copy(CIEL.basG).multiplyScalar(or * 0.32 * (0.35 + 0.65 * (1 - nuit)));
      u.sunCol.value.copy(CIEL.sunD).lerp(CIEL.sunG, or).multiplyScalar(Math.max(0, 1 - nuit * 1.2));
      u.sunDir.value.copy(dir); u.nuit.value = nuit;
      if (scene.fog) scene.fog.color.copy(u.hor.value).lerp(u.top.value, 0.12).add(tmp.copy(u.bas.value).multiplyScalar(0.6));
      sun.position.copy(dir).multiplyScalar(demi * 2.4);
      sun.color.copy(CIEL.sunD).lerp(CIEL.sunG, or * 0.85);
      const lune = nuit > 0.6;                                        // le soleil s'éteint avant que la lune ne prenne le relais : pas d'ombre qui saute
      sun.intensity = lune ? THREE.MathUtils.smoothstep(nuit, 0.6, 1) * 0.55 : (0.1 + j * 3.4 + or * 0.7) * (1 - THREE.MathUtils.smoothstep(nuit, 0.1, 0.6));
      if (lune) { sun.color.set(0x86a4f0); sun.position.set(-0.5, 0.75, 0.45).multiplyScalar(demi * 2.4); }        // clair de lune
      hemi.intensity = 0.35 + j * 0.25; hemi.color.set(0x7d9bea).lerp(tmp.set(0xeaf3ff), j);
      scene.environmentIntensity = 0.5 + j * 0.24 + nuit * 0.45;
      renderer.toneMappingExposure = (o.expo ?? 1) * (0.96 + nuit * 0.5);
      if (Math.abs(hour - envH) > 0.08 || lever !== envL) {
        envH = hour; envL = lever;
        // la lumière d'ambiance est moins saturée que le ciel visible : les ombres restent neutres, l'asphalte reste gris
        const v = cielEnv.uniforms, gris = c => { const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; return c.lerp(tmp.setRGB(l, l, l), 0.55 - nuit * 0.35); };
        gris(v.top.value.copy(u.top.value)); gris(v.hor.value.copy(u.hor.value)); v.sunCol.value.copy(u.sunCol.value); v.bas.value.copy(u.bas.value); v.sunDir.value.copy(dir);
        env.maj(tmp.copy(u.hor.value).multiplyScalar(0.3 + j * 0.12), nuit); }
      return etat;
    },
    suit() { sky.position.copy(camera.position); },
  };
  renderer.domElement.addEventListener('webglcontextrestored', () => { envH = -9; meteo.maj(derniere, derniereD); });      // téléphone : au retour d'une autre application, la lumière d'ambiance est à refaire
  return meteo;
}

/** Carte d'environnement tirée du ciel de l'heure, avec une silhouette d'immeubles : les vitres ont quelque chose à refléter. */
export function reflets(renderer, scene, skyMaterial) {
  const pmrem = new THREE.PMREMGenerator(renderer), env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMaterial));
  const solM = new THREE.MeshBasicMaterial({ color: 0x6b6f75 }), villeM = [0.95, 0.75, 0.6].map(() => new THREE.MeshBasicMaterial());
  const sol = new THREE.Mesh(new THREE.CircleGeometry(95, 32), solM); sol.rotation.x = -Math.PI / 2; sol.position.y = -3; env.add(sol);
  let s = 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    const a = i / 46 * Math.PI * 2, h = 4 + r() * 13, d = 48 + r() * 20;
    const m = new THREE.Mesh(new THREE.BoxGeometry(4 + r() * 5, h, 4), villeM[i % 3]); m.position.set(Math.cos(a) * d, h / 2 - 3, Math.sin(a) * d); m.lookAt(0, h / 2 - 3, 0); env.add(m);
  }
  const lumM = new THREE.MeshBasicMaterial(), lum = new THREE.Group(); env.add(lum);                       // la nuit, les vitres reflètent les fenêtres d'en face
  for (let i = 0; i < 70; i++) { const a = r() * 6.283, d = 45, m = new THREE.Mesh(new THREE.PlaneGeometry(1.2 + r() * 1.6, 0.9), lumM); m.position.set(Math.cos(a) * d, -1.5 + r() * 9, Math.sin(a) * d); m.lookAt(0, m.position.y, 0); lum.add(m); }
  let rt = null;
  return {
    maj(solCouleur, nuit = 0) {
      lum.visible = nuit > 0.05; lumM.color.setRGB(3.4, 2, 0.95).multiplyScalar(nuit);
      if (solCouleur) { solM.color.copy(solCouleur); villeM.forEach((m, i) => m.color.copy(solCouleur).multiplyScalar([1.35, 1, 0.7][i])); }
      const n = pmrem.fromScene(env, 0.008, 0.1, 300, { size: MOBILE ? 128 : 256 });
      scene.environment = n.texture; if (rt) rt.dispose(); rt = n;
    },
  };
}

/* ---------- matières ---------- */
const BRUIT = `
float gkB1(vec2 p){ uvec2 q = uvec2(ivec2(p) + 8192); uint h = q.x * 1597334677u ^ q.y * 3812015801u; h = (h ^ (h >> 15)) * 2246822519u; return float((h ^ (h >> 13)) & 1023u) / 1023.0; }        // hasard entier : le même sur toutes les cartes graphiques
float gkB(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(gkB1(i), gkB1(i+vec2(1,0)), f.x), mix(gkB1(i+vec2(0,1)), gkB1(i+vec2(1,1)), f.x), f.y); }
float gkFbm(vec2 p){ return gkB(p)*0.5 + gkB(p*2.7+7.1)*0.3 + gkB(p*7.3+3.7)*0.2; }`;
const V_MONDE = (s, extra = '') => s.vertexShader
  .replace('#include <common>', '#include <common>\nvarying vec3 vGkW; varying vec3 vGkN; varying float vGkId;')
  .replace('#include <project_vertex>', `#include <project_vertex>
    vec4 gkW = vec4(transformed, 1.0); vec3 gkN = objectNormal; vGkId = 0.0;
    #ifdef USE_INSTANCING
      gkW = instanceMatrix * gkW; gkN = mat3(instanceMatrix) * gkN; vGkId = float(gl_InstanceID);
    #endif
    vGkW = (modelMatrix * gkW).xyz; vGkN = normalize(mat3(modelMatrix) * gkN);${extra}`);

/** Grain en coordonnées monde : casse l'aplat « plastique » d'un sol, d'un mur ou d'un toit. e : taille en mètres, f : force. */
export function grain(mat, o = {}) {
  const e = (1 / (o.e ?? 6)).toFixed(4), f = (o.f ?? 0.16).toFixed(3), dalle = o.dalle ? (1 / o.dalle).toFixed(4) : null, nerv = o.nervures ? (1 / o.nervures).toFixed(4) : null;
  mat.onBeforeCompile = s => {
    s.vertexShader = V_MONDE(s);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGkW; varying vec3 vGkN; varying float vGkId;${BRUIT}\nfloat gkG = 0.5;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 gkP = abs(vGkN.y) > 0.5 ? vGkW.xz : vec2(abs(vGkN.x) > abs(vGkN.z) ? vGkW.z : vGkW.x, vGkW.y);
        float gkLoin = 1.0 - smoothstep(0.25, 1.2, fwidth(gkP.x) * ${e} * 7.0);
        gkG = mix(0.5, gkFbm(gkP * ${e}), max(gkLoin, 0.35));
        diffuseColor.rgb *= 1.0 + (gkG - 0.5) * 2.0 * ${f};
        ${dalle ? `{ vec2 gkD = abs(fract(gkP * ${dalle}) - 0.5); vec2 gkA = fwidth(gkP * ${dalle}); float gkJ = max(smoothstep(0.5 - 0.012 - gkA.x, 0.5, gkD.x), smoothstep(0.5 - 0.012 - gkA.y, 0.5, gkD.y)); diffuseColor.rgb *= 1.0 - gkJ * ${(o.joint ?? 0.16).toFixed(2)} * (1.0 - smoothstep(0.1, 0.5, gkA.x)); }` : ''}
        ${nerv ? `if (abs(vGkN.y) < 0.5) { float gkR = gkP.x * ${nerv}; float gkRa = 1.0 - smoothstep(0.2, 0.7, fwidth(gkR)); diffuseColor.rgb *= 1.0 - 0.2 * gkRa * smoothstep(0.62, 0.98, abs(fract(gkR) - 0.5) * 2.0); }` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + (gkG - 0.5) * ${(o.r ?? 0.25).toFixed(2)}, 0.04, 1.0);`);
  };
  mat.customProgramCacheKey = () => 'gk-grain' + [e, f, dalle, nerv, o.joint, o.r].join('_');
  return mat;
}

/** Plan d'eau calme : couleur profonde, petites rides animées qui brisent le reflet du ciel. */
export function eau(o = {}) {
  const mat = new THREE.MeshPhysicalMaterial({ color: o.couleur ?? 0x24404f, roughness: 0.09, metalness: 0, ior: 1.6, envMapIntensity: 1.2 }), t = { value: 0 }, nu = { value: 0 }, Lq = MOBILE && o.quai;
  mat.userData.t = t; mat.userData.nuit = nu;
  mat.onBeforeCompile = s => {
    s.uniforms.gkT = t; s.uniforms.gkNuitE = nu; s.vertexShader = V_MONDE(s);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGkW; varying vec3 vGkN; varying float vGkId; uniform float gkT, gkNuitE;${BRUIT}
        float gkO(vec2 p){ return gkB(p * 0.55 + vec2(gkT * 0.35, gkT * 0.12)) * 0.6 + gkB(p * 1.7 - vec2(gkT * 0.3, -gkT * 0.4)) * 0.28 + gkB(p * 0.09 + gkT * 0.03) * 0.8; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 p = vGkW.xz; float e = 0.12, h = gkO(p); float k = 0.55 * (1.0 - smoothstep(0.3, 2.0, fwidth(p.x)));
          vec3 nm = normalize(vec3(-(gkO(p + vec2(e, 0.0)) - h) / e * k * 0.35, 1.0, -(gkO(p + vec2(0.0, e)) - h) / e * k * 0.35));
          normal = normalize((viewMatrix * vec4(nm, 0.0)).xyz); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= 0.85 + 0.3 * gkFbm(vGkW.xz * 0.05);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.35, smoothstep(0.3, 2.0, fwidth(vGkW.x)));')        // au loin, là où les rides ne se voient plus, le reflet devient flou : sinon une fenêtre de la ville y laisse une grande tache
      .replace('#include <emissivemap_fragment>', !Lq ? '#include <emissivemap_fragment>' : `#include <emissivemap_fragment>
        { vec3 R = reflect(normalize(vGkW - cameraPosition), inverseTransformDirection(normal, viewMatrix)); float k = (${Lq.z.toFixed(1)} - vGkW.z) / min(R.z, -0.01); vec3 h = vGkW + R * k;
          float dx = mod(h.x - ${Lq.x0.toFixed(1)} + ${(Lq.pas / 2).toFixed(1)}, ${Lq.pas.toFixed(1)}) - ${(Lq.pas / 2).toFixed(1)}, dy = h.y - 4.4;
          totalEmissiveRadiance += vec3(1.0, 0.6, 0.27) * gkNuitE * (exp(-dx * dx * 0.7 - dy * dy * 0.12) * 1.5); }`);
  };
  mat.customProgramCacheKey = () => 'gk-eau' + (Lq ? 'q' : '');
  return mat;
}

/** Façades procédurales pour blocs instanciés : fenêtres en retrait (tableau ombré, appui clair), rez-de-chaussée vitré, toit. */
export function facades(mat, o = {}) {
  const U = { nuit: { value: 0 }, vitre: { value: C(o.vitre ?? 0x3c4c5e) }, lum: { value: C(o.lum ?? 0xffb866) }, pas: { value: new THREE.Vector2(o.pasX ?? 3.2, o.pasY ?? 3.4) }, part: { value: o.part ?? 0.45 } };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { gkNuit: U.nuit, gkVitre: U.vitre, gkLum: U.lum, gkPas: U.pas, gkPart: U.part });
    // les travées se comptent depuis le bord de chaque façade, les étages depuis son pied : jamais de fenêtre coupée par un angle ou un toit
    s.vertexShader = V_MONDE(s, `
    #ifdef USE_INSTANCING
      { bool gkX = abs(normal.x) > 0.5; float gkLg = gkX ? length(instanceMatrix[2].xyz) : length(instanceMatrix[0].xyz), gkHt = length(instanceMatrix[1].xyz);
        vGkB = vec3(((gkX ? position.z : position.x) + 0.5) * max(1.0, floor(gkLg / gkPas.x + 0.5)), (position.y - (${(o.bas ?? 0).toFixed(1)})) * gkHt, gkHt); }
    #endif`).replace('varying float vGkId;', 'varying float vGkId; varying vec3 vGkB; uniform vec2 gkPas;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vGkW; varying vec3 vGkN; varying float vGkId; varying vec3 vGkB;
        uniform float gkNuit; uniform vec3 gkVitre; uniform vec3 gkLum; uniform vec2 gkPas; uniform float gkPart;${BRUIT}
        float gkH(vec3 p){ p = mod(floor(p + 0.5), 251.0); p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float gkFen = 0.0; float gkToit = 0.0; vec2 gkCel = vec2(0.0); float gkStore = 0.0;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        gkToit = step(0.6, vGkN.y);
        float gkU = abs(vGkN.x) > abs(vGkN.z) ? vGkW.z : vGkW.x;
        vec2 gkC = vec2(vGkB.x, (vGkB.y - ${(o.base ?? 0.6).toFixed(2)}) / gkPas.y); gkCel = floor(gkC); vec2 gkF = fract(gkC); float gkEt = gkCel.y; gkCel.x += 23.0 * floor(vGkN.x * 2.0 + 0.5) + 41.0 * floor(vGkN.z * 2.0 + 0.5);
        vec2 gkAa = fwidth(gkC) * 1.2 + 0.004;
        float gkSt = gkH(vec3(vGkId, 3.0, 7.0));
        float gkL = gkSt < 0.3 ? 0.05 : gkSt < 0.65 ? 0.22 : 0.29;
        float gkB0 = gkSt < 0.3 ? 0.3 : 0.2; float gkB2 = 0.84;
        float gkX = smoothstep(gkL - gkAa.x, gkL + gkAa.x, gkF.x) * (1.0 - smoothstep(1.0 - gkL - gkAa.x, 1.0 - gkL + gkAa.x, gkF.x));
        float gkY = smoothstep(gkB0 - gkAa.y, gkB0 + gkAa.y, gkF.y) * (1.0 - smoothstep(gkB2 - gkAa.y, gkB2 + gkAa.y, gkF.y));
        float gkMur = (1.0 - gkToit) * step(${(o.base ?? 0.6).toFixed(2)}, vGkB.y) * step(gkEt + 0.86, (vGkB.z - ${(o.base ?? 0.6).toFixed(2)}) / gkPas.y);
        gkFen = gkX * gkY * gkMur;
        float gkNet = 1.0 - smoothstep(0.08, 0.35, max(gkAa.x, gkAa.y));
        vec3 gkMat = diffuseColor.rgb * (0.94 + 0.12 * gkFbm(vec2(gkU, vGkW.y) * 0.35));
        gkMat *= 1.0 - gkNet * 0.13 * (1.0 - gkToit) * (1.0 - smoothstep(0.0, 0.05, gkF.y));                       // joint de plancher
        gkMat *= 1.0 + gkNet * 0.12 * gkX * gkMur * (smoothstep(gkB0 - 0.07, gkB0 - 0.05, gkF.y) - step(gkB0, gkF.y));   // appui clair
        gkStore = step(gkH(vec3(gkCel.x + 5.0, gkCel.y + 9.0, vGkId)), 0.28) * step(0.84 - 0.6 * gkH(vec3(gkCel, vGkId + 2.0)), gkF.y);
        float gkOmbre = 1.0 - 0.55 * gkNet * max(smoothstep(gkB2 - 0.14, gkB2, gkF.y), 1.0 - smoothstep(gkL, gkL + 0.07, gkF.x));   // ombre du tableau
        vec3 gkV = mix(gkVitre * (0.55 + 0.8 * gkH(vec3(gkCel, vGkId))), vec3(0.62, 0.6, 0.55), gkStore) * gkOmbre;
        float gkMont = gkNet * (1.0 - smoothstep(0.012, 0.012 + gkAa.x, abs(gkF.x - 0.5)));
        gkV = mix(gkV, gkMat * 0.8, gkMont);
        diffuseColor.rgb = mix(gkMat, gkV, gkFen);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${(o.toit ?? [0.5, 0.5, 0.49]).map(v => v.toFixed(2)).join(',')}) * (0.8 + 0.4 * gkFbm(vGkW.xz * 0.5)), gkToit);
        diffuseColor.rgb *= mix(0.78, 1.0, smoothstep(0.0, 3.5, vGkW.y));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.12, gkFen * (1.0 - gkStore));')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 0.35, gkFen * (1.0 - gkStore));')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float gkOn = step(gkH(vec3(gkCel.x + floor(vGkN.x * 2.0 + 0.5) * 61.0, gkCel.y + floor(vGkN.z * 2.0 + 0.5) * 37.0, vGkId)), gkPart);
        totalEmissiveRadiance += gkLum * gkFen * gkOn * gkNuit * (0.35 + 0.65 * gkH(vec3(gkCel, vGkId + 4.0))) * 1.5;
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.62, 0.3) * gkNuit * 0.3 * exp(-vGkW.y * 0.32) * (1.0 - gkToit);      // lueur de la rue au pied des murs`);
  };
  mat.customProgramCacheKey = () => 'gk-facades' + (o.base ?? '') + (o.bas ?? '') + (o.toit ?? '');
  return U;
}

/** Mur-rideau : derrière la vitre, de vraies pièces en profondeur calculées par pixel (sol, plafonnier, bureaux, silhouettes), sans géométrie.
    Boîte centrée sur l'origine en x et z ; piece : largeur, hauteur, profondeur ; y0 : bas du vitrage en repère local. */
export function vitrage(o = {}) {
  const mat = new THREE.MeshPhysicalMaterial({ color: 0x05080c, roughness: 0.035, metalness: 0, ior: 2.1, envMapIntensity: o.reflet ?? 2.1, transparent: !!o.transparent, side: THREE.FrontSide });
  const U = { gkPiece: { value: new THREE.Vector3(...(o.piece || [3, 3, 6])) }, gkY0: { value: o.y0 ?? 0 }, gkOcc: { value: 0.5 }, gkJour: { value: 1 }, gkNuit: { value: 0 }, gkTeinte: { value: C(0xffffff) }, gkForce: { value: o.force ?? 0.2 }, gkGr: { value: o.graine ?? 1 }, gkTrame: { value: o.trame ?? 1.5 }, gkSel: { value: 0 } };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGkL; varying vec3 vGkLN; varying vec3 vGkLV;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vGkL = position; vGkLN = normal; vGkLV = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vGkL; varying vec3 vGkLN; varying vec3 vGkLV;
        uniform vec3 gkPiece; uniform float gkY0, gkOcc, gkJour, gkNuit, gkForce, gkGr, gkTrame, gkSel; uniform vec3 gkTeinte;
        float gkH(vec3 p){ p = mod(floor(p + 0.5), 251.0); p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        vec3 gkPieces(){
          vec3 V = normalize(vGkLV); bool X = abs(vGkLN.x) > 0.5; float s = sign(X ? vGkLN.x : vGkLN.z);
          vec2 uv = vec2((X ? vGkL.z : vGkL.x) + 60.0, vGkL.y - gkY0);
          vec3 d = vec3(X ? V.z : V.x, V.y, max(-(X ? V.x : V.z) * s, 0.02));
          float et = floor(uv.y / gkPiece.y);
          vec3 id = vec3(floor(uv.x / gkPiece.x) + (X ? 40.0 : 0.0) + s * 17.0, et, gkGr);
          vec3 q = vec3(mod(uv.x, gkPiece.x), mod(uv.y, gkPiece.y), 0.0);
          float tx = ((d.x > 0.0 ? gkPiece.x : 0.0) - q.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x);
          float ty = ((d.y > 0.0 ? gkPiece.y : 0.0) - q.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
          float tz = gkPiece.z / d.z, t = min(min(tx, ty), tz);
          vec3 h = q + d * t, c; float feu = 0.0;
          float ton = gkH(id + 3.0);
          vec3 mur = mix(vec3(0.74, 0.72, 0.68), vec3(0.6, 0.64, 0.68), ton);
          if (t == tz) { c = mur * 0.9; if (abs(h.x - gkPiece.x * (0.3 + 0.4 * ton)) < 0.45 && h.y < 2.1) c = vec3(0.3, 0.24, 0.2); }
          else if (t == ty) {
            if (d.y > 0.0) { c = vec3(0.86); vec2 g = abs(vec2(h.x / gkPiece.x - 0.5, fract(h.z / 2.4) - 0.5)); feu = step(g.x, 0.3) * step(g.y, 0.09); }
            else c = mix(vec3(0.36, 0.37, 0.4), vec3(0.5, 0.4, 0.3), step(0.6, ton));
          } else c = mur * 0.8;
          float prof = min(h.z, gkPiece.z);
          for (int i = 0; i < 2; i++) {                                                  // deux rangs de mobilier et de personnes
            float zp = 1.5 + float(i) * 2.0; vec3 b = q + d * (zp / d.z);
            if (zp / d.z < t) {
              float r = gkH(id + vec3(float(i) * 7.0, 2.0, 5.0));
              float xb = b.x - gkPiece.x * (0.25 + 0.5 * r);
              if (abs(xb) < 0.8 && b.y < 0.76 && b.y > 0.7) { c = vec3(0.62, 0.55, 0.46); prof = zp; feu = 0.0; break; }
              if (abs(xb + 0.15) < 0.3 && b.y >= 0.8 && b.y < 1.18) { c = vec3(0.05, 0.07, 0.1); prof = zp; feu = 0.0; break; }
              if (gkH(id + vec3(1.0, float(i), 9.0)) < gkOcc) {
                vec2 p = vec2(xb - 0.62, b.y); float corps = step(length(vec2(p.x * 1.0, max(abs(p.y - 0.75) - 0.35, 0.0))), 0.2) + step(length(p - vec2(0.0, 1.42)), 0.115);
                if (corps > 0.0) { c = p.y > 1.3 ? vec3(0.45, 0.32, 0.25) : mix(vec3(0.1, 0.14, 0.24), vec3(0.5, 0.5, 0.52), r); prof = zp; feu = 0.0; break; }
              }
            }
          }
          float allume = step(gkH(id + 11.0), 0.16 + gkOcc * 1.05);
          float ciel = gkJour * mix(0.4, 0.05, smoothstep(0.0, gkPiece.z * 0.7, prof));
          vec3 L = vec3(0.86, 0.93, 1.0) * ciel + mix(vec3(1.0, 0.88, 0.7), vec3(1.0, 0.72, 0.42), gkNuit) * allume * (0.3 + gkNuit * 0.75);
          vec3 res = c * L + feu * allume * mix(vec3(1.0, 0.92, 0.8), vec3(1.0, 0.8, 0.52), gkNuit) * (1.1 + gkNuit * 1.1);
          float store = step(gkH(id + 21.0), 0.22) * step(gkPiece.y * (0.45 + 0.4 * gkH(id + 23.0)), q.y);
          res = mix(res, vec3(0.7, 0.68, 0.64) * (gkJour * 0.55 + allume * gkNuit * 0.35 + 0.03), store);
          return res;
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 gkI = gkPieces();
          float gkL2 = dot(gkI, vec3(0.3, 0.6, 0.1));
          gkI = mix(gkI, gkTeinte * (gkL2 * 1.2 + 0.03 * gkJour), gkForce * (1.0 - 0.6 * gkNuit));                         // la mesure teinte légèrement l'étage
          float gkUu = (abs(vGkLN.x) > 0.5 ? vGkL.z : vGkL.x) + 60.0; float gkT = fract(gkUu / gkTrame + 0.5), gkA = fwidth(gkUu / gkTrame);
          float gkMe = (1.0 - smoothstep(0.022, 0.022 + gkA, abs(gkT - 0.5))) * (1.0 - smoothstep(0.15, 0.6, gkA));
          float gkFr = 1.0 - pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 4.0);
          totalEmissiveRadiance += mix(gkI, vec3(0.03, 0.035, 0.04) * (0.4 + gkJour), gkMe) * gkFr * 0.92 + gkTeinte * gkSel * 0.16;
        }`);
  };
  mat.customProgramCacheKey = () => 'gk-vitrage';
  mat.userData.U = U;
  return mat;
}

/* ---------- géométries ---------- */
/** fusionne des géométries simples ; couleur par pièce en option : [geo, 0xrrggbb] */
export function fusion(liste) {
  const P = [], N = [], K = []; const c = C(0);
  for (const it of liste) {
    let [g, col] = Array.isArray(it) ? it : [it, null]; g = g.index ? g.toNonIndexed() : g;
    const p = g.attributes.position.array, n = g.attributes.normal.array, k = g.attributes.color?.array;
    for (let i = 0; i < p.length; i++) { P.push(p[i]); N.push(n[i]); }
    c.set(col ?? 0xffffff); for (let i = 0; i < p.length / 3; i++) k ? K.push(k[i * 3], k[i * 3 + 1], k[i * 3 + 2]) : K.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
  return g;
}
/** boîte aux arêtes adoucies, posée au sol (y = 0 en bas), centrée en x et z */
export function boite(w, h, d, r = 0.08, seg = 2) {
  r = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  const s = new THREE.Shape(), a = w / 2 - r, b = h - r; const k = r * 0.9;
  s.moveTo(-a + k, r); s.lineTo(a - k, r); s.quadraticCurveTo(a, r, a, r + k); s.lineTo(a, b - k); s.quadraticCurveTo(a, b, a - k, b); s.lineTo(-a + k, b); s.quadraticCurveTo(-a, b, -a, b - k); s.lineTo(-a, r + k); s.quadraticCurveTo(-a, r, -a + k, r);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * r), bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: seg, curveSegments: seg });
  g.translate(0, 0, -(d / 2 - r)); return g;
}
const cyl = (r, l, x, y, z, seg = 14) => new THREE.CylinderGeometry(r, r, l, seg).rotateX(Math.PI / 2).translate(x, y, z);
/** voiture dans l'axe +x : carrosserie (teintée par instance) et parties fixes (vitres, roues, feux) */
export function geoVoiture() {
  const prof = pts => { const s = new THREE.Shape(); s.moveTo(...pts[0]); pts.slice(1).forEach(p => p.length === 4 ? s.quadraticCurveTo(...p) : s.lineTo(...p)); s.closePath(); return s; };
  const ext = (s, l, b) => new THREE.ExtrudeGeometry(s, { depth: l - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 4 }).translate(0, 0, -(l / 2 - b));
  const corps = ext(prof([[-2.05, 0.38], [2.05, 0.38], [2.12, 0.4, 2.1, 0.62], [2.02, 0.8, 1.6, 0.86], [1.0, 0.95], [-1.9, 0.98], [-2.12, 0.95, -2.1, 0.6]]), 1.82, 0.08);
  const toit = ext(prof([[-1.35, 1.36], [0.05, 1.38], [0.1, 1.45, -0.1, 1.46], [-1.2, 1.46], [-1.4, 1.44, -1.35, 1.36]]), 1.42, 0.05);
  const vitres = ext(prof([[-1.85, 0.94], [0.95, 0.92], [0.45, 1.25, 0.02, 1.42], [-1.3, 1.42], [-1.7, 1.25, -1.85, 0.94]]), 1.5, 0.06);
  const roues = [[-1.25, 0.86], [1.28, 0.86], [-1.25, -0.86], [1.28, -0.86]].flatMap(([x, z]) => [[cyl(0.34, 0.24, x, 0.34, z), 0x14161a], [cyl(0.2, 0.26, x, 0.34, z, 10), 0x9aa0a8]]);
  return { corps: fusion([corps, toit]), fixes: fusion([[vitres, 0x10161f], ...roues, [new THREE.BoxGeometry(0.06, 0.12, 1.5).translate(-2.13, 0.75, 0), 0x8f1c18]]), feux: new THREE.BoxGeometry(0.06, 0.12, 1.5).translate(2.1, 0.68, 0) };
}
export const PEINTURES = [0xf2f3f4, 0xe6e8ea, 0x1d2229, 0x8d959e, 0x2b3a5c, 0x5b636c, 0x7c2b28];

/** Arbres instanciés : houppier en plusieurs masses irrégulières, plus sombre dessous. */
export function arbres(scene, pts, o = {}) {
  const n = pts.length, d = new THREE.Object3D(), c = C(0);
  let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const masses = o.simple ? [[0, 2.7, 0, 1.45], [0.5, 3.6, 0.3, 1]] : [[0, 2.7, 0, 1.3], [0.75, 2.5, 0.35, 0.95], [-0.7, 2.9, -0.3, 0.95], [0.1, 3.75, -0.1, 0.95], [-0.15, 2.7, 0.8, 0.8]];
  const tete = fusion(masses.map(([x, y, z, k]) => {
    const g = new THREE.IcosahedronGeometry(k, o.simple || MOBILE ? 1 : 2), p = g.attributes.position, nn = g.attributes.normal, K = [];
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i), b = p.getY(i), e = p.getZ(i), f = 1 + 0.1 * Math.sin(a * 5.1 + x * 9) * Math.sin(b * 4.7 + y) * Math.sin(e * 5.3 + z * 7) + 0.05 * Math.sin(a * 13 + e * 11 + b * 9);
      p.setXYZ(i, a * f + x, b * f * 0.95 + y, e * f + z);
      const v = new THREE.Vector3(p.getX(i), (p.getY(i) - 2.6) * 0.9 + 0.5, p.getZ(i)).normalize(); nn.setXYZ(i, v.x, v.y, v.z);     // normales d'ensemble : lumière douce
      const l = 0.58 + 0.42 * Math.min(1, Math.max(0, (p.getY(i) - 1.6) / 2.6)) + 0.1 * Math.sin(a * 17 + e * 19); K.push(l, l, l * 0.94);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); return g;
  }));
  const tronc = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.17, 2, 6).translate(0, 1, 0), new THREE.MeshStandardMaterial({ color: 0x5c4c40, roughness: 1 }), n);
  const im = new THREE.InstancedMesh(tete, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95, envMapIntensity: 0.5 }), n);
  const verts = (o.verts || [0x55713f, 0x627d49, 0x4b683b, 0x6f8653, 0x5a7546]).map(C);
  pts.forEach(([x, z, k = 1, y = 0], i) => {
    const e = (0.75 + r() * 0.5) * k;
    d.position.set(x, y, z); d.rotation.set(0, r() * 6.28, 0); d.scale.set(e, e * (0.9 + r() * 0.3), e); d.updateMatrix();
    tronc.setMatrixAt(i, d.matrix); im.setMatrixAt(i, d.matrix); im.setColorAt(i, c.copy(verts[Math.floor(r() * verts.length)]).multiplyScalar(0.88 + r() * 0.24));
  });
  tronc.castShadow = im.castShadow = o.ombre !== false; im.receiveShadow = true;
  scene.add(tronc, im); return { tronc, tete: im };
}

/** Lumière posée au sol devant un véhicule : [géométrie dans l'axe +x, matière]. */
export const phares = (() => {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d'), im = x.createImageData(128, 64);
  for (let j = 0; j < 64; j++) for (let i = 0; i < 128; i++) { const u = i / 127, l = 0.16 + u * 0.8, v = Math.abs(j / 31.5 - 1) / l, a = Math.max(0, 1 - v * v) ** 2 * Math.min(1, u * 9) * (1 - u) ** 1.6; im.data.set([255 * a, 255 * a, 255 * a, 255], (j * 128 + i) * 4); }
  x.putImageData(im, 0, 0);
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, visible: false });
  return { geo: new THREE.PlaneGeometry(13, 6).rotateX(-Math.PI / 2).translate(8.4, 0.14, 0), mat, nuit(n) { mat.visible = n > 0.03; mat.color.setRGB(0.62, 0.52, 0.36).multiplyScalar(n); } };
})();

/** Carte des lampadaires : un seul projecteur, au zénith, éclaire toute la maquette à travers une image peinte une fois.
    dessin({ rond, rect, vide }) en mètres ; taille : rayon couvert. Sols, voitures, arbres et passants reçoivent cette lumière. */
export function nappe(scene, o) {
  const T = o.px ?? (MOBILE ? 1024 : 2048), S = o.taille, c = document.createElement('canvas'), x = c.getContext('2d'), k = T / (2 * S), H = S * 10; c.width = c.height = T;
  x.fillStyle = '#000'; x.fillRect(0, 0, T, T);
  const P = (a, b) => [(a - (o.x ?? 0) + S) * k, (b - (o.z ?? 0) + S) * k], col = (h, a) => { const q = new THREE.Color(h).getStyle(THREE.SRGBColorSpace).match(/[\d.]+/g); return `rgba(${q[0]},${q[1]},${q[2]},${a})`; };
  const CH = o.couleur ?? 0xffa550;
  o.dessin({
    rond(a, b, r, f = 1, h = CH) { const [u, v] = P(a, b), g = x.createRadialGradient(u, v, 0, u, v, r * k); for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, col(h, (f * (1 - (i / 8) ** 2) ** 2).toFixed(3))); x.globalCompositeOperation = 'lighter'; x.fillStyle = g; x.fillRect(u - r * k, v - r * k, 2 * r * k, 2 * r * k); },
    rect(a, b, w, d, f = 1, flou = 4, h = CH) { x.globalCompositeOperation = 'lighter'; x.fillStyle = col(h, (f / 12).toFixed(3)); for (let i = 0; i < 12; i++) { const e = flou * (i / 11) ** 1.5, [u, v] = P(a - w / 2 - e, b - d / 2 - e); x.beginPath(); x.roundRect ? x.roundRect(u, v, (w + 2 * e) * k, (d + 2 * e) * k, e * k) : x.rect(u, v, (w + 2 * e) * k, (d + 2 * e) * k); x.fill(); } },
    vide(a, b, w, d) { const [u, v] = P(a - w / 2, b - d / 2); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; x.fillRect(u, v, w * k, d * k); },
  });
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const l = new THREE.SpotLight(0xffffff, 0, 0, Math.atan(1 / 10) * 0.995, 0.02, 0); l.map = map; l.position.set(o.x ?? 0, H, o.z ?? 0); l.target.position.set(o.x ?? 0, 0, o.z ?? 0); l.shadow.camera.far = H * 2; l.shadow.camera.near = H * 0.5;
  scene.add(l, l.target);
  return { l, maj(nuit) { l.intensity = nuit * (o.force ?? 5); } };
}

/** Miroir plan : la scène est rendue une seconde fois, en demi-définition, vue depuis l'autre côté du sol ou de l'eau. Ordinateur seulement. */
export function miroir(y, caches = [], o = {}) {
  const U = { gkMir: { value: null }, gkMM: { value: new THREE.Matrix4() }, gkMF: { value: 0 } }; if (MOBILE || Q.get('miroir') === '0') return { U, maj() {}, stop() {}, reprend() {}, force() {}, taille() {} };
  const rt = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cam = new THREE.PerspectiveCamera(), n = new THREE.Vector3(0, 1, 0), p0 = new THREE.Vector3(0, y, 0), cp = new THREE.Vector3(), v = new THREE.Vector3(), look = new THREE.Vector3(), rot = new THREE.Matrix4(), pl = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  let actif = true, part = 1; U.gkMir.value = rt.texture;
  return {
    U, taille(w, h) { rt.setSize(Math.max(64, Math.round(w * 0.5)), Math.max(64, Math.round(h * 0.5))); }, stop() { actif = false; U.gkMF.value = 0; rt.dispose(); }, reprend() { actif = true; }, force(v) { part = v; },
    maj(renderer, scene, camera) {
      if (!actif) return;
      camera.updateMatrixWorld(); cp.setFromMatrixPosition(camera.matrixWorld); if (cp.y <= y + 0.5) { U.gkMF.value = 0; return; }
      rot.extractRotation(camera.matrixWorld); v.subVectors(p0, cp).reflect(n).negate().add(p0);
      look.set(0, 0, -1).applyMatrix4(rot).add(cp); const t = look.subVectors(p0, look).reflect(n).negate().add(p0);
      cam.position.copy(v); cam.up.set(0, 1, 0).applyMatrix4(rot).reflect(n); cam.lookAt(t); cam.near = camera.near; cam.far = camera.far; cam.updateMatrixWorld();
      const M = cam.projectionMatrix.copy(camera.projectionMatrix), e = M.elements; e[8] *= -1;                       // image inversée gauche-droite : le décalage de cadrage aussi
      U.gkMM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(M).multiply(cam.matrixWorldInverse);
      pl.setFromNormalAndCoplanarPoint(n, p0).applyMatrix4(cam.matrixWorldInverse); clip.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);      // rien de ce qui est sous le miroir
      q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
      cam.projectionMatrixInverse.copy(M).invert();
      const vis = caches.map(m => m.visible), au = renderer.shadowMap.autoUpdate, cible = renderer.getRenderTarget(); caches.forEach(m => m.visible = false); renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(cible); renderer.shadowMap.autoUpdate = au; caches.forEach((m, i) => m.visible = vis[i]); U.gkMF.value = part;
    },
  };
}
/** Ajoute le miroir à une matière issue de grain() ou eau(). Sans miroir (téléphone, machine lente), elle reflète quand même le ciel de l'heure. force : part reflétée ; eclat : lumière la plus forte reflétée de jour ; flou : 0 net, 3 satiné ; rides : déformation par le relief de l'eau. */
export function reflechit(mat, mir, o = {}) {
  const av = mat.onBeforeCompile, cle = mat.customProgramCacheKey();
  mat.onBeforeCompile = s => {
    av(s); Object.assign(s.uniforms, mir.U, { gkCn: CU.nuit, gkCt: CU.top, gkCh: CU.hor, gkCb: CU.bas });
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D gkMir; uniform mat4 gkMM; uniform float gkMF, gkCn; uniform vec3 gkCt, gkCh, gkCb;')
      .replace('#include <opaque_fragment>', `if (vGkN.y > 0.5) {
          vec3 gkNw = inverseTransformDirection(normal, viewMatrix); float gkRy = max(reflect(normalize(vGkW - cameraPosition), gkNw).y, 0.0);
          vec3 gkRf = mix(gkCh, gkCt, 1.0 - exp(-gkRy * mix(3.2, 7.0, gkCn))) + gkCb * exp(-gkRy * 13.0);
          vec4 gkP4 = gkMM * vec4(vGkW, 1.0); vec2 gkUv = gkP4.xy / gkP4.w + gkNw.xz * ${(o.rides ?? 0).toFixed(3)};
          float gkCos = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), gkFz = ${(o.force ?? 0.3).toFixed(3)} + (1.0 - ${(o.force ?? 0.3).toFixed(3)}) * pow(1.0 - gkCos, 4.0);
          if (gkMF > 0.0) { vec3 gkMc = textureLod(gkMir, gkUv, ${(o.flou ?? 0).toFixed(2)}).rgb; ${o.eclat ? `gkMc *= min(1.0, mix(${o.eclat.toFixed(2)}, 9.0, gkCn) / max(max(gkMc.r, max(gkMc.g, gkMc.b)), 1e-4));` : ''} gkRf = mix(gkRf, gkMc, gkMF); }
          outgoingLight = mix(outgoingLight, gkRf * ${(o.gain ?? 1).toFixed(2)}, gkFz); }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => cle + 'm' + [o.force, o.flou, o.rides, o.gain, o.eclat].join('_');
  return mat;
}

/** Circulation : on roule à droite, à une seule vitesse par file, et les départs sont réglés pour que deux files ne se présentent jamais ensemble à un carrefour.
 *  Aucune voiture n'en traverse une autre. Feux la nuit. */
export function circulation(scene, voies, n = 40) {
  let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, V = 9;                                      // V : mètres par seconde
  const files = voies.flatMap(([x0, z0, x1, z1]) => [1, -1].map(sens => {
    const L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L, o = 1.8 * sens; return { sens, L, dx, dz, x: x0 - dz * o, z: z0 + dx * o, phi: r(), croise: [] };
  }));
  const cad = files.reduce((t, f) => t + f.L, 0) / V / (1.5 * n);                                                      // secondes entre deux places ; une sur trois reste vide
  for (const f of files) f.m = Math.max(1, Math.round(f.L / V / cad));
  for (const f of files) for (const g of files) {                                                                       // où deux files se coupent, en part de leur longueur
    const D = f.dx * g.dz - f.dz * g.dx; if (Math.abs(D) < 0.1) continue;
    const ex = g.x - f.x, ez = g.z - f.z, a = (ex * g.dz - ez * g.dx) / D / f.L, b = (ex * f.dz - ez * f.dx) / D / g.L; if (a > 0 && a < 1 && b > 0 && b < 1) f.croise.push([g, a, b]);
  }
  const passe = (f, u) => (((u * f.m - f.phi) * f.sens) % 1 + 1) % 1, ecart = f => f.croise.reduce((m, [g, a, b]) => { const d = Math.abs(passe(f, a) - passe(g, b)); return Math.min(m, d, 1 - d); }, 1);
  for (let k = 0; k < 14; k++) for (const f of files) { let mieux = ecart(f), garde = f.phi; for (let i = 0; i < 40; i++) { f.phi = r(); const e = ecart(f); if (e > mieux) { mieux = e; garde = f.phi; } } f.phi = garde; }
  const autos = files.flatMap(f => Array.from({ length: f.m }, (_, k) => ({ f, u: (k + f.phi) / f.m })));
  for (let i = autos.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [autos[i], autos[j]] = [autos[j], autos[i]]; }
  autos.length = n = Math.min(n, autos.length); let tps = 0;
  const G = geoVoiture();
  const corps = new THREE.InstancedMesh(G.corps, new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08 }), n);
  const fixes = new THREE.InstancedMesh(G.fixes, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.3 }), n);
  const fx = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, emissive: 0xfff0d0, emissiveIntensity: 0 });
  const feux = new THREE.InstancedMesh(G.feux, fx, n);
  autos.forEach((a, i) => corps.setColorAt(i, C(PEINTURES[Math.floor(r() * PEINTURES.length)])));
  corps.castShadow = fixes.castShadow = true; corps.receiveShadow = true;
  const sols = new THREE.InstancedMesh(phares.geo, phares.mat, n);
  for (const m of [corps, fixes, feux, sols]) { m.frustumCulled = false; scene.add(m); }
  const d = new THREE.Object3D();
  return {
    sols,
    maj(dt, nuit) {
      fx.emissiveIntensity = nuit * 7; phares.nuit(nuit);
      tps += dt / cad;
      autos.forEach(({ f, u }, i) => {
        const l = (((u + f.sens * tps / f.m) % 1 + 1) % 1) * f.L;
        d.position.set(f.x + f.dx * l, 0.06, f.z + f.dz * l);
        d.rotation.set(0, Math.atan2(-f.dz * f.sens, f.dx * f.sens), 0); d.scale.setScalar(Math.max(0.001, Math.min(1, l / 9, (f.L - l) / 9))); d.updateMatrix();      // au bout de la rue, la voiture ne surgit pas d'un coup
        corps.setMatrixAt(i, d.matrix); fixes.setMatrixAt(i, d.matrix); feux.setMatrixAt(i, d.matrix); sols.setMatrixAt(i, d.matrix);
      });
      corps.instanceMatrix.needsUpdate = fixes.instanceMatrix.needsUpdate = feux.instanceMatrix.needsUpdate = sols.instanceMatrix.needsUpdate = true;
    },
  };
}

/* ---------- poids lourd, navette, utilitaire, chariot élévateur, robot de transport, personne : avant vers +z ---------- */
const roue = (x, z, r = 0.46, l = 0.32) => [[new THREE.CylinderGeometry(r, r, l, 16).rotateZ(Math.PI / 2).translate(x, r, z), 0x15171b], [new THREE.CylinderGeometry(r * 0.55, r * 0.55, l + 0.02, 10).rotateZ(Math.PI / 2).translate(x, r, z), 0x9aa0a8]];
const paire = (z, x, r) => [...roue(-x, z, r), ...roue(x, z, r)];
const bx = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const FORMES = {
  camion: () => ({ l: 4.3, r: -4.46, corps: boite(2.45, 2.75, 6.5, 0.06).translate(0, 0.95, -1.2), fixes: fusion([[boite(2.35, 2.35, 1.95, 0.22).translate(0, 0.55, 3.2), 0xf2f3f4], [bx(2.1, 0.85, 0.08, 0, 2.15, 4.15), 0x11161e], [bx(2.38, 0.7, 0.9, 0, 2.15, 3.4), 0x11161e], [bx(2.1, 0.35, 0.1, 0, 0.75, 4.16), 0x2a3038], [bx(1.9, 0.3, 8, 0, 0.72, -0.3), 0x22272e], ...paire(3, 1.02), ...paire(-2.4, 1.02), ...paire(-3.5, 1.02)]) }),
  semi: () => ({ l: 7.95, r: -7.12, corps: boite(2.5, 2.9, 12, 0.06).translate(0, 1.05, -1.1), fixes: fusion([[boite(2.45, 2.95, 2.1, 0.24).translate(0, 0.55, 6.8), 0xf2f3f4], [bx(2.15, 0.95, 0.08, 0, 2.5, 7.83), 0x11161e], [bx(2.48, 0.8, 0.9, 0, 2.45, 7.1), 0x11161e], [bx(2.2, 0.5, 0.1, 0, 0.95, 7.84), 0x2a3038], [bx(1.9, 0.3, 14, 0, 0.86, 0), 0x22272e], ...paire(6.6, 1.05, 0.5), ...paire(4.4, 1.05, 0.5), ...paire(-3.4, 1.05, 0.5), ...paire(-4.6, 1.05, 0.5), ...paire(-5.8, 1.05, 0.5)]) }),
  bus: () => ({ l: 5.3, r: -5.31, corps: boite(2.5, 2.75, 10.6, 0.22).translate(0, 0.35, 0), fixes: fusion([[boite(2.55, 1.05, 9.7, 0.05).translate(0, 1.55, -0.1), 0x11161e], [bx(2.2, 1.55, 0.1, 0, 1.95, 5.28), 0x11161e], [boite(1.7, 0.32, 3.4, 0.1).translate(0, 3.05, -1), 0xdfe2e5], [boite(1.5, 0.28, 1.6, 0.1).translate(0, 3.05, 2.6), 0xdfe2e5], ...paire(3.2, 1.08), ...paire(-3.2, 1.08)]) }),
  van: () => ({ l: 2.65, r: -2.61, corps: fusion([boite(1.95, 1.95, 3.9, 0.2).translate(0, 0.4, -0.65), boite(1.9, 1.0, 1.7, 0.22).translate(0, 0.4, 1.8)]), fixes: fusion([[new THREE.BoxGeometry(1.7, 0.95, 0.08).rotateX(-0.62).translate(0, 1.76, 1.6), 0x11161e], [bx(1.98, 0.6, 0.95, 0, 1.75, 0.65), 0x11161e], ...paire(1.65, 0.86, 0.36), ...paire(-1.75, 0.86, 0.36)]) }),
};
const faites = {};
export const FIXM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.25 });
export function poidsLourd(kind, color, phare, arriere) {
  const F = faites[kind] ||= FORMES[kind](), g = new THREE.Group();
  const add = (geo, mat, x, y, z, ombre = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = ombre; m.receiveShadow = true; g.add(m); };
  add(F.corps, new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.12 }), 0, 0, 0); add(F.fixes, FIXM, 0, 0, 0);
  for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.34, 0.18, 0.08), phare, s * (kind === 'van' ? 0.72 : 0.95), 0.95, F.l, false); add(new THREE.BoxGeometry(0.2, 0.3, 0.06), arriere, s * (kind === 'van' ? 0.72 : 0.95), 1.05, F.r, false); }
  return g;
}
const cap = (r, l, x, y, z) => new THREE.CapsuleGeometry(r, l, 3, 8).translate(x, y, z);
/** personne debout, 1,75 m : pantalon sombre, gilet ou veste, casque en option */
export const geoPersonne = (haut = 0xdfe51f, casque = true) => fusion([[cap(0.085, 0.62, -0.11, 0.42, 0), 0x1f2942], [cap(0.085, 0.62, 0.11, 0.42, 0), 0x1f2942], [boite(0.44, 0.62, 0.26, 0.09).translate(0, 0.82, 0), haut], [bx(0.45, 0.05, 0.27, 0, 1.08, 0), 0xf4f5f5], [cap(0.06, 0.48, -0.27, 1.1, 0.02), 0x2b3550], [cap(0.06, 0.48, 0.27, 1.1, 0.02), 0x2b3550], [new THREE.SphereGeometry(0.115, 12, 10).translate(0, 1.6, 0), 0xc99a7c], [new THREE.SphereGeometry(casque ? 0.14 : 0.122, 12, 6, 0, 6.2832, 0, 1.5).translate(0, 1.63, 0), casque ? 0xf4f5f5 : 0x3a2e28]]);
export const geoPalette = () => {
  const L = [[bx(1.15, 0.03, 1.1, 0, 0.13, 0), 0xb89a74]]; for (const x of [-0.5, 0, 0.5]) L.push([bx(0.12, 0.12, 1.08, x, 0.06, 0), 0x9c8060]);
  for (const x of [-0.27, 0.27]) for (const z of [-0.26, 0.26]) for (const y of [0.4, 0.9]) L.push([bx(0.52, 0.485, 0.5, x, y, z), 0xffffff], [bx(0.525, 0.05, 0.505, x, y + 0.05, z), 0xe2d9cb]);
  return fusion(L);
};
/** chariot élévateur : contrepoids, arceau, mât, fourches ; conducteur assis */
export const geoChariot = (couleur = 0xd06a2c) => fusion([[boite(1.15, 0.72, 1.75, 0.14).translate(0, 0.22, -0.25), couleur], [boite(1.12, 0.62, 0.55, 0.16).translate(0, 0.3, -1.05), 0x2a3038], [boite(0.55, 0.12, 0.5, 0.04).translate(0, 0.94, -0.35), 0x1a1e25], [boite(0.5, 0.5, 0.12, 0.04).translate(0, 1, -0.62), 0x1a1e25],
  ...[[-0.5, 0.35], [0.5, 0.35], [-0.5, -0.85], [0.5, -0.85]].map(([x, z]) => [bx(0.06, 1.25, 0.06, x, 1.55, z), 0x22272e]), [bx(1.1, 0.06, 1.3, 0, 2.18, -0.25), 0x22272e],
  [bx(0.1, 2.5, 0.12, -0.36, 1.35, 0.78), 0x3a424d], [bx(0.1, 2.5, 0.12, 0.36, 1.35, 0.78), 0x3a424d], [bx(0.9, 0.5, 0.06, 0, 0.6, 0.88), 0x3a424d], [bx(0.12, 0.05, 1.15, -0.26, 0.2, 1.45), 0x4a525c], [bx(0.12, 0.05, 1.15, 0.26, 0.2, 1.45), 0x4a525c],
  ...paire(0.42, 0.55, 0.3), ...paire(-0.9, 0.5, 0.24), [boite(0.42, 0.55, 0.26, 0.09).translate(0, 1.05, -0.35), 0xdfe51f], [new THREE.SphereGeometry(0.12, 12, 10).translate(0, 1.75, -0.35), 0xc99a7c], [new THREE.SphereGeometry(0.14, 12, 6, 0, 6.2832, 0, 1.5).translate(0, 1.78, -0.35), 0xf4f5f5]]);
export const geoRobot = () => fusion([[boite(1.25, 0.3, 1.9, 0.12).translate(0, 0.06, 0), 0x22305a], [bx(1.27, 0.05, 1.92, 0, 0.2, 0), 0xdfe51f], [boite(1.1, 0.06, 1.3, 0.02).translate(0, 0.36, 0), 0x2a3038]]);

/* ---------- étiquettes : jamais l'une sur l'autre, ni coupées par un panneau. La sélection passe d'abord, puis les alertes ---------- */
export function degager(couche) {
  const rang = e => e.classList.contains('on') || e.classList.contains('parle') ? 0 : e.classList.contains('alert') ? 1 : e.classList.contains('warn') ? 2 : 3;
  const croise = (a, b, m) => a.left < b.right + m && a.right > b.left - m && a.top < b.bottom + m && a.bottom > b.top - m;
  setInterval(() => {
    if (document.hidden) return;
    const cadre = couche.getBoundingClientRect(), pris = ['#recit', '#retour', '#rail-open'].map(s => document.querySelector(s)).filter(e => e && e.offsetWidth).map(e => e.getBoundingClientRect());
    const L = [...couche.querySelectorAll('.tag')].filter(e => e.style.display !== 'none').map((e, i) => ({ e, i, b: e.getBoundingClientRect(), r: rang(e) })).sort((a, b) => a.r - b.r || a.i - b.i);
    for (let { e, b, r } of L) {
      const fait = e.gkDx || 0, dx = fait || !r ? parseFloat(getComputedStyle(e).translate) || 0 : 0, g = b.left - dx, d = b.right - dx, veut = r ? 0 : g < cadre.left + 8 ? cadre.left + 8 - g : d > cadre.right - 8 ? cadre.right - 8 - d : 0, nx = Math.abs(veut) <= b.width / 2 - 10 ? Math.round(veut) : 0;
      if (nx !== fait) { e.gkDx = nx; e.style.translate = nx + 'px'; } if (nx || dx) b = new DOMRect(g + nx, b.top, b.width, b.height);        // l'étiquette du lieu dont on parle glisse le long du bord au lieu de disparaître
      const dedans = b.left >= cadre.left + 2 && b.right <= cadre.right - 2 && b.top >= cadre.top, libre = dedans && !pris.some(p => croise(b, p, 2));
      e.classList.toggle('efface', !libre); if (libre) pris.push(b);
    }
  }, 160);
}
