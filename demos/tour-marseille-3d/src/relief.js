// Relief IGN en trois anneaux (proche 1 m, moyen 5 m, lointain 30 m), découpés en tuiles.
// Chaque tuile choisit son pas (niveau de détail) selon la distance à la caméra ; la géométrie
// d'un pas est construite à la demande (deux au plus par image) et libérée quand elle n'a plus servi.
// Repère three.js : X = est, Y = altitude, Z = -nord (x, y Lambert locaux -> X = x, Z = -y).
import * as THREE from 'three';
import { NUIT } from './heures.js';

const decode = h => h / 50 - 50;

export async function chargerGrille(url) {
  // version légère (compresser_web.py) : différences entre voisins, gzip ; on refait les sommes, au bit près
  if (typeof DecompressionStream === 'function') {
    const z = await fetch(url + 'z').catch(() => null);
    if (z && z.ok) {
      const g = new Uint16Array(await new Response(z.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
      const n = Math.round(Math.sqrt(g.length));
      for (let i = 1; i < n; i++) for (let o = i * n, j = 0; j < n; j++) g[o + j] += g[o - n + j];
      for (let i = 0; i < n; i++) for (let o = i * n, j = 1; j < n; j++) g[o + j] += g[o + j - 1];
      return g;
    }
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`relief introuvable : ${url}`);
  return new Uint16Array(await r.arrayBuffer());
}

// Matériau du sol : ortho + façades lisibles sur les pentes fortes (l'ortho verticale y est étirée).
export function materiauSol(texture, options = {}) {
  const m = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.92, metalness: 0, envMapIntensity: 0.4 });
  const assombrir = options.assombrir ?? 0.86;
  m.onBeforeCompile = (s) => {
    s.uniforms.uNuit = NUIT;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMonde; varying vec3 vNormaleMonde;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMonde = (modelMatrix * vec4(transformed, 1.0)).xyz; vNormaleMonde = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vMonde; varying vec3 vNormaleMonde; uniform float uNuit; vec3 rueNuit = vec3(0.0);
        float h21s(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += rueNuit;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          float pente = 1.0 - smoothstep(0.35, 0.62, vNormaleMonde.y);
          if (pente > 0.0) {
            // flanc d'un objet du MNS (viaduc, arbre, quai) : l'ortho y est étirée ; teinte sombre et neutre à la place
            float l = dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2));
            vec3 flanc = mix(vec3(l), diffuseColor.rgb, 0.4) * 0.55;
            diffuseColor.rgb = mix(diffuseColor.rgb, flanc, pente);
          }
          // l'ortho est prise vers midi : bétons et quais trop blancs et bleutés pour un couchant ; on la ramène vers des
          // tons chauds et un peu plus sombres, en comprimant les hautes lumières
          float lo = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lo), 0.25) * vec3(1.04, 0.97, 0.86);
          diffuseColor.rgb = diffuseColor.rgb / (1.0 + 0.6 * diffuseColor.rgb);
          diffuseColor.rgb *= ${(assombrir * 1.25).toFixed(3)};
          // Nuit : réverbères sur les rues, les places et les quais (ni la végétation, ni les flancs) : un point
          // lumineux et la flaque de lumière qu'il pose au sol, sodium orangé ou LED blanche ; au loin, une lueur moyenne.
          if (uNuit > 0.0) {
            vec3 o = sampledDiffuseColor.rgb;
            float vert = smoothstep(0.015, 0.06, o.g - max(o.r, o.b)), lum = dot(o, vec3(0.3, 0.5, 0.2));
            float urbain = (1.0 - vert) * smoothstep(0.05, 0.14, lum) * (1.0 - pente);
            const float PAS = 24.0;
            vec2 q = vMonde.xz / PAS, cel = floor(q);
            float hh = h21s(cel), allume = step(0.42, hh);
            vec2 centre = 0.2 + 0.6 * vec2(h21s(cel + 17.1), h21s(cel + 41.7));
            float d = length(fract(q) - centre) * PAS, px = max(length(fwidth(vMonde.xz)), 1e-3);
            vec3 teinte = hh > 0.82 ? vec3(0.95, 0.9, 0.82) : vec3(1.0, 0.6, 0.28);
            float rc = max(0.4, px * 0.6), coeur = exp(-d * d / (2.0 * rc * rc)) * min(1.0, 0.16 / (rc * rc));
            float flaque = exp(-d * d / 18.0);
            vec3 pres = teinte * allume * (flaque * diffuseColor.rgb * 0.8 + coeur * 2.5);
            vec3 moyen = teinte * 0.58 * (diffuseColor.rgb * 0.8 * 56.5 / (PAS * PAS) + 0.002);
            float loin = smoothstep(2.0, 6.0, px);
            rueNuit = uNuit * urbain * mix(pres, moyen, loin);
          }
        }`);
  };
  return m;
}

// Un anneau : grille n x n (ligne 0 au nord), pas en m, coin (x0, y0) = centre du premier échantillon.
export class Anneau {
  constructor(scene, { grille, n, x0, y0, pas, tuile, niveaux, textures, materiaux, abaisser, ombres = false, nom }) {
    Object.assign(this, { grille, n, x0, y0, pas, tuile, niveaux, abaisser, ombres, nom });
    this.groupe = new THREE.Group(); this.groupe.name = nom; scene.add(this.groupe);
    this.tuiles = [];
    const nt = Math.ceil((n - 1) / tuile);
    for (let tj = 0; tj < nt; tj++) for (let ti = 0; ti < nt; ti++) {
      const c0 = ti * tuile, r0 = tj * tuile, c1 = Math.min(c0 + tuile, n - 1), r1 = Math.min(r0 + tuile, n - 1);
      const { mat } = materiaux(ti, tj);
      const cx = x0 + (c0 + c1) / 2 * pas, cy = y0 - (r0 + r1) / 2 * pas;
      let zmin = Infinity, zmax = -Infinity;
      for (let r = r0; r <= r1; r += 4) for (let c = c0; c <= c1; c += 4) { const z = decode(grille[r * n + c]); if (z < zmin) zmin = z; if (z > zmax) zmax = z; }
      const boite = new THREE.Box3(new THREE.Vector3(x0 + c0 * pas, Math.max(zmin, -5), -(y0 - r0 * pas)), new THREE.Vector3(x0 + c1 * pas, zmax, -(y0 - r1 * pas)));
      this.tuiles.push({ ti, tj, c0, r0, c1, r1, mat, uv: materiaux(ti, tj).uv, cx, cy, boite, geos: new Map(), mesh: null, pasActif: -1, vu: 0 });
    }
    this.construits = 0;
  }

  hauteur(c, r) { return decode(this.grille[r * this.n + c]); }

  construire(t, s) {
    const { n, pas, x0, y0 } = this;
    const cols = [], rows = [];
    for (let c = t.c0; c < t.c1; c += s) cols.push(c); cols.push(t.c1);
    for (let r = t.r0; r < t.r1; r += s) rows.push(r); rows.push(t.r1);
    const nc = cols.length, nr = rows.length;
    const nv = nc * nr + 2 * (nc + nr);   // + jupe (bord abaissé contre les fissures entre pas différents)
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
    const ox = t.cx, oz = -t.cy;   // géométrie relative au centre de la tuile (précision)
    const set = (i, c, r, dz = 0) => {
      const x = x0 + c * pas, y = y0 - r * pas;
      let z = this.hauteur(c, r);
      if (this.abaisser) z -= this.abaisser(x, y);
      pos[i * 3] = x - ox; pos[i * 3 + 1] = z - dz; pos[i * 3 + 2] = -y - oz;
      const cl = Math.max(c - s, 0), cr = Math.min(c + s, n - 1), ru = Math.max(r - s, 0), rd = Math.min(r + s, n - 1);
      const dx = (this.hauteur(cr, r) - this.hauteur(cl, r)) / ((cr - cl) * pas);
      const dy = (this.hauteur(c, ru) - this.hauteur(c, rd)) / ((rd - ru) * pas);   // vers le nord
      // normale de z = f(x, y) : (-dx, -dy, 1) ; en three : (X, Y, Z) = (-dx, 1, +dy)
      const l = Math.hypot(dx, dy, 1);
      nor[i * 3] = -dx / l; nor[i * 3 + 1] = 1 / l; nor[i * 3 + 2] = dy / l;
      const [u, v] = t.uv(x, y); uv[i * 2] = u; uv[i * 2 + 1] = v;
    };
    let i = 0;
    for (let a = 0; a < nr; a++) for (let b = 0; b < nc; b++) set(i++, cols[b], rows[a]);
    const idx = [];
    for (let a = 0; a < nr - 1; a++) for (let b = 0; b < nc - 1; b++) {
      const p = a * nc + b, q = p + 1, r_ = p + nc, w = r_ + 1;
      idx.push(p, r_, q, q, r_, w);
    }
    // jupe : un anneau de sommets dupliqués et abaissés sur le pourtour
    const jupe = Math.max(3, s * pas * 1.5);
    const bord = [];
    for (let b = 0; b < nc; b++) bord.push(b);
    for (let a = 1; a < nr; a++) bord.push(a * nc + nc - 1);
    for (let b = nc - 2; b >= 0; b--) bord.push((nr - 1) * nc + b);
    for (let a = nr - 2; a >= 1; a--) bord.push(a * nc);
    const debut = i;
    for (const k of bord) {
      const a = Math.floor(k / nc), b = k % nc;
      set(i++, cols[b], rows[a], jupe);
    }
    for (let k = 0; k < bord.length; k++) {
      const p = bord[k], q = bord[(k + 1) % bord.length], p2 = debut + k, q2 = debut + (k + 1) % bord.length;
      idx.push(p, q, p2, q, q2, p2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, i * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, i * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv.subarray(0, i * 2), 2));
    g.setIndex(i > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    this.construits++;
    return g;
  }

  // distances : tableau croissant ; pas k utilisé si la distance < distances[k]
  maj(camera, budget, image) {
    const p = camera.position;
    const besoins = [];
    for (const t of this.tuiles) {
      const d = t.boite.distanceToPoint(p);
      let k = this.niveaux.length - 1;
      for (let j = 0; j < this.niveaux.length; j++) if (d < this.niveaux[j].d) { k = j; break; }
      const s = this.niveaux[k].pas;
      t.voulu = s;
      if (t.pasActif !== s) besoins.push({ t, s, d });
    }
    besoins.sort((a, b) => a.d - b.d);
    let changes = 0;   // nombre de tuiles dont la géométrie change : la carte d'ombre doit alors être refaite
    for (const { t, s } of besoins) {
      let g = t.geos.get(s);
      if (!g) {
        if (budget.n <= 0 && t.mesh) continue;   // garder l'ancien pas en attendant
        g = this.construire(t, s); t.geos.set(s, g); budget.n--;
      }
      if (!t.mesh) {
        t.mesh = new THREE.Mesh(g, t.mat);
        t.mesh.position.set(t.cx, 0, -t.cy);
        t.mesh.receiveShadow = true; t.mesh.castShadow = this.ombres;
        t.mesh.matrixAutoUpdate = false; t.mesh.updateMatrix();
        this.groupe.add(t.mesh);
      } else t.mesh.geometry = g;
      t.pasActif = s;
      t.vu = image;
      changes++;
    }
    // libérer les pas qui ne servent plus depuis un moment
    if (image % 120 === 0) for (const t of this.tuiles) for (const [s, g] of t.geos) {
      if (s !== t.pasActif && s !== t.voulu) { g.dispose(); t.geos.delete(s); }
    }
    return changes;
  }

  sommetsActifs() { let n = 0; for (const t of this.tuiles) if (t.mesh) n += t.mesh.geometry.attributes.position.count; return n; }
}
