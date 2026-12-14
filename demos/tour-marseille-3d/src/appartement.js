// Appartement témoin en blockout propre : séjour-cuisine, chambre, salle de bain.
// Repère de l'appartement : X le long de la façade mer (-7 à +7 sur la partie droite du fût), Z vers la mer
// (façade vitrée en z = 0), Y vers le haut depuis le dessus de la dalle. Plafond à 2,75 m.
// La baie coulissante du séjour (x de -4,8 à -1,2) s'ouvre pour entrer : on ne traverse jamais une vitre fermée.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const PL = 2.75;   // hauteur sous plafond

// Matières Poly Haven (CC0) : diffuse, normale, rugosité ; échelle réelle en mètres par répétition.
const chargeur = new THREE.TextureLoader();
const cache = new Map();
const attentes = [];   // chargements en cours : la page envoie les textures au GPU avant le premier vol
function carte(id, c, srgb) {
  const k = id + c;
  if (!cache.has(k)) {
    let fin; attentes.push(new Promise(r => { fin = r; }));
    const t = chargeur.load(`data/textures/${id}_${c}${document.body.classList.contains('mobile') ? '_1k' : ''}.webp`, () => fin(t), undefined, () => fin(null));
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    cache.set(k, t);
  }
  return cache.get(k);
}
// couleur:false garde le grain (normale, rugosité) d'une matière mais pas sa couleur (velours rouge, plâtre gris)
function matiere(id, { taille = 2, teinte = 0xffffff, rugosite = 1, relief = 1, env = 0.35, couleur = true, ...extra } = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: teinte, map: couleur ? carte(id, 'diff', true) : null, normalMap: carte(id, 'nor', false), roughnessMap: carte(id, 'rough', false),
    roughness: rugosite, normalScale: new THREE.Vector2(relief, relief), envMapIntensity: env, ...extra });
  m.userData.taille = taille;
  return m;
}

// UV « monde » d'une boîte : chaque face reçoit les coordonnées de son plan, divisées par la taille de la matière
function uvBoite(mesh) {
  const taille = mesh.material.userData.taille; if (!taille) return;
  const g = mesh.geometry, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, o = mesh.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + o.x, y = p.getY(i) + o.y, z = p.getZ(i) + o.z, ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    if (ay > 0.5) uv.setXY(i, x / taille, z / taille); else if (ax > 0.5) uv.setXY(i, z / taille, y / taille); else uv.setXY(i, x / taille, y / taille);
  }
  uv.needsUpdate = true;
}

export function creerAppartement() {
  const g = new THREE.Group(); g.name = 'appartement';
  const std = (color, rough = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, envMapIntensity: 0.32, ...extra });
  const M = {
    platre: matiere('painted_plaster_wall', { taille: 2.5, teinte: 0xe9e2d7, relief: 0.3, couleur: false }),
    plafond: matiere('painted_plaster_wall', { taille: 3, teinte: 0xf1ece4, relief: 0.15, couleur: false }),
    bois: matiere('herringbone_parquet', { taille: 2.2, teinte: 0xffe9c4, relief: 0.8, env: 0.12 }),
    pierre: matiere('marble_01', { taille: 4, teinte: 0xf6f1ea, rugosite: 0.5, relief: 0.4, env: 0.6 }),
    solBain: matiere('marble_tiles', { taille: 2.4, teinte: 0xdcd5cb, rugosite: 0.6, env: 0.55, couleur: false }),
    tissu: matiere('rough_linen', { taille: 0.8, teinte: 0xc9bba6, couleur: false }), tissu2: matiere('velour_velvet', { taille: 0.8, teinte: 0x8a7c6c, couleur: false }),
    tapis: matiere('rough_linen', { taille: 0.6, teinte: 0xd8cebf, couleur: false }), noyer: matiere('walnut_veneer', { taille: 1.4, rugosite: 0.8, env: 0.5 }),
    chene: matiere('oak_veneer_01', { taille: 1.4, teinte: 0xd9cfc2, env: 0.35 }), laque: std(0xe4dfd6, 0.35, { envMapIntensity: 0.55 }),
    plan: matiere('marble_01', { taille: 1.6, teinte: 0xeadfcd, rugosite: 0.62, relief: 0.3, env: 0.3 }),   // pierre beige mate, comme sur les photos (poli, il reflétait le ciel en bleu) linge: matiere('rough_linen', { taille: 0.7, teinte: 0xf4ede2, couleur: false }),
    tete: matiere('velour_velvet', { taille: 0.8, teinte: 0x9a8670, couleur: false }), blanc: std(0xfafaf8, 0.1, { envMapIntensity: 0.7 }), noir: std(0x1c1d20, 0.4, { metalness: 0.6 }),
    miroir: new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.02, envMapIntensity: 1 }),
    vitre: new THREE.MeshStandardMaterial({ color: 0x9fb6bf, roughness: 0.02, metalness: 0, transparent: true, opacity: 0.14, envMapIntensity: 1.1, depthWrite: false }),
    lampe: new THREE.MeshStandardMaterial({ color: 0xfff3e0, emissive: 0xffd9a8, emissiveIntensity: 2.2, roughness: 1 }),
    abat: std(0xefe6d6, 1.0, { emissive: 0xffc98a, emissiveIntensity: 0.6 }), art: std(0xc9a98a, 0.9), art2: std(0x6f8a8c, 0.9),
  };

  for (const k in M) M[k].name = k;

  // boîte par ses bornes [x0,x1] [y0,y1] [z0,z1] ; chacune est numérotée pour recevoir sa version arrondie par Blender
  const boites = [];
  const B = (mat, x0, x1, y0, y1, z0, z1, ombre = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.name = 'b' + boites.length; boites.push(m);
    m.castShadow = ombre; m.receiveShadow = true; uvBoite(m); g.add(m); return m;
  };
  const E = 0.15;   // épaisseur des cloisons

  // sols et plafond
  B(M.bois, -7, 7.15, -0.03, 0, -7.2, 0, false);
  B(M.solBain, 7.15, 9.6, -0.025, 0.002, -4.6, -0.7, false);
  B(M.noir, -7, 7, -0.02, 0.012, -0.12, 0.04, false);   // seuil de la baie, au ras de la dalle du balcon
  B(M.plafond, -7, 7.15, PL, PL + 0.06, -7.35, 0);
  B(M.plafond, 7.0, 9.75, PL, PL + 0.06, -7.35, -0.7);
  B(M.noir, -7, 7, PL, 2.9, -0.06, 0.02);   // linteau de façade

  // séjour : murs gauche et fond, cloison avec porte vers la chambre (z de -3,0 à -2,1)
  B(M.platre, -7 - E, -7, 0, PL, -7.2, 0);
  B(M.platre, -7, 1, 0, PL, -7.2 - E, -7.2);
  B(M.platre, 1, 1 + E, 0, PL, -7.2, -3.0);
  B(M.platre, 1, 1 + E, 0, PL, -2.1, 0);
  B(M.platre, 1, 1 + E, 2.12, PL, -3.0, -2.1);
  // chambre : fond (z = -4,6), mur droit avec porte vers la salle de bain (z de -1,95 à -1,15)
  B(M.platre, 1 + E, 7.15, 0, PL, -4.6 - E, -4.6);
  B(M.platre, 7, 7 + E, 0, PL, -4.6, -1.95);
  B(M.platre, 7, 7 + E, 0, PL, -1.15, 0);
  B(M.platre, 7, 7 + E, 2.12, PL, -1.95, -1.15);
  // salle de bain (x de 7,15 à 9,6 ; z de -4,6 à -0,7), murs en pierre
  B(M.pierre, 7.15, 9.6, 0, PL, -4.6 - E, -4.6);
  B(M.pierre, 9.6, 9.6 + E, 0, PL, -4.6, -0.7);
  B(M.pierre, 7.15, 9.6, 0, PL, -0.7, -0.7 + E);
  // bloc entre la chambre et le fond du séjour (dressing, entrée)
  B(M.platre, 1 + E, 9.75, 0, PL, -7.35, -4.75);

  // façade : montants noirs, vitrages fixes, deux vantaux coulissants
  for (const x of [-7, -4.8, -1.2, 1.0, 3.0, 5.0, 7.0]) B(M.noir, x - 0.03, x + 0.03, 0, PL, -0.08, 0.02, false);
  B(M.noir, -7, 7, 0, 0.05, -0.08, 0.02, false);
  const vitre = (x0, x1, z = -0.03) => { const m = B(M.vitre, x0, x1, 0.05, PL - 0.02, z - 0.01, z + 0.01, false); m.renderOrder = 3; return m; };
  vitre(-7, -4.8, -0.03); vitre(-1.2, 1.0, -0.03); vitre(1.0, 3.0); vitre(3.0, 5.0); vitre(5.0, 7.0);
  const vantaux = [];
  for (const [x0, x1, dx] of [[-4.8, -3.0, -1.95], [-3.0, -1.2, 1.95]]) {
    const v = new THREE.Group();
    const verre = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, PL - 0.1, 0.02), M.vitre); verre.renderOrder = 3;
    const montants = [-1, 1].map(s => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, PL - 0.06, 0.05), M.noir); m.position.x = s * ((x1 - x0) / 2 - 0.025); return m; });
    v.add(verre, ...montants);
    v.position.set((x0 + x1) / 2, PL / 2, -0.11);
    v.userData = { x0: (x0 + x1) / 2, dx };
    g.add(v); vantaux.push(v);
  }

  // séjour : cuisine au fond, îlot, coin repas à gauche, salon devant contre le mur gauche
  B(M.laque, -3.2, 0.9, 0, 0.88, -7.2, -6.55); B(M.plan, -3.22, 0.9, 0.88, 0.92, -7.22, -6.52);
  B(M.chene, -0.4, 0.9, 0.92, 2.4, -7.2, -6.6);
  B(M.chene, -3.2, -0.45, 1.45, 2.3, -7.2, -6.85);
  B(M.laque, -2.6, -0.4, 0, 0.9, -5.85, -5.0); B(M.plan, -2.64, -0.36, 0.9, 0.94, -5.9, -4.95);
  for (const x of [-2.2, -1.5, -0.8]) { B(M.noir, x - 0.02, x + 0.02, 0, 0.62, -4.6, -4.56); B(M.tissu2, x - 0.19, x + 0.19, 0.62, 0.68, -4.78, -4.4); }
  // repas
  B(M.noyer, -6.3, -4.2, 0.72, 0.76, -6.45, -5.45);
  for (const x of [-6.1, -4.4]) for (const z of [-6.3, -5.6]) B(M.noyer, x - 0.03, x + 0.03, 0, 0.72, z - 0.03, z + 0.03);
  for (const x of [-5.75, -4.75]) for (const s of [-1, 1]) {
    const z = s < 0 ? -6.75 : -5.15;
    B(M.tissu, x - 0.22, x + 0.22, 0.44, 0.5, z - 0.22, z + 0.22);
    B(M.tissu, x - 0.22, x + 0.22, 0.5, 0.92, s < 0 ? z - 0.24 : z + 0.18, s < 0 ? z - 0.18 : z + 0.24);
    B(M.noir, x - 0.015, x + 0.015, 0, 0.44, z - 0.015, z + 0.015);
  }
  for (const x of [-5.6, -4.9]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 16), M.lampe); l.position.set(x, 1.85, -5.95); g.add(l); B(M.noir, x - 0.004, x + 0.004, 1.97, PL, -5.954, -5.946, false); }
  // salon
  B(M.tapis, -6.1, -3.3, 0, 0.012, -4.5, -1.5, false);
  B(M.tissu, -6.98, -6.05, 0, 0.42, -4.4, -1.6); B(M.tissu, -6.98, -6.75, 0.42, 0.85, -4.4, -1.6);
  B(M.tissu, -6.98, -6.05, 0.42, 0.62, -4.4, -4.18); B(M.tissu, -6.98, -6.05, 0.42, 0.62, -1.82, -1.6);
  for (const z of [-3.6, -2.4]) B(M.tissu2, -6.7, -6.12, 0.42, 0.56, z - 0.55, z + 0.55);
  const table = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 48), M.noyer); table.position.set(-5.0, 0.36, -3.0); table.castShadow = table.receiveShadow = true; g.add(table);
  const pied = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.34, 32), M.noyer); pied.position.set(-5.0, 0.17, -3.0); pied.castShadow = true; g.add(pied);
  B(M.tissu2, -4.05, -3.35, 0, 0.42, -4.3, -3.55); B(M.tissu2, -3.55, -3.35, 0.42, 0.8, -4.3, -3.55);
  B(M.art, -6.995, -6.98, 1.15, 2.05, -3.8, -2.2, false); B(M.art2, -6.99, -6.975, 1.35, 1.85, -3.3, -2.7, false);
  B(M.art2, -5.8, -4.6, 1.2, 2.0, -7.2, -7.185, false);

  // chambre : lit tête contre le fond, chevets, armoire, fauteuil près de la fenêtre
  B(M.tapis, 3.3, 6.3, 0, 0.012, -4.0, -1.9, false);
  B(M.tete, 3.85, 5.75, 0, 0.3, -4.55, -2.6); B(M.linge, 3.9, 5.7, 0.3, 0.52, -4.5, -2.65);
  B(M.linge, 3.86, 5.74, 0.5, 0.58, -3.7, -2.58); B(M.tissu, 3.86, 5.74, 0.56, 0.6, -2.95, -2.58);
  B(M.tete, 3.7, 5.9, 0, 1.15, -4.6, -4.5);
  for (const x of [4.3, 5.3]) B(M.linge, x - 0.33, x + 0.33, 0.52, 0.66, -4.45, -4.1);
  for (const x of [3.35, 6.25]) {
    B(M.noyer, x - 0.24, x + 0.24, 0, 0.45, -4.6, -4.15);
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.22, 24, 1, true), M.abat); a.position.set(x, 0.78, -4.38); g.add(a);
    B(M.noir, x - 0.01, x + 0.01, 0.45, 0.67, -4.39, -4.37, false);
  }
  B(M.chene, 6.4, 7.0, 0, 2.4, -4.6, -2.65);
  B(M.tissu2, 1.7, 2.5, 0, 0.42, -1.3, -0.5); B(M.tissu2, 1.7, 1.9, 0.42, 0.85, -1.3, -0.5);
  B(M.art, 1.155, 1.17, 1.2, 1.9, -1.8, -0.9, false);

  // salle de bain : baignoire au fond, vasque contre le mur droit, miroir, WC à gauche
  B(M.blanc, 7.3, 9.45, 0, 0.56, -4.6, -3.82); B(M.pierre, 7.4, 9.35, 0.5, 0.565, -4.5, -3.92, false);
  B(M.chene, 9.05, 9.6, 0.25, 0.82, -3.3, -2.0); B(M.plan, 9.0, 9.6, 0.82, 0.86, -3.32, -1.98);
  B(M.blanc, 9.12, 9.52, 0.86, 0.98, -2.95, -2.35);
  B(M.miroir, 9.58, 9.595, 1.05, 2.05, -3.2, -2.1, false);
  B(M.blanc, 7.15, 7.7, 0, 0.42, -3.4, -3.0); B(M.blanc, 7.15, 7.3, 0.42, 0.85, -3.4, -3.0);

  // spots encastrés (disques lumineux) et lumières d'appoint chaudes, sans ombre
  const spot = (x, z) => { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 20), M.lampe); d.position.set(x, PL - 0.004, z); g.add(d); };
  for (const [x, z] of [[-5.5, -1.5], [-3.5, -1.5], [-1.0, -2.5], [-1.5, -6.0], [-5.0, -4.2], [2.5, -1.5], [4.8, -1.2], [8.4, -2.0], [8.4, -3.6]]) spot(x, z);
  const lumieres = [];
  for (const [x, y, z, i, d] of [[-3.0, 2.1, -4.0, 6, 9], [4.5, 2.3, -2.5, 6, 7], [8.4, 2.3, -2.6, 4, 5], [-5.25, 1.6, -5.95, 3, 4]]) {
    const l = new THREE.PointLight(0xffd2a0, i, d, 2); l.position.set(x, y, z); l.userData.i0 = i; g.add(l); lumieres.push(l);
  }

  // décoration : modèles Poly Haven CC0 (modeles/decor, manifest.json), posés sur les meubles du blockout. Les photos
  // des arrêts montrent les mêmes objets aux mêmes places (ajoutés par édition Flow à partir de la vue guide).
  // [modèle, position (x, y, z), rotation autour de y, échelle]
  const linge2 = std(0xf3efe7, 1.0);
  const serviette = (x, y, z, l, p, h, rot = 0) => {   // serviette pliée : boîte douce, tissu blanc cassé
    const m = new THREE.Mesh(new THREE.BoxGeometry(l, h, p, 1, 1, 1), linge2); m.position.set(x, y + h / 2, z); m.rotation.y = rot;
    m.castShadow = m.receiveShadow = true; g.add(m);
  };
  serviette(9.3, 0.86, -2.2, 0.3, 0.22, 0.05); serviette(9.3, 0.91, -2.2, 0.28, 0.2, 0.045);
  for (const z of [-4.36, -4.2]) {   // serviettes roulées sur le rebord de la baignoire
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 20), linge2); r.rotation.z = Math.PI / 2;
    r.position.set(9.12, 0.565 + 0.06, z); r.castShadow = r.receiveShadow = true; g.add(r);
  }
  const DECOR = [
    ['potted_plant_01', [0.55, 0, -3.75], 0.4, 1.0],        // séjour : grande plante contre la cloison, près de la porte
    ['potted_plant_02', [-6.55, 0, -0.55], 1.2, 1.1],       // salon : plante au coin de la baie
    ['ceramic_vase_01', [-5.25, 0.76, -5.95], 0, 1.0],      // table à manger
    ['wooden_bowl_01', [-1.25, 0.94, -5.42], 0.3, 1.0],     // îlot
    ['ceramic_vase_03', [-2.15, 0.94, -5.55], 0, 1.0],
    ['ceramic_vase_02', [-2.75, 0.92, -6.88], 0, 0.9],      // plan de travail
    ['potted_plant_04', [-0.85, 0.92, -6.88], 0, 1.0],
    ['throw_pillows_01', [-6.42, 0.56, -3.0], Math.PI / 2, 1.0],   // canapé
    ['carved_wooden_plate', [-5.05, 0.385, -3.05], 0, 1.0], // table basse
    ['ceramic_vase_04', [-4.85, 0.385, -2.9], 0, 0.9],
    ['throw_pillows_01', [4.8, 0.58, -3.98], 0, 0.95],      // lit
    ['potted_plant_01', [6.58, 0, -0.5], 2.0, 0.95],        // chambre : plante entre la porte et la baie
    ['standing_picture_frame_01', [6.12, 0.45, -4.5], -0.5, 1.0],   // chevet
    ['potted_plant_04', [7.62, 0.565, -4.3], 0, 1.0],       // bain : rebord de la baignoire
    ['lambis_shell', [9.22, 0.86, -3.12], 0.6, 1.0],       // vasque
  ];
  const decorCharge = new Map();
  for (const [nom, p, r, s] of DECOR) {
    if (!decorCharge.has(nom)) {
      let fin; attentes.push(new Promise(ok => { fin = ok; }));
      // géométrie compressée par meshopt (compresser_web.py) ; à défaut, le .glb d'origine
      const charger = (url, suite, echec) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(url, suite, undefined, echec);
      decorCharge.set(nom, new Promise(ok => charger(`modeles/decor/${nom}.m.glb`, function lu(gl) {
        const ts = [];
        gl.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true;
          for (const m of [o.material].flat()) { m.envMapIntensity = 0.35;
            if (nom === 'throw_pillows_01') { m.map = null; m.color.set(0xcfc2ab); m.needsUpdate = true; }   // lin beige, comme le canapé (pas le chevron orange d'origine)
            for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (m[k]) ts.push(m[k]); } } });
        fin(ts[0] || null); ok(gl.scene);
      }, () => charger(`modeles/decor/${nom}.glb`, lu, () => { fin(null); ok(null); }))));
    }
    decorCharge.get(nom).then(sc => { if (!sc) return; const o = sc.clone(); o.position.set(...p); o.rotation.y = r; o.scale.setScalar(s); o.name = 'decor_' + nom; g.add(o); });
  }

  // arrêts : position, point regardé ; trajets : points de passage avec leur direction (portes)
  const arrets = [
    { id: 'fenetre', nom: 'Fenêtre', pos: [-4.4, 1.6, 6.5], cible: [-2.8, 1.3, -4.0], fov: 46 },
    { id: 'sejour', nom: 'Séjour', pos: [-3.0, 1.55, -1.2], cible: [-1.6, 1.2, -7.0], fov: 58 },
    { id: 'chambre', nom: 'Chambre', pos: [2.35, 1.55, -2.3], cible: [6.6, 0.9, -1.4], fov: 58, vueDehors: true },   // la baie est dans le cadre
    { id: 'bain', nom: 'Salle de bain', pos: [8.05, 1.55, -2.1], cible: [8.9, 0.95, -4.5], fov: 62 },
  ];
  const passages = { 'sejour>chambre': [{ pos: [1.07, 1.55, -2.55], dir: [1, 0, 0] }], 'chambre>bain': [{ pos: [7.07, 1.55, -1.55], dir: [1, 0, 0] }] };

  // ouverture animée de la baie (0 fermée, 1 ouverte)
  let ouverture = 0;
  const ouvrir = (o) => { ouverture = o; for (const v of vantaux) { const e = o * o * (3 - 2 * o); v.position.x = v.userData.x0 + v.userData.dx * e; } };
  ouvrir(0);

  // plan 2D pour la barre de navigation (même repère : x, -z)
  const plan = {
    murs: [[-7, 0, -7, -7.2], [-7, -7.2, 9.75, -7.2], [9.75, -7.2, 9.75, -4.6], [9.6, -4.6, 9.6, -0.7], [9.6, -0.7, 7.0, -0.7]],
    cloisons: [[1.07, 0, 1.07, -2.1], [1.07, -3.0, 1.07, -7.2], [1.07, -4.6, 9.6, -4.6], [7.07, -0.7, 7.07, -1.15], [7.07, -1.95, 7.07, -4.6]],
    vitrages: [[-7, 0, 7, 0]],
    pieces: [{ id: 'sejour', x: -3.0, z: -3.6 }, { id: 'chambre', x: 4.0, z: -2.0 }, { id: 'bain', x: 8.4, z: -2.7 }],
  };

  // Volumes arrondis : modeles/appartement_arrondi.glb (tools/arrondir_blender.py) remplace la géométrie des boîtes
  // de même nom ; les boîtes nettes restent si le fichier manque ou si l'export ne correspond plus (nombre différent).
  const volumes = () => boites.map(m => ({ nom: m.name, mat: m.material.name, centre: m.position.toArray(), taille: [m.geometry.parameters.width, m.geometry.parameters.height, m.geometry.parameters.depth] }));
  const arrondir = (url = 'modeles/appartement_arrondi.glb') => new Promise((ok) => {
    new GLTFLoader().load(url, (gltf) => {
      const par = new Map(); gltf.scene.traverse(o => { if (o.isMesh) par.set(o.name, o); });
      let n = 0;
      const t = new THREE.Vector3();
      for (const m of boites) {
        const o = par.get(m.name); if (!o) continue;
        const geo = o.geometry.clone(); geo.computeBoundingBox(); geo.boundingBox.getSize(t);
        const p = m.geometry.parameters;   // garde-fou : l'export doit avoir la taille de la boîte (au cm près)
        if (Math.abs(t.x - p.width) > 0.01 || Math.abs(t.y - p.height) > 0.01 || Math.abs(t.z - p.depth) > 0.01) { geo.dispose(); continue; }
        if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
        m.geometry.dispose(); m.geometry = geo; uvBoite(m); n++;
      }
      ok(n);
    }, undefined, () => ok(0));
  });

  return { textures: () => Promise.all(attentes).then(l => l.filter(Boolean)), groupe: g, arrets, passages, ouvrir, get ouverture() { return ouverture; }, lumieres, plan, PL, volumes, arrondir };
}
