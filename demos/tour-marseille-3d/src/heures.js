// Heures du jour : un curseur continu h de 0 (matin) à 4 (nuit), le coucher (2) étant la lumière d'origine, approuvée.
// - Ciel dessiné à chaque pixel (dôme qui suit la caméra) à partir de deux HDRI Poly Haven (CC0) fondues l'une dans
//   l'autre, chacune à son propre relèvement (pas de ciel qui tourne pendant le fondu). Heure bleue et nuit reprennent
//   le ciel du couchant (mêmes nuages, quelques minutes plus tard) : soleil effacé, ciel assombri et bleui, lueur rouge
//   à l'horizon, ceinture de Vénus, halo orangé de la ville sur la terre, étoiles et pleine lune au nord-est.
// - L'éclairage d'ambiance est refait (PMREM) à partir du même ciel, plafonné, quand l'heure change.
// - Chaque moment fixe le soleil (ou la lune), l'exposition, la brume, l'étalonnage chaud et la part des lumières
//   allumées (uNuit : fenêtres, rues, bateaux) ; entre deux moments, tout est interpolé.
import * as THREE from 'three';

export const MOMENTS = ['matin', 'jour', 'coucher', 'bleue', 'nuit'];
export const NOMS = { matin: 'Matin', jour: 'Jour', coucher: 'Coucher', bleue: 'Heure bleue', nuit: 'Nuit' };
export const H_COUCHER = 2;
// Part des lumières artificielles allumées (fenêtres de la tour et de la ville, rues, quais, bateaux), partagée par
// tous les matériaux : 0 au coucher d'origine, 1 la nuit.
export const NUIT = { value: 0 };

// Pleine lune de décembre : elle se lève au nord-est quand le soleil se couche au sud-ouest.
export const LUNE = { releve: 60, el: 12 };

// Réglages par moment. ciel : HDRI de fond ; releve et el : direction de la lumière directionnelle (soleil ou lune) ;
// I et lum : son intensité et sa couleur ; expo : exposition ; chaud : étalonnage de la passe de finition ; voile :
// diffusion autour du soleil ; brume : densité du brouillard ; pail, pailC : paillettes sur la mer ; nuit : lumières
// artificielles (0 au coucher d'origine, 1 la nuit) ; crep, mult, lueur, ceinture, ville, etoiles, lune : ciel ;
// bloom : part du halo lumineux (à midi, le reflet du soleil sur le verre de la tour faisait un grand halo blanc ;
// en plein jour rien d'autre ne dépasse son seuil : on l'éteint).
export const CLES = [
  { id: 'matin', ciel: 'kloppenheim', releve: 128, el: 6, I: 2.6, lum: [1.0, 0.75, 0.53], expo: 0.9, chaud: [1.05, 1.0, 0.9], voile: 0.35,
    brume: 7.0e-5, pail: 1, pailC: [1.0, 0.76, 0.5], nuit: 0, crep: 0, mult: [1, 1, 1], lueur: 0, ceinture: 0, ville: 0, etoiles: 0, lune: 0, env: 1, bloom: 1 },
  { id: 'jour', ciel: 'route', releve: 215, el: 13, I: 2.9, lum: [1.0, 0.9, 0.78], expo: 0.82, chaud: [1.02, 1.0, 0.96], voile: 0.15,
    brume: 5.0e-5, pail: 1, pailC: [1.0, 0.92, 0.8], nuit: 0, crep: 0, mult: [1, 1, 1], lueur: 0, ceinture: 0, ville: 0, etoiles: 0, lune: 0, env: 1, bloom: 0 },
  { id: 'coucher', ciel: 'industriel', releve: 238, el: 5, I: 3.2, lum: [1.0, 0.66, 0.40], expo: 0.9, chaud: [1.06, 1.0, 0.88], voile: 0.5,
    brume: 5.5e-5, pail: 1, pailC: [1.0, 0.72, 0.45], nuit: 0, crep: 0, mult: [1, 1, 1], lueur: 0, ceinture: 0, ville: 0, etoiles: 0, lune: 0, env: 1, bloom: 1 },
  { id: 'bleue', ciel: 'industriel', releve: LUNE.releve, el: LUNE.el, I: 0, lum: [0.62, 0.72, 1.0], expo: 1.35, chaud: [0.97, 0.99, 1.04], voile: 0,
    brume: 6.0e-5, pail: 0, pailC: [0.7, 0.8, 1.0], nuit: 0.75, crep: 1, mult: [0.05, 0.066, 0.115], lueur: 0.22, ceinture: 0.014, ville: 0.012, etoiles: 0.12, lune: 0.55, env: 1, bloom: 1 },
  { id: 'nuit', ciel: 'industriel', releve: LUNE.releve, el: LUNE.el, I: 0.22, lum: [0.62, 0.72, 1.0], expo: 1.8, chaud: [0.95, 0.97, 1.05], voile: 0,
    brume: 5.0e-5, pail: 0.05, pailC: [0.72, 0.82, 1.0], nuit: 1, crep: 1, mult: [0.0042, 0.0058, 0.0105], lueur: 0, ceinture: 0, ville: 0.03, etoiles: 1, lune: 1, env: 1, bloom: 1 },
];
export const dirRel = (b, el = 0) => { const r = THREE.MathUtils.degToRad(b), e = THREE.MathUtils.degToRad(el); return new THREE.Vector3(Math.sin(r) * Math.cos(e), Math.sin(e), -Math.cos(r) * Math.cos(e)); };

const lin = (a, b, t) => a + (b - a) * t;
const linV = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const doux = t => t * t * (3 - 2 * t);

// État interpolé à l'heure h (0 à 4) : chaque nombre et chaque couleur entre les deux moments voisins.
export function etatHeure(h) {
  h = THREE.MathUtils.clamp(h, 0, CLES.length - 1);
  const i = Math.min(CLES.length - 2, Math.floor(h)), f = doux(h - i), A = CLES[i], B = CLES[i + 1];
  const e = { h, i, f, A, B };
  for (const k of Object.keys(A)) {
    if (typeof A[k] === 'number') e[k] = lin(A[k], B[k], f);
    else if (Array.isArray(A[k])) e[k] = linV(A[k], B[k], f);
  }
  // Direction de la lumière : du coucher à l'heure bleue, le soleil baisse et s'éteint (à mi-chemin il touche
  // l'horizon) avant que la lune prenne le relais, sans jamais éclairer par en dessous.
  if (A.id === 'coucher' && B.id === 'bleue') {
    const g = h - i;   // linéaire : la lumière s'éteint sur la première moitié
    e.releve = A.releve + 4 * g; e.el = Math.max(2.5, A.el - 6 * g);
    e.I = A.I * (1 - THREE.MathUtils.smoothstep(g, 0, 0.5)); e.lum = A.lum;
    if (g > 0.5) { e.releve = B.releve; e.el = B.el; e.lum = B.lum; }
  }
  // bloom au cube : autour du jour, le soleil est déjà placé pour se refléter dans le verre de la tour bien avant le coucher
  e.bloom = e.bloom ** 3;
  e.dir = dirRel(e.releve, e.el);
  return e;
}

// ------------------------------------------------------------------ ciel
const VS = `varying vec3 vDir;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vDir = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }`;

const FS = `uniform sampler2D tA, tB; uniform float uPsiA, uPsiB, uWB, uCrep, uLueur, uCeinture, uVille, uEtoiles, uLune, uPlafond, uDetail, uTemps;
uniform vec3 uMult, uSoleilCiel, uLuneDir;
varying vec3 vDir;
#include <common>
vec2 eqUv(vec3 d, float psi) { return vec2((atan(d.z, d.x) + psi) * RECIPROCAL_PI2 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * RECIPROCAL_PI + 0.5); }
float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float bruit(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = h31(vec3(i, 1.0)), b = h31(vec3(i + vec2(1, 0), 1.0)), c = h31(vec3(i + vec2(0, 1), 1.0)), d = h31(vec3(i + 1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * bruit(p); p = p * 2.03 + 7.7; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir);
  vec3 brut = mix(texture2D(tA, eqUv(d, uPsiA)).rgb, texture2D(tB, eqUv(d, uPsiB)).rgb, uWB);
  vec3 c = brut;
  float el = asin(clamp(d.y, -1.0, 1.0));
  vec2 hz = normalize(d.xz + vec2(1e-6)), hs = normalize(uSoleilCiel.xz);
  float dAz = acos(clamp(dot(hz, hs), -1.0, 1.0));
  if (uCrep > 0.0) {   // le soleil est passé sous l'horizon : son disque et son halo s'effacent
    float a = acos(clamp(dot(d, uSoleilCiel), -1.0, 1.0));
    c *= 1.0 - uCrep * (0.985 * exp(-a * a / 0.0018) + 0.8 * exp(-a * a / 0.06) + 0.35 * exp(-a * a / 0.5));
  }
  c *= uMult;
  float e0 = max(el, 0.0);
  // lueur du couchant collée à l'horizon, rouge en bas, orangée au-dessus
  c += uLueur * (vec3(1.0, 0.34, 0.10) * exp(-e0 / 0.035) + vec3(1.0, 0.62, 0.30) * 0.35 * exp(-e0 / 0.11)) * exp(-dAz * dAz / 0.5);
  // ceinture de Vénus : bande rose au-dessus de l'ombre de la Terre, à l'opposé du soleil
  c += uCeinture * vec3(0.95, 0.55, 0.62) * exp(-pow((el - 0.15) / 0.08, 2.0)) * exp(-pow(PI - dAz, 2.0) / 1.2);
  // halo de la ville : fort au-dessus de la terre (nord, est et sud), faible au-dessus de la mer (ouest)
  float releve = atan(d.x, -d.z), mer = abs(mod(releve - radians(265.0) + PI, 2.0 * PI) - PI);
  float terre = smoothstep(radians(50.0), radians(85.0), mer);
  c += uVille * vec3(1.0, 0.56, 0.28) * exp(-e0 / 0.07) * mix(0.3, 1.0, terre);
  if (uDetail > 0.5) {
    // nuages (blancs ou gris dans le ciel bleu du couchant) : ils cachent les étoiles
    float sat = (brut.b - brut.r) / max(brut.b, 1e-4), nuage = 1.0 - smoothstep(0.22, 0.5, sat);
    if (uEtoiles > 0.0 && el > 0.0) {
      vec3 p = d * 420.0, cel = floor(p);
      float n = h31(cel);
      if (n > 0.9965) {
        vec3 centre = normalize(cel + 0.3 + 0.4 * h33(cel));
        float ang = length(d - centre) * 420.0, px = max(length(fwidth(p)), 1e-4), r = max(0.06, px * 0.7);
        float mag = pow(fract(n * 977.0), 3.0);
        float scint = 0.85 + 0.15 * sin(uTemps * (2.0 + 4.0 * fract(n * 31.0)) + n * 50.0);
        vec3 teinte = mix(vec3(0.8, 0.87, 1.0), vec3(1.0, 0.9, 0.78), fract(n * 113.0));
        c += uEtoiles * teinte * (0.25 + 4.0 * mag) * scint * exp(-ang * ang / (2.0 * r * r)) * (0.06 / r) * (0.06 / r)
          * smoothstep(0.03, 0.35, el) * (1.0 - nuage);
      }
    }
    if (uLune > 0.0) {   // pleine lune : disque net, mers sombres, assombrissement au bord, halo
      float a = acos(clamp(dot(d, uLuneDir), -1.0, 1.0)), R = 0.0047, fw = max(fwidth(a), 1e-5);
      c += uLune * vec3(0.6, 0.68, 0.85) * (0.05 * exp(-a / 0.025) + 0.012 * exp(-a / 0.15));
      float disque = 1.0 - smoothstep(R - fw, R + fw, a);
      if (disque > 0.0) {
        vec3 t1 = normalize(cross(uLuneDir, vec3(0.0, 1.0, 0.0))), t2 = cross(t1, uLuneDir);
        vec2 q = vec2(dot(d, t1), dot(d, t2)) / R; float r2 = min(dot(q, q), 1.0);
        float mers = smoothstep(0.52, 0.66, fbm(q * 1.6 + vec2(3.1, 1.7))), cratere = fbm(q * 6.0 + 11.0);
        float albedo = (0.92 - 0.38 * mers) * (0.9 + 0.2 * cratere);
        vec3 lune = vec3(1.0, 0.95, 0.86) * 3.0 * albedo * (0.72 + 0.28 * sqrt(1.0 - r2));
        c = mix(c, lune, disque * uLune);
      }
    }
  }
  float m = max(max(c.r, c.g), c.b); if (m > uPlafond) c *= uPlafond / m;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Ciel : un dôme pour la scène (net, à chaque pixel) et un pour l'éclairage d'ambiance (plafonné, sans étoiles).
export function creerCiel(renderer) {
  const commun = {
    tA: { value: null }, tB: { value: null }, uPsiA: { value: 0 }, uPsiB: { value: 0 }, uWB: { value: 0 },
    uCrep: { value: 0 }, uLueur: { value: 0 }, uCeinture: { value: 0 }, uVille: { value: 0 }, uEtoiles: { value: 0 }, uLune: { value: 0 },
    uMult: { value: new THREE.Vector3(1, 1, 1) }, uSoleilCiel: { value: new THREE.Vector3(0, 1, 0) }, uLuneDir: { value: dirRel(LUNE.releve, LUNE.el) },
    uTemps: { value: 0 },
  };
  const mat = (plafond, detail) => new THREE.ShaderMaterial({
    uniforms: { ...commun, uPlafond: { value: plafond }, uDetail: { value: detail } },
    vertexShader: VS, fragmentShader: FS, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), mat(60, 1));
  dome.name = 'ciel'; dome.userData.ciel = true; dome.frustumCulled = false; dome.renderOrder = -1000;
  dome.onBeforeRender = (r, s, cam) => { dome.matrixWorld.copyPosition(cam.matrixWorld); };
  const sceneEnv = new THREE.Scene();
  sceneEnv.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), mat(24, 0)));
  // un générateur par taille : en changer recompilerait ses programmes à chaque fois (saccade d'une seconde mesurée)
  const pmrems = new Map(), cibles = new Map();
  let cibleEnv = null;
  return {
    dome, uniforms: commun,
    // éclairage d'ambiance refait depuis le ciel courant (taille de la carte : 512 au repos, 256 pendant un glissé)
    environnement(taille = 512) {
      if (!pmrems.has(taille)) pmrems.set(taille, new THREE.PMREMGenerator(renderer));
      const ancienne = cibles.get(taille);
      cibleEnv = pmrems.get(taille).fromScene(sceneEnv, 0, 0.1, 100, { size: taille });
      cibles.set(taille, cibleEnv);
      if (ancienne) ancienne.dispose();
      return cibleEnv.texture;
    },
  };
}
