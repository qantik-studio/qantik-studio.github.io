// Banc de mesure iPhone, passe 1 du moteur Gravitik (19/12/2026). PAGE TEMPORAIRE, à supprimer après les tests.
// Copie instrumentée de demos/visite-salon/visite.js : même rendu, mêmes fichiers (lus dans ../visite-salon/, jamais
// modifiés), plus les mesures : premier affichage utile, données reçues, images par seconde pendant l'orbite au doigt,
// mémoire vidéo calculée, 10 cycles vider / recharger avec détection d'un rechargement forcé par Safari, 5 minutes.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

const VERSION = "banc-1 du 19/12/2026";
const A = "../visite-salon/assets/";
const params = new URLSearchParams(location.search);
const TEX = params.get("tex") || (matchMedia("(pointer: coarse)").matches ? "2k" : "4k");   // même règle que la visite
const CLE = "gravitik-banc-1";
const COURT = params.has("court");                     // contrôle technique sur PC : durées divisées par 10
const DUREE_ORBITE = COURT ? 6 : 60, TRANCHE = COURT ? 3 : 30;

// ------------------------------------------------------------------ mémoire des essais (survit au rechargement)
function lireMemo() { try { return JSON.parse(localStorage.getItem(CLE)) || { essais: [], appareil: {} }; } catch { return { essais: [], appareil: {} }; } }
let memo = lireMemo();
memo.appareil ||= {};
let efface = false;
function ecrireMemo() { if (efface) return; try { localStorage.setItem(CLE, JSON.stringify(memo)); } catch { /* navigation privée pleine */ } }
const nav0 = performance.getEntriesByType("navigation")[0];
const essai = { court: COURT, n: (memo.essais.length || 0) + 1, date: new Date().toLocaleString("fr-FR"), tex: TEX,
                navigation: nav0 ? nav0.type : "?", incidents: [] };
if (memo.enCours) {                                     // la page s'est rechargée au milieu d'un test
  const e = memo.enCours;
  const quitte = e.quitte;                              // la page a été quittée volontairement : pas un crash
  const ou = e.test === "10 cycles" ? ` (cycle ${e.i}/10)` : e.test === "5 minutes" ? ` (vers ${e.t} s)` : "";
  const msg = quitte ? `page quittée pendant « ${e.test} »${ou} (navigation, pas un crash)`
                     : `page rechargée pendant « ${e.test} »${ou} sans avoir été quittée : crash mémoire ou rechargement forcé par Safari probable`;
  const prec = memo.essais[memo.essais.length - 1];
  if (prec) {
    prec.incidents.push(msg);
    if (e.test === "10 cycles" && !quitte) prec.cycles = { ok: false, resultat: `ÉCHEC au cycle ${e.i}/10 (page rechargée)`, detail: e.detail || [] };
    if (e.test === "5 minutes" && !quitte) prec.cinq = { ok: false, resultat: `INTERROMPU vers ${e.t} s (page rechargée)`, tranches: e.tranches || [] };
  }
  essai.incidents.push("au démarrage : " + msg);
  memo.enCours = null;
}
memo.essais.push(essai);
ecrireMemo();
const sauver = () => ecrireMemo();
// un vrai crash tue la page sans « pagehide » ; une navigation ou une fermeture le déclenche
addEventListener("pagehide", () => { if (memo.enCours) { memo.enCours.quitte = true; ecrireMemo(); } });

// ------------------------------------------------------------------ rendu (identique à la visite)
const canvas = document.getElementById("vue");
let contextePerdu = false;
canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault(); contextePerdu = true;
  essai.incidents.push(`contexte WebGL perdu à ${(performance.now() / 1000).toFixed(1)} s${memo.enCours ? " pendant « " + memo.enCours.test + " »" : ""}`);
  sauver(); afficherResultat();
});
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 200);
camera.rotation.order = "YXZ";

const plan = await (await fetch(A + "plan.json")).json();
const YEUX = plan.visite.hauteur_yeux;
const { largeur: L, profondeur: D } = plan.piece;
const reflet = await (await fetch(A + "reflet.json")).json();

// ------------------------------------------------------------------ chargement
const barre = document.querySelector("#chargement i");
const etapes = { glb: 0, sol: 0, murs: 0, meubles: 0, modeles: 0, deco: 0, ciel: 0, reflet: 0 };
const poids = { glb: 1, sol: 2, murs: 2, meubles: 2, modeles: 2, deco: 2, ciel: 1, reflet: 0.5 };
let premiereFois = true;
function avance(nom, f) {
  if (!premiereFois) return;
  etapes[nom] = f;
  let t = 0, p = 0;
  for (const k in etapes) { t += etapes[k] * poids[k]; p += poids[k]; }
  barre.style.width = `${(100 * t / p).toFixed(0)}%`;
}
const octets = {};
async function charger(url, nom) {
  const r = await fetch(url);
  const total = +r.headers.get("content-length") || 0;
  const lecteur = r.body.getReader();
  const morceaux = []; let lu = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    morceaux.push(value); lu += value.length;
    if (total) avance(nom, lu / total);
  }
  avance(nom, 1);
  octets[nom] = lu;
  return new Blob(morceaux);
}
async function texture(nom, url, retourner = false) {
  const blob = await charger(url, nom);
  const bmp = await createImageBitmap(blob, { imageOrientation: retourner ? "flipY" : "none" });
  const t = new THREE.Texture(bmp);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}
const draco = new DRACOLoader().setDecoderPath("../visite-salon/vendor/three/addons/libs/draco/gltf/").setDecoderConfig({ type: "wasm" });
draco.preload();

// matières : copies exactes de visite.js
function materielEcran(carte, texReflet) {
  const e = reflet.ecran, c = reflet.centre, P = reflet.piece;
  return new THREE.ShaderMaterial({
    uniforms: {
      carte: { value: carte }, env: { value: texReflet },
      centre: { value: new THREE.Vector3(c[0], c[2], -c[1]) },
      bmin: { value: new THREE.Vector3(0, 0, -P.profondeur) }, bmax: { value: new THREE.Vector3(P.largeur, P.hauteur, 0) },
      ecran: { value: new THREE.Vector4(e.x0 + e.bord, e.z0 + e.bord, e.x1 - e.bord, e.z1 - e.bord) },
      zAvant: { value: -e.y }, flou: { value: 1.6 }, f0: { value: 0.04 },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv; varying vec3 vPos;
      void main() {
        vUv = uv;
        vec4 p = modelMatrix * vec4(position, 1.0);
        vPos = p.xyz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D carte, env;
      uniform vec3 centre, bmin, bmax;
      uniform vec4 ecran;
      uniform float zAvant, flou, f0;
      varying vec2 vUv; varying vec3 vPos;
      void main() {
        vec3 col = texture2D(carte, vUv).rgb;
        if (vPos.z > zAvant - 0.002 && vPos.x > ecran.x && vPos.x < ecran.z && vPos.y > ecran.y && vPos.y < ecran.w) {
          vec3 V = normalize(vPos - cameraPosition);
          vec3 N = vec3(0.0, 0.0, 1.0);
          vec3 R = reflect(V, N);
          vec3 tA = (bmax - vPos) / R, tB = (bmin - vPos) / R;
          vec3 tS = max(tA, tB);
          float t = min(min(tS.x, tS.y), tS.z);
          vec3 d = normalize(vPos + R * t - centre);
          vec2 uvE = vec2(fract(atan(d.z, d.x) * 0.15915494 + 0.75), asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
          vec3 r = textureLod(env, uvE, flou).rgb;
          float F = f0 + (1.0 - f0) * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
          col = col * (1.0 - F) + r * F;
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
function materielLaque(carte, texReflet, f0, flou) {
  const c = reflet.centre, P = reflet.piece;
  return new THREE.ShaderMaterial({
    uniforms: {
      carte: { value: carte }, env: { value: texReflet },
      centre: { value: new THREE.Vector3(c[0], c[2], -c[1]) },
      bmin: { value: new THREE.Vector3(0, 0, -P.profondeur) }, bmax: { value: new THREE.Vector3(P.largeur, P.hauteur, 0) },
      flou: { value: flou }, f0: { value: f0 },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv; varying vec3 vPos; varying vec3 vN;
      void main() {
        vUv = uv;
        vec4 p = modelMatrix * vec4(position, 1.0);
        vPos = p.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D carte, env;
      uniform vec3 centre, bmin, bmax;
      uniform float flou, f0;
      varying vec2 vUv; varying vec3 vPos; varying vec3 vN;
      void main() {
        vec3 col = texture2D(carte, vUv).rgb;
        vec3 V = normalize(vPos - cameraPosition);
        vec3 N = normalize(vN); if (dot(N, V) > 0.0) N = -N;
        vec3 R = reflect(V, N);
        vec3 tA = (bmax - vPos) / R, tB = (bmin - vPos) / R;
        vec3 tS = max(tA, tB);
        float t = max(min(min(tS.x, tS.y), tS.z), 0.0);
        vec3 d = normalize(vPos + R * t - centre);
        vec2 uvE = vec2(fract(atan(d.z, d.x) * 0.15915494 + 0.75), asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
        vec3 r = textureLod(env, uvE, flou).rgb;
        r += 3.0 * pow(r, vec3(5.0));
        float F = f0 + (1.0 - f0) * 0.8 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
        gl_FragColor = vec4(col * (1.0 - F) + r * F, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
function materielLueur(o, lueur) {
  o.updateWorldMatrix(true, false);
  const boite = new THREE.Box3().setFromObject(o);
  const centre = boite.getCenter(new THREE.Vector3());
  return new THREE.ShaderMaterial({
    uniforms: { teinte: { value: new THREE.Color(lueur) }, centre: { value: centre },
                yMin: { value: boite.min.y }, yMax: { value: boite.max.y } },
    vertexShader: "varying vec3 vPos; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vPos = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
    fragmentShader: `uniform vec3 teinte; uniform vec3 centre; uniform float yMin, yMax; varying vec3 vPos;
      void main() {
        vec3 n = normalize((vPos - centre) * vec3(1.0, 0.45, 1.0));
        float f = clamp(dot(n, normalize(cameraPosition - vPos)), 0.0, 1.0);
        f = f * f * (3.0 - 2.0 * f);
        float h = clamp((vPos.y - yMin) / max(yMax - yMin, 1e-3), 0.0, 1.0);
        float bas = 0.80 + 0.35 * (1.0 - h);
        float bord = 0.18 * (smoothstep(0.10, 0.0, h) + smoothstep(0.92, 1.0, h));
        vec3 c = teinte * (0.36 + 0.82 * f) * bas;
        c = mix(c, vec3(1.0, 0.88, 0.66), 0.30 * f * f + bord);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
const LAQUES = /^(Chaise \d|Fauteuil|Guéridon tulipe)$/;

// une scène chargée : sa racine, ses textures et ses sols (pour vider proprement)
let courante = null;
async function chargerScene() {
  const suffixe = TEX === "2k" ? "_2k" : "";
  const [glbBlob, texSol, texMurs, texMeubles, texModeles, texDeco, texCiel, texReflet] = await Promise.all([
    charger(A + "salon.glb", "glb"),
    texture("sol", `${A}sol${suffixe}.webp`),
    texture("murs", `${A}murs${suffixe}.webp`),
    texture("meubles", `${A}meubles${suffixe}.webp`),
    texture("modeles", `${A}modeles${suffixe}.webp`),
    texture("deco", `${A}deco${suffixe}.webp`),
    texture("ciel", `${A}ciel${suffixe}.webp`, true),
    texture("reflet", A + "reflet.webp", true),
  ]);
  const tDonnees = performance.now();
  const gltf = await new GLTFLoader().setDRACOLoader(draco).parseAsync(await glbBlob.arrayBuffer(), "");
  texCiel.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = texCiel;
  scene.backgroundRotation.set(0, 90 * Math.PI / 180, 0);
  texReflet.mapping = THREE.EquirectangularReflectionMapping;
  const atlas = { web_sol: texSol, web_murs: texMurs, web_meubles: texMeubles, web_modeles: texModeles, web_deco: texDeco };
  const sols = [];
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const nomMat = o.material.name;
    const lueur = o.userData.lueur || (o.parent && o.parent.userData.lueur);
    if (lueur) o.material = materielLueur(o, lueur);
    else if (o.name === "Téléviseur" && atlas[nomMat]) o.material = materielEcran(atlas[nomMat], texReflet);
    else if (LAQUES.test(o.name) && atlas[nomMat]) o.material = materielLaque(atlas[nomMat], texReflet, 0.06, 1.0);
    else if (atlas[nomMat]) o.material = new THREE.MeshBasicMaterial({ map: atlas[nomMat] });
    else {
      o.material = new THREE.MeshBasicMaterial({ color: 0xdfe8ee, transparent: true, opacity: 0.04, depthWrite: false,
                                                 envMap: texCiel, reflectivity: 0.05, side: THREE.DoubleSide });
      o.renderOrder = 2;
    }
    o.matrixAutoUpdate = false; o.updateMatrix();
    if (o.name === "Sol" || o.name === "Tapis") sols.push(o);
  });
  scene.add(gltf.scene);
  courante = { racine: gltf.scene, textures: [texSol, texMurs, texMeubles, texModeles, texDeco, texCiel, texReflet], sols, tDonnees };
  return courante;
}
function viderScene() {
  if (!courante) return;
  scene.remove(courante.racine);
  scene.background = null;
  const mats = new Set();
  courante.racine.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m));
  });
  mats.forEach((m) => m.dispose());
  for (const t of courante.textures) { t.dispose(); if (t.image && t.image.close) t.image.close(); }
  renderer.renderLists.dispose();
  courante = null;
}

// ------------------------------------------------------------------ mémoire vidéo calculée (estimation, pas une mesure)
function memoireVideo() {
  let tex = 0, geo = 0;
  if (courante) {
    for (const t of courante.textures) {
      const w = t.image ? t.image.width : 0, h = t.image ? t.image.height : 0;
      tex += w * h * 4 * (t.generateMipmaps ? 4 / 3 : 1);            // RGBA 8 bits par canal + mipmaps
    }
    const vues = new Set();
    courante.racine.traverse((o) => {
      if (!o.isMesh || vues.has(o.geometry)) return;
      vues.add(o.geometry);
      for (const a of Object.values(o.geometry.attributes)) geo += a.array.byteLength;
      if (o.geometry.index) geo += o.geometry.index.array.byteLength;
    });
  }
  const gl = renderer.getContext();
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  const ech = gl.getParameter(gl.SAMPLES) || 1;
  // affichage : couleur 4 o + profondeur/stencil 4 o par échantillon, plus le tampon résolu et celui du compositeur
  const tampons = w * h * (ech * 8 + 4 + 4);
  return { tex: tex / 1e6, geo: geo / 1e6, tampons: tampons / 1e6, total: (tex + geo + tampons) / 1e6, w, h, ech };
}

// ------------------------------------------------------------------ données reçues (Resource Timing)
function bilanReseau() {
  const res = performance.getEntriesByType("resource");
  let transfert = 0, encode = 0, decode = 0, cache = 0, sansTaille = 0;
  const liste = nav0 ? [nav0, ...res] : res;
  for (const r of liste) {
    transfert += r.transferSize || 0; encode += r.encodedBodySize || 0; decode += r.decodedBodySize || 0;
    if (!r.transferSize && r.decodedBodySize) cache++;
    if (!r.transferSize && !r.encodedBodySize) sansTaille++;
  }
  const lus = Object.values(octets).reduce((a, b) => a + b, 0);
  return { n: liste.length, transfert: transfert / 1e6, encode: encode / 1e6, decode: decode / 1e6, cache, sansTaille, lus: lus / 1e6 };
}

// ------------------------------------------------------------------ obstacles et déplacements (comme la visite)
const obstacles = [];
const marge = 0.28;
for (const m of plan.mobilier) {
  if (["tapis", "tableau", "suspension_anneau", "suspension_repas"].includes(m.id)) continue;
  let r;
  if (m.d) r = m.d / 2 + (m.chaises ? 0.35 : 0);
  else if (m.l) r = Math.hypot(m.l, m.p) / 2;
  else r = m.id === "plante" ? 0.45 : 0.25;
  obstacles.push({ x: m.x, y: m.y, r: r + marge, haut: (m.h || 0) > 1.2 });
}
const MUR = 0.35;
const libre = (x, y) => !(x < MUR || x > L - MUR || y < MUR || y > D - MUR) && obstacles.every((o) => Math.hypot(x - o.x, y - o.y) > o.r);
function rapprocher(x, y) {
  if (libre(x, y)) return [x, y];
  for (let rr = 0.1; rr < 3; rr += 0.1)
    for (let a = 0; a < 6.283; a += 0.2) {
      const px = x + rr * Math.cos(a), py = y + rr * Math.sin(a);
      if (libre(px, py)) return [px, py];
    }
  return null;
}
function croiseHaut(ax, ay, bx, by) {
  for (const o of obstacles) {
    if (!o.haut) continue;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.y - ay) * dy) / l2));
    if (Math.hypot(ax + t * dx - o.x, ay + t * dy - o.y) < o.r - 0.05) return o;
  }
  return null;
}
const etat = { x: 0, y: 0, lacet: 0, tangage: -0.08 };
function poser() { camera.position.set(etat.x, YEUX, -etat.y); camera.rotation.set(etat.tangage, -etat.lacet, 0); }
const lisse = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
let vol = null;
function allerA(x, y, lacet = null) {
  const depart = { ...etat };
  const pts = [[depart.x, depart.y]];
  const o = croiseHaut(depart.x, depart.y, x, y);
  if (o) {
    const dx = x - depart.x, dy = y - depart.y, l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l, ny = dx / l;
    const cote = ((o.x - depart.x) * nx + (o.y - depart.y) * ny) > 0 ? -1 : 1;
    const c = rapprocher(o.x + cote * nx * (o.r + 0.15), o.y + cote * ny * (o.r + 0.15));
    if (c) pts.push(c);
  }
  pts.push([x, y]);
  let longueur = 0;
  for (let i = 1; i < pts.length; i++) longueur += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const dl = lacet === null ? 0 : ((lacet - depart.lacet + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const duree = Math.max(0.7, Math.min(2.6, 0.45 + longueur * 0.42 + Math.abs(dl) * 0.25));
  vol = { t0: performance.now(), duree, pts, longueur, depart, dl, dt: lacet === null ? 0 : -0.08 - depart.tangage };
}
function avancerVol(maintenant) {
  if (!vol) return;
  const t = Math.min(1, (maintenant - vol.t0) / 1000 / vol.duree);
  const k = lisse(t);
  let reste = k * vol.longueur;
  for (let i = 1; i < vol.pts.length; i++) {
    const [ax, ay] = vol.pts[i - 1], [bx, by] = vol.pts[i];
    const seg = Math.hypot(bx - ax, by - ay);
    if (reste <= seg || i === vol.pts.length - 1) { const f = seg ? Math.min(1, reste / seg) : 1; etat.x = ax + (bx - ax) * f; etat.y = ay + (by - ay) * f; break; }
    reste -= seg;
  }
  etat.lacet = vol.depart.lacet + vol.dl * k;
  etat.tangage = vol.depart.tangage + vol.dt * k;
  if (t >= 1) vol = null;
}
const nav = document.getElementById("points");
const boutons = plan.visite.points.map((p, i) => {
  const b = document.createElement("button");
  b.type = "button"; b.textContent = p.nom; b.setAttribute("aria-pressed", "false");
  b.addEventListener("click", () => { allerA(p.x, p.y, p.regard * Math.PI / 180); marquer(i); });
  nav.appendChild(b);
  return b;
});
function marquer(i) { boutons.forEach((b, j) => b.setAttribute("aria-pressed", String(i === j))); }
const p0 = plan.visite.points[1] || plan.visite.points[0];
etat.x = p0.x; etat.y = p0.y; etat.lacet = p0.regard * Math.PI / 180;
marquer(plan.visite.points.indexOf(p0));
poser();

const ray = new THREE.Raycaster();
const souris = new THREE.Vector2();
function solSous(cx, cy) {
  if (!courante) return null;
  const r = canvas.getBoundingClientRect();
  souris.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(souris, camera);
  const tout = ray.intersectObjects(courante.racine.children, true);
  if (!tout.length || !courante.sols.includes(tout[0].object)) return null;
  const p = tout[0].point;
  return { x: p.x, y: -p.z };
}
let tir = null;
canvas.addEventListener("pointerdown", (e) => {
  try { canvas.setPointerCapture(e.pointerId); } catch { /* événement sans pointeur réel */ }
  tir = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), bouge: false };
  if (orbite && !orbite.t0) { orbite.t0 = performance.now(); }
});
canvas.addEventListener("pointermove", (e) => {
  if (!tir || e.pointerId !== tir.id) return;
  const dx = e.clientX - tir.x, dy = e.clientY - tir.y;
  if (Math.hypot(e.clientX - tir.x0, e.clientY - tir.y0) > 6) { tir.bouge = true; canvas.classList.add("tire"); }
  if (tir.bouge) {
    const k = (camera.fov * Math.PI / 180) / canvas.clientHeight;
    etat.lacet -= dx * k; etat.tangage = Math.max(-1.2, Math.min(1.0, etat.tangage + dy * k));
    vol && (vol.depart.lacet -= dx * k);
  }
  tir.x = e.clientX; tir.y = e.clientY;
});
canvas.addEventListener("pointerup", (e) => {
  if (!tir || e.pointerId !== tir.id) return;
  canvas.classList.remove("tire");
  if (!tir.bouge && performance.now() - tir.t < 450) {
    const s = solSous(e.clientX, e.clientY);
    const c = s && rapprocher(s.x, s.y);
    if (c) { allerA(c[0], c[1]); marquer(-1); }
  }
  tir = null;
});
canvas.addEventListener("pointercancel", () => { tir = null; canvas.classList.remove("tire"); });
function cadrer() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const vfov = 2 * Math.atan(Math.tan(75 * Math.PI / 360) / camera.aspect) * 180 / Math.PI;
  camera.fov = Math.max(50, Math.min(78, vfov));
  camera.updateProjectionMatrix();
}
addEventListener("resize", cadrer);
cadrer();

// ------------------------------------------------------------------ statistiques
const mediane = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const centile = (a, q) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * q))]; };
const ips = (ms) => (1000 / ms);
const f0 = (x) => Number.isFinite(x) ? x.toFixed(0) : "?";
const f1 = (x) => Number.isFinite(x) ? x.toFixed(1).replace(".", ",") : "?";
const f2 = (x) => Number.isFinite(x) ? x.toFixed(2).replace(".", ",") : "?";

// ------------------------------------------------------------------ tests
const etatEl = document.getElementById("etat");
function annonce(txt) { etatEl.textContent = txt; etatEl.style.display = txt ? "block" : "none"; }
const panneau = document.getElementById("banc");
const ouvrirPanneau = (o) => panneau.classList.toggle("ouvert", o);
document.getElementById("ouvrir").onclick = () => ouvrirPanneau(!panneau.classList.contains("ouvert"));
document.getElementById("fermer").onclick = () => ouvrirPanneau(false);
let occupe = true;                                     // tests bloqués jusqu'au premier affichage

// 1. orbite au doigt : 60 s à partir du premier contact, images comptées seulement quand le doigt est posé
let orbite = null;
document.getElementById("t-orbite").onclick = () => {
  if (occupe) return;
  occupe = true; ouvrirPanneau(false);
  orbite = { sous: [], tous: [] };
  annonce(`Orbite : posez le doigt et faites tourner la vue sans arrêt pendant ${DUREE_ORBITE} s`);
};
function finOrbite() {
  const o = orbite; orbite = null; occupe = false;
  essai.orbite = { n: o.sous.length, med: ips(mediane(o.sous)), pire: Math.max(...o.sous), p95: centile(o.sous, 0.95),
                   lentes: 100 * o.sous.filter((d) => d > 20).length / Math.max(1, o.sous.length),
                   medTout: ips(mediane(o.tous)) };
  sauver(); annonce("Orbite terminée"); setTimeout(() => annonce(""), 2500);
  afficherResultat(); ouvrirPanneau(true);
}

// 2. dix cycles vider / recharger
document.getElementById("t-cycles").onclick = async () => {
  if (occupe) return;
  occupe = true; ouvrirPanneau(false);
  const detail = [];
  for (let i = 1; i <= 10 && !contextePerdu; i++) {
    memo.enCours = { test: "10 cycles", i, detail }; sauver();
    annonce(`Cycle ${i}/10 : vider puis recharger la scène`);
    const t = performance.now();
    viderScene();
    await new Promise((r) => requestAnimationFrame(r));
    await chargerScene();
    for (let k = 0; k < 20; k++) await new Promise((r) => requestAnimationFrame(r));
    const m = memoireVideo();
    detail.push({ i, ms: Math.round(performance.now() - t), tex: renderer.info.memory.textures,
                  geo: renderer.info.memory.geometries, prog: renderer.info.programs.length, mo: +m.total.toFixed(1) });
  }
  memo.enCours = null;
  const ok = detail.length === 10 && !contextePerdu;
  essai.cycles = { ok, resultat: ok ? "10/10 sans rechargement ni perte du contexte WebGL" : `arrêt au cycle ${detail.length}/10 (contexte WebGL perdu)`, detail };
  sauver(); occupe = false; annonce(""); afficherResultat(); ouvrirPanneau(true);
};

// 3. cinq minutes en continu : la vue tourne seule, images par seconde par tranche de 30 s
let cinq = null, verrou = null;
document.getElementById("t-cinq").onclick = async () => {
  if (occupe) return;
  occupe = true; ouvrirPanneau(false);
  try { verrou = await navigator.wakeLock?.request("screen"); } catch { verrou = null; }
  cinq = { t0: performance.now(), tranches: [], cur: [], debutTranche: 0, verrou: !!verrou };
  annonce("5 minutes : ne touchez à rien, gardez l'écran allumé");
};
function trancheCinq(fin) {
  const c = cinq;
  c.tranches.push({ de: c.debutTranche, a: fin, med: +ips(mediane(c.cur)).toFixed(1), pire: Math.round(Math.max(...c.cur)) });
  c.cur = []; c.debutTranche = fin;
  memo.enCours = { test: "5 minutes", t: fin, tranches: c.tranches }; sauver();
}
function finCinq(interrompu) {
  const c = cinq; cinq = null; occupe = false; memo.enCours = null;
  try { verrou && verrou.release(); } catch { /* rien */ }
  const tr = c.tranches;
  const deb = tr[0], fin = tr[tr.length - 1];
  essai.cinq = { ok: !interrompu && tr.length === 10,
                 resultat: interrompu ? `INTERROMPU vers ${tr.length * TRANCHE} s (${interrompu})` : "5 min complètes",
                 tranches: tr, baisse: deb && fin ? 100 * (fin.med - deb.med) / deb.med : NaN, verrou: c.verrou };
  sauver(); annonce(""); afficherResultat(); ouvrirPanneau(true);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden && cinq) finCinq("écran verrouillé ou appli quittée");
  if (document.hidden && orbite) { orbite = null; occupe = false; essai.incidents.push("orbite interrompue (page cachée)"); sauver(); }
});

// ------------------------------------------------------------------ résultat à copier
const champs = { modele: "f-modele", ios: "f-ios", reseau: "f-reseau", eco: "f-eco", batterie: "f-batterie", chaleur: "f-chaleur" };
const PAR_ESSAI = ["reseau", "eco", "batterie", "chaleur"];
for (const [k, id] of Object.entries(champs)) {
  const el = document.getElementById(id);
  el.value = PAR_ESSAI.includes(k) ? (essai[k] || "") : (memo.appareil[k] || "");
  el.addEventListener("input", () => { if (PAR_ESSAI.includes(k)) essai[k] = el.value; else memo.appareil[k] = el.value; sauver(); afficherResultat(); });
  el.addEventListener("change", () => el.dispatchEvent(new Event("input")));
}
function texteEssai(e) {
  const l = [];
  l.push(`--- Essai ${e.n}${e.court ? " (MODE COURT, contrôle technique, ne compte pas)" : ""} · ${e.date} · réseau ${e.reseau || "NON INDIQUÉ"} · textures ${e.tex} · navigation ${e.navigation}`);
  if (e.affichage) {
    const a = e.affichage;
    l.push(`Premier affichage utile : ${f0(a.utile)} ms (HTML reçu ${f0(a.html)} ms, données reçues ${f0(a.donnees)} ms, scène prête ${f0(a.prete)} ms)`);
  } else l.push("Premier affichage utile : non atteint");
  if (e.reseauBilan) {
    const r = e.reseauBilan;
    const t = r.transfert > 0 ? `${f2(r.transfert)} Mo transférés (en-têtes compris)` : "taille transférée non fournie par le navigateur";
    l.push(`Reçu : ${t} · corps encodés ${f2(r.encode)} Mo · décodés ${f2(r.decode)} Mo · ${r.n} fichiers dont ${r.cache} depuis le cache · lus par la visite ${f2(r.lus)} Mo`);
  }
  if (e.memoire) {
    const m = e.memoire;
    l.push(`Mémoire vidéo calculée : ${f0(m.total)} Mo (textures ${f0(m.tex)}, géométrie ${f1(m.geo)}, tampons d'affichage ${f0(m.tampons)} pour ${m.w}×${m.h}, ${m.ech} échantillons)`);
  }
  if (e.repos) l.push(`Affichage au repos : ${f0(e.repos)} i/s`);
  if (e.orbite) {
    const o = e.orbite;
    l.push(`Orbite au doigt ${e.court ? 6 : 60} s : ${o.n} images sous le doigt · médiane ${f0(o.med)} i/s · pire image ${f0(o.pire)} ms · 95e centile ${f1(o.p95)} ms · ${f1(o.lentes)} % au-delà de 20 ms`);
  } else l.push("Orbite au doigt : pas faite");
  if (e.cycles) {
    const c = e.cycles, d = c.detail || [];
    const a = d[0], z = d[d.length - 1];
    const plage = d.length ? `durée ${Math.min(...d.map((x) => x.ms))}–${Math.max(...d.map((x) => x.ms))} ms · textures three.js ${a.tex}→${z.tex} · géométries ${a.geo}→${z.geo} · programmes ${a.prog}→${z.prog} · mémoire calculée ${f0(a.mo)}→${f0(z.mo)} Mo` : "";
    l.push(`10 cycles : ${c.resultat}${plage ? " · " + plage : ""}`);
  } else l.push("10 cycles : pas faits");
  if (e.cinq) {
    const c = e.cinq, t = c.tranches || [];
    const deb = t[0], fin = t[t.length - 1];
    l.push(`5 minutes : ${c.resultat}${deb ? ` · ${deb.de}–${deb.a} s ${f0(deb.med)} i/s → ${fin.de}–${fin.a} s ${f0(fin.med)} i/s (${f1(c.baisse)} %) · pire image ${Math.max(...t.map((x) => x.pire))} ms` : ""} · écran maintenu allumé par la page : ${c.verrou ? "oui" : "non"}`);
    if (t.length) l.push(`  tranches de 30 s (i/s médiane) : ${t.map((x) => f0(x.med)).join(" ")}`);
  } else l.push("5 minutes : pas fait");
  l.push(`Économie d'énergie : ${e.eco || "?"} · batterie au début : ${e.batterie || "?"} % · chaleur après 5 min : ${e.chaleur || "?"}`);
  l.push(`Incidents : ${e.incidents.length ? e.incidents.join(" ; ") : "aucun"}`);
  return l.join("\n");
}
let infoAppareil = "";
function texteComplet() {
  const ap = memo.appareil;
  return [`BANC GRAVITIK passe 1 (${VERSION}) · ${location.pathname}`,
          `iPhone : ${ap.modele || "NON INDIQUÉ"} · iOS : ${ap.ios || "NON INDIQUÉ"}`,
          infoAppareil,
          ...memo.essais.filter((e) => e.affichage || e.incidents.length).map(texteEssai)].join("\n");
}
const zone = document.getElementById("resultat");
function afficherResultat() { zone.value = texteComplet(); }
document.getElementById("copier").onclick = async () => {
  const t = texteComplet();
  try { await navigator.clipboard.writeText(t); annonce("Résultat copié"); }
  catch { zone.focus(); zone.select(); zone.setSelectionRange(0, t.length); document.execCommand("copy"); annonce("Résultat sélectionné : copiez-le"); }
  setTimeout(() => annonce(""), 2000);
};
document.getElementById("effacer").onclick = () => {
  if (!confirm("Effacer tous les essais enregistrés sur ce téléphone ?")) return;
  efface = true; localStorage.removeItem(CLE); location.reload();
};

// ------------------------------------------------------------------ premier chargement
const direct = document.getElementById("direct");
memo.enCours = { test: "chargement initial" }; sauver();
await chargerScene();
const tPrete = performance.now();
premiereFois = false;
renderer.compile(scene, camera);

let derniere = performance.now(), nImages = 0, repos = [];
const recentes = [];
function boucle(t) {
  const brut = t - derniere; derniere = t;
  const dt = Math.min(0.05, brut / 1000);
  if (nImages === 1 && !essai.affichage) {
    // image suivant le premier rendu : la première image de la scène vient d'être présentée = premier affichage utile
    memo.enCours = null;
    const gl = renderer.getContext();
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    infoAppareil = `Écran ${screen.width}×${screen.height} ×${devicePixelRatio} · rendu ×${renderer.getPixelRatio()} → ${gl.drawingBufferWidth}×${gl.drawingBufferHeight} · GPU ${gpu} · texture max ${gl.getParameter(gl.MAX_TEXTURE_SIZE)} · ${navigator.userAgent}`;
    essai.affichage = { utile: t, html: nav0 ? nav0.responseEnd : NaN, donnees: courante.tDonnees, prete: tPrete };
    essai.reseauBilan = bilanReseau();
    essai.memoire = memoireVideo();
    sauver();
    occupe = false;
    afficherResultat();
    ouvrirPanneau(true);
  }
  if (repos !== null && !occupe && essai.affichage) { repos.push(brut); if (repos.length >= 90) { essai.repos = ips(mediane(repos.slice(10))); repos = null; sauver(); afficherResultat(); } }
  if (cinq) {
    etat.lacet += 0.25 * dt;                         // un tour en 25 s
    cinq.cur.push(brut);
    const s = Math.floor((t - cinq.t0) / 1000);
    if (s >= cinq.debutTranche + TRANCHE) trancheCinq(cinq.debutTranche + TRANCHE);
    if (cinq && cinq.tranches.length >= 10) finCinq(null);
    else if (cinq) annonce(`5 minutes : ${Math.max(0, 10 * TRANCHE - s)} s restantes · ne touchez à rien`);
  }
  if (orbite && orbite.t0) {
    orbite.tous.push(brut);
    if (tir && tir.bouge) orbite.sous.push(brut);
    const reste = DUREE_ORBITE - (t - orbite.t0) / 1000;
    annonce(`Orbite : ${Math.max(0, Math.ceil(reste))} s · gardez le doigt en mouvement`);
    if (reste <= 0) finOrbite();
  }
  avancerVol(t); poser();
  renderer.render(scene, camera);
  if (++nImages === 1) document.getElementById("chargement").classList.add("fini");   // comme la visite
  recentes.push(brut); if (recentes.length > 60) recentes.shift();
  const moy = recentes.reduce((a, b) => a + b, 0) / recentes.length;
  direct.textContent = `${f0(ips(moy))} i/s  pire ${f0(Math.max(...recentes))} ms\nprêt en ${f1(essai.affichage ? essai.affichage.utile / 1000 : NaN)} s  tex ${TEX}`;
  requestAnimationFrame(boucle);
}
requestAnimationFrame(boucle);
