// Visite du salon : scène dont la lumière est précalculée dans les textures (Cycles), affichée sans éclairage temps réel.
// Repère du plan : x vers l'est, y vers le nord (mètres). Repère three.js : (x, hauteur, -y).
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

const params = new URLSearchParams(location.search);
const MESURE = params.has("mesure");
const TEX = params.get("tex") || (matchMedia("(pointer: coarse)").matches ? "2k" : "4k");

const canvas = document.getElementById("vue");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;          // l'étalonnage (AgX) est déjà dans les textures

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 200);
camera.rotation.order = "YXZ";

const plan = await (await fetch("./assets/plan.json")).json();
const YEUX = plan.visite.hauteur_yeux;
const { largeur: L, profondeur: D } = plan.piece;

// ------------------------------------------------------------------ chargement
const barre = document.querySelector("#chargement i");
const etapes = { glb: 0, sol: 0, murs: 0, meubles: 0, modeles: 0, deco: 0, ciel: 0, reflet: 0 };
const poids = { glb: 1, sol: 2, murs: 2, meubles: 2, modeles: 2, deco: 2, ciel: 1, reflet: 0.5 };
function avance(nom, f) {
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
  // une ImageBitmap ignore texture.flipY : le sens se choisit au décodage (glTF : non retournée ; panorama : retourné)
  const bmp = await createImageBitmap(blob, { imageOrientation: retourner ? "flipY" : "none" });
  const t = new THREE.Texture(bmp);
  t.flipY = false;                                    // convention glTF
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}
// maillage compressé en Draco (décodeur wasm, 250 ko, chargé en parallèle des textures)
const draco = new DRACOLoader().setDecoderPath("./vendor/three/addons/libs/draco/gltf/").setDecoderConfig({ type: "wasm" });
draco.preload();
const t0 = performance.now();
const suffixe = TEX === "2k" ? "_2k" : "";
const [glbBlob, texSol, texMurs, texMeubles, texModeles, texDeco, texCiel, texReflet, reflet] = await Promise.all([
  charger("./assets/salon.glb", "glb"),
  texture("sol", `./assets/sol${suffixe}.webp`),
  texture("murs", `./assets/murs${suffixe}.webp`),
  texture("meubles", `./assets/meubles${suffixe}.webp`),
  texture("modeles", `./assets/modeles${suffixe}.webp`),
  texture("deco", `./assets/deco${suffixe}.webp`),
  texture("ciel", `./assets/ciel${suffixe}.webp`, true),
  texture("reflet", "./assets/reflet.webp", true),
  fetch("./assets/reflet.json").then((r) => r.json()),
]);
const gltf = await new GLTFLoader().setDRACOLoader(draco).parseAsync(await glbBlob.arrayBuffer(), "");
const tChargement = performance.now() - t0;

// ciel et mer lointains : panorama rendu depuis le centre de la pièce
texCiel.mapping = THREE.EquirectangularReflectionMapping;
scene.background = texCiel;
// Les panoramas viennent d'une caméra Blender tournée vers le nord (centre de l'image = nord) ; three.js met l'est au
// centre : quart de tour mesuré le 13/12 (regard au sud = baie seulement avec +90°)
scene.backgroundRotation.set(0, Number(params.get("cielrot") ?? 90) * Math.PI / 180, 0);

const atlas = { web_sol: texSol, web_murs: texMurs, web_meubles: texMeubles, web_modeles: texModeles, web_deco: texDeco };

// Écran de la télé : la lumière précalculée (noir mat) + le reflet de la pièce, comme une dalle de verre (Fresnel,
// 4 % de face). Le reflet vient d'un panorama Cycles pris devant l'écran, projeté sur la boîte de la pièce : il glisse
// avec la parallaxe des murs quand on se déplace. Seule la face avant, bord de 12 mm exclu, reçoit le reflet.
texReflet.mapping = THREE.EquirectangularReflectionMapping;
texReflet.generateMipmaps = true; texReflet.minFilter = THREE.LinearMipmapLinearFilter;
function materielEcran(carte) {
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
          vec2 uvE = vec2(fract(atan(d.z, d.x) * 0.15915494 + 0.75), asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);   // nord au centre (Blender)
          vec3 r = textureLod(env, uvE, flou).rgb;
          float F = f0 + (1.0 - f0) * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
          col = col * (1.0 - F) + r * F;
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
// Laques (Panton, fauteuil coque, guéridon) : lumière précalculée + reflet de la pièce et de la baie, avec un Fresnel
// et un léger flou (jury v9 et v10, P2 : chaises « mates et veloutées au lieu de laquées »). Même panorama projeté sur
// la boîte de la pièce que l'écran de la télé, mais avec la normale de chaque point.
function materielLaque(carte, f0, flou) {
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
        r += 3.0 * pow(r, vec3(5.0));   // panorama en basse dynamique : on rend aux vitres leur éclat (reflet net d'une laque)
        float F = f0 + (1.0 - f0) * 0.8 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
        gl_FragColor = vec4(col * (1.0 - F) + r * F, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
const LAQUES = /^(Chaise \d|Fauteuil|Guéridon tulipe)$/;
const sols = [];
gltf.scene.traverse((o) => {
  if (!o.isMesh) return;
  const nomMat = o.material.name;
  const lueur = o.userData.lueur || (o.parent && o.parent.userData.lueur);
  if (lueur) {
    // lampe allumée : sa couleur (mesurée sur le rendu Cycles), plus claire face au regard et plus sombre sur les bords,
    // comme un verre ou un abat-jour éclairé de l'intérieur ; l'éclairage qu'elle donne est déjà dans les atlas
    // Modelé (jury v9 : abat-jour encore en aplat) : normale radiale depuis le centre de la lampe, lisse sur tout l'objet
    // (globe, champignon, abat-jour sont des volumes de révolution) au lieu de la normale de chaque facette.
    // Jury v10 (P2-5) : abat-jour du lampadaire encore uniforme de haut en bas. Ajouts : cœur plus chaud et plus clair
    // face au regard (l'ampoule vue à travers le tissu), bas plus lumineux que le haut (la lumière sort par le bas), et
    // liseré clair sur les deux bords ouverts.
    o.updateWorldMatrix(true, false);
    const boite = new THREE.Box3().setFromObject(o);
    const centre = boite.getCenter(new THREE.Vector3());
    o.material = new THREE.ShaderMaterial({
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
  } else if (o.name === "Téléviseur" && atlas[nomMat]) {
    o.material = materielEcran(atlas[nomMat]);
  } else if (LAQUES.test(o.name) && atlas[nomMat] && !params.has("sanslaque")) {
    o.material = materielLaque(atlas[nomMat], 0.06, 1.0);
  } else if (atlas[nomMat]) {
    o.material = new THREE.MeshBasicMaterial({ map: atlas[nomMat] });
  } else {
    // vitrage : très léger voile et reflet du ciel
    o.material = new THREE.MeshBasicMaterial({ color: 0xdfe8ee, transparent: true, opacity: 0.04, depthWrite: false,
                                               envMap: texCiel, reflectivity: 0.05, side: THREE.DoubleSide });
    o.renderOrder = 2;
  }
  o.matrixAutoUpdate = false; o.updateMatrix();
  if (o.name === "Sol" || o.name === "Tapis") sols.push(o);
});
scene.add(gltf.scene);
if (params.has("refletfond")) { scene.background = texReflet; gltf.scene.visible = params.get("refletfond") !== "seul"; }
if (params.has("fondrouge")) scene.background = new THREE.Color(1, 0, 0);   // contrôle : ce qu'on voit à travers les jointures
scene.matrixWorldAutoUpdate = true;

// ------------------------------------------------------------------ obstacles (d'après le plan)
// cercles (x, y, rayon) où l'œil ne peut pas se poser ; « haut » = assez haut pour gêner le passage à hauteur d'yeux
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
function libre(x, y) {
  if (x < MUR || x > L - MUR || y < MUR || y > D - MUR) return false;
  return obstacles.every((o) => Math.hypot(x - o.x, y - o.y) > o.r);
}
function rapprocher(x, y) {                        // point libre le plus proche (recherche en spirale)
  if (libre(x, y)) return [x, y];
  for (let rr = 0.1; rr < 3; rr += 0.1)
    for (let a = 0; a < 6.283; a += 0.2) {
      const px = x + rr * Math.cos(a), py = y + rr * Math.sin(a);
      if (libre(px, py)) return [px, py];
    }
  return null;
}
function croiseHaut(ax, ay, bx, by) {              // le trajet traverse-t-il un obstacle haut (lampadaire, plante) ?
  for (const o of obstacles) {
    if (!o.haut) continue;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.y - ay) * dy) / l2));
    if (Math.hypot(ax + t * dx - o.x, ay + t * dy - o.y) < o.r - 0.05) return o;
  }
  return null;
}

// ------------------------------------------------------------------ caméra et déplacements
const etat = { x: 0, y: 0, lacet: 0, tangage: -0.08 };   // lacet : 0 = regard vers le nord, sens horaire
function poser() {
  camera.position.set(etat.x, YEUX, -etat.y);
  camera.rotation.set(etat.tangage, -etat.lacet, 0);
}
const lisse = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;   // accélère puis ralentit
let vol = null;
function allerA(x, y, lacet = null) {
  const depart = { ...etat };
  const pts = [[depart.x, depart.y]];
  const o = croiseHaut(depart.x, depart.y, x, y);
  if (o) {                                          // contourne l'obstacle haut par le côté le plus court
    const dx = x - depart.x, dy = y - depart.y, l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l, ny = dx / l;
    const cote = ((o.x - depart.x) * nx + (o.y - depart.y) * ny) > 0 ? -1 : 1;
    const c = rapprocher(o.x + cote * nx * (o.r + 0.15), o.y + cote * ny * (o.r + 0.15));
    if (c) pts.push(c);
  }
  pts.push([x, y]);
  let longueur = 0;
  for (let i = 1; i < pts.length; i++) longueur += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  let dl = lacet === null ? 0 : ((lacet - depart.lacet + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const duree = Math.max(0.7, Math.min(2.6, 0.45 + longueur * 0.42 + Math.abs(dl) * 0.25));
  vol = { t: 0, t0: performance.now(), duree, pts, longueur, depart, dl, dt: lacet === null ? 0 : -0.08 - depart.tangage };
}
function avancerVol(maintenant) {
  if (!vol) return;
  // suit l'horloge : une image en retard fait sauter le mouvement en avant, sans le ralentir
  vol.t = Math.min(1, (maintenant - vol.t0) / 1000 / vol.duree);
  const k = lisse(vol.t);
  let reste = k * vol.longueur;
  for (let i = 1; i < vol.pts.length; i++) {
    const [ax, ay] = vol.pts[i - 1], [bx, by] = vol.pts[i];
    const seg = Math.hypot(bx - ax, by - ay);
    if (reste <= seg || i === vol.pts.length - 1) {
      const f = seg ? Math.min(1, reste / seg) : 1;
      etat.x = ax + (bx - ax) * f; etat.y = ay + (by - ay) * f;
      break;
    }
    reste -= seg;
  }
  etat.lacet = vol.depart.lacet + vol.dl * k;
  etat.tangage = vol.depart.tangage + vol.dt * k;
  if (vol.t >= 1) vol = null;
}

// ------------------------------------------------------------------ boutons des points de vue
const nav = document.getElementById("points");
const boutons = plan.visite.points.map((p, i) => {
  const b = document.createElement("button");
  b.type = "button"; b.textContent = p.nom; b.setAttribute("aria-pressed", "false");
  b.addEventListener("click", () => { allerA(p.x, p.y, p.regard * Math.PI / 180); marquer(i); });
  nav.appendChild(b);
  return b;
});
function marquer(i) { boutons.forEach((b, j) => b.setAttribute("aria-pressed", String(i === j))); }
const p0 = plan.visite.points[Number(params.get("point") || 1)] || plan.visite.points[0];
etat.x = p0.x; etat.y = p0.y; etat.lacet = p0.regard * Math.PI / 180;
if (params.has("vue")) {                            // contrôle : ?vue=x,y,regard (degrés)[,tangage]
  const [vx, vy, vr, vt] = params.get("vue").split(",").map(Number);
  etat.x = vx; etat.y = vy; etat.lacet = vr * Math.PI / 180;
  if (Number.isFinite(vt)) etat.tangage = vt * Math.PI / 180;
}
marquer(plan.visite.points.indexOf(p0));
poser();

// ------------------------------------------------------------------ curseur au sol
const anneau = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.19, 48),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, depthWrite: false }));
anneau.rotation.x = -Math.PI / 2; anneau.renderOrder = 3;
scene.add(anneau);
const ray = new THREE.Raycaster();
const souris = new THREE.Vector2();
function solSous(cx, cy) {
  const r = canvas.getBoundingClientRect();
  souris.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(souris, camera);
  const tout = ray.intersectObjects(gltf.scene.children, true);
  if (!tout.length || !sols.includes(tout[0].object)) return null;
  const p = tout[0].point;
  return { x: p.x, y: -p.z, h: p.y };
}

// ------------------------------------------------------------------ gestes : glisser = regarder, toucher = avancer
let tir = null;
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  tir = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), bouge: false };
});
canvas.addEventListener("pointermove", (e) => {
  if (tir && e.pointerId === tir.id) {
    const dx = e.clientX - tir.x, dy = e.clientY - tir.y;
    if (Math.hypot(e.clientX - tir.x0, e.clientY - tir.y0) > 6) { tir.bouge = true; canvas.classList.add("tire"); }
    if (tir.bouge) {
      const k = (camera.fov * Math.PI / 180) / canvas.clientHeight;   // la scène suit le doigt
      etat.lacet -= dx * k; etat.tangage = Math.max(-1.2, Math.min(1.0, etat.tangage + dy * k));
      vol && (vol.depart.lacet -= dx * k);
      cacherAide();
    }
    tir.x = e.clientX; tir.y = e.clientY;
  } else if (e.pointerType === "mouse") {
    const s = solSous(e.clientX, e.clientY);
    survol = s && rapprocher(s.x, s.y) ? s : null;
  }
});
let survol = null;
function relache(e) {
  if (!tir || e.pointerId !== tir.id) return;
  canvas.classList.remove("tire");
  if (!tir.bouge && performance.now() - tir.t < 450) {
    const s = solSous(e.clientX, e.clientY);
    const c = s && rapprocher(s.x, s.y);
    if (c) { allerA(c[0], c[1]); marquer(-1); impulsion = { x: c[0], y: c[1], t: 0 }; cacherAide(); }
  }
  tir = null;
}
canvas.addEventListener("pointerup", relache);
canvas.addEventListener("pointercancel", () => { tir = null; canvas.classList.remove("tire"); });
let impulsion = null;

const aide = document.getElementById("aide");
let aideMontree = false;
function cacherAide() { aide.classList.add("cache"); }

// ------------------------------------------------------------------ cadrage
function cadrer() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // champ horizontal de 75° (règle du studio : jamais plus de 80°), champ vertical borné pour les écrans en hauteur
  const vfov = 2 * Math.atan(Math.tan(75 * Math.PI / 360) / camera.aspect) * 180 / Math.PI;
  camera.fov = Math.max(50, Math.min(78, vfov));
  camera.updateProjectionMatrix();
}
addEventListener("resize", cadrer);
cadrer();

// ------------------------------------------------------------------ boucle
const mesure = document.getElementById("mesure");
if (MESURE) mesure.style.display = "block";
const images = []; let derniere = performance.now(), prem = true;
renderer.compile(scene, camera);
function boucle(t) {
  const brut = (t - derniere) / 1000; derniere = t;
  const dt = Math.min(0.05, brut);
  avancerVol(t); poser();
  // anneau : sous la souris (ordinateur), ou impulsion à l'endroit touché (téléphone)
  if (impulsion) {
    impulsion.t += dt;
    const f = impulsion.t / 0.6;
    anneau.position.set(impulsion.x, 0.012, -impulsion.y);
    anneau.scale.setScalar(1 + 0.4 * f); anneau.material.opacity = 0.85 * (1 - f);
    if (f >= 1) impulsion = null;
  } else if (survol && !tir && !vol) {
    anneau.position.set(survol.x, survol.h + 0.004, -survol.y);
    anneau.scale.setScalar(1); anneau.material.opacity = 0.7;
  } else anneau.material.opacity = 0;
  renderer.render(scene, camera);
  if (prem) {
    prem = false;
    document.getElementById("chargement").classList.add("fini");
    setTimeout(() => { if (!aideMontree) { aideMontree = true; aide.classList.remove("cache"); setTimeout(cacherAide, 6000); } }, 700);
    window.__visite = { pret: true, tChargement, octets, tex: TEX, etat, allerA, vol: () => vol };
  }
  if (MESURE) {
    images.push(brut);
    if (images.length > 240) images.shift();
    const moy = images.reduce((a, b) => a + b, 0) / images.length;
    const pire = Math.max(...images);
    const mo = Object.values(octets).reduce((a, b) => a + b, 0) / 1e6;
    mesure.textContent = `${(1 / moy).toFixed(0)} i/s  pire ${(pire * 1000).toFixed(0)} ms\n` +
      `${mo.toFixed(1)} Mo  ${(tChargement / 1000).toFixed(1)} s  tex ${TEX}\n` +
      `${renderer.info.render.calls} appels  ${(renderer.info.render.triangles / 1000).toFixed(0)}k tri`;
    window.__visite.fps = 1 / moy; window.__visite.pire = pire;
  }
  requestAnimationFrame(boucle);
}
requestAnimationFrame(boucle);
