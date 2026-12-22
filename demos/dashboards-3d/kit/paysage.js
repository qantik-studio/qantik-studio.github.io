/* Paysage : la vallée autour d'une scène. Plat au milieu, puis champs bordés de haies, bois, hameaux, collines et crêtes bleutées.
   Un seul sol, entièrement calculé : aucune image à télécharger. */
import * as THREE from 'three';

/* ---------- l'air : net de près, bleuté à mi-distance, couleur du ciel au loin ---------- */
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  { float gkAir = 1.0 - exp(-pow(max(0.0, vFogDepth - fogNear) / fogFar, 1.25));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * mix(vec3(0.60, 0.77, 1.0), vec3(1.0), smoothstep(0.6, 1.4, gkAir)), gkAir); }
#endif`;

/* ---------- l'ombre s'efface au bord de sa zone, elle ne s'arrête plus sur une ligne ---------- */
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace('return mix( 1.0, shadow, shadowIntensity );', 'vec2 gkBo = abs( shadowCoord.xy - 0.5 ) * 2.0; return mix( 1.0, shadow, shadowIntensity * ( 1.0 - smoothstep( 0.8, 0.99, max( gkBo.x, gkBo.y ) ) ) );');

/* ---------- hasard entier : la même parcelle pour le calcul des arbres et pour la carte graphique, sur tous les appareils ---------- */
const H = (x, y) => { let h = Math.imul((x + 4096) | 0, 1597334677) ^ Math.imul((y + 4096) | 0, 3812015801 | 0); h = Math.imul(h ^ (h >>> 15), 2246822519 | 0); return ((h ^ (h >>> 13)) & 1023) / 1023; };
const N = (x, z) => { const i = Math.floor(x), j = Math.floor(z); let u = x - i, v = z - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v; };
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const LU = 134, LV = 88;                                                  // taille d'une parcelle entière, en mètres
function parcelle(x, z) {
  const px = x + Math.sin(z * 0.011 + 1.3) * 22 + Math.sin(z * 0.0043) * 30, pz = z + Math.sin(x * 0.009 + 0.7) * 18 + Math.sin(x * 0.0037 + 2) * 26;
  const u0 = 0.94 * px - 0.342 * pz, v0 = 0.342 * px + 0.94 * pz, r = Math.floor(v0 / LV), u = u0 + H(r, 71) * LU, c = Math.floor(u / LU), h = H(c, r);
  let fu = u - c * LU, fv = v0 - r * LV, lu = LU, lv = LV, ci = c * 2, ri = r * 2;
  if (h < 0.3) { lu /= 2; if (fu > lu) { fu -= lu; ci++; } } else if (h < 0.62) { lv /= 2; if (fv > lv) { fv -= lv; ri++; } }
  return { b: Math.min(fu, lu - fu, fv, lv - fv), h: H(ci + 500, ri), haie: H(ci + 900, ri + 50) < 0.6, k: H(ci + 210, ri + 33) };     // b : distance au bord ; h : bois ou non ; k : culture
}
const GLSL = `
uniform vec3 pyC[10]; uniform vec4 pyZ; uniform sampler2D pyR; varying vec4 vPy;
float pyH(vec2 c){ uvec2 q = uvec2(ivec2(c) + 4096); uint h = q.x * 1597334677u ^ q.y * 3812015801u; h = (h ^ (h >> 15)) * 2246822519u; return float((h ^ (h >> 13)) & 1023u) / 1023.0; }
float pyN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pyH(i), pyH(i + vec2(1, 0)), f.x), mix(pyH(i + vec2(0, 1)), pyH(i + vec2(1, 1)), f.x), f.y); }
float pyLoin;                                                             // les lignes de culture s'effacent avec la distance
float pyL(float a, float e, float l){ float w = fwidth(a), d = abs(mod(a, e) - e * 0.5); return (1.0 - smoothstep(l, l + w, d)) * (1.0 - smoothstep(e * 0.2, e * 0.5, w)) * pyLoin; }      // lignes parallèles, effacées avant de scintiller
vec3 pyCouleur(vec3 w, float alt){
  pyLoin = 1.0 - smoothstep(420.0, 820.0, distance(w, cameraPosition));
  vec2 p = w.xz; float gros = pyN(p * 0.021), fin = pyN(p * 0.24) * 0.6 + pyN(p * 0.9) * 0.4; fin = mix(fin, 0.5, smoothstep(0.6, 3.0, fwidth(p.x) + fwidth(p.y)));
  vec3 herbe = mix(pyC[0], pyC[1], smoothstep(0.35, 0.8, gros)) * (0.84 + 0.3 * fin);
  float dehors = max(max(pyZ.x - p.x, p.x - pyZ.y), max(pyZ.z - p.y, p.y - pyZ.w)) - 24.0 * pyN(p * 0.03);                 // lisière irrégulière
  if (dehors > 0.0) {
    vec2 q = p + vec2(sin(p.y * 0.011 + 1.3) * 22.0 + sin(p.y * 0.0043) * 30.0, sin(p.x * 0.009 + 0.7) * 18.0 + sin(p.x * 0.0037 + 2.0) * 26.0);
    q = vec2(0.94 * q.x - 0.342 * q.y, 0.342 * q.x + 0.94 * q.y);
    float r = floor(q.y / ${LV.toFixed(1)}), u = q.x + pyH(vec2(r, 71.0)) * ${LU.toFixed(1)}, c = floor(u / ${LU.toFixed(1)}), h = pyH(vec2(c, r));
    vec2 f = vec2(u - c * ${LU.toFixed(1)}, q.y - r * ${LV.toFixed(1)}), l = vec2(${LU.toFixed(1)}, ${LV.toFixed(1)}), i = vec2(c, r) * 2.0;
    if (h < 0.3) { l.x *= 0.5; if (f.x > l.x) { f.x -= l.x; i.x += 1.0; } } else if (h < 0.62) { l.y *= 0.5; if (f.y > l.y) { f.y -= l.y; i.y += 1.0; } }
    float bord = min(min(f.x, l.x - f.x), min(f.y, l.y - f.y)), k = pyH(i + vec2(500.0, 0.0)), s = l.x > l.y ? f.y : f.x, aa = fwidth(bord) + 0.15, teinte = pyH(i + vec2(40.0, 7.0));
    bool haie = pyH(i + vec2(900.0, 50.0)) < 0.6; float bois = 0.15 + 0.5 * smoothstep(18.0, 85.0, alt);
    vec3 col;
    if (k < bois) { float t = pyN(p * 0.13) * 0.6 + pyN(p * 0.31) * 0.4; col = pyC[6] * (0.5 + 0.95 * t); }
    else {
      k = pyH(i + vec2(210.0, 33.0));
      if (k < 0.42) col = mix(pyC[0], pyC[1], teinte);
      else if (k < 0.62) col = pyC[2] * (1.0 - 0.14 * pyL(s, 18.0, 0.55));
      else if (k < 0.78) col = pyC[3] * (1.0 - 0.1 * pyL(s, 6.0, 0.9));
      else if (k < 0.92) col = pyC[4] * (0.94 + 0.12 * pyL(s, 3.4, 0.7));
      else col = mix(pyC[8], pyC[5], pyL(s, 4.2, 0.95) * 0.8 + 0.2);
      col *= (0.9 + 0.2 * teinte) * (0.88 + 0.24 * fin) * (0.93 + 0.14 * gros);
      if (haie) { col *= 1.0 - 0.3 * exp(-bord / 3.5); col = mix(pyC[7] * (0.7 + 0.6 * fin), col, max(smoothstep(1.5, 1.5 + aa, bord), 1.0 - smoothstep(20.0, 24.0, dehors))); }
      else col = mix(herbe * 1.05, col, smoothstep(1.1, 1.1 + aa, bord));
    }
    herbe = mix(herbe, col, smoothstep(0.0, 5.0, dehors));
  }
  return herbe;
}`;

/** o.plat : zone sans relief [x0, x1, z0, z1] ; o.champs : zone sans parcelles (par défaut, la même) ; o.riviere : { z0, z1, quai, courbe(x) } ; o.routes : [x, z][] ; o.hameaux : [x, z, n][] ; o.y : niveau du sol */
export function paysage(scene, o) {
  performance.mark('gk-paysage'); const [X0, X1, Y0, Y1] = o.plat, R = 2300, base = o.y ?? 0, leger = !!o.leger, riv = o.riviere, axe = x => riv ? (riv.z0 + riv.z1) / 2 + riv.courbe(x) : 1e5, pres = o.pres || [], M3 = [];
  let g = o.graine ?? 11; const rnd = () => (g = (g * 16807) % 2147483647) / 2147483647;
  const loin = (x, z) => Math.hypot(Math.max(X0 - x, 0, x - X1), Math.max(Y0 - z, 0, z - Y1));
  const fbm = (x, z) => N(x, z) * 0.56 + N(x * 2.1 + 5, z * 2.1 + 9) * 0.29 + N(x * 4.3 + 11, z * 4.3 + 3) * 0.15;
  function haut(x, z) {                                                     // relief sans les bois
    const d = loin(x, z); if (d <= 0) return 0;
    const rv = Math.abs(z - axe(x)), creux = riv ? ss(24, 300, rv) : 1, a = fbm(x / 250 + 2, z / 250 + 40), b = fbm(x / 560 + 7, z / 560 + 13), c = 1 - Math.abs(2 * N(x / 480 + 31, z / 480 + 5) - 1);
    return ss(0, 330, d) * (1.5 + 40 * a ** 1.6) * creux + ss(260, 950, d) * (14 + 190 * (b * 0.62 + c * 0.38) ** 1.9) * (riv ? 0.012 + 0.988 * ss(30, 640, rv) ** 1.15 : 1) * (1 + 0.55 * ss(1000, 2000, d));
  }
  const CH = o.champs || o.plat, aChamp = (x, z) => Math.max(CH[0] - x, x - CH[1], CH[2] - z, z - CH[3]) > 5;
  const estBois = (x, z, alt, p = parcelle(x, z)) => aChamp(x, z) && p.h < 0.15 + 0.5 * ss(18, 85, alt) ? p : null;
  const RT = carteRoutes(o.routes), limite = leger ? 470 : 690;             // au-delà, les bois sont dans le relief et la couleur ; en deçà, de vrais arbres
  const cime = (x, z, alt) => { const l = ss(limite - 90, limite + 60, Math.hypot(x, z)), p = l && estBois(x, z, alt); return p ? 10 * l * ss(0, 7 + 27 * l, p.b) * ss(leger ? 14 : 6, leger ? 44 : 30, RT.dist(x, z)) * (0.75 + 0.5 * N(x * 0.09, z * 0.09)) : 0; };       // le bois monte en pente douce depuis sa lisière et depuis les routes

  /* ---------- le sol : une grille serrée près de la scène, plus large au loin, ouverte le long de la rivière ---------- */
  const f = leger ? 1.5 : 1;
  const xs = (() => { const L = []; for (let v = 0; v < R; v += v < 740 ? 15 * f : v < 1400 ? 34 * f : 110) L.push(v); L.push(R); return [...L.slice(1).reverse().map(v => -v), ...L]; })();
  const col = [0x8b9a6b, 0x7b9054, 0x86a04f, 0xc4b27c, 0x8e7c58, 0x657c42, 0x566f3b, 0x5d7541, 0xb09f78, 0x77746d].map(h => new THREE.Color(h)), asph = col[9].clone(), asphN = new THREE.Color(0x8a7d68);          // la nuit, une route claire et chaude : plus sombre, elle prend le bleu du ciel et passe pour une rivière
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, envMapIntensity: 0.7 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { pyC: { value: col }, pyZ: { value: new THREE.Vector4(...CH) }, pyR: { value: RT.image } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float alt; varying vec4 vPy;').replace('#include <project_vertex>', '#include <project_vertex>\n vPy = vec4((modelMatrix * vec4(transformed, 1.0)).xyz, alt);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL + (o.dessus?.fonctions || '')).replace('#include <color_fragment>', `#include <color_fragment>\n diffuseColor.rgb = pyCouleur(vPy.xyz, vPy.w); ${ROUTES(o.voie)} ${o.dessus?.couleur || ''}`);
  };
  mat.customProgramCacheKey = () => 'gk-paysage' + (o.cle || '');
  function nappe(rangs) {                                                   // rangs : x => liste des z d'une colonne, du bord vers le large
    const P = [], A = [], I = []; let n = 0;
    xs.forEach((x, i) => { const C = rangs(x); n = C.length; for (const [z, y] of C) { const a = y ?? haut(x, z); P.push(x, base + a + (y === undefined ? cime(x, z, a) : 0), z); A.push(a); } });
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + n; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('alt', new THREE.Float32BufferAttribute(A, 1)); G.setIndex(I); G.computeVertexNormals();
    if (G.attributes.normal.getY(5) < 0) { for (let k = 0; k < I.length; k += 3) [I[k], I[k + 1]] = [I[k + 1], I[k]]; G.setIndex(I); G.computeVertexNormals(); }
    const m = new THREE.Mesh(G, mat); m.receiveShadow = true; scene.add(m); M3.push(m);
  }
  const pas = (() => { const L = []; for (let v = 0; v < R; v += v < 24 ? 8 : v < 660 ? 15 * f : v < 1350 ? 34 * f : 110) L.push(v); L.push(R); return L; })();
  if (riv) for (const s of [-1, 1]) nappe(x => {                            // une nappe par rive ; hors des quais, la berge descend dans l'eau
    const bord = (s < 0 ? riv.z0 : riv.z1) + riv.courbe(x), libre = ss(riv.quai, riv.quai + 14, Math.abs(x));
    return [[bord - s * 3.4 * libre, -2.4], ...pas.map(v => [bord + s * v, v === 0 ? 0 : undefined])];
  }); else { const zs = [...pas.slice(1).reverse().map(v => -v), ...pas]; nappe(() => zs.map(z => [z])); }
  let ruban = null;
  if (riv) {
    const P = [], I = []; xs.forEach((x, i) => { const c = riv.courbe(x); P.push(x, 0, riv.z0 + c, x, 0, riv.z1 + c); if (i) { const a = i * 2 - 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } });
    ruban = new THREE.BufferGeometry(); ruban.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ruban.setAttribute('uv', new THREE.Float32BufferAttribute(P.filter((_, i) => i % 3 !== 1).map(v => v / 100), 2)); ruban.setIndex(I); ruban.computeVertexNormals();
  }

  /* ---------- les arbres : dans les haies, les bois, le long de l'eau, autour des maisons ---------- */
  const route = (x, z) => RT.pres(x, z, 6.5), pts = [], loins = [];
  const plante = (x, z, k) => { const d = Math.hypot(x, z); (d < 330 ? pts : loins).push([x, z, k, base + haut(x, z) - (d < 330 ? 0 : 0.5)]); };
  const Z = limite, ok = (x, z) => aChamp(x, z) && Math.abs(z - axe(x)) > 17 && !route(x, z) && !pres.some(([a, b, r]) => Math.hypot(x - a, z - b) < r);
  for (let k = 0, n = leger ? 17000 : 52000; k < n; k++) { const x = (rnd() * 2 - 1) * Z, z = (rnd() * 2 - 1) * Z; if (x * x + z * z > Z * Z) continue; const p = parcelle(x, z); if (p.haie && p.b < 1.7 && N(x * 0.02, z * 0.02) > 0.36 && ok(x, z)) plante(x, z, 0.8 + rnd() * 0.9); }
  const e = leger ? 14 : 8.5; for (let x = -Z; x < Z; x += e) for (let z = -Z; z < Z; z += e) { const a = x + rnd() * e, b = z + rnd() * e; if (a * a + b * b < Z * Z && parcelle(a, b).h < 0.65 && estBois(a, b, haut(a, b)) && ok(a, b)) { const k = (leger ? 2.2 : 1.7) + rnd() ** 1.5 * 1.5; if (cime(a, b, haut(a, b)) < 3.6 * k) plante(a, b, k); } }          // un arbre plus bas que la cime du bois ne se verrait pas
  if (riv) for (const s of [-1, 1]) for (let x = -1125; x < 1125; x += 7 + rnd() * 9) if (Math.abs(x) > riv.quai + 16) { const z = axe(x) + s * ((riv.z1 - riv.z0) / 2 + 2 + rnd() * 6); if (!route(x, z)) plante(x, z, 1 + rnd() * 0.8); }

  /* ---------- hameaux ---------- */
  const murs = [], toits = [], fleches = [], vit = [], COLM = [0xe9e3d6, 0xe2dacb, 0xeceae4, 0xd9cdb8], COLT = [0x8d5d4a, 0x9b6a54, 0x7d5546, 0x6e5a4e];
  const sousBois = (x, z) => [[0, 0], [15 * f, 0], [-15 * f, 0], [0, 15 * f], [0, -15 * f]].some(([a, b]) => estBois(x + a, z + b, haut(x + a, z + b)));              // la cime d'un bois avalerait la maison
  for (const [hx, hz, n] of o.hameaux || []) for (let k = 0, m = 0; m < n && k < n * 3; k++) {
    const a = k * 2.4 + rnd(), d = 12 + Math.sqrt(k) * 15 + rnd() * 6, x = hx + Math.cos(a) * d * 1.3, z = hz + Math.sin(a) * d;
    if (k === 0) { const y = base + haut(hx + 9, hz + 2) - 0.6; murs.push([hx + 9, y, hz + 2, 5, 15, 5, 0.3, 0xe6dfcf]); fleches.push([hx + 9, y + 15, hz + 2, 5.6, 9, 5.6, 0.3, 0x5d6068]); }                              // le clocher
    if (RT.pres(x, z, 13) || Math.abs(z - axe(x)) < 30 || sousBois(x, z) || parcelle(x, z).k > 0.62 || murs.some(q => q[4] < 12 && Math.hypot(x - q[0], z - q[2]) < 17)) continue; m++;
    const y = base + haut(x, z) - 0.6, w = 9 + rnd() * 6, p = 7.5 + rnd() * 2, h = 3.8 + (rnd() < 0.5 ? 2.8 : 0), r = rnd() * 0.5 + (rnd() < 0.4 ? 1.57 : 0), cr = Math.cos(r), sr = Math.sin(r);
    const bas = Math.min(y, base - 0.5 + Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => haut(x + a * w / 2 * cr + b * p / 2 * sr, z - a * w / 2 * sr + b * p / 2 * cr))));             // dans la pente, les murs descendent jusqu'au sol
    murs.push([x, bas, z, w, h + y - bas, p, r, COLM[k % 4]]); toits.push([x, y + h, z, w + 0.7, p * 0.42, p + 0.9, r, COLT[(k * 7) % 4]]); if (rnd() < 0.8) for (const e of h > 5 ? [1.5, 4.3] : [1.5]) for (const q of [-0.3, 0, 0.3]) vit.push([x + cr * w * q, y + e, z - sr * w * q, 1.1, 1.3, p + 0.12, r]);
    if (rnd() < 0.9) { const a = x + (rnd() < 0.5 ? -1 : 1) * (w * 0.6 + 3), b = z + p, q = 0.9 + rnd() * 0.5; if (!route(a, b)) plante(a, b, q); }
  }
  for (const L of [pts, loins]) for (let i = L.length; i--;) if (murs.some(m => Math.hypot(L[i][0] - m[0], L[i][1] - m[2]) < m[3] * 0.5 + 3.5)) L.splice(i, 1);          // pas d'arbre dans une maison
  const O3 = new THREE.Object3D(), cc = new THREE.Color(), BO = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const pan = (() => { const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(Math.PI / 2); })();
  const lot = (L, geo, m) => { if (!L.length) return null; const im = new THREE.InstancedMesh(geo, m, L.length); L.forEach(([x, y, z, w, h, p, r, c], i) => { O3.position.set(x, y, z); O3.rotation.set(0, r, 0); O3.scale.set(w, h, p); O3.updateMatrix(); im.setMatrixAt(i, O3.matrix); if (c !== undefined) im.setColorAt(i, cc.set(c)); }); scene.add(im); M3.push(im); return im; };
  const lueur = new THREE.MeshStandardMaterial({ color: 0x3f4854, emissive: 0xffb566, emissiveIntensity: 0, roughness: 0.4 });
  lot(murs, BO, new THREE.MeshStandardMaterial({ roughness: 0.9 })); lot(toits, pan, new THREE.MeshStandardMaterial({ roughness: 0.95 })); lot(fleches, new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true })); lot(vit, BO, lueur);

  const lointains = [];
  /** arbres lointains : une seule masse, peu de facettes ; rangés par secteur, pour ne dessiner que ceux qui sont devant la caméra */
  if (loins.length) {
    const tete = (() => { const G = new THREE.IcosahedronGeometry(1.55, 1), p = G.attributes.position, nn = G.attributes.normal, K = []; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), q = 1 + 0.16 * Math.sin(a * 4.1 + 1) * Math.sin(b * 3.7) * Math.sin(c * 4.3 + 2); p.setXYZ(i, a * q, b * q * 1.12 + 1.75, c * q); const v = new THREE.Vector3(a, b * 0.9 + 0.5, c).normalize(); nn.setXYZ(i, v.x, v.y, v.z); const l = 0.56 + 0.44 * Math.min(1, Math.max(0, (b + 1.3) / 2.6)); K.push(l, l, l * 0.94); } G.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); return G; })();
    const feuille = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.5 }), V = [0x5b7741, 0x6b864a, 0x52703c, 0x7d9152, 0x617d47, 0x8a9a58], NS = 14, part = Array.from({ length: NS }, () => []);
    loins.forEach(p => part[Math.floor((Math.atan2(p[1], p[0]) / 6.28319 + 0.5) * NS) % NS].push(p));
    for (const bout of part) { if (!bout.length) continue; const im = new THREE.InstancedMesh(tete, feuille, bout.length); bout.forEach(([x, z, k, y], i) => { const e = (0.95 + rnd() * 0.5) * k; O3.position.set(x, y, z); O3.rotation.set(0, rnd() * 6.28, 0); O3.scale.set(e, e * (0.9 + rnd() * 0.35), e); O3.updateMatrix(); im.setMatrixAt(i, O3.matrix); im.setColorAt(i, cc.set(V[Math.floor(rnd() * 6)]).multiplyScalar(0.86 + rnd() * 0.24)); });
    scene.add(im); M3.push(im); lointains.push(im); }
  }
  performance.measure('gk-paysage', 'gk-paysage');
  return { haut, arbres: pts, ruban, tout: M3, lointains, nuit(n) { lueur.emissiveIntensity = n * 4; col[9].copy(asph).lerp(asphN, n); }, compte: { proches: pts.length, loins: loins.length, maisons: murs.length } };
}
const dSeg = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
/** routes de campagne : la distance à la route la plus proche, rangée une fois dans une petite carte. Une seule lecture par point du sol, et la même carte écarte les arbres */
const ER = 2304, TR = 1024, MR = 46;
function carteRoutes(R = []) {
  const D = new Uint8Array(TR * TR).fill(255), k = TR / ER, cl = v => Math.min(TR - 1, Math.max(0, Math.round((v + ER / 2) * k)));
  for (const L of R) for (let n = 1; n < L.length; n++) {
    const a = L[n - 1], b = L[n], x0 = cl(Math.min(a[0], b[0]) - MR), x1 = cl(Math.max(a[0], b[0]) + MR), z0 = cl(Math.min(a[1], b[1]) - MR), z1 = cl(Math.max(a[1], b[1]) + MR);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const d = dSeg((i + 0.5) / k - ER / 2, (j + 0.5) / k - ER / 2, a, b) * 255 / MR; if (d < D[j * TR + i]) D[j * TR + i] = d; }
  }
  const image = new THREE.DataTexture(D, TR, TR, THREE.RedFormat); image.magFilter = image.minFilter = THREE.LinearFilter; image.needsUpdate = true;
  return { image, dist: (x, z) => Math.max(Math.abs(x), Math.abs(z)) < ER / 2 ? D[Math.floor((z + ER / 2) * k) * TR + Math.floor((x + ER / 2) * k)] * MR / 255 : MR, pres: (x, z, m) => Math.max(Math.abs(x), Math.abs(z)) < ER / 2 && D[Math.floor((z + ER / 2) * k) * TR + Math.floor((x + ER / 2) * k)] < m * 255 / MR };
}
const ROUTES = (large = 0) => `{ float lr = ${large.toFixed(1)} * (1.0 - smoothstep(500.0, 660.0, max(abs(vPy.x), abs(vPy.z)))), rd = texture2D(pyR, vPy.xz / ${ER.toFixed(1)} + 0.5).r * ${MR.toFixed(1)} + 8.0 * smoothstep(900.0, 1120.0, max(abs(vPy.x), abs(vPy.z))), ra = fwidth(rd) + 0.1;      // au loin, la route s'amincit puis se perd
  diffuseColor.rgb = mix(pyC[0] * 1.08, diffuseColor.rgb, smoothstep(4.6 + lr, 4.6 + lr + ra, rd)); diffuseColor.rgb = mix(pyC[9] * (0.92 + 0.12 * pyN(vPy.xz * 0.4)), diffuseColor.rgb, smoothstep(3.1 + lr, 3.1 + lr + ra, rd)); }`;
/** ligne brisée fine à partir d'une courbe : t de 0 à 1 */
export const trace = (f, n = 32) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
