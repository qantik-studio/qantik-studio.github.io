/* Gravitik · rendu commun des tableaux de bord 3D (ville, bâtiment, usine).
   Même chaîne que les visites récentes (tour Marseille, Villa Céleste) : image en virgule flottante,
   anti-crénelage MSAA, occlusion ambiante GTAO, halo (bloom) sur les lumières et le soleil, tone mapping à la sortie.
   Reflets : le ciel de la page est rendu dans une carte d'environnement (PMREM), refaite quand l'heure change.
   Sur téléphone : ni GTAO ni MSAA, halo réduit. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const Q = new URLSearchParams(location.search);
export const MOBILE = Q.get('q') === 'leger' || matchMedia('(pointer:coarse)').matches || Math.min(screen.width, screen.height) < 700;

/**
 * @param {object} o renderer, scene, camera, w, h ; ao : { radius, thickness, intensity } ou false ;
 *   bloom : { force, rayon, seuil } ; cache : objets à retirer du calcul d'occlusion (ciel, sprites, rayons)
 */
export function chaine(o) {
  const { renderer, scene, camera } = o;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const rt = new THREE.WebGLRenderTarget(o.w, o.h, { type: THREE.HalfFloatType, samples: MOBILE ? 0 : 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(o.w, o.h);
  composer.addPass(new RenderPass(scene, camera));

  let ao = null;
  if (o.ao !== false && !MOBILE && Q.get('ao') !== '0') {
    ao = new GTAOPass(scene, camera, o.w, o.h);
    ao.output = GTAOPass.OUTPUT.Default;
    const a = o.ao || {};
    ao.updateGtaoMaterial({ radius: a.radius ?? 2.2, distanceExponent: 1.6, thickness: a.thickness ?? 2, scale: 1, samples: 16, distanceFallOff: 1, screenSpaceRadius: false });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    ao.blendIntensity = a.intensity ?? 0.85;
    const cache = o.cache || [];
    const rendre = ao.render.bind(ao);
    ao.render = (...args) => {           // le ciel et les effets additifs ne doivent pas assombrir le décor
      const vis = cache.map(x => x.visible); cache.forEach(x => x.visible = false);
      rendre(...args); cache.forEach((x, i) => x.visible = vis[i]);
    };
    composer.addPass(ao);
  }
  const b = o.bloom || {};
  const bloom = new UnrealBloomPass(new THREE.Vector2(o.w, o.h), (b.force ?? 0.42) * (MOBILE ? 0.8 : 1), b.rayon ?? 0.5, b.seuil ?? 1.6);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  return {
    composer, ao, bloom,
    taille(w, h) { composer.setSize(w, h); if (ao) ao.setSize(w, h); bloom.setSize(w, h); },
    rendre() { composer.render(); },
  };
}

/** Carte d'environnement tirée du ciel de la page : les vitres reflètent le vrai ciel de l'heure. */
export function reflets(renderer, scene, skyMaterial) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMaterial));
  const solM = new THREE.MeshBasicMaterial({ color: 0x6b6f75 });
  const sol = new THREE.Mesh(new THREE.CircleGeometry(95, 32), solM);
  sol.rotation.x = -Math.PI / 2; sol.position.y = -4; env.add(sol);
  let rt = null;
  return {
    /** @param {THREE.Color} solCouleur teinte du sol reflété (déjà éclairée) */
    maj(solCouleur) {
      if (solCouleur) solM.color.copy(solCouleur);
      const n = pmrem.fromScene(env, 0.02, 0.1, 300, { size: MOBILE ? 64 : 128 });
      scene.environment = n.texture; if (rt) rt.dispose(); rt = n;
    },
  };
}

/**
 * Façades procédurales pour des blocs instanciés (fenêtres en coordonnées monde, donc justes quelle que soit l'échelle).
 * Les fenêtres s'allument la nuit (uniform nuit 0..1), le toit prend une teinte plus sombre.
 */
export function facades(mat, o = {}) {
  const U = { nuit: { value: 0 }, vitre: { value: new THREE.Color(o.vitre ?? 0x7f92a6) }, lum: { value: new THREE.Color(o.lum ?? 0xffc47a) },
    pas: { value: new THREE.Vector2(o.pasX ?? 3.2, o.pasY ?? 3.4) }, part: { value: o.part ?? 0.45 } };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { gkNuit: U.nuit, gkVitre: U.vitre, gkLum: U.lum, gkPas: U.pas, gkPart: U.part });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGkW; varying vec3 vGkN; varying float vGkId;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 gkW = vec4(transformed, 1.0); vec3 gkN = objectNormal; vGkId = 0.0;
        #ifdef USE_INSTANCING
          gkW = instanceMatrix * gkW; gkN = mat3(instanceMatrix) * gkN; vGkId = float(gl_InstanceID);
        #endif
        vGkW = (modelMatrix * gkW).xyz; vGkN = normalize(mat3(modelMatrix) * gkN);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vGkW; varying vec3 vGkN; varying float vGkId;
        uniform float gkNuit; uniform vec3 gkVitre; uniform vec3 gkLum; uniform vec2 gkPas; uniform float gkPart;
        float gkH(vec3 p){ p = mod(floor(p + 0.5), 251.0); p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float gkFen = 0.0; float gkToit = 0.0; vec2 gkCel = vec2(0.0);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        gkToit = step(0.6, vGkN.y);
        float gkU = abs(vGkN.x) > abs(vGkN.z) ? vGkW.z : vGkW.x;
        vec2 gkC = vec2(gkU, vGkW.y - 0.6) / gkPas; gkCel = floor(gkC); vec2 gkF = fract(gkC);
        float gkAa = fwidth(gkC.x) * 1.5 + 0.02;
        float gkSt = gkH(vec3(vGkId, 3.0, 7.0));                    // style d'immeuble : bandeaux filants ou fenêtres percées
        float gkL = gkSt < 0.35 ? 0.04 : gkSt < 0.7 ? 0.2 : 0.3;
        float gkX = smoothstep(gkL - gkAa, gkL, gkF.x) * (1.0 - smoothstep(1.0 - gkL, 1.0 - gkL + gkAa, gkF.x));
        float gkY = smoothstep(0.26 - gkAa, 0.26, gkF.y) * (1.0 - smoothstep(0.84, 0.84 + gkAa, gkF.y));
        gkFen = gkX * gkY * (1.0 - gkToit) * step(1.0, vGkW.y);
        float gkBande = (1.0 - gkToit) * (1.0 - smoothstep(0.0, 0.06, gkF.y)) * 0.12;
        diffuseColor.rgb *= 1.0 - gkBande;
        diffuseColor.rgb = mix(diffuseColor.rgb, gkVitre * (0.85 + 0.3 * gkH(vec3(gkCel.x, gkCel.y, vGkId))), gkFen * 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.5 + vec3(0.04), gkToit);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.08, gkFen);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 0.55, gkFen);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float gkOn = step(gkH(vec3(gkCel.x + floor(vGkN.x * 2.0 + 0.5) * 61.0, gkCel.y + floor(vGkN.z * 2.0 + 0.5) * 37.0, vGkId)), gkPart);
        totalEmissiveRadiance += gkLum * gkFen * gkOn * gkNuit * 1.7;`);
  };
  mat.customProgramCacheKey = () => 'gk-facades';
  return U;
}

/** Arbres instanciés : tronc + houppier facetté, teintes variées. */
export function arbres(scene, pts, o = {}) {
  const n = pts.length, d = new THREE.Object3D(), c = new THREE.Color();
  const tronc = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.24, 1.8, 6).translate(0, 0.9, 0), new THREE.MeshStandardMaterial({ color: 0x6b5442, roughness: 1 }), n);
  const geo = new THREE.IcosahedronGeometry(1.5, 1); geo.scale(1, 1.18, 1); geo.translate(0, 2.9, 0);
  const tete = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, flatShading: true }), n);
  const verts = (o.verts || [0x6f9e5a, 0x7fae63, 0x5e8f52, 0x8bb46c, 0x6a9a62]).map(x => new THREE.Color(x));
  let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  pts.forEach(([x, z, k = 1], i) => {
    const e = (0.75 + r() * 0.55) * k;
    d.position.set(x, 0, z); d.rotation.set(0, r() * 6.28, 0); d.scale.set(e, e * (0.9 + r() * 0.3), e); d.updateMatrix();
    tronc.setMatrixAt(i, d.matrix); tete.setMatrixAt(i, d.matrix);
    tete.setColorAt(i, c.copy(verts[Math.floor(r() * verts.length)]).multiplyScalar(0.9 + r() * 0.2));
  });
  tronc.castShadow = tete.castShadow = true; tete.receiveShadow = true;
  scene.add(tronc, tete); return { tronc, tete };
}

/** Circulation : petites voitures qui roulent sur des segments droits, phares la nuit. */
export function circulation(scene, voies, n = 40) {
  const corps = new THREE.InstancedMesh(new THREE.BoxGeometry(4.2, 1.1, 1.9).translate(0, 0.75, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.4 }), n);
  const cab = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 0.7, 1.7).translate(-0.3, 1.6, 0), new THREE.MeshStandardMaterial({ color: 0x1d2633, roughness: 0.1, metalness: 0.6 }), n);
  const fx = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff0c8, emissiveIntensity: 0 });
  const feux = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.25, 1.5).translate(2.12, 0.9, 0), fx, n);
  const cols = [0xf4f4f2, 0x23272e, 0x9aa3ad, 0x3f7bff, 0xb8322c, 0xd9d4c8, 0x4a5a48].map(c => new THREE.Color(c));
  let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const autos = Array.from({ length: n }, (_, i) => ({ v: voies[i % voies.length], u: r(), sens: r() < 0.5 ? 1 : -1, vit: 7 + r() * 6 }));
  autos.forEach((a, i) => corps.setColorAt(i, cols[Math.floor(r() * cols.length)]));
  corps.castShadow = cab.castShadow = true; corps.receiveShadow = true;
  scene.add(corps, cab, feux);
  const d = new THREE.Object3D();
  return {
    maj(dt, nuit) {
      fx.emissiveIntensity = nuit * 3;
      autos.forEach((a, i) => {
        const [x0, z0, x1, z1] = a.v, L = Math.hypot(x1 - x0, z1 - z0);
        a.u = (a.u + a.sens * dt * a.vit / L + 1) % 1;
        const dx = (x1 - x0) / L, dz = (z1 - z0) / L, off = 1.6 * a.sens;          // chacun sur sa file
        d.position.set(x0 + (x1 - x0) * a.u - dz * off, 0.05, z0 + (z1 - z0) * a.u + dx * off);
        d.rotation.set(0, Math.atan2(-dz * a.sens, dx * a.sens), 0); d.updateMatrix();
        corps.setMatrixAt(i, d.matrix); cab.setMatrixAt(i, d.matrix); feux.setMatrixAt(i, d.matrix);
      });
      corps.instanceMatrix.needsUpdate = cab.instanceMatrix.needsUpdate = feux.instanceMatrix.needsUpdate = true;
    },
  };
}
