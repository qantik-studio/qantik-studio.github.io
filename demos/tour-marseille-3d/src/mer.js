// Mer vivante et flotte du couchant.
// Mer : trois couches de houle qui dérivent dans des sens différents (la plus fine s'éteint au loin contre le
// crénelage) et des paillettes de soleil (reflet spéculaire très serré, qui passe dans le bloom).
// Flotte : bateaux modélisés dans Blender (modeles/bateaux.glb, tools/bateaux_blender.py), sillage d'écume, boucles
// en mer ouverte vérifiées sur la grille IGN (chaque point du trajet doit être de l'eau), tangage et roulis légers.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { NUIT } from './heures.js';

export function patchMer(materiau) {
  const u = { uTempsMer: { value: 0 }, uSoleilVue: { value: new THREE.Vector3(0, 1, 0) }, uPaillettes: { value: 1 }, uPailC: { value: new THREE.Vector3(1.0, 0.72, 0.45) } };
  materiau.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTempsMer; uniform vec3 uSoleilVue; uniform float uPaillettes; uniform vec3 uPailC;')
      .replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', `
        vec3 n1 = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
        vec3 n2 = texture2D( normalMap, vNormalMapUv * 0.29 + vec2( -uTempsMer * 0.0021, uTempsMer * 0.0013 ) ).xyz * 2.0 - 1.0;
        vec3 n3 = texture2D( normalMap, vNormalMapUv * 2.7 + vec2( uTempsMer * 0.030, uTempsMer * 0.021 ) ).xyz * 2.0 - 1.0;
        float finesse = 1.0 - smoothstep( 250.0, 2200.0, length( vViewPosition ) );
        vec3 mapN = normalize( vec3( n1.xy + n2.xy * 0.8 + n3.xy * 0.55 * finesse, n1.z * n2.z ) );`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 V = normalize( vViewPosition ), R = reflect( -V, normal );
          float p = pow( max( dot( R, uSoleilVue ), 0.0 ), 1400.0 );
          totalEmissiveRadiance += uPailC * p * 60.0 * uPaillettes;
        }`);
  };
  materiau.customProgramCacheKey = () => 'mer-vivante';
  return u;
}

// Sillage : V d'écume qui s'ouvre et s'efface vers l'arrière, avec un bouillonnement au tableau arrière
function textureSillage() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 9000; i++) {
    const t = rnd() ** 0.8;                        // 0 = arrière du bateau, 1 = fin du sillage
    const bras = rnd() < 0.5 ? -1 : 1, centre = rnd() < 0.45;
    const ouverture = centre ? 0.05 + 0.10 * t : 0.08 + 0.36 * t;
    const x = 128 + bras * ouverture * 128 * (centre ? rnd() : 1) + (rnd() - 0.5) * (6 + 18 * t);
    const y = t * 512, a = (1 - t) ** 1.6 * (centre ? 0.25 : 0.35);
    g.fillStyle = `rgba(255,255,255,${a})`;
    g.beginPath(); g.arc(x, y, 1 + rnd() * 2.5, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// boucles en coordonnées locales (x est, y nord), en mer ouverte à l'ouest et au sud-ouest de la digue
const ROUTES = [
  { type: 'ferry', vitesse: 7.0, pts: [[-1300, -2600], [-1350, -900], [-1700, 700], [-2600, 650], [-2450, -1200], [-2000, -3000]] },
  { type: 'yacht', vitesse: 8.5, pts: [[-850, -450], [-1050, -1800], [-1650, -1500], [-1450, -250]] },
  { type: 'voilier', vitesse: 3.0, cercle: [-1500, -1300, 360] },
  { type: 'voilier', vitesse: 2.8, cercle: [-2300, -300, 520] },
  { type: 'voilier', vitesse: 2.4, cercle: [-1150, -2150, 260] },
  { type: 'voilier', vitesse: 3.2, cercle: [-3200, -1600, 700] },
  { type: 'pointu', vitesse: 2.2, cercle: [-950, -1250, 140] },
  { type: 'pointu', vitesse: 1.8, cercle: [-1900, 250, 180] },
];
const LONGUEUR = { ferry: 170, yacht: 24, voilier: 12, pointu: 8 };

export async function creerFlotte(scene, { estEau, url = 'modeles/bateaux.glb' }) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const modeles = {};
  for (const nom of Object.keys(LONGUEUR)) {
    const o = gltf.scene.getObjectByName(nom); if (!o) continue;
    o.traverse(m => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = true; if (m.material) m.material.envMapIntensity = 0.8; } });   // ombres figées : les bateaux n’en portent pas
    modeles[nom] = o;
  }
  const texSillage = textureSillage();
  const bateaux = [];
  ROUTES.forEach((r, i) => {
    const pts = r.cercle
      ? Array.from({ length: 10 }, (_, k) => { const a = k / 10 * Math.PI * 2; return [r.cercle[0] + Math.cos(a) * r.cercle[2], r.cercle[1] + Math.sin(a) * r.cercle[2] * 0.7]; })
      : r.pts;
    const courbe = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, 0, -y)), true, 'centripetal');
    const L = courbe.getLength();
    // garde-fou : tout le trajet doit être sur l'eau (grille IGN), sinon le bateau n'est pas mis à l'eau
    for (let k = 0; k <= 200; k++) { const p = courbe.getPointAt(k / 200); if (!estEau(p.x, -p.z)) { console.warn('route hors de l\'eau', r.type, i); return; } }
    const modele = modeles[r.type]; if (!modele) return;
    const b = new THREE.Group(); b.name = `bateau_${r.type}_${i}`;
    b.add(modele.clone());
    const lg = LONGUEUR[r.type];
    const mat = new THREE.MeshBasicMaterial({ map: texSillage, transparent: true, depthWrite: false, opacity: 0.85, fog: true });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(lg * 1.6, lg * 4.5), mat);
    s.rotation.x = -Math.PI / 2; s.position.set(0, 0.12, -lg * 0.5 - lg * 2.25); s.renderOrder = 1;   // derrière la poupe (-Z)
    b.add(s);
    b.add(feuxBateau(modele, r.type, lg));
    scene.add(b);
    bateaux.push({ b, courbe, L, v: r.vitesse, u: (i * 0.137) % 1, phase: i * 1.7, lg });
  });
  const tmp = new THREE.Vector3();
  const feux = bateaux.map(o => o.b.getObjectByName('feux'));
  return {
    bateaux,
    maj(dt, t) {
      for (const f of feux) f.material.opacity = Math.min(1, NUIT.value * 1.3);   // toujours dessinés : pas de compilation au premier soir
      for (const o of bateaux) {
        o.u = (o.u + o.v * dt / o.L) % 1;
        const p = o.courbe.getPointAt(o.u), d = o.courbe.getTangentAt(o.u);
        o.b.position.copy(p);
        o.b.lookAt(tmp.copy(p).add(d));
        const k = 6 / Math.max(6, o.lg);                       // les petits bateaux bougent plus
        o.b.rotateZ(Math.sin(t * 0.9 + o.phase) * 0.035 * k);  // roulis
        o.b.rotateX(Math.sin(t * 0.7 + o.phase * 2.1) * 0.02 * k);
        o.b.position.y = Math.sin(t * 1.1 + o.phase) * 0.12 * k;
      }
    },
  };
}

// Feux de navigation (la nuit) : tête de mât blanche, bâbord rouge, tribord vert, poupe blanche ; le ferry a en plus
// ses rangées de hublots allumés. Points de taille fixe à l'écran : visibles de loin comme de vrais feux.
function feuxBateau(modele, type, lg) {
  const boite = new THREE.Box3().setFromObject(modele), t = new THREE.Vector3(); boite.getSize(t);
  const haut = boite.max.y, larg = t.x / 2, av = boite.max.z, ar = boite.min.z, pont = boite.min.y + t.y * (type === 'voilier' ? 0.12 : 0.35);
  const pos = [], col = [];
  const feu = (x, y, z, c, k = 1) => { pos.push(x, y, z); col.push(c[0] * k, c[1] * k, c[2] * k); };
  const blanc = [1.0, 0.95, 0.85], rouge = [1.0, 0.12, 0.08], vert = [0.1, 1.0, 0.35], hublot = [1.0, 0.75, 0.45];
  feu(0, haut * 0.98, av * 0.3, blanc, 3);
  feu(larg * 0.95, pont, av * 0.45, rouge, 2.5); feu(-larg * 0.95, pont, av * 0.45, vert, 2.5);
  feu(0, pont, ar * 0.98, blanc, 2);
  if (type === 'ferry' || type === 'yacht') {
    const n = type === 'ferry' ? 26 : 6, rangs = type === 'ferry' ? [0.42, 0.55, 0.66] : [0.5];
    for (const r of rangs) for (let i = 0; i < n; i++) {
      if (((i * 7 + Math.round(r * 100)) % 5) === 0) continue;   // quelques hublots éteints
      const z = ar * 0.75 + (av * 0.7 - ar * 0.75) * (i + 0.5) / n, y = boite.min.y + t.y * r;
      feu(larg * 1.01, y, z, hublot, 1.2); feu(-larg * 1.01, y, z, hublot, 1.2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.PointsMaterial({ size: type === 'ferry' ? 2.2 : 2.6, sizeAttenuation: false, vertexColors: true, transparent: true,
    opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const p = new THREE.Points(g, m); p.name = 'feux'; p.frustumCulled = false;
  return p;
}
