// Tour résidentielle fictive « Les Deux Voiles » (nom provisoire), à l'emplacement de l'ancienne CMA CGM.
// Deux fûts de verre posés sur l'axe long de l'ancienne emprise (relèvement 140°), séparés par une fente
// de 0,8 m qui s'ouvre en portail au pied, où les fûts s'écartent et s'évasent. Dalles et garde-corps à
// chaque étage (lecture résidentielle), fût ouest 142 m, fût est 126 m. Ni nom, ni logo, ni copie.
// Repère local : X le long de l'axe (vers le sud-est), Z vers la façade mer (relèvement 230°), Y vertical.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NUIT } from './heures.js';

export const TOUR = {
  hauteurs: [142, 126],          // fût 0 (nord-ouest, côté de l'appartement témoin), fût 1 (sud-est)
  hall: 7.5, etage: 3.3, dalle: 0.4, balcon: 1.4, couronne: 3.6,
  rayon: 6.0,
};
TOUR.niveaux = TOUR.hauteurs.map(H => Math.floor((H - TOUR.hall - TOUR.couronne) / TOUR.etage));   // [39, 34]
export const niveauY = k => TOUR.hall + (k - 1) * TOUR.etage;   // dessus de la dalle basse du niveau k (k >= 1)

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Plan d'un fût à la hauteur y : centre en X, demi-largeur (X), demi-profondeur (Z)
export function planFut(f, y) {
  const H = TOUR.hauteurs[0], t = y / H;
  const ecart = 11 * Math.pow(1 - smooth(0, 0.34, t), 1.6);
  const evase = 1 + 0.14 * (1 - smooth(0, 0.26, t));
  const sens = f === 0 ? -1 : 1;
  return { cx: sens * (13.4 + ecart), hx: 13 * evase, hz: 12 * evase * (1 - 0.05 * t) };
}

// Contour d'un rectangle arrondi, sens trigonométrique vu de dessus (normale extérieure), avec abscisse curviligne.
// Départ au bout gauche de la façade mer (x = -hx + r, z = +hz), vers +X.
function contour(hx, hz, r, seg = 10) {
  const pts = [];
  const coins = [[hx - r, hz - r, 0], [hx - r, -hz + r, Math.PI / 2], [-hx + r, -hz + r, Math.PI], [-hx + r, hz - r, 1.5 * Math.PI]];
  pts.push([-hx + r, hz]);   // départ : bout gauche de la façade mer droite (abscisse 0 à 2 (hx - r))
  for (const [cx, cz, a0] of coins) {
    for (let i = 0; i <= seg; i++) { const a = a0 + (i / seg) * Math.PI / 2; pts.push([cx + r * Math.sin(a), cz + r * Math.cos(a)]); }
  }
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, s, L: s[s.length - 1] };
}

// Bande verticale le long d'un contour, de y0 à y1, décalée de dec vers l'extérieur
function bande(c, cx, y0, y1, attrs, dec = 0, versInterieur = false) {
  const n = c.pts.length, pos = [], nor = [], et = [], pe = [], vv = [], fu = [];
  for (let i = 0; i < n; i++) {
    const [x, z] = c.pts[i];
    const ip = Math.max(0, i - 1), inx = Math.min(n - 1, i + 1);
    let tx = c.pts[inx][0] - c.pts[ip][0], tz = c.pts[inx][1] - c.pts[ip][1];
    const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    // normale extérieure = (-tz, tx) pour ce sens de parcours
    let nx = -tz, nz = tx;
    const px = x + nx * dec, pz = z + nz * dec;
    if (versInterieur) { nx = -nx; nz = -nz; }
    for (const y of [y0, y1]) {
      pos.push(px + cx, y, pz); nor.push(nx, 0, nz);
      et.push(attrs.etage); pe.push(c.s[i]); vv.push(y === y0 ? 0 : 1); fu.push(attrs.fut);
    }
  }
  const idx = [];
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2, b = a + 1, d = a + 2, e = a + 3;
    if (versInterieur) idx.push(a, b, d, b, e, d); else idx.push(a, d, b, b, d, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('etage', new THREE.Float32BufferAttribute(et, 1));
  g.setAttribute('perim', new THREE.Float32BufferAttribute(pe, 1));
  g.setAttribute('vfrac', new THREE.Float32BufferAttribute(vv, 1));
  g.setAttribute('fut', new THREE.Float32BufferAttribute(fu, 1));
  g.setIndex(idx);
  return g;
}

// Anneau horizontal entre deux contours (dalle), face vers le haut ou le bas
function anneauHorizontal(ci, ce, cx, y, haut, attrs) {
  const n = ci.pts.length, pos = [], nor = [], et = [], pe = [], vv = [], fu = [];
  for (let i = 0; i < n; i++) {
    for (const c of [ci, ce]) { pos.push(c.pts[i][0] + cx, y, c.pts[i][1]); nor.push(0, haut ? 1 : -1, 0); et.push(attrs.etage); pe.push(ci.s[i]); vv.push(0); fu.push(attrs.fut); }
  }
  const idx = [];
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2, b = a + 1, d = a + 2, e = a + 3;
    if (haut) idx.push(a, b, d, b, e, d); else idx.push(a, d, b, b, d, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('etage', new THREE.Float32BufferAttribute(et, 1));
  g.setAttribute('perim', new THREE.Float32BufferAttribute(pe, 1));
  g.setAttribute('vfrac', new THREE.Float32BufferAttribute(vv, 1));
  g.setAttribute('fut', new THREE.Float32BufferAttribute(fu, 1));
  g.setIndex(idx);
  return g;
}

function capot(c, cx, y, attrs) {   // dessus plat (toit)
  const shape = new THREE.Shape(c.pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ShapeGeometry(shape); g.rotateX(-Math.PI / 2); g.translate(cx, y, 0);
  const n = g.attributes.position.count;
  g.setAttribute('etage', new THREE.Float32BufferAttribute(new Array(n).fill(attrs.etage), 1));
  g.setAttribute('perim', new THREE.Float32BufferAttribute(new Array(n).fill(0), 1));
  g.setAttribute('vfrac', new THREE.Float32BufferAttribute(new Array(n).fill(0), 1));
  g.setAttribute('fut', new THREE.Float32BufferAttribute(new Array(n).fill(attrs.fut), 1));
  g.deleteAttribute('uv');
  return g;
}

// UV monde des dalles : dessus et dessous projetés en plan, rives selon l'abscisse curviligne et la hauteur
function uvBeton(g, taille) {
  const p = g.attributes.position, n = g.attributes.normal, s = g.attributes.perim, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.abs(n.getY(i)) > 0.5) { uv[2 * i] = x / taille; uv[2 * i + 1] = z / taille; }
    else { uv[2 * i] = s.getX(i) / taille; uv[2 * i + 1] = y / taille; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// Uniformes partagés par les matériaux de la tour (survol, sélection, découpe de l'appartement)
export const U = {
  uSurvol: { value: -10 }, uSelection: { value: -10 }, uFlash: { value: 0 },
  uDecoupe: { value: new THREE.Vector4(-10, 0, 0, 0) },   // (niveau, fût, perimMin, perimMax)
  uTemps: { value: 0 },
  uSelForce: { value: 1 },   // la lueur de l'étage choisi s'éteint à l'approche de la baie
};

function patchTour(m, verre) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); s.uniforms.uNuit = NUIT;
    const decl = 'attribute float etage; attribute float perim; attribute float vfrac; attribute float fut;\nvarying float vEtage; varying float vPerim; varying float vV; varying float vFut;';
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + decl)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEtage = etage; vPerim = perim; vV = vfrac; vFut = fut;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vEtage; varying float vPerim; varying float vV; varying float vFut;
      uniform float uSurvol; uniform float uSelection; uniform float uFlash; uniform vec4 uDecoupe; uniform float uTemps; uniform float uSelForce; uniform float uNuit;
      float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`)
      // la découpe n'ouvre que le vitrage : le balcon et les rives de dalle restent devant l'appartement
      .replace('#include <clipping_planes_fragment>', verre ? `#include <clipping_planes_fragment>
      if (abs(vEtage - uDecoupe.x) < 0.5 && abs(vFut - uDecoupe.y) < 0.5 && vPerim > uDecoupe.z && vPerim < uDecoupe.w) discard;` : '#include <clipping_planes_fragment>')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float survol = 1.0 - smoothstep(0.45, 0.55, abs(vEtage - uSurvol));
      float choisi = (1.0 - smoothstep(0.45, 0.55, abs(vEtage - uSelection))) * uSelForce;
      // la nuit, l'exposition monte : la bande de l'étage baisse d'autant pour rester une lumière d'intérieur, pas un néon
      float bandeNuit = mix(1.0, 0.4, uNuit);
      ${verre ? `
      // meneaux tous les 1,8 m, traverse basse (allège) ; intérieur chaud aléatoire par baie
      float m = fract(vPerim / 1.8);
      float meneau = smoothstep(0.0, 0.025, m) * (1.0 - smoothstep(0.975, 1.0, m));
      float traverse = smoothstep(0.26, 0.29, vV);
      diffuseColor.rgb *= mix(0.35, 1.0, meneau);
      float baie = floor(vPerim / 3.6);
      float h = hash12(vec2(baie * 1.37 + floor(vFut + 0.5) * 91.0, floor(vEtage + 0.5) * 7.11));   // arrondis : les attributs arrivent interpolés
      // la nuit, un appartement sur deux environ s'allume, en blanc chaud ou en ambre, plus clair sous le plafond
      float allume = step(mix(0.91, 0.62, uNuit), h) * (0.5 + 0.5 * hash12(vec2(h, baie)));
      vec3 teinte = mix(vec3(1.0, 0.70, 0.42), fract(h * 13.0) > 0.65 ? vec3(1.0, 0.84, 0.64) : vec3(1.0, 0.66, 0.36), uNuit);
      float plafond = mix(1.0, 0.7 + 0.5 * smoothstep(0.35, 0.95, vV), uNuit);
      vec3 interieur = teinte * allume * mix(0.4, 0.17, uNuit) * meneau * traverse * plafond;
      totalEmissiveRadiance += interieur;
      // couronne : le verre au-dessus du dernier étage s'éclaire doucement de bas en haut
      float couronne = step(vFut < 0.5 ? ${TOUR.niveaux[0] + 0.5} : ${TOUR.niveaux[1] + 0.5}, vEtage);
      totalEmissiveRadiance += vec3(1.0, 0.88, 0.72) * couronne * uNuit * 0.11 * (0.35 + 0.65 * smoothstep(0.0, 1.0, vV));
      vec3 lumiere = vec3(1.0, 0.86, 0.66);
      totalEmissiveRadiance += lumiere * (survol * (1.6 + 0.6 * traverse) + choisi * (1.0 + 0.8 * uFlash)) * mix(0.25, 1.0, meneau) * bandeNuit;
      ` : `
      totalEmissiveRadiance += vec3(1.0, 0.86, 0.66) * (survol * 1.4 + choisi * 0.9) * bandeNuit;
      // la nuit, un filet de lumière chaude court sous chaque rive de dalle (balcons)
      vec3 nW = inverseTransformDirection(normal, viewMatrix);
      totalEmissiveRadiance += vec3(1.0, 0.78, 0.52) * uNuit * 0.14 * (1.0 - abs(nW.y)) * (1.0 - smoothstep(0.0, 0.3, vV));
      `}`);
  };
  m.customProgramCacheKey = () => (verre ? 'tour-verre' : 'tour-dalle');
}

export function creerTour(sol) {
  const groupe = new THREE.Group(); groupe.name = 'tour';
  const verres = [], dalles = [], gardes = [], mains = [];
  for (let f = 0; f < 2; f++) {
    const H = TOUR.hauteurs[f], N = TOUR.niveaux[f];
    // hall double hauteur
    const p0 = planFut(f, 0), c0 = contour(p0.hx, p0.hz, TOUR.rayon);
    verres.push(bande(c0, p0.cx, 0, TOUR.hall - TOUR.dalle, { etage: 0, fut: f }, 0));
    for (let k = 1; k <= N + 1; k++) {
      const y = niveauY(k), p = planFut(f, y + 1.6);
      const ci = contour(p.hx, p.hz, TOUR.rayon), ce = contour(p.hx + TOUR.balcon, p.hz + TOUR.balcon, TOUR.rayon + TOUR.balcon);
      const yb = y - TOUR.dalle;
      const a = { etage: k <= N ? k : N + 1, fut: f };
      dalles.push(anneauHorizontal(ci, ce, p.cx, y, true, a), anneauHorizontal(ci, ce, p.cx, yb, false, a), bande(ce, p.cx, yb, y, a, 0));
      if (k <= N) {
        verres.push(bande(ci, p.cx, y, y + TOUR.etage - TOUR.dalle, a, 0));
        gardes.push(bande(ce, p.cx, y, y + 1.05, a, -0.06));
        mains.push(bande(ce, p.cx, y + 1.02, y + 1.07, a, -0.04));   // main courante
      }
    }
    // couronne : verre plein qui dépasse la dernière dalle, puis toit
    const yc = niveauY(N + 1), pc = planFut(f, yc), cc = contour(pc.hx, pc.hz, TOUR.rayon);
    verres.push(bande(cc, pc.cx, yc, H, { etage: N + 1, fut: f }, 0));
    dalles.push(capot(cc, pc.cx, H - 0.3, { etage: N + 1, fut: f }));
  }
  const mVerre = new THREE.MeshPhysicalMaterial({ color: 0x18232b, metalness: 0.0, roughness: 0.025, envMapIntensity: 1.8,
    clearcoat: 0, specularIntensity: 1, ior: 1.52, reflectivity: 0.75, emissive: 0x000000 });
  patchTour(mVerre, true);
  // béton brossé Poly Haven (CC0) : 3 m par répétition, teinte claire de pierre
  const tl = new THREE.TextureLoader(), tex = (c, srgb = false) => { const t = tl.load(`data/textures/brushed_concrete_2_${c}${document.body.classList.contains('mobile') ? '_1k' : ''}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  // la couleur du béton Poly Haven est trop sableuse au couchant : on garde son relief et sa rugosité sur un béton clair lisse
  const mDalle = new THREE.MeshStandardMaterial({ color: 0xcfcac2, roughness: 1, metalness: 0, envMapIntensity: 0.6, side: THREE.DoubleSide,
    normalMap: tex('nor', false), roughnessMap: tex('rough', false), normalScale: new THREE.Vector2(0.6, 0.6) });
  patchTour(mDalle, false);
  const mGarde = new THREE.MeshStandardMaterial({ color: 0x8fa3ad, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.32, depthWrite: false, envMapIntensity: 1.2 });
  const verre = new THREE.Mesh(mergeGeometries(verres), mVerre); verre.name = 'verre';
  const gd = mergeGeometries(dalles); uvBeton(gd, 1.6);
  const dalle = new THREE.Mesh(gd, mDalle); dalle.name = 'dalles';
  const garde = new THREE.Mesh(mergeGeometries(gardes), mGarde); garde.name = 'garde-corps'; garde.renderOrder = 2;
  for (const m of [verre, dalle]) { m.castShadow = true; m.receiveShadow = true; }
  const main = new THREE.Mesh(mergeGeometries(mains), new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.35, metalness: 0.7 })); main.name = 'mains-courantes';
  groupe.add(verre, dalle, garde, main);
  // position : origine locale (2, 20), axe long au relèvement 140° -> rotation.y = -50°
  groupe.position.set(2, sol, -20);
  groupe.rotation.y = THREE.MathUtils.degToRad(-50);
  groupe.updateMatrixWorld(true);
  return { groupe, verre, dalle, garde, mVerre, mDalle };
}

// Étage visé par un point local de la tour (y local), ou -1
export function niveauDepuisY(y, f) {
  const k = Math.floor((y - TOUR.hall) / TOUR.etage) + 1;
  if (k < 1 || k > TOUR.niveaux[f]) return -1;
  return k;
}
