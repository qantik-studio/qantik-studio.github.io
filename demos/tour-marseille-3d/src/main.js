// Prototype temps réel « choisir son étage » : site d'Arenc (IGN), tour fictive, vol vers la fenêtre, visite.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { chargerGrille, materiauSol, Anneau } from './relief.js';
import { creerTour, TOUR, U, planFut, niveauY, niveauDepuisY } from './tour.js';
import { creerAppartement } from './appartement.js';
import { creerBatiments, materiauBati } from './batiments.js';
import { Vol } from './vol.js';
import { patchMer, creerFlotte } from './mer.js';
import { creerPhotos, fovPhoto, ASPECT_PHOTO } from './photos.js';
import { creerCiel, etatHeure, CLES, MOMENTS, NOMS, H_COUCHER, NUIT } from './heures.js';

const Q = new URLSearchParams(location.search);
const MOBILE = Q.has('mobile') ? Q.get('mobile') === '1' : (matchMedia('(pointer: coarse)').matches || innerWidth < 760);
const DATA = 'data/';
const $ = id => document.getElementById(id);
const deg = THREE.MathUtils.degToRad;
document.body.classList.toggle('mobile', MOBILE);
// Réserve en bas à droite pour un éventuel badge d'hébergeur : l'interface du bas se range au-dessus (ui.css).
// ?badge=1 le simule en local.
document.body.classList.toggle('badge-bas', Q.get('badge') === '1' || !!document.querySelector('script[data-nf-variant]'));
if (Q.get('fps') === '1') $('fps').style.display = 'block';
// ?guide=1 : vue guide d'un arrêt pour l'IA (sans interface, champ de la photo 3:2, page à 1536 × 1024)
const GUIDE = Q.get('guide') === '1';
if (GUIDE) { const st = document.createElement('style'); st.textContent = 'body > *:not(#scene) { display: none !important; }'; document.head.appendChild(st); }

// ------------------------------------------------------------------ rendu
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', reversedDepthBuffer: true, stencil: false });
// Résolution adaptative : on part de 1,25 au plus (un écran à 150 % sous Windows rendait sinon en 4K interne) et la
// boucle descend par paliers si les images arrivent en retard, puis remonte quand la marge revient.
const DPR_MAX = Math.min(devicePixelRatio, Number(Q.get('dpr')) || (MOBILE ? 1.25 : 1.25));
const DPR_MIN = MOBILE ? 0.75 : 0.85;
let dpr = DPR_MAX;
renderer.setPixelRatio(dpr);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = Q.get('tm') === 'agx' ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = Number(Q.get('expo')) || 0.9;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;
const profondeurInversee = renderer.capabilities.reversedDepthBuffer;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, profondeurInversee ? 0.05 : 0.5, 90000);

const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: MOBILE ? 0 : (DPR_MAX > 1 ? 2 : 4) });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const BLOOM0 = MOBILE ? 0.14 : 0.2;
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), BLOOM0, 0.55, 5.0);
composer.addPass(bloom);
// vignettage très léger + grain fin (avant la sortie, en linéaire)
// finition : étalonnage « heure dorée » en linéaire (avant le tone mapping), voile de diffusion autour du soleil,
// vignettage et grain léger
const finition = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uForce: { value: 0.22 }, uTemps: { value: 0 },
    uSoleil: { value: new THREE.Vector3(0.5, 0.5, 0) }, uAspect: { value: 1 }, uVoile: { value: Number(Q.get('voile') ?? 0.5) },
    uChaud: { value: new THREE.Vector3(1.06, 1.0, 0.88) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uForce; uniform float uTemps; uniform vec3 uSoleil; uniform float uAspect;
    uniform float uVoile; uniform vec3 uChaud; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTemps) * 43758.5453); }
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      c.rgb *= uChaud;
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)); c.rgb = max(vec3(0.0), mix(vec3(l), c.rgb, 1.08));
      // diffusion de Mie : halo chaud large autour du soleil, plus fort quand on lui fait face (uSoleil.z)
      vec2 e = (vUv - uSoleil.xy) * vec2(uAspect, 1.0); float r = length(e);
      c.rgb += vec3(1.0, 0.60, 0.30) * uVoile * uSoleil.z * (0.55 * exp(-r * 2.2) + 0.25 * exp(-r * 7.0));
      vec2 d = vUv - 0.5; float v = 1.0 - uForce * smoothstep(0.25, 0.95, dot(d, d) * 2.2);
      c.rgb *= v; c.rgb *= 1.0 + (h(vUv * 1000.0) - 0.5) * 0.025; gl_FragColor = c; }`,
});
composer.addPass(finition);
composer.addPass(new OutputPass());

function redimensionner() {
  // Les arrêts et leurs photos sont cadrés pour un écran 16:9. Plus large (1860×820…), on garde la largeur du 16:9 et
  // on rogne le haut et le bas (comme une image « cover ») : sinon les bords de l'écran sortent de la photo.
  // Plus étroit (téléphone, tablette), l'écran est une tranche de la photo : on la parcourt en glissant (regard).
  camera.aspect = innerWidth / innerHeight; camera.zoom = Math.max(1, camera.aspect / (16 / 9)); camera.updateProjectionMatrix();
  renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false);
  composer.setPixelRatio(dpr); composer.setSize(innerWidth, innerHeight);
  bloom.resolution.set(innerWidth * 0.5, innerHeight * 0.5);   // halo flou : la demi-résolution ne se voit pas
}
addEventListener('resize', redimensionner);
redimensionner();

// ------------------------------------------------------------------ chargement
const etat = $('etat-chargement'), barre = $('progression');
let fait = 0; const total = 24;
const progres = (msg) => { fait++; barre.style.width = `${Math.min(100, fait / total * 100)}%`; if (msg) etat.textContent = msg; };

const meta = await (await fetch(DATA + 'meta.json')).json();
const SOL = meta.tour.sol;

// ------------------------------------------------------------------ ciel (HDRI Poly Haven CC0), soleil et heures
// Chaque HDRI est tournée pour placer son soleil au relèvement de son moment (coucher de décembre : 238°).
// Position du soleil dans l'image : meta.json pour le couchant (réglage d'origine), mesurée (pic) pour les autres.
const PIC_SOLEIL = { kloppenheim: [0.61304, 0.52588], route: [0.59253, 0.57178] };
const dirRel = b => new THREE.Vector3(Math.sin(deg(b)), 0, -Math.cos(deg(b)));
const ciels = {};   // id -> { tex, psi, soleil (direction du soleil de l'image), brume (couleur de l'horizon côté terre) }
const enCharge = {};
function chargerCiel(id) {
  if (ciels[id]) return Promise.resolve(ciels[id]);
  return enCharge[id] ||= (async () => {
    const hdr = await new HDRLoader().setDataType(THREE.FloatType).loadAsync(DATA + meta.ciels[id].fichier);
    const HW = hdr.image.width, HH = hdr.image.height, src = hdr.image.data;
    // fond : demi-flottants, disque solaire plafonné (en contre-jour, sa valeur brute noyait l'image dans le bloom) ;
    // l'éclairage d'ambiance est rendu du même ciel avec un plafond plus bas (le soleil direct est la lumière directionnelle)
    const half = new Uint16Array(src.length), clamp = new Float32Array(src.length);
    const PLAFOND = 24, PLAFOND_FOND = Number(Q.get('disque')) || 60;
    for (let i = 0; i < src.length; i += 4) {
      const m = Math.max(src[i], src[i + 1], src[i + 2]), k = m > PLAFOND ? PLAFOND / m : 1, kf = m > PLAFOND_FOND ? PLAFOND_FOND / m : 1;
      for (let c = 0; c < 3; c++) { half[i + c] = THREE.DataUtils.toHalfFloat(src[i + c] * kf); clamp[i + c] = src[i + c] * k; }
      half[i + 3] = 15360; clamp[i + 3] = 1;
    }
    const tex = new THREE.DataTexture(half, HW, HH, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.colorSpace = THREE.LinearSRGBColorSpace; tex.flipY = hdr.flipY; tex.wrapS = THREE.RepeatWrapping;
    tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
    const cle = CLES.find(k => k.ciel === id);
    const releve = id === 'industriel' ? (Number(Q.get('soleil')) || 238) : cle.releve;
    const [su, sv] = PIC_SOLEIL[id] || meta.ciels[id].soleil_uv;
    const phiH = (su - 0.5) * 2 * Math.PI, elH = (sv - 0.5) * Math.PI;
    const alphaW = Math.atan2(dirRel(releve).z, dirRel(releve).x), psi = phiH - alphaW;
    // couleur du ciel à un relèvement et une hauteur donnés (pour la brume)
    const couleurCiel = (rel, el) => {
      const w = dirRel(rel), a = Math.atan2(w.z, w.x) + psi;
      const u = ((a / (2 * Math.PI) + 0.5) % 1 + 1) % 1, v = el / Math.PI + 0.5;
      const c = new THREE.Color(0, 0, 0); let n = 0;
      for (let du = -40; du <= 40; du += 4) for (let dv = -2; dv <= 2; dv++) {
        const x = (Math.floor(u * HW) + du + HW) % HW, row = hdr.flipY ? Math.floor((1 - v) * HH) + dv : Math.floor(v * HH) + dv;
        const i = (Math.min(HH - 1, Math.max(0, row)) * HW + x) * 4; c.r += clamp[i]; c.g += clamp[i + 1]; c.b += clamp[i + 2]; n++;
      }
      return c.multiplyScalar(1 / n);
    };
    const soleilImage = new THREE.Vector3(Math.cos(alphaW) * Math.cos(elH), Math.sin(elH), Math.sin(alphaW) * Math.cos(elH));
    ciels[id] = { tex, psi, soleil: soleilImage, brume: couleurCiel(40, deg(1.5)).multiplyScalar(0.92) };
    renderer.initTexture(tex);   // envoyée au GPU dès son arrivée, pas au premier passage du curseur
    return ciels[id];
  })();
}
etat.textContent = 'Ciel du couchant';
await chargerCiel('industriel');
progres('Ciel du couchant');
const ciel = creerCiel(renderer);
scene.add(ciel.dome);
scene.background = null;
const dirSoleil = new THREE.Vector3(0, 1, 0);
scene.fog = new THREE.FogExp2(ciels.industriel.brume.clone(), 0.000055);

const soleil = new THREE.DirectionalLight(new THREE.Color(1.0, 0.66, 0.40), 3.2);
soleil.castShadow = true;
soleil.shadow.mapSize.set(MOBILE ? 2048 : 4096, MOBILE ? 2048 : 4096);
soleil.shadow.bias = -0.0002; soleil.shadow.normalBias = 0.35;
scene.add(soleil, soleil.target);
// La carte d'ombre (4096²) n'est refaite que quand quelque chose change : cadrage, relief qui change de détail,
// vol, baie qui s'ouvre. Le soleil est fixe ; la refaire à chaque image coûtait le rendu de tout le relief proche.
renderer.shadowMap.autoUpdate = false;
let ombreJusqua = 0;
function rafraichirOmbre(ms = 0) { renderer.shadowMap.needsUpdate = true; ombreJusqua = Math.max(ombreJusqua, performance.now() + ms); }
let cadrage = null;   // dernier cadrage de l'ombre : refait quand la lumière tourne (heure)
function cadrerOmbre(centre, demi, profondeur = 6000) {
  cadrage = [centre.clone(), demi, profondeur];
  rafraichirOmbre(400);
  const c = soleil.shadow.camera;
  c.left = -demi; c.right = demi; c.top = demi; c.bottom = -demi; c.near = 1; c.far = profondeur;
  c.updateProjectionMatrix();
  soleil.target.position.copy(centre);
  soleil.position.copy(centre).addScaledVector(dirSoleil, profondeur * 0.5);
  soleil.target.updateMatrixWorld();
}

// ------------------------------------------------------------------ heure du jour (curseur continu, 0 matin à 4 nuit)
// Les réglages d'origine (?expo, ?lum, ?voile, ?brume) restent des facteurs appliqués à chaque moment.
const FACT = { expo: (Number(Q.get('expo')) || 0.9) / 0.9, lum: (Number(Q.get('lum')) || 3.2) / 3.2, voile: Number(Q.get('voile') ?? 0.5) / 0.5, brume: (Number(Q.get('brume')) || 0.000055) / 0.000055 };
const lireHeure = (v) => { if (v == null || v === '') return H_COUCHER; const i = MOMENTS.indexOf(v); return i >= 0 ? i : THREE.MathUtils.clamp(Number.isFinite(Number(v)) ? Number(v) : H_COUCHER, 0, 4); };
const H = { voulue: lireHeure(Q.get('heure')), appliquee: -1, envA: -1, envT: 0, attente: false };
function brumeCle(k) {   // couleur de la brume d'un moment : l'horizon côté terre, assombri et bleui avec le ciel
  const c = ciels[k.ciel].brume.clone().multiply(new THREE.Color(...k.mult));
  return c.add(new THREE.Color(1.0, 0.56, 0.28).multiplyScalar(k.ville * 0.69 * 0.92));
}
const brumeTmp = new THREE.Color();
// applique l'heure h ; env : refaire l'éclairage d'ambiance (taille de la carte)
function appliquerHeure(h, env = 512) {
  const e = etatHeure(h);
  const A = ciels[e.A.ciel], B = ciels[e.B.ciel];
  if (!A || !B) { chargerCiel(e.A.ciel); chargerCiel(e.B.ciel).then(() => { H.appliquee = -1; }); return false; }
  const u = ciel.uniforms;
  u.tA.value = A.tex; u.uPsiA.value = A.psi; u.tB.value = B.tex; u.uPsiB.value = B.psi; u.uWB.value = A === B ? 0 : e.f;
  u.uSoleilCiel.value.copy(ciels.industriel.soleil);
  u.uMult.value.set(...e.mult); u.uCrep.value = e.crep; u.uLueur.value = e.lueur; u.uCeinture.value = e.ceinture;
  u.uVille.value = e.ville; u.uEtoiles.value = e.etoiles; u.uLune.value = e.lune;
  dirSoleil.copy(e.dir);
  soleil.color.setRGB(...e.lum); soleil.intensity = e.I * FACT.lum;   // jamais caché : changer le nombre de lumières recompilerait tous les matériaux
  if (cadrage) cadrerOmbre(...cadrage);
  renderer.toneMappingExposure = e.expo * FACT.expo;
  bloom.strength = BLOOM0 * e.bloom;
  bloom.enabled = bloom.strength > 0;   // à force nulle (plein jour), ses 13 passes plein écran n'ajoutent rien : on les saute
  finition.uniforms.uChaud.value.set(...e.chaud); finition.uniforms.uVoile.value = e.voile * FACT.voile;
  scene.fog.color.copy(brumeCle(e.A)).lerp(brumeTmp.copy(brumeCle(e.B)), e.f); scene.fog.density = e.brume * FACT.brume;
  merU.uPaillettes.value = e.pail; merU.uPailC.value.set(...e.pailC);
  NUIT.value = e.nuit;
  for (const l of appart.lumieres) l.intensity = l.userData.i0 * (1 - 0.4 * e.nuit);   // l'exposition double la nuit : les lampes restent à peu près aussi fortes
  if (env) { scene.environment = ciel.environnement(env); H.envA = h; H.envT = performance.now(); }
  H.appliquee = h; H.etat = e;
  return true;
}

// ------------------------------------------------------------------ mer
function normalesMer() {
  const N = 512, h = new Float32Array(N * N);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ondes = []; for (let k = 0; k < 28; k++) { const f = 2 + Math.floor(rnd() * 18), a = rnd() * Math.PI * 2; ondes.push([Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), rnd() * 6.28, 1 / (f ** 1.2)]); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (const [kx, ky, p, A] of ondes) s += A * Math.sin(2 * Math.PI * (kx * x + ky * y) / N + p); h[y * N + x] = s; }
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = h[y * N + (x + 1) % N] - h[y * N + (x - 1 + N) % N], dy = h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x];
    const n = new THREE.Vector3(-dx * 6, -dy * 6, 1).normalize(), i = (y * N + x) * 4;
    data[i] = (n.x * 0.5 + 0.5) * 255; data[i + 1] = (n.y * 0.5 + 0.5) * 255; data[i + 2] = (n.z * 0.5 + 0.5) * 255; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
const nMer = normalesMer(); nMer.repeat.set(160000 / 38, 160000 / 38);
const nMer2 = nMer.clone(); nMer2.repeat.set(160000 / 140, 160000 / 140);
const mer = new THREE.Mesh(new THREE.PlaneGeometry(160000, 160000), new THREE.MeshStandardMaterial({
  color: 0x0b2a35, roughness: 0.07, metalness: 0, normalMap: nMer, normalScale: new THREE.Vector2(0.32, 0.32), envMapIntensity: 1.0 }));
mer.rotation.x = -Math.PI / 2; mer.position.y = 0.0; mer.receiveShadow = true; mer.name = 'mer';
const merU = patchMer(mer.material);
scene.add(mer);
progres();

// ------------------------------------------------------------------ relief IGN
const chargeurTex = new THREE.TextureLoader();
const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), MOBILE ? 4 : 16);
const tex = async (f) => { const t = await chargeurTex.loadAsync(DATA + f); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; progres(); return t; };
etat.textContent = 'Relief et orthophotographie IGN';
const [gProche, gMoyen, gLoin] = await Promise.all([chargerGrille(DATA + meta.proche.fichier), chargerGrille(DATA + meta.moyen.fichier), chargerGrille(DATA + meta.lointain.fichier)]);
progres();
// orthos d'abord en demi-résolution (compresser_web.py, 7 Mo au lieu de 22) : la première image arrive vite ; le
// téléphone s'en tient là (quatre fois moins de mémoire graphique), le bureau passe ensuite à la pleine résolution
const ortho = f => f.replace(/\.jpg$/, '_m.webp');
if (!MOBILE) window.__orthosHD = false;
const texProches = await Promise.all([...Array(16)].map((_, k) => tex(ortho(`ortho_proche_${k % 4}_${k >> 2}.jpg`))));
const [texMoyen, texLoin] = await Promise.all([tex(ortho(meta.moyen.ortho.fichier)), tex(ortho(meta.lointain.ortho.fichier))]);

const matsProches = texProches.map(t => materiauSol(t));
const pr = meta.proche;
const anneauProche = new Anneau(scene, {
  nom: 'proche', grille: gProche, n: pr.n, x0: pr.x0, y0: pr.y0, pas: pr.pas, tuile: 250, ombres: true,
  niveaux: MOBILE ? [{ d: 160, pas: 1 }, { d: 420, pas: 2 }, { d: 900, pas: 4 }, { d: 1e9, pas: 8 }] : [{ d: 200, pas: 1 }, { d: 480, pas: 2 }, { d: 1000, pas: 4 }, { d: 1e9, pas: 8 }],
  materiaux: (ti, tj) => { const i = ti >> 1, j = tj >> 1, ox = pr.ortho.x0 + 500 * i, oy = pr.ortho.y0 - 500 * (j + 1);
    return { mat: matsProches[j * 4 + i], uv: (x, y) => [(x - ox) / 500, (y - oy) / 500] }; },
});
const mo = meta.moyen;
const matMoyen = materiauSol(texMoyen);
const anneauMoyen = new Anneau(scene, {
  nom: 'moyen', grille: gMoyen, n: mo.n, x0: mo.x0, y0: mo.y0, pas: mo.pas, tuile: 250,
  niveaux: MOBILE ? [{ d: 900, pas: 1 }, { d: 2500, pas: 2 }, { d: 1e9, pas: 4 }] : [{ d: 1200, pas: 1 }, { d: 3000, pas: 2 }, { d: 1e9, pas: 4 }],
  materiaux: () => ({ mat: matMoyen, uv: (x, y) => [(x - mo.ortho.x0) / mo.ortho.taille, (y - (mo.ortho.y0 - mo.ortho.taille)) / mo.ortho.taille] }),
  abaisser: (x, y) => (x > -996 && x < 996 && y > -1066 && y < 926) ? 400 : 0,
});
const lo = meta.lointain;
const matLoin = materiauSol(texLoin, { assombrir: 0.9 });
const anneauLoin = new Anneau(scene, {
  nom: 'lointain', grille: gLoin, n: lo.n, x0: lo.x0, y0: lo.y0, pas: lo.pas, tuile: 200,
  niveaux: [{ d: 9000, pas: 1 }, { d: 1e9, pas: 2 }],
  materiaux: () => ({ mat: matLoin, uv: (x, y) => [(x - lo.ortho.x0) / lo.ortho.taille, (y - (lo.ortho.y0 - lo.ortho.taille)) / lo.ortho.taille] }),
  abaisser: (x, y) => (x > -4960 && x < 4960 && y > -5030 && y < 4890) ? 80 : 0,
});
const anneaux = [anneauProche, anneauMoyen, anneauLoin];
// eau d'après la grille moyenne (5 m) : sert à vérifier que les routes des bateaux restent en mer
const estEau = (x, y) => {
  const i = Math.round((x - mo.x0) / mo.pas), j = Math.round((mo.y0 - y) / mo.pas);
  if (i < 0 || j < 0 || i >= mo.n || j >= mo.n) return true;   // au-delà du carré moyen : pleine mer à l'ouest
  return gMoyen[j * mo.n + i] / 50 - 50 < -1;
};
let flotte = null;
creerFlotte(scene, { estEau }).then(f => { flotte = f; console.info(`flotte : ${f.bateaux.length} bateaux`); }).catch(e => console.warn('flotte indisponible', e));
// bâtiments BD TOPO extrudés sur le carré proche
const grainEnduit = new THREE.TextureLoader().load(DATA + (MOBILE ? 'textures/painted_plaster_wall_diff_1k.webp' : 'textures/painted_plaster_wall_diff.webp'));
grainEnduit.wrapS = grainEnduit.wrapT = THREE.RepeatWrapping;   // valeur brute, sans espace couleur : sert de grain
const matsBati = texProches.map(t => materiauBati(t, grainEnduit));
const donneesBati = await (await fetch(DATA + 'batiments.json')).json();
for (const m of creerBatiments(donneesBati, {
  tuileDe: (x, y) => { const i = Math.floor((x - pr.ortho.x0) / 500), j = Math.floor((pr.ortho.y0 - y) / 500); return i < 0 || j < 0 || i > 3 || j > 3 ? null : j * 4 + i; },
  materiaux: (k) => { const i = k % 4, j = k >> 2, ox = pr.ortho.x0 + 500 * i, oy = pr.ortho.y0 - 500 * (j + 1); return { mat: matsBati[k], uv: (x, y) => [(x - ox) / 500, (y - oy) / 500] }; },
})) scene.add(m);
progres();

// ------------------------------------------------------------------ tour et appartement
const tour = creerTour(SOL);
scene.add(tour.groupe);
// la découpe de l'appartement doit aussi laisser passer le soleil (passe d'ombre)
const profVerre = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
profVerre.onBeforeCompile = (s) => {
  s.uniforms.uDecoupe = U.uDecoupe;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float etage; attribute float perim; attribute float fut; varying float vEtage; varying float vPerim; varying float vFut;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEtage = etage; vPerim = perim; vFut = fut;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uDecoupe; varying float vEtage; varying float vPerim; varying float vFut;')
    .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (abs(vEtage - uDecoupe.x) < 0.5 && abs(vFut - uDecoupe.y) < 0.5 && vPerim > uDecoupe.z && vPerim < uDecoupe.w) discard;');
};
profVerre.customProgramCacheKey = () => 'tour-verre-ombre';
tour.verre.customDepthMaterial = profVerre;

const appart = creerAppartement();
appart.arrondir().then(n => { if (n) console.info(`volumes arrondis : ${n}`); });
appart.groupe.visible = false;
tour.groupe.add(appart.groupe);
let etageAppart = -1;
function placerAppartement(k) {
  const y = niveauY(k), p = planFut(0, y + 1.6);
  appart.groupe.position.set(p.cx, y, p.hz);
  appart.groupe.visible = true; appart.groupe.updateMatrixWorld(true);
  const s0 = p.hx - TOUR.rayon;   // abscisse curviligne du centre de la façade droite
  U.uDecoupe.value.set(k, 0, s0 - 7.05, s0 + 7.05);
  etageAppart = k;
}
const versMonde = (v) => appart.groupe.localToWorld(new THREE.Vector3(...v));
const dirMonde = (v) => new THREE.Vector3(...v).applyQuaternion(appart.groupe.getWorldQuaternion(new THREE.Quaternion())).normalize();
const arretMonde = (a) => ({ pos: versMonde(a.pos), cible: versMonde(a.cible), fov: a.fov });

// ------------------------------------------------------------------ vue de la tour
const centreTour = new THREE.Vector3(2, SOL, -20);
// vue de la tour côté terre (nord-nord-est) : la mer, le Frioul et le couchant derrière elle
const RELEVEMENT_VUE = Number(Q.get('vue')) || 216, DIST_VUE = 470;
const posTour = centreTour.clone().addScaledVector(dirRel(RELEVEMENT_VUE), DIST_VUE); posTour.y = SOL + (Number(Q.get('haut')) || 52);
const cibleTour = centreTour.clone(); cibleTour.y = SOL + 64;
const cibleTourPhoto = new THREE.Vector3(), cibleTourCentre = new THREE.Vector3();   // cible de la photo de l'arrêt (cadrage du bureau) ; tour au centre
{ // décaler la tour à gauche de l'image (panneau à droite)
  const avant = cibleTour.clone().sub(posTour).normalize(), droite = new THREE.Vector3().crossVectors(avant, new THREE.Vector3(0, 1, 0)).normalize();
  cibleTourCentre.copy(cibleTour); cibleTourPhoto.copy(cibleTour).addScaledVector(droite, 52);
  if (!MOBILE) cibleTour.copy(cibleTourPhoto);
}
// Même point de vue et même champ partout : au téléphone, l'écran est un recadrage de la photo de l'arrêt (le zoom de
// redimensionner() montre toute sa hauteur), centré sur la tour.
const VUE_TOUR = { pos: posTour, cible: cibleTour, fov: 30 };
const FOV_TOUR = VUE_TOUR.fov;   // champ de l'arrêt (la vue guide l'élargit pour couvrir la photo 3:2)
if (GUIDE) VUE_TOUR.fov = fovPhoto(FOV_TOUR);
camera.position.copy(VUE_TOUR.pos); camera.lookAt(VUE_TOUR.cible); camera.fov = VUE_TOUR.fov; camera.updateProjectionMatrix();

// ------------------------------------------------------------------ état et interface
const S = { mode: 'tour', survol: -1, vol: null, arret: -1, parallaxe: new THREE.Vector2(), pv: new THREE.Vector2() };
const nomsArrets = appart.arrets.map(a => a.nom);
const ol = $('arrets');
nomsArrets.forEach((n, i) => { const li = document.createElement('li'); li.textContent = n; li.onclick = () => allerA(i); ol.appendChild(li); });
function majBarre() {
  [...ol.children].forEach((li, i) => { li.classList.toggle('actif', i === S.arret); li.classList.toggle('fait', i < S.arret); });
  const b = $('b-suivant');
  const suivants = ['Entrer', 'Chambre', 'Salle de bain', 'Revoir la tour'];
  b.textContent = S.arret >= 0 ? suivants[S.arret] : 'Entrer';
  [...$('plan-svg').querySelectorAll('.point')].forEach(p => p.classList.toggle('actif', appart.arrets[S.arret]?.id === p.dataset.id));
}
$('b-suivant').onclick = () => { if (S.arret < appart.arrets.length - 1) allerA(S.arret + 1); else retourTour(); };
$('b-retour').onclick = () => { if (S.arret <= 0) retourTour(); else allerA(S.arret - 1); };
addEventListener('keydown', e => { if (e.key === 'Escape' && S.mode === 'visite') $('b-retour').click(); if (e.key === 'ArrowRight' && S.mode === 'visite') $('b-suivant').click(); });

// plan 2D
{
  const svg = $('plan-svg'), P = appart.plan, X = x => (x + 7.6) * 12, Y = z => (-z + 0.4) * 12 + 14;
  const ligne = (cl, [x0, z0, x1, z1]) => `<line class="${cl}" x1="${X(x0)}" y1="${Y(z0)}" x2="${X(x1)}" y2="${Y(z1)}"/>`;
  let h = P.murs.map(l => ligne('mur', l)).join('') + P.cloisons.map(l => ligne('cloison', l)).join('') + P.vitrages.map(l => ligne('vitrage', l)).join('');
  h += `<text class="nom" x="${X(-7)}" y="8">MER · COUCHANT ↑</text>`;
  for (const p of P.pieces) { const a = appart.arrets.find(a => a.id === p.id); h += `<circle class="point" data-id="${p.id}" cx="${X(p.x)}" cy="${Y(p.z)}" r="5"/><text class="nom" x="${X(p.x) + 8}" y="${Y(p.z) + 2.5}">${a.nom}</text>`; }
  h += `<circle class="camera" id="plan-cam" r="2.6" cx="-10" cy="-10"/>`;
  svg.setAttribute('viewBox', `0 0 ${X(10.2)} ${Y(-7.6)}`);
  svg.innerHTML = h;
  svg.querySelectorAll('.point').forEach(c => c.onclick = () => allerA(appart.arrets.findIndex(a => a.id === c.dataset.id)));
}

function infosEtage(k) {
  $('p-niveau').textContent = k > 0 ? String(k) : '—';
  $('p-altitude').textContent = k > 0 ? `${Math.round(niveauY(k) + SOL)} m` : '—';
  $('p-vue').textContent = k <= 0 ? '—' : k < 8 ? 'Port et quais' : k < 20 ? 'Port, mer et Frioul' : 'Mer, Frioul et Estaque';
  $('p-apparts').textContent = k > 0 ? (k > TOUR.niveaux[1] ? '1 · 4 pièces' : '2 · 3 et 4 pièces') : '—';
  $('p-aide').textContent = MOBILE
    ? (k > 0 ? 'Glissez pour changer d\'étage, ou visitez celui-ci.' : 'Gardez le doigt sur le curseur à droite et glissez vers le haut ou le bas.')
    : (k > 0 ? 'Cliquez pour visiter l\'appartement témoin de cet étage.' : 'Survolez la tour, puis cliquez sur un étage.');
  $('p-visiter').classList.toggle('visible', MOBILE && k > 0);
  $('p-visiter').textContent = k > 0 ? `Visiter l'étage ${k}` : 'Visiter l\'étage';
}
infosEtage(-1);

// Sélecteur d'étage (mobile) : on garde le doigt sur le rail à droite et on glisse vers le haut ou le bas. L'étage sous
// le doigt s'allume sur la tour (même bande que le survol à la souris), la bulle montre son numéro à côté du doigt et
// le téléphone vibre à chaque étage (Android). En lâchant, l'étage reste choisi ; « Visiter l'étage N » y vole.
const ETAGE_MIN = 2, ETAGE_MAX = Math.max(...TOUR.niveaux);
const sel = { el: $('selecteur'), actif: false };
{
  let h = '';
  for (let k = ETAGE_MIN; k <= ETAGE_MAX; k++) {
    const y = ((1 - (k - ETAGE_MIN) / (ETAGE_MAX - ETAGE_MIN)) * 100).toFixed(2);
    h += `<i class="${k % 5 === 0 ? 'cinq' : ''}" style="top:${y}%"></i>`;
    if (k % 10 === 0) h += `<b style="top:${y}%">${k}</b>`;
  }
  $('s-graduations').innerHTML = h;
  sel.el.setAttribute('aria-valuemin', ETAGE_MIN); sel.el.setAttribute('aria-valuemax', ETAGE_MAX);
}
function placerPoignee(k) {   // la poignée suit l'étage choisi ; au repos (aucun étage), à mi-hauteur
  const f = 1 - ((k > 0 ? k : (ETAGE_MIN + ETAGE_MAX) / 2) - ETAGE_MIN) / (ETAGE_MAX - ETAGE_MIN);
  $('s-poignee').style.top = `calc(28px + (100% - 56px) * ${f.toFixed(4)})`;   // mêmes marges que les graduations
  $('s-num').textContent = k > 0 ? k : '⇅';
  $('s-bulle').innerHTML = k > 0 ? `${k}<small>étage</small>` : '';
  if (k > 0) sel.el.setAttribute('aria-valuenow', k); else sel.el.removeAttribute('aria-valuenow');
}
placerPoignee(-1);
function etageSousDoigt(y) {
  const r = $('s-graduations').getBoundingClientRect();
  return Math.round(ETAGE_MIN + THREE.MathUtils.clamp((r.bottom - y) / r.height, 0, 1) * (ETAGE_MAX - ETAGE_MIN));
}
function suivreDoigt(e) {
  const k = etageSousDoigt(e.clientY);
  if (k !== S.survol) { definirSurvol(k); if (navigator.vibrate) navigator.vibrate(4); }
}
sel.el.addEventListener('pointerdown', e => {
  if (S.mode !== 'tour') return;
  e.preventDefault(); sel.el.setPointerCapture(e.pointerId); sel.actif = true;
  sel.el.classList.add('actif', 'utilise'); suivreDoigt(e);
});
sel.el.addEventListener('pointermove', e => { if (sel.actif) suivreDoigt(e); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) sel.el.addEventListener(ev, () => { sel.actif = false; sel.el.classList.remove('actif'); });
sel.el.addEventListener('contextmenu', e => e.preventDefault());   // appui long : pas de menu
sel.el.addEventListener('keydown', e => {
  if (S.mode !== 'tour') return;
  const k = S.survol > 0 ? S.survol : 24;
  if (e.key === 'ArrowUp') definirSurvol(Math.min(ETAGE_MAX, k + 1));
  else if (e.key === 'ArrowDown') definirSurvol(Math.max(ETAGE_MIN, k - 1));
  else if (e.key === 'Enter' && S.survol > 0) choisirEtage(S.survol);
  else return;
  e.preventDefault();
});
$('p-visiter').onclick = () => { if (S.mode === 'tour' && S.survol > 0) choisirEtage(S.survol); };

// Barre des heures : on glisse la poignée (l'heure suit le doigt, en continu) ou on touche un moment (fondu de
// 1 à 2 s). Clavier : flèches gauche et droite.
{
  const el = $('heures'), piste = $('h-piste');
  $('h-moments').innerHTML = MOMENTS.map((m, i) => `<li data-h="${i}" style="left:${i * 25}%"><span>${NOMS[m]}</span></li>`).join('');
  const depuisX = (x) => { const r = piste.getBoundingClientRect(); return THREE.MathUtils.clamp((x - r.left) / r.width, 0, 1) * 4; };
  const aimanter = (h) => { const k = Math.round(h); return Math.abs(h - k) < 0.07 ? k : h; };
  let glisse = null;
  piste.addEventListener('pointerdown', e => { e.preventDefault(); piste.setPointerCapture(e.pointerId); glisse = e.pointerId; H.glisse = true; H.anim = null; H.voulue = aimanter(depuisX(e.clientX)); el.classList.add('actif'); });
  piste.addEventListener('pointermove', e => { if (glisse === e.pointerId) H.voulue = aimanter(depuisX(e.clientX)); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) piste.addEventListener(ev, () => { glisse = null; H.glisse = false; el.classList.remove('actif'); });
  $('h-moments').addEventListener('click', e => { const li = e.target.closest('li'); if (li) allerHeure(Number(li.dataset.h)); });
  el.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
    e.preventDefault(); allerHeure(THREE.MathUtils.clamp(Math.round(H.voulue) + d, 0, 4));
  });
}
function allerHeure(h) {
  const d = Math.abs(h - H.voulue); if (d < 1e-3) return;
  H.anim = { de: H.voulue, vers: h, t0: performance.now(), duree: 900 + 600 * Math.min(d, 2) };
}
function majCurseur() {
  const f = H.voulue / 4;
  $('h-poignee').style.left = `${(f * 100).toFixed(2)}%`; $('h-rempli').style.width = `${(f * 100).toFixed(2)}%`;
  const k = Math.round(H.voulue);
  [...$('h-moments').children].forEach((li, i) => li.classList.toggle('actif', i === k));
  $('heures').setAttribute('aria-valuenow', H.voulue.toFixed(2)); $('heures').setAttribute('aria-valuetext', NOMS[MOMENTS[k]]);
  document.body.dataset.heure = MOMENTS[k];
}
const douxH = t => t * t * (3 - 2 * t);
function majHeure(now) {
  if (H.anim) { const t = Math.min(1, (now - H.anim.t0) / H.anim.duree); H.voulue = H.anim.de + (H.anim.vers - H.anim.de) * douxH(t); if (t >= 1) H.anim = null; }
  if (H.voulue !== H.vue) { majCurseur(); H.vue = H.voulue; }
  const bouge = H.glisse || H.anim;
  // pendant un glissé, l'éclairage d'ambiance est refait huit fois par seconde au plus. Toujours à la même taille :
  // three.js compile une variante de chaque matériau par taille de carte (saccade de 0,8 s mesurée en passant à 256).
  if (H.voulue !== H.appliquee) appliquerHeure(H.voulue, bouge ? (now - H.envT > 120 ? 512 : 0) : 512);
  else if (!bouge && H.envA !== H.appliquee) appliquerHeure(H.appliquee, 512);
}

// survol des étages
const rc = new THREE.Raycaster(); const souris = new THREE.Vector2(); let sourisActive = false, aRaycaster = false;
function etageSous(x, y) {
  souris.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1);
  rc.setFromCamera(souris, camera);
  const h = rc.intersectObjects([tour.verre, tour.dalle], false)[0];
  if (!h) return -1;
  const l = tour.groupe.worldToLocal(h.point.clone());
  const f = l.x < 0 ? 0 : 1;
  const k = niveauDepuisY(l.y + 0.2, f);
  return k >= 2 ? k : -1;
}
canvas.addEventListener('pointermove', e => {
  S.parallaxe.set(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1);
  if (e.pointerType === 'mouse') { souris.userData = [e.clientX, e.clientY]; aRaycaster = true; sourisActive = true; }
});
// au doigt, « pointerleave » suit chaque levée du doigt : l'étage choisi ne doit pas s'éteindre (seule la souris l'éteint)
canvas.addEventListener('pointerleave', e => { sourisActive = false; if (e.pointerType === 'mouse') definirSurvol(-1); });
canvas.addEventListener('click', e => {
  if (S.mode !== 'tour' || L.anim) return;
  if (L.glisse) { L.glisse = false; return; }   // fin d'un glissé de la vue libre, pas un choix d'étage
  const k = etageSous(e.clientX, e.clientY);
  if (k < 0) return;
  if (MOBILE && S.survol !== k) { definirSurvol(k); return; }
  choisirEtage(k);
});
function definirSurvol(k) {
  if (k === S.survol) return;
  S.survol = k; U.uSurvol.value = k; infosEtage(k); placerPoignee(k);
  $('e-num').textContent = k > 0 ? k : '';
  $('etiquette').classList.toggle('visible', k > 0);
  canvas.style.cursor = k > 0 ? 'pointer' : L.actif ? 'grab' : 'default';
}
function placerEtiquette() {
  const k = S.survol; if (k < 0) return;
  const y = niveauY(k) + 1.45; let best = null;
  for (let f = 0; f < 2; f++) {
    if (k > TOUR.niveaux[f]) continue;
    const p = planFut(f, y);
    for (const z of [-p.hz, 0, p.hz]) {
      const v = tour.groupe.localToWorld(new THREE.Vector3(p.cx + p.hx + TOUR.balcon, y, z)).project(camera);
      const sx = (v.x * 0.5 + 0.5) * innerWidth, sy = (-v.y * 0.5 + 0.5) * innerHeight;
      if (!best || sx > best[0]) best = [sx, sy];
    }
  }
  $('etiquette').style.transform = `translate(${best[0] + 10}px, ${best[1] - 22}px)`;
}

// ------------------------------------------------------------------ vue libre : tourner autour de la tour
// Orbite autour de l'axe de la tour, au doigt ou à la souris, avec inertie ; molette ou pincement pour approcher,
// glissé à deux doigts (ou clic droit) pour monter et descendre le regard. On y entre et on en sort par un seul
// mouvement continu depuis la vue d'origine, jamais une coupe. La caméra reste au-dessus des toits et du relief
// (grille de 8 m faite une fois) et dans le carré où les bâtiments existent. Les étages restent cliquables.
const ORB = { centre: centreTour.clone().setY(SOL + 70), rMin: 150, rMax: 800, elMin: 2, elMax: 68, hMin: -45, hMax: 55 };
const L = { actif: false, az: 0, el: 0, r: DIST_VUE, rVoulu: DIST_VUE, h: 0, vAz: 0, vEl: 0, k: 0, anim: null,
  ptrs: new Map(), depl: 0, glisse: false, pince: 0, plaf: -1e9,
  photo: 1 };   // part de la photo de la tour : elle s'efface caméra immobile avant le départ, revient après l'arrivée
const FONDU_PHOTO = 450;   // ms (une photo qui s'efface pendant que la caméra bouge dédouble la tour)
let plafond = null;
function altitudeInterdite(x, z) {   // altitude sous laquelle la caméra ne descend pas (toits et relief voisins + marge)
  const N = 250, PAS = 8, X0 = pr.ortho.x0, Y0 = pr.ortho.y0;
  if (!plafond) {
    plafond = new Float32Array(N * N).fill(-1e9);
    for (const [, toit, ext] of donneesBati) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let i = 0; i < ext.length; i += 2) { x0 = Math.min(x0, ext[i]); x1 = Math.max(x1, ext[i]); y0 = Math.min(y0, ext[i + 1]); y1 = Math.max(y1, ext[i + 1]); }
      for (let j = Math.max(0, Math.floor((Y0 - y1) / PAS)); j <= Math.min(N - 1, Math.floor((Y0 - y0) / PAS)); j++)
        for (let i = Math.max(0, Math.floor((x0 - X0) / PAS)); i <= Math.min(N - 1, Math.floor((x1 - X0) / PAS)); i++)
          plafond[j * N + i] = Math.max(plafond[j * N + i], toit);
    }
  }
  const y = -z, ci = Math.floor((x - X0) / PAS), cj = Math.floor((Y0 - y) / PAS);
  let h = -1e9;
  for (let j = cj - 3; j <= cj + 3; j++) for (let i = ci - 3; i <= ci + 3; i++) if (i >= 0 && j >= 0 && i < N && j < N) h = Math.max(h, plafond[j * N + i]);
  const mc = Math.round((x - mo.x0) / mo.pas), mr = Math.round((mo.y0 - y) / mo.pas);
  for (let r = mr - 2; r <= mr + 2; r++) for (let c = mc - 2; c <= mc + 2; c++) if (c >= 0 && r >= 0 && c < mo.n && r < mo.n) h = Math.max(h, anneauMoyen.hauteur(c, r));
  return h + 22;
}
const enDeg = THREE.MathUtils.radToDeg, lerp = THREE.MathUtils.lerp;
const dirSph = (b, el) => { const e = deg(el); return dirRel(b).multiplyScalar(Math.cos(e)).setY(Math.sin(e)); };   // relèvement et élévation en degrés
const douxVol = t => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;   // accélère jusqu'au milieu, ralentit à l'arrivée
function etatOrigine() {
  const d = VUE_TOUR.pos.clone().sub(ORB.centre);
  return { az: releve(VUE_TOUR.pos), el: enDeg(Math.atan2(d.y, Math.hypot(d.x, d.z))), r: d.length(), h: 0, k: 0 };
}
function marquerLibre(on) {
  document.body.classList.toggle('libre', on);
  $('b-libre-mot').textContent = on ? "Vue d'origine" : 'Vue libre';
  canvas.style.cursor = on ? 'grab' : 'default';
  $('b-libre').setAttribute('aria-pressed', on);
  const aide = $('libre-aide'); aide.classList.toggle('visible', on); clearTimeout(aide.t);
  aide.textContent = MOBILE ? 'Un doigt pour tourner · deux doigts pour approcher' : 'Glissez pour tourner · molette pour approcher · clic droit pour lever le regard';
  if (on) aide.t = setTimeout(() => aide.classList.remove('visible'), 5000);
}
function entrerLibre(direct = null) {
  if (S.mode !== 'tour' || L.actif) return;
  const de = etatOrigine();
  Object.assign(L, de, { actif: true, rVoulu: de.r, vAz: 0, vEl: 0, plaf: -1e9 });
  if (direct) { Object.assign(L, direct, { k: 1, rVoulu: direct.r, photo: 0 }); L.plaf = altitudeInterdite(...(() => { const p = ORB.centre.clone().addScaledVector(dirSph(L.az, L.el), L.r); return [p.x, p.z]; })()); }
  else L.anim = { t0: performance.now() + FONDU_PHOTO * L.photo, duree: 1800, de, vers: { az: de.az - 14, el: 9, r: Math.min(de.r, 520), h: 0, k: 1 }, sortie: false };
  definirSurvol(-1); marquerLibre(true);
}
function sortirLibre() {
  if (!L.actif || L.anim?.sortie) return;
  const vers = etatOrigine(), de = { az: L.az, el: L.el, r: L.r, h: L.h, k: L.k };
  vers.az = de.az + ((vers.az - de.az + 540) % 360) - 180;   // par le plus court
  L.vAz = L.vEl = 0; L.ptrs.clear();
  L.anim = { t0: performance.now(), duree: Math.min(5000, 1600 + Math.abs(vers.az - de.az) * 14 + Math.abs(vers.r - de.r) * 1.5 + Math.abs(vers.el - de.el) * 15), de, vers, sortie: true };
  definirSurvol(-1); marquerLibre(false);
}
$('b-libre').onclick = () => { if (L.actif && !L.anim?.sortie) sortirLibre(); else entrerLibre(); };
function majLibre(dt, now) {
  const f = Math.min(dt, 60) / 16.67;
  if (L.anim) {
    const a = L.anim, t = THREE.MathUtils.clamp((now - a.t0) / a.duree, 0, 1), u = douxVol(t);
    for (const c of ['az', 'el', 'r', 'h']) L[c] = lerp(a.de[c], a.vers[c], u);
    L.rVoulu = L.r;
    // le regard ne revient vers le cadrage d'origine qu'à la fin du retour ; à l'entrée il suit le mouvement
    L.k = a.sortie ? a.de.k * (1 - THREE.MathUtils.smoothstep(t, 0.55, 1)) : lerp(a.de.k, a.vers.k, u);
    if (t >= 1) { L.anim = null; if (a.sortie) { L.actif = false; L.k = 0; } }
  } else {
    if (!L.ptrs.size) { L.az += L.vAz * f; L.el += L.vEl * f; const d = 0.9 ** f; L.vAz *= d; L.vEl *= d; }
    L.k += (1 - L.k) * Math.min(1, 0.08 * f);
    L.el = THREE.MathUtils.clamp(L.el, ORB.elMin, ORB.elMax);
    L.rVoulu = THREE.MathUtils.clamp(L.rVoulu, ORB.rMin, ORB.rMax);
    L.h = THREE.MathUtils.clamp(L.h, ORB.hMin, ORB.hMax);
    L.r += (L.rVoulu - L.r) * (1 - 0.85 ** f);
  }
  const c = ORB.centre.clone(); c.y += L.h;
  const p = c.clone().addScaledVector(dirSph(L.az, L.el), L.r);
  // toits et collines : la caméra monte avant de les atteindre (marge de 24 m autour), redescend lentement
  const lim = altitudeInterdite(p.x, p.z);
  L.plaf = L.plaf < -1e8 ? lim : L.plaf + (lim - L.plaf) * Math.min(1, (lim > L.plaf ? 0.3 : 0.05) * f);
  if (p.y < L.plaf) {
    p.y = lerp(p.y, L.plaf, L.k);
    if (!L.anim && L.k > 0.99) L.el = Math.max(L.el, enDeg(Math.asin(THREE.MathUtils.clamp((p.y - c.y) / L.r, -1, 1))));
  }
  camera.position.copy(p).add(new THREE.Vector3(S.pv.x * 5, -S.pv.y * 2.5, 0).applyQuaternion(camera.quaternion).multiplyScalar(1 - L.k));
  camera.lookAt(VUE_TOUR.cible.clone().lerp(c, L.k));
}
canvas.addEventListener('pointerdown', e => {
  if (!L.actif || S.mode !== 'tour' || S.vol || L.anim?.sortie) return;
  if (L.anim) L.anim = null;   // on reprend la main pendant l'entrée : le regard finit de se poser tout seul
  canvas.setPointerCapture(e.pointerId);
  L.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, haut: e.button === 2 || e.shiftKey });
  if (L.ptrs.size === 1) { L.depl = 0; L.glisse = false; }
  L.vAz = L.vEl = 0; L.pince = 0;
  canvas.style.cursor = 'grabbing';
});
canvas.addEventListener('pointermove', e => {
  const p = L.ptrs.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y, dt = Math.max(4, e.timeStamp - p.t);
  p.x = e.clientX; p.y = e.clientY; p.t = e.timeStamp;
  L.depl += Math.abs(dx) + Math.abs(dy);
  if (L.depl > 7 && !L.glisse) { L.glisse = true; definirSurvol(-1); }
  const ka = (MOBILE ? 200 : 180) / Math.max(innerWidth, 400);   // degrés par pixel : la largeur de l'écran ≈ 200°
  if (L.ptrs.size === 1 && !p.haut) {
    L.az += dx * ka; L.el += dy * ka * 0.7;
    const v = 16.67 / dt; L.vAz = L.vAz * 0.4 + dx * ka * v * 0.6; L.vEl = L.vEl * 0.4 + dy * ka * 0.7 * v * 0.6;
  } else if (L.ptrs.size === 1) L.h += dy * 0.3 * L.r / 400;
  else if (L.ptrs.size === 2) {
    const [a, b] = [...L.ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (L.pince > 0) L.rVoulu *= L.pince / d;
    L.pince = d; L.h += dy * 0.15 * L.r / 400;
  }
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => {
  if (!L.ptrs.delete(e.pointerId)) return;
  L.pince = 0;
  if (!L.ptrs.size) canvas.style.cursor = L.actif ? 'grab' : 'default';
});
canvas.addEventListener('wheel', e => {
  if (!L.actif || S.mode !== 'tour' || L.anim?.sortie) return;
  e.preventDefault();
  L.rVoulu = THREE.MathUtils.clamp(L.rVoulu * Math.exp(e.deltaY * 0.0011), ORB.rMin, ORB.rMax);
}, { passive: false });
canvas.addEventListener('contextmenu', e => { if (L.actif) e.preventDefault(); });
addEventListener('keydown', e => {
  if (!L.actif || S.mode !== 'tour' || e.target.closest?.('#heures, #selecteur')) return;
  if (e.key === 'ArrowLeft') L.vAz -= 1.2; else if (e.key === 'ArrowRight') L.vAz += 1.2;
  else if (e.key === 'ArrowUp') L.vEl += 0.6; else if (e.key === 'ArrowDown') L.vEl -= 0.6;
  else if (e.key === '+' || e.key === '=') L.rVoulu *= 0.85; else if (e.key === '-') L.rVoulu *= 1.18;
  else if (e.key === 'Escape') sortirLibre();
});

// ------------------------------------------------------------------ vols
// ------------------------------------------------------------------ regard à l'arrêt
// Sur un écran plus étroit que le 16:9 (téléphone, tablette), l'écran ne montre qu'une tranche de la photo de l'arrêt.
// On tourne la tête en glissant, sans bouger : la photo, prise du même point, reste exacte. Les limites sont celles
// de la photo (3:2, champ élargi) : jamais un bord en 3D brute. Sur un écran 16:9 ou plus large, la limite vaut 0.
const R = { pan: 0, voulu: 0, ptr: -1, x: 0, vu: false };
function regardMax(fov = camera.fov) {
  const T = Math.tan(THREE.MathUtils.degToRad(fov) / 2), z = camera.zoom, h = Math.atan(T * camera.aspect / z);
  const horizontal = Math.atan(T * 16 / 9) - h;
  const vertical = Math.acos(Math.min(1, (ASPECT_PHOTO / (16 / 9)) * Math.cos(h) / z)) - h;   // les coins hauts et bas
  return Math.max(0, Math.min(horizontal, vertical) - 0.012);
}
const auRegard = () => S.mode === 'visite' && S.arret >= 0 && !S.vol;
// Téléphone et tablette : la tour au centre de l'écran, autant que la photo de l'arrêt le permet (écran couché ou
// 16:9 : aucune marge, on garde le cadrage de la photo ; écran debout : la tour au centre).
function cadrerTour() {
  if (!MOBILE) return;
  const ecart = posTour.clone().sub(cibleTourPhoto).angleTo(posTour.clone().sub(cibleTourCentre));
  cibleTour.copy(cibleTourPhoto).lerp(cibleTourCentre, Math.min(1, regardMax(FOV_TOUR) / ecart));
}
addEventListener('resize', cadrerTour); cadrerTour();
canvas.addEventListener('pointerdown', e => {
  if (!auRegard() || regardMax() <= 0) return;
  canvas.setPointerCapture(e.pointerId); R.ptr = e.pointerId; R.x = e.clientX;
});
canvas.addEventListener('pointermove', e => {
  if (R.ptr !== e.pointerId || !auRegard()) return;
  const T = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), m = regardMax();
  // l'image suit le doigt : la largeur de l'écran vaut son champ horizontal
  R.voulu = THREE.MathUtils.clamp(R.voulu + (e.clientX - R.x) * 2 * Math.atan(T * camera.aspect / camera.zoom) / innerWidth, -m, m);
  R.x = e.clientX;
  if (!R.vu && Math.abs(R.voulu) > 0.03) { R.vu = true; $('regard-aide').classList.remove('visible'); }
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => { if (R.ptr === e.pointerId) R.ptr = -1; });
function aideRegard() {   // à la première pièce où l'on peut tourner la tête
  if (R.vu || regardMax() < 0.05) return;
  const a = $('regard-aide'); a.classList.add('visible'); clearTimeout(a.t); a.t = setTimeout(() => a.classList.remove('visible'), 5000);
}
const AXE_Y = new THREE.Vector3(0, 1, 0);

function lancerVol(vol, { sens = 1, fin, de = null, vers = null } = {}) {
  S.vol = { vol, t0: performance.now(), sens, fin, de, vers, t: 0, pan: R.pan };
  R.pan = R.voulu = 0; R.ptr = -1; $('regard-aide').classList.remove('visible');
  document.body.classList.add('en-vol');
}
// Quand la fenêtre est de l'autre côté de la tour, le vol la contourne par le plus court arc, à distance, en
// regardant la tour : un point de passage à mi-chemin angulaire, entre l'altitude de départ et celle de l'étage.
const releve = (p) => (THREE.MathUtils.radToDeg(Math.atan2(p.x - centreTour.x, -(p.z - centreTour.z))) + 360) % 360;
function contournement(de, vers) {
  const a = releve(de), b = releve(vers); let d = ((b - a + 540) % 360) - 180;
  if (Math.abs(d) < 75) return [];
  const m = a + d * 0.55, r = 190;
  const pos = centreTour.clone().addScaledVector(dirRel(m), r); pos.y = vers.y * 0.7 + de.y * 0.3 + 12;
  const dir = vers.clone().sub(pos); dir.y *= 0.3;
  return [{ pos, dir: dir.normalize() }];
}
function choisirEtage(k) {
  L.vAz = L.vEl = 0; L.ptrs.clear(); if (L.actif) $('libre-aide').classList.remove('visible');
  placerAppartement(k);
  appart.ouvrir(0);
  U.uSelection.value = k; definirSurvol(-1);
  const arrivee = arretMonde(appart.arrets[0]);
  const depart = { pos: camera.position.clone(), cible: camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(DIST_VUE)), fov: camera.fov };
  const passages = contournement(depart.pos, arrivee.pos);
  const vol = new Vol({ depart, arrivee, passages, duree: passages.length ? 8.8 : 6.2 });
  S.volTour = vol; S.mode = 'vol'; majModes();
  cadrerOmbre(appart.groupe.getWorldPosition(new THREE.Vector3()), 170);
  lancerVol(vol, { de: 'tour', vers: 'fenetre', fin: () => { S.mode = 'visite'; S.arret = 0; majModes(); majBarre(); entrerVisite(); aideRegard(); } });
}
function entrerVisite() {
  tour.verre.castShadow = true;
  cadrerOmbre(appart.groupe.getWorldPosition(new THREE.Vector3()), 24, 400);
  soleil.shadow.normalBias = 0.03;
}
function cheminEntre(i, j) {   // i < j : rail en avant de l'arrêt i à l'arrêt j, par les portes et les arrêts intermédiaires
  const passages = [];
  for (let a = i; a < j; a++) {
    const cle = `${appart.arrets[a].id}>${appart.arrets[a + 1].id}`;
    for (const p of appart.passages[cle] || []) passages.push({ pos: versMonde(p.pos), dir: dirMonde(p.dir) });
    if (a + 1 < j) { const s = appart.arrets[a + 1]; const d = versMonde(s.cible).sub(versMonde(s.pos)); d.y *= 0.25; passages.push({ pos: versMonde(s.pos), dir: d.normalize() }); }
  }
  const durees = [3.4, 3.8, 3.8];
  let duree = 0; for (let a = i; a < j; a++) duree += durees[a];
  if (j - i > 1) duree *= 0.8;
  return new Vol({ depart: arretMonde(appart.arrets[i]), arrivee: arretMonde(appart.arrets[j]), passages, duree });
}
function allerA(j) {
  if (S.mode !== 'visite' || j === S.arret || S.vol) return;
  const i = S.arret;
  if (j > i) {
    const vol = cheminEntre(i, j);
    const ouvrirBaie = i === 0;
    lancerVol(vol, { de: appart.arrets[i].id, vers: appart.arrets[j].id, fin: () => { S.arret = j; majBarre(); aideRegard(); }, baie: ouvrirBaie });
    S.vol.baie = ouvrirBaie ? 1 : 0;
  } else {
    const vol = cheminEntre(j, i);
    lancerVol(vol, { sens: -1, de: appart.arrets[i].id, vers: appart.arrets[j].id, fin: () => { S.arret = j; majBarre(); aideRegard(); } });
    S.vol.baie = j === 0 ? -1 : 0;
  }
  S.arret = -2; majBarre();
}
function retourTour() {
  if (S.vol) return;
  const finir = () => {
    S.mode = 'vol'; majModes();
    cadrerOmbre(centreTour, 170); soleil.shadow.normalBias = 0.35;
    lancerVol(S.volTour, { sens: -1, de: 'fenetre', vers: 'tour', fin: () => { S.mode = 'tour'; U.uSelection.value = -10; U.uSelForce.value = 1; U.uDecoupe.value.x = -10; appart.groupe.visible = false; S.arret = -1; rafraichirOmbre(300); majModes(); } });
  };
  if (S.arret > 0) { const vol = cheminEntre(0, S.arret); lancerVol(vol, { sens: -1, de: appart.arrets[S.arret].id, vers: 'fenetre', fin: finir }); S.vol.baie = -1; S.arret = -2; majBarre(); }
  else finir();
}
function majModes() {
  document.body.classList.toggle('mode-tour', S.mode === 'tour');
  document.body.classList.toggle('mode-visite', S.mode === 'visite');
}

// ------------------------------------------------------------------ mesures
const perf = { images: 0, t0: performance.now(), fps: 0, ms: [], journal: [] };
window.__perf = perf;
function mesurer(dt) {
  perf.ms.push(dt); if (perf.ms.length > 240) perf.ms.shift();
  if (perf.trace) perf.trace.push([perf.phase, dt]);   // mesure scriptée : images réellement rendues
  perf.images++;
  const now = performance.now();
  if (now - perf.t0 > 1000) {
    perf.fps = perf.images * 1000 / (now - perf.t0); perf.images = 0; perf.t0 = now;
    const tri = [...perf.ms].sort((a, b) => a - b), p95 = tri[Math.floor(tri.length * 0.95)] || 0;
    perf.p95 = p95;
    perf.journal.push({ t: Math.round(now), mode: S.mode, fps: +perf.fps.toFixed(1), p95: +p95.toFixed(1) });
    if (perf.journal.length > 600) perf.journal.shift();
    const i = renderer.info.render;
    $('fps').textContent = `${perf.fps.toFixed(0)} i/s · p95 ${p95.toFixed(1)} ms · dpr ${dpr}\n${(i.triangles / 1e6).toFixed(2)} M tri · ${i.calls} appels · relief ${(anneaux.reduce((s, a) => s + a.sommetsActifs(), 0) / 1e6).toFixed(2)} M somm.`;
    perf.triangles = i.triangles; perf.appels = i.calls; perf.dpr = dpr;
  }
}

// ------------------------------------------------------------------ boucle
let image = 0, avant = performance.now(), premier = true;
const regard = new THREE.Vector3();
// Cadence : 60 i/s au plus pendant les vols et quand on bouge la souris, 30 i/s au repos (la mer reste vivante).
// Au-delà, un écran 144 Hz faisait tourner la carte graphique à fond pour rien.
const CADENCE = Number(Q.get('cadence')) || 60, CADENCE_REPOS = Number(Q.get('repos')) || 30;
let derniereAction = performance.now();
for (const ev of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart']) addEventListener(ev, () => { derniereAction = performance.now(); }, { passive: true });
const adapt = { t0: performance.now(), n: 0, somme: 0, attente: 0 };
function adapter(now, dt) {   // résolution adaptative, jugée sur 1,5 s d'images rendues
  if (Q.get('dpr')) return;
  adapt.n++; adapt.somme += dt;
  if (now - adapt.t0 < 1500) return;
  const moy = adapt.somme / adapt.n, cible = 1000 / (S.vol || now - derniereAction < 2000 ? CADENCE : CADENCE_REPOS);
  adapt.t0 = now; adapt.n = 0; adapt.somme = 0;
  if (adapt.attente > 0) { adapt.attente--; return; }
  let d = dpr;
  if (moy > cible * 1.35 && dpr > DPR_MIN) d = Math.max(DPR_MIN, dpr - 0.15);
  else if (moy < cible * 1.08 && dpr < DPR_MAX && !S.vol) d = Math.min(DPR_MAX, dpr + 0.1);
  if (d !== dpr) { dpr = +d.toFixed(2); redimensionner(); adapt.attente = 1; }
}
const fige = { signature: '', n: 0, actif: false }, PAUSE_PHOTO = Q.get('pause') !== '0';
let noteVue = false;
function boucle() {
  requestAnimationFrame(boucle);
  const now = performance.now();
  const cadence = S.vol || now - derniereAction < 2000 ? CADENCE : CADENCE_REPOS;
  if (now - avant < 1000 / cadence - 2) return;   // pas encore l'heure de la prochaine image
  const dt = now - avant; avant = now;
  image++;
  U.uTemps.value = now / 1000; finition.uniforms.uTemps.value = (now / 1000) % 10; ciel.uniforms.uTemps.value = (now / 1000) % 1000;
  majHeure(now);
  { // position du soleil à l'écran pour le voile doré (z : 1 face au soleil, 0 dos au soleil)
    const p = camera.position.clone().addScaledVector(dirSoleil, 5000).project(camera), f = camera.getWorldDirection(new THREE.Vector3());
    // en vue libre on peut faire face au soleil bas : le voile est réduit de moitié pour ne pas éblouir
    finition.uniforms.uSoleil.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, Math.max(0, f.dot(dirSoleil)) ** 2 * (1 - 0.5 * (S.mode === 'tour' && L.actif ? L.k : 0)));
    finition.uniforms.uAspect.value = camera.aspect;
  }
  nMer.offset.set(now * 0.0000045, now * 0.0000021);
  merU.uTempsMer.value = now / 1000;
  merU.uSoleilVue.value.copy(dirSoleil).transformDirection(camera.matrixWorldInverse);
  if (flotte) flotte.maj(Math.min(dt, 100) / 1000, now / 1000);

  if (S.vol) {
    const { vol, t0, sens } = S.vol;
    const t = Math.min(1, (now - t0) / 1000 / vol.duree); S.vol.t = t;
    const u = sens > 0 ? t : 1 - t;
    const e = vol.echantillon(u);
    camera.position.copy(e.pos); regard.copy(e.pos).add(e.regard); camera.lookAt(regard);
    // le regard tourné à l'arrêt revient dans l'axe au début du vol
    if (S.vol.pan) camera.rotateOnWorldAxis(AXE_Y, S.vol.pan * (1 - THREE.MathUtils.smoothstep(t, 0, 0.3)));
    if (Math.abs(camera.fov - e.fov) > 1e-3) { camera.fov = e.fov; camera.updateProjectionMatrix(); }
    if (S.vol.baie === 1) appart.ouvrir(Math.min(1, t / 0.4));
    if (S.vol.baie === -1) appart.ouvrir(Math.max(0, Math.min(1, (1 - t) / 0.4)));
    if (S.mode === 'vol' && sens > 0) U.uFlash.value = Math.max(0, 1 - t * 3);
    if (S.mode === 'vol') U.uSelForce.value = 1 - THREE.MathUtils.smoothstep(u, 0.55, 0.9);
    if (t >= 1) { const f = S.vol.fin; S.vol = null; document.body.classList.remove('en-vol'); f && f(); }
  } else if (S.mode === 'tour') {
    // légère parallaxe à la souris : la tour reste un plan fixe qui respire
    S.pv.lerp(S.parallaxe, 0.04);
    L.photo = THREE.MathUtils.clamp(L.photo + (L.actif ? -1 : 1) * dt / FONDU_PHOTO, 0, 1);
    if (L.actif) majLibre(dt, now);
    else {
      camera.position.copy(VUE_TOUR.pos).add(new THREE.Vector3(S.pv.x * 5, -S.pv.y * 2.5, 0).applyQuaternion(camera.quaternion));
      camera.lookAt(VUE_TOUR.cible);
    }
    if (camera.fov !== VUE_TOUR.fov) { camera.fov = VUE_TOUR.fov; camera.updateProjectionMatrix(); }
    if (aRaycaster && sourisActive && !L.ptrs.size && !L.anim) { aRaycaster = false; definirSurvol(etageSous(...souris.userData)); }
    placerEtiquette();
  }
  if (auRegard()) {   // à l'arrêt : la caméra de l'arrêt, tournée du regard
    const m = regardMax(); R.voulu = THREE.MathUtils.clamp(R.voulu, -m, m);
    R.pan += (R.voulu - R.pan) * Math.min(1, dt / 90);
    if (Math.abs(R.voulu - R.pan) < 1e-5) R.pan = R.voulu;
    const a = arretMonde(appart.arrets[S.arret]);
    camera.position.copy(a.pos); camera.lookAt(a.cible); if (R.pan) camera.rotateOnWorldAxis(AXE_Y, R.pan);
  }
  if (S.mode === 'visite' || S.vol) {   // point de la caméra sur le plan
    const l = appart.groupe.worldToLocal(camera.position.clone());
    const c = $('plan-cam'); c.setAttribute('cx', (l.x + 7.6) * 12); c.setAttribute('cy', (-l.z + 0.4) * 12 + 14);
  }

  // Photo fixe : quand la photo de l'arrêt couvre tout l'écran et que rien ne change (caméra, heure, étage survolé,
  // taille), l'image affichée reste juste. On ne recalcule alors ni le relief, ni les ombres, ni la 3D : la carte
  // graphique se repose (téléphone : moins de chauffe et de batterie). Tout changement relance le rendu aussitôt.
  camera.updateMatrixWorld();
  const etatPhoto = majPhotos();
  { // la vue par la baie est celle de l'étage photographié : on le dit quand on visite un autre étage
    const dit = S.mode === 'visite' && S.arret >= 0 && !S.vol && etagePhotos > 0 && etageAppart !== etagePhotos && !!appart.arrets[S.arret].vueDehors && Q.get('baies') !== '3d';
    if (dit !== noteVue) { noteVue = dit; const n = $('vue-note'); n.textContent = `Vue photographiée à l'étage ${etagePhotos}`; n.classList.toggle('visible', dit); }
  }
  const signature = etatPhoto.plein ? `${etatPhoto.cle}|${camera.matrixWorld.elements.map(x => x.toFixed(5)).join()}|${camera.fov}|${camera.zoom.toFixed(4)}|${innerWidth}x${innerHeight}@${dpr}|${H.appliquee}|${H.voulue}|${H.envA}|${S.mode}|${S.arret}` : '';
  fige.n = signature && signature === fige.signature ? fige.n + 1 : 0; fige.signature = signature;
  // (jamais avant la première mesure d'images par seconde : les outils l'attendent pour savoir la page prête)
  if (PAUSE_PHOTO && fige.n > 3 && !premier && perf.fps > 0) {
    if (!fige.actif) { fige.actif = true; $('fps').textContent = `photo fixe : 3D en pause · dpr ${dpr}`; }
    perf.pauses = (perf.pauses || 0) + 1;
    return;
  }
  fige.actif = false;
  const budget = { n: premier ? 400 : 3 };
  let relief = 0;
  for (const a of anneaux) relief += a.maj(camera, budget, image);
  premier = false;
  if (relief > 0 || now < ombreJusqua || (S.vol && (S.vol.baie || image % 4 === 0))) renderer.shadowMap.needsUpdate = true;
  renderer.info.reset();
  composer.render();
  mesurer(dt);
  adapter(now, dt);
}

// ------------------------------------------------------------------ photos aux arrêts
// data/photos/photos.json : { "etage": 24, "arrets": { "tour": "tour.jpg", "fenetre": "fenetre.jpg", ... } }.
// Les photos intérieures sont faites à cet étage et valent à tous (même appartement) : voir majPhotos().
const photos = creerPhotos({ renderer, scene, tour, appart });
composer.addPass(photos.pass);
let etagePhotos = -1;
// Étalonnage de la 3D sur les photos (photos.json « etalonnage », mesuré par tools/etalonner.py) : la 3D prend la
// couleur des photos (plus chaude, un peu plus contrastée), mélangée entre l'arrêt de départ et celui d'arrivée en vol.
// Il dépend de la lumière, pas de l'étage : il vaut aussi aux étages sans photos. ?etal=0 le coupe (comparaison).
// Il dépend aussi de l'heure : un étalonnage par moment (photos.json « moments »), mélangé entre les deux moments voisins.
let etalonnage = null;   // moment -> arrêt -> [bdb r, g, b, gain, décalage]
const NEUTRE = [1, 1, 1, 1, 0];
const etalCourant = [1, 1, 1, 1, 0];
const momentsVoisins = () => { const e = H.etat; return e ? { a: e.A.id, b: e.B.id, f: e.f } : { a: 'coucher', b: 'coucher', f: 0 }; };
function majEtalonnage() {
  if (!etalonnage) return null;
  const mv = momentsVoisins();
  const de = id => { const a = etalonnage[mv.a]?.[id] || NEUTRE, b = etalonnage[mv.b]?.[id] || NEUTRE; return a.map((x, i) => x + (b[i] - x) * mv.f); };
  let e;
  if (S.vol && S.vol.de && S.vol.vers) {
    const k = THREE.MathUtils.smoothstep(S.vol.t, 0.15, 0.85), a = de(S.vol.de), b = de(S.vol.vers);
    e = a.map((x, i) => x + (b[i] - x) * k);
  } else if (S.mode === 'visite' && S.arret >= 0) e = de(appart.arrets[S.arret].id);
  else if (S.mode === 'visite') e = etalCourant;   // entre deux états (arret = -2) : on garde le dernier
  else e = de('tour');
  for (let i = 0; i < 5; i++) etalCourant[i] = e[i];
  return etalCourant;
}
// ?photos=temoin charge data/photos/temoin/ (guides teintés et quadrillés, pour contrôler l'alignement).
const JEU_PHOTOS = /^[a-z0-9_-]+$/.test(Q.get('photos') || '') && Q.get('photos') !== '0' ? Q.get('photos') + '/' : '';
const DOSSIER_PHOTOS = DATA + 'photos/' + JEU_PHOTOS;
// les cartes de positions demandent des cibles de rendu en flottants (présentes sur presque tous les téléphones)
if (!GUIDE && Q.get('photos') !== '0' && renderer.extensions.has('EXT_color_buffer_float')) fetch(DOSSIER_PHOTOS + 'photos.json').then(r => r.ok ? r.json() : null).then(m => {
  if (!m) return;
  etagePhotos = m.etage;
  // l'entrée principale est le coucher (lumière d'origine) ; « moments » ajoute les autres heures, même forme
  const jeux = { coucher: m, ...(m.moments || {}) };
  if (Q.get('etal') !== '0') { etalonnage = {}; for (const [k, j] of Object.entries(jeux)) if (j.etalonnage) etalonnage[k] = j.etalonnage; }
  for (const [moment, j] of Object.entries(jeux)) for (const [id, f] of Object.entries(j.arrets || {})) {
    const cam = id === 'tour' ? () => ({ pos: VUE_TOUR.pos, cible: cibleTourPhoto, fov: FOV_TOUR })
      : () => arretMonde(appart.arrets.find(a => a.id === id));
    photos.definir(id, cam, DOSSIER_PHOTOS + f + ((j.version || m.version) ? '?v=' + (j.version || m.version) : ''), moment);
  }
}).catch(() => {});
function majPhotos() {
  const lisse = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b), voulus = {};
  // Les photos de l'appartement témoin valent à tous les étages (même appartement). Hors de son étage : de
  // l'intérieur, elles ne couvrent que l'appartement et la vue par les baies reste la 3D de l'étage visité ; la façade
  // (fenêtre) est la même partout, sauf au dernier étage, sans étage au-dessus.
  const ok = id => id === 'tour' || etagePhotos > 0;
  let masque = null;
  if (etageAppart > 0 && etageAppart !== etagePhotos) {
    const dernier = etageAppart >= TOUR.niveaux[0];
    masque = { fenetre: dernier ? 2 : 0 };
    // Pièces dont la photo montre le paysage (vueDehors) : la photo de l'étage témoin reste entière, vue comprise.
    // Essai du 8/12 refusé par le jury (P0) : l'appartement en photo et la 3D de l'étage par la baie donnaient une
    // maquette grise derrière la vitre. ?baies=3d le rejoue. Le plan annonce « photos de l'étage 24 ».
    if (Q.get('baies') === '3d') for (const a of appart.arrets) if (a.vueDehors) masque[a.id] = 1;
    if (dernier) {   // plan du nez de dalle (devant le balcon) et dessous de la dalle haute
      const n = dirMonde([0, 0, 1]), f = versMonde([0, TOUR.etage - TOUR.dalle, TOUR.balcon + 0.1]);
      masque.facade = [n.x, n.z, n.x * f.x + n.z * f.z, f.y];
    }
  }
  if (S.vol) {
    const t = S.vol.t;
    // au téléphone, la photo quitte et rejoint la 3D plus près des arrêts : tant qu'elle est visible en vol, la
    // scène est rendue une seconde fois (carte de positions), ce qui pèse sur une petite carte graphique
    if (S.vol.de && ok(S.vol.de)) voulus[S.vol.de] = 1 - lisse(0.0, MOBILE ? 0.16 : 0.25, t);
    if (S.vol.vers && ok(S.vol.vers)) voulus[S.vol.vers] = lisse(MOBILE ? 0.78 : 0.65, 1.0, t);
  } else if (S.mode === 'tour') voulus.tour = lisse(0, 1, L.photo);
  else if (S.mode === 'visite' && S.arret >= 0 && ok(appart.arrets[S.arret].id)) voulus[appart.arrets[S.arret].id] = 1;
  if (S.survol > 0) { const y = tour.groupe.localToWorld(new THREE.Vector3(0, niveauY(S.survol), 0)).y; photos.bande(y, y + TOUR.etage); }
  else photos.bande(1e9, -1e9);
  const tampon = renderer.getDrawingBufferSize(new THREE.Vector2());
  return photos.maj(camera, voulus, `${etageAppart}|${appart.groupe.visible ? 1 : 0}|${appart.ouverture > 0.5 ? 1 : 0}`, tampon.x, tampon.y, !!S.vol, majEtalonnage(), momentsVoisins(), masque);
}

// Préchauffage : une image rendue sous l'écran de chargement avec l'appartement visible (ses quatre lumières
// changent le programme de toutes les matières) et le verre qui porte ombre. Sinon le GPU compile tout au départ
// du premier vol : la page gelait plusieurs secondes (mesuré le 8/12).
function prechauffer() {
  const avantDecoupe = U.uDecoupe.value.clone(), ombreVerre = tour.verre.castShadow;
  placerAppartement(24); tour.verre.castShadow = true; renderer.shadowMap.needsUpdate = true;
  camera.position.copy(VUE_TOUR.pos); camera.lookAt(VUE_TOUR.cible);
  composer.render();
  appart.groupe.visible = false; U.uDecoupe.value.copy(avantDecoupe); tour.verre.castShadow = ombreVerre; etageAppart = -1;
  composer.render();
}
// textures de l'appartement envoyées au GPU dès leur arrivée, pas au premier passage dans la pièce
appart.textures().then(ts => { for (const t of ts) renderer.initTexture(t); });

// démarrage
{ const e = etatHeure(H.voulue); await Promise.all([chargerCiel(e.A.ciel), chargerCiel(e.B.ciel)]); }
appliquerHeure(H.voulue); majCurseur(); H.vue = H.voulue;
cadrerOmbre(centreTour, 170);
// les autres ciels (HDR complets, 3 à 5 Mo chacun) ne sont chargés que si le visiteur va vers la barre des heures :
// survol (bureau), toucher ou clavier ; qui ne change pas d'heure ne les télécharge jamais
const chargerTousCiels = () => { for (const k of CLES) chargerCiel(k.ciel); };
for (const ev of ['pointerenter', 'pointerdown', 'focusin']) $('heures').addEventListener(ev, chargerTousCiels, { once: true });
progres('Construction de la tour');
// accès direct pour les captures : ?etage=24&arret=sejour
const etageDirect = Number(Q.get('etage'));
if (etageDirect >= 2) {
  placerAppartement(etageDirect); U.uSelection.value = etageDirect; U.uSelForce.value = 0;
  const i = Math.max(0, appart.arrets.findIndex(a => a.id === (Q.get('arret') || 'fenetre')));
  const a = arretMonde(appart.arrets[i]);
  { const arr = arretMonde(appart.arrets[0]), passages = contournement(VUE_TOUR.pos, arr.pos);
    S.volTour = new Vol({ depart: { pos: VUE_TOUR.pos.clone(), cible: VUE_TOUR.cible.clone(), fov: VUE_TOUR.fov }, arrivee: arr, passages, duree: passages.length ? 8.8 : 6.2 }); }
  camera.position.copy(a.pos); camera.lookAt(a.cible); camera.fov = GUIDE ? fovPhoto(a.fov) : a.fov; camera.updateProjectionMatrix();
  S.mode = 'visite'; S.arret = i; if (i > 0) appart.ouvrir(1); entrerVisite();
} else {
  S.mode = 'tour'; prechauffer();
  // ?libre=relèvement,élévation,distance[,hauteur] : vue libre posée d'emblée (captures sous tous les angles)
  if (Q.get('libre')) { const [az, el, r, h = 0] = Q.get('libre').split(',').map(Number); majModes(); entrerLibre({ az, el, r, h }); }
}
majModes(); majBarre();
rafraichirOmbre(3000);
requestAnimationFrame(boucle);
setTimeout(() => $('chargement').classList.add('fini'), 300);
// bureau : les orthos pleine résolution remplacent les versions légères en arrière-plan ; l'image finale est la même
if (!MOBILE) (async () => {
  // AVIF d'abord (40 % plus léger à écart égal, tools/compresser_web.py) ; le .jpg si le navigateur ne le lit pas
  const pleine = async (f) => { const t = await chargeurTex.loadAsync(DATA + f.replace(/\.jpg$/, '.avif')).catch(() => chargeurTex.loadAsync(DATA + f));
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
  const [tp, tm, tl] = await Promise.all([Promise.all([...Array(16)].map((_, k) => pleine(`ortho_proche_${k % 4}_${k >> 2}.jpg`))),
    pleine(meta.moyen.ortho.fichier), pleine(meta.lointain.ortho.fichier)]);
  tp.forEach((t, k) => { const vieille = matsProches[k].map; renderer.initTexture(t); matsProches[k].map = t; matsBati[k].map = t; vieille.dispose(); });
  for (const [m, t] of [[matMoyen, tm], [matLoin, tl]]) { const vieille = m.map; renderer.initTexture(t); m.map = t; vieille.dispose(); }
  window.__orthosHD = true;
})().catch(e => console.warn('orthos pleine résolution indisponibles', e));
window.__app = { R, regardMax, composer, bloom, finition, rt, soleil, flotte: () => flotte, regDpr: (d) => { dpr = d; redimensionner(); }, S, camera, scene, renderer, tour, appart, anneaux, choisirEtage, allerA, retourTour, definirSurvol, U, Vol, VUE_TOUR, dirSoleil, H, appliquerHeure, allerHeure, ciel, ciels, chargerCiel, L, entrerLibre, sortirLibre };
