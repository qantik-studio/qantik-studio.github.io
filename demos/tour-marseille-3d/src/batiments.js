// Bâtiments BD TOPO extrudés (IGN) : murs droits, toit plat à la hauteur LiDAR, toit texturé par l'ortho.
// Un maillage par tuile d'ortho (500 m).
import * as THREE from 'three';
import { NUIT } from './heures.js';

// Façades marseillaises procédurales : enduits (ocre, crème, rosé, sable, gris clair), travées propres à chaque
// immeuble, persiennes ouvertes ou fermées, vitres qui reflètent le ciel, commerces au rez-de-chaussée, corniche,
// salissures au pied et sous les appuis, grain d'enduit Poly Haven (CC0) en coordonnées monde. Toits : l'ortho IGN.
export function materiauBati(texture, grain) {
  const m = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9, metalness: 0, envMapIntensity: 0.5 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uGrain = { value: grain }; s.uniforms.uNuit = NUIT;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 bati; varying vec2 vBati; varying vec3 vMonde; varying vec3 vNM;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvBati = bati; vMonde = (modelMatrix * vec4(transformed, 1.0)).xyz; vNM = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vBati; varying vec3 vMonde; varying vec3 vNM; uniform sampler2D uGrain; uniform float uNuit;
        float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float mur = 1.0 - smoothstep(0.2, 0.5, vNM.y);
        float vitreF = 0.0; vec3 lueur = vec3(0.0);
        if (mur > 0.0) {
          float t = vBati.x;
          float hb = vMonde.y - vBati.y;                     // hauteur au-dessus du pied
          vec2 tg = normalize(vec2(-vNM.z, vNM.x));
          float u = dot(vMonde.xz, tg) + t * 37.0;            // abscisse le long du mur
          // enduit : palette marseillaise, une teinte par immeuble
          float k = fract(t * 5.0);
          vec3 enduit = k < 0.2 ? vec3(0.90, 0.70, 0.56) : k < 0.4 ? vec3(0.93, 0.84, 0.77) : k < 0.6 ? vec3(0.91, 0.70, 0.64)
                      : k < 0.8 ? vec3(0.87, 0.74, 0.63) : vec3(0.91, 0.88, 0.85);
          enduit = lin(enduit) * (0.78 + 0.16 * fract(t * 13.7));
          float g = texture2D(uGrain, vec2(u, hb) / 4.0).r;
          enduit *= 0.82 + 0.36 * g;
          // ancien (travées larges, persiennes) ou moderne (bandeaux), selon l'immeuble
          bool ancien = fract(t * 3.1) < 0.62;
          float etage = ancien ? 3.3 : 2.95, rdc = ancien ? 4.2 : 3.6;
          float travee = ancien ? (2.7 + 0.8 * fract(t * 9.1)) : (1.6 + 0.9 * fract(t * 9.1));
          float niv = floor((hb - rdc) / etage), fy = fract((hb - rdc) / etage), fx = fract(u / travee);
          float id = floor(u / travee);
          float hw = ancien ? 0.22 : 0.36;                    // demi-largeur de baie (fraction de travée)
          float baie = step(abs(fx - 0.5), hw) * step(0.18, fy) * step(fy, ancien ? 0.86 : 0.82) * step(rdc, hb);
          float cadre = baie * (1.0 - step(abs(fx - 0.5), hw - 0.02) * step(0.205, fy) * step(fy, ancien ? 0.845 : 0.805));
          float r = h21(vec2(id, niv) + t * 71.0);
          vec3 c = enduit;
          // corniche et bandeaux d'étage
          c *= 1.0 - 0.10 * step(0.95, fy) * step(rdc, hb);
          // rez-de-chaussée : vitrines sombres entre piliers
          float vitrine = (1.0 - step(rdc - 0.5, hb)) * step(0.45, hb) * step(abs(fract(u / 4.5) - 0.5), 0.36);
          if (baie > 0.0) {
            bool ferme = ancien && r < 0.3;
            vec3 persienne = lin(fract(t * 17.0) < 0.5 ? vec3(0.72, 0.68, 0.60) : vec3(0.80, 0.77, 0.70));
            // lamelles : seulement de près (sinon moiré), fondues avec la dérivée écran
            float lam = 1.0 - smoothstep(0.02, 0.05, fwidth(fy * 40.0) * 0.1);
            if (ferme) { c = persienne * (0.88 + 0.12 * lam * step(0.5, fract(fy * 40.0))); }
            else { c = lin(vec3(0.20, 0.19, 0.18)) * (0.6 + 0.6 * fract(r * 7.0)); vitreF = 1.0 - cadre; lueur = (fract(r * 53.0) > 0.7 && uNuit > 0.0 ? mix(vec3(1.0, 0.66, 0.36), vec3(0.95, 0.9, 0.82), uNuit) : vec3(1.0, 0.66, 0.36)) * step(mix(0.965, 0.78, uNuit), r) * 0.7 * (1.0 - cadre); }
            c = mix(c, enduit * 1.1, cadre * 0.6);
          }
          if (vitrine > 0.0) { c = vec3(0.03); vitreF = 0.8; lueur += vec3(1.0, 0.78, 0.5) * mix(0.25, 0.55, uNuit) * step(0.5, h21(vec2(floor(u / 4.5), t))); }
          // salissures : pied de façade plus sombre, coulures sous les appuis
          float coul = (1.0 - baie) * step(abs(fx - 0.5), hw * 0.8) * smoothstep(0.18, 0.0, fy) * 0.10;
          c *= (0.72 + 0.28 * smoothstep(0.0, 2.5, hb)) * (1.0 - coul);
          // au loin, le motif des baies se fond en une teinte moyenne (sinon damier et moiré)
          float loin = clamp(max(fwidth(u / travee), fwidth(hb / etage)) * 2.5 - 0.35, 0.0, 1.0);
          c = mix(c, enduit * 0.78, loin); vitreF *= 1.0 - loin; lueur *= 1.0 - loin * 0.6;
          // au loin la nuit, les fenêtres allumées se fondent en une lueur moyenne
          lueur += vec3(1.0, 0.7, 0.42) * 0.3 * 0.7 * 0.3 * uNuit * loin * step(rdc, hb);
          diffuseColor.rgb = mix(diffuseColor.rgb, c, mur);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.06, vitreF * mur);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lueur * mur;');
  };
  m.customProgramCacheKey = () => 'bati2';
  return m;
}

// donnees : [[base, toit, anneauExt[x,y,...], trous...], ...] en repère local (x est, y nord)
export function creerBatiments(donnees, { materiaux, tuileDe }) {
  const parTuile = new Map();
  let seed = 17; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const b of donnees) {
    const [base, toit, ...anneaux] = b;
    const ext = anneaux[0]; let cx = 0, cy = 0; for (let i = 0; i < ext.length; i += 2) { cx += ext[i]; cy += ext[i + 1]; }
    cx /= ext.length / 2; cy /= ext.length / 2;
    const cle = tuileDe(cx, cy); if (cle == null) continue;
    if (!parTuile.has(cle)) parTuile.set(cle, { pos: [], nor: [], uv: [], bati: [], idx: [] });
    const G = parTuile.get(cle), teinte = rnd();
    const bas = base - 1.5;
    const { uv } = materiaux(cle);
    // toit
    const contour = [], trous = [];
    const pts = a => { const r = []; for (let i = 0; i < a.length; i += 2) r.push(new THREE.Vector2(a[i], a[i + 1])); return r; };
    let c = pts(ext); if (THREE.ShapeUtils.isClockWise(c)) c.reverse(); contour.push(...c);
    for (const h of anneaux.slice(1)) { let t = pts(h); if (!THREE.ShapeUtils.isClockWise(t)) t.reverse(); trous.push(t); }
    const tris = THREE.ShapeUtils.triangulateShape(contour, trous);
    const tous = [...contour, ...trous.flat()];
    const o = G.pos.length / 3;
    for (const p of tous) { G.pos.push(p.x, toit, -p.y); G.nor.push(0, 1, 0); G.uv.push(...uv(p.x, p.y)); G.bati.push(teinte, base); }
    // repère three : Z = -y, ce qui inverse le sens ; on retourne les triangles pour garder la face vers le haut
    for (const [a, b2, c2] of tris) G.idx.push(o + a, o + c2, o + b2);
    // murs (anneau extérieur sens trigo vu de dessus en x,y -> normale extérieure)
    const murs = [contour, ...trous];
    for (const r of murs) {
      for (let i = 0; i < r.length; i++) {
        const p = r[i], q = r[(i + 1) % r.length];
        const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy); if (l < 0.05) continue;
        // normale extérieure en (x, y) pour un contour trigo : (dy, -dx) ; en three (X, Z) = (dy, +dx)
        const nx = dy / l, nz = dx / l;
        const k = G.pos.length / 3;
        for (const [pp, z] of [[p, bas], [q, bas], [q, toit], [p, toit]]) {
          G.pos.push(pp.x, z, -pp.y); G.nor.push(nx, 0, nz); G.uv.push(...uv(pp.x, pp.y)); G.bati.push(teinte, base);
        }
        G.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      }
    }
  }
  const meshes = [];
  for (const [cle, G] of parTuile) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(G.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(G.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(G.uv, 2));
    g.setAttribute('bati', new THREE.Float32BufferAttribute(G.bati, 2));
    g.setIndex(G.idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, materiaux(cle).mat);
    m.castShadow = true; m.receiveShadow = true; m.name = 'bati_' + cle;
    meshes.push(m);
  }
  return meshes;
}
