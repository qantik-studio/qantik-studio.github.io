// Photos aux arrêts : une image photoréaliste par arrêt (faite par une IA à partir de la vue guide de three.js),
// projetée sur les surfaces 3D depuis la caméra exacte de l'arrêt.
// - À l'arrêt, la caméra est celle de la photo : on voit la photo telle quelle.
// - Au départ d'un vol, la photo reste accrochée aux surfaces (pas de glissement à l'écran) et se fond dans la 3D ;
//   à l'arrivée, l'inverse. Les surfaces que la photo ne voit pas (désoccultation) restent en 3D.
// Méthode : deux cartes de positions monde (RGBA flottant, filtrage au plus proche), une vue depuis la caméra de
// l'arrêt (calculée une fois) et une depuis la caméra courante (à chaque image tant qu'une photo est visible) ; une
// passe finale, après la sortie sRGB, compare les deux et prend la couleur de la photo où la surface est la même.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// La photo couvre un écran 16:9 au champ vertical de l'arrêt : elle est en 3:2 avec un champ vertical élargi.
export const ASPECT_PHOTO = 1.5;
export const fovPhoto = (fov) => THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * (16 / 9) / ASPECT_PHOTO));

const VS_POS = `varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const matPos = (id) => new THREE.ShaderMaterial({
  vertexShader: VS_POS, side: THREE.DoubleSide,
  fragmentShader: `varying vec3 vW; void main() { gl_FragColor = vec4(vW, ${id.toFixed(1)}); }`,
});

export function creerPhotos({ renderer, scene, tour, appart }) {
  const mGeneral = matPos(1), mTour = matPos(2), mAppart = matPos(3);
  const cibleCourante = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const arrets = new Map();   // id -> { cam, photo, pos (cible), cle }
  const chargeur = new THREE.TextureLoader();
  let poids = new Map();      // id -> poids lissé
  const vpCourante = new THREE.Matrix4(), vpRendue = new THREE.Matrix4().makeScale(0, 0, 0);
  let cleRendue = '';

  // rendu d'une carte de positions : chaque maillage reçoit le matériau de position ; le verre transparent, les
  // sprites et le ciel sont exclus (le ciel reste à alpha 0) ; dans l'appartement, le verre de la tour est caché
  function rendrePositions(cam, cible) {
    const sauve = [], fond = scene.background, brouillard = scene.fog, dedans = appart.groupe.visible;
    scene.traverseVisible(o => {
      if (!o.isMesh) { if (o.isPoints || o.isLine || o.isSprite) { sauve.push([o, o.material, true]); o.visible = false; } return; }
      const m = o.material;
      const transparent = !Array.isArray(m) && (m.transparent && m.opacity < 0.99 || m.transmission > 0);
      if (transparent || o.userData.ciel || (dedans && o === tour.verre)) { sauve.push([o, m, true]); o.visible = false; return; }
      let dansTour = false, dansAppart = false;
      for (let p = o.parent; p; p = p.parent) { if (p === appart.groupe) { dansAppart = true; break; } if (p === tour.groupe) { dansTour = true; break; } }
      sauve.push([o, m, false]); o.material = dansAppart ? mAppart : dansTour ? mTour : mGeneral;
    });
    scene.background = null; scene.fog = null;
    const ombre = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false;   // pas de carte d'ombre ici
    const avant = renderer.getRenderTarget(), couleur = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(cible); renderer.setClearColor(0x000000, 0); renderer.clear(true, true, false);
    renderer.render(scene, cam);
    renderer.setRenderTarget(avant); renderer.setClearColor(couleur, alpha);
    renderer.shadowMap.needsUpdate = ombre; scene.background = fond; scene.fog = brouillard;
    for (const [o, m, cache] of sauve) { if (cache) o.visible = true; else o.material = m; }
  }

  const pass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null }, tPos: { value: cibleCourante.texture }, tPosA: { value: null }, tPhoto: { value: null }, tPhoto2: { value: null }, uMix: { value: 0 },
      uVPA: { value: new THREE.Matrix4() }, uCamA: { value: new THREE.Vector3() }, uInvVP: { value: new THREE.Matrix4() },
      uCam: { value: new THREE.Vector3() }, uPoids: { value: 0 }, uExact: { value: 0 }, uVol: { value: 0 }, uTexelA: { value: new THREE.Vector2(1 / 768, 1 / 512) }, uBande: { value: new THREE.Vector2(1e9, -1e9) },
      uBdb: { value: new THREE.Vector3(1, 1, 1) }, uCourbe: { value: new THREE.Vector2(1, 0) }, uMasque: { value: 0 }, uFacade: { value: new THREE.Vector4(0, 1, 0, 0) }, uTexel: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse, tPos, tPosA, tPhoto, tPhoto2; uniform mat4 uVPA, uInvVP; uniform vec3 uCamA, uCam, uBdb;
      uniform float uPoids, uExact, uVol, uMix, uMasque; uniform vec2 uBande, uTexelA, uCourbe, uTexel; uniform vec4 uFacade; varying vec2 vUv;
      void main() {
        vec4 c = texture2D(tDiffuse, vUv);
        // étalonnage de la 3D sur les photos (tools/etalonner.py) : balance des blancs puis courbe de luminance
        c.rgb *= uBdb; float y = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
        c.rgb = max(vec3(0.0), c.rgb + (uCourbe.x * y + uCourbe.y - y));
        if (uPoids <= 0.0) { gl_FragColor = c; return; }
        vec4 P = texture2D(tPos, vUv);
        bool ciel = P.a < 0.5;
        vec3 W = P.xyz;
        if (ciel) { vec4 r = uInvVP * vec4(vUv * 2.0 - 1.0, 0.5, 1.0); W = uCam + normalize(r.xyz / r.w - uCam) * 1.0e6; }
        vec4 q = uVPA * vec4(W, 1.0);
        vec2 uv = q.xy / q.w * 0.5 + 0.5;
        float dedans = q.w > 0.0 ? 1.0 : 0.0;
        // en vol, bord large (jamais de cadre visible) ; à l'arrêt, la photo jusqu'au bord de l'écran
        float m = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)), bord = uVol > 0.5 ? smoothstep(0.0, 0.12, m) : step(0.0, m);
        // visibilité depuis l'arrêt : la même surface (ou le ciel) dans un texel voisin de la carte de l'arrêt ;
        // les 9 voisins évitent un liseré aux silhouettes (cartes de résolutions différentes)
        float vu = 0.0, tol = 0.012 * distance(W, uCamA) + 0.06;
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
          vec4 Q = texture2D(tPosA, uv + vec2(float(i), float(j)) * uTexelA);
          vu = max(vu, ciel ? (Q.a < 0.5 ? 1.0 : 0.0) : ((Q.a > 0.5 && distance(Q.xyz, W) < tol) ? 1.0 : 0.0));
        }
        vu = max(vu, uExact);   // caméra sur celle de l'arrêt : la photo partout, silhouettes comprises
        vec3 photo = texture2D(tPhoto, uv).rgb;
        if (uMix > 0.0) photo = mix(photo, texture2D(tPhoto2, uv).rgb, uMix);   // même arrêt, heure voisine : fondu
        // étage survolé : bande chaude sur la tour, comme la lueur de la 3D
        if (P.a > 1.5 && P.a < 2.5) { float b = smoothstep(uBande.x - 0.15, uBande.x + 0.25, W.y) * (1.0 - smoothstep(uBande.y - 0.25, uBande.y + 0.15, W.y));
          photo += vec3(1.0, 0.72, 0.42) * 0.38 * b; }
        // Étage sans photos propres : la photo de l'appartement témoin (le même à chaque étage) ne vaut pas partout.
        float bati = 1.0;
        if (uMasque > 1.5) {
          // vue de la façade au dernier étage : pas d'étage au-dessus. La photo s'arrête sous la dalle haute, à la
          // hauteur où le rayon du pixel coupe le plan de la façade (uFacade : normale xz, décalage, hauteur limite)
          vec4 r = uInvVP * vec4(vUv * 2.0 - 1.0, 0.5, 1.0); vec3 d = normalize(r.xyz / r.w - uCam);
          float t = (uFacade.z - dot(uCam.xz, uFacade.xy)) / dot(d.xz, uFacade.xy);
          bati = 1.0 - smoothstep(uFacade.w - 0.02, uFacade.w + 0.02, uCam.y + d.y * t);
        } else if (uMasque > 0.5) {
          // vue de l'intérieur : l'appartement seul ; le paysage vu par les baies reste la 3D de l'étage visité.
          // Bord adouci sur 4 texels voisins de la carte, sans quoi la limite ferait un escalier.
          bati = 0.0;
          for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++)
            bati += texture2D(tPos, vUv + (vec2(float(i), float(j)) - 0.5) * uTexel).a > 2.5 ? 0.25 : 0.0;
        }
        gl_FragColor = vec4(mix(c.rgb, photo, uPoids * dedans * bord * vu * bati), c.a);
      }`,
  });
  pass.enabled = false;
  const AUCUNE = { plein: false, cle: '' };

  return {
    pass,
    // déclare la photo d'un arrêt à un moment de la journée : id, fonction qui donne sa caméra { pos, cible, fov } en
    // monde, adresse de la photo, moment (coucher par défaut). Chargée à la demande (premier besoin), une seule fois.
    definir(id, camera, url, moment = 'coucher') {
      if (!arrets.has(id)) arrets.set(id, { camera, photos: {}, pos: null, cle: '', cam: new THREE.PerspectiveCamera(50, ASPECT_PHOTO, 0.3, 60000) });
      arrets.get(id).photos[moment] = { url, tex: null, etat: 0 };
    },
    a: (id, m = 'coucher') => !!arrets.get(id)?.photos[m]?.tex,
    // à chaque image : poids voulus par arrêt (0 à 1) ; une seule photo affichée, la plus forte.
    // etal : [bdb_r, bdb_g, bdb_b, gain, décalage] appliqué à la 3D (null : aucun)
    // mom : { a, b, f } les deux moments voisins de l'heure courante et la part du second ; une photo manquante à
    // l'un des deux moments laisse la 3D à sa place, en proportion
    maj(cam, voulus, cle, largeur, hauteur, enVol = false, etal = null, mom = { a: 'coucher', b: 'coucher', f: 0 }, masque = null) {
      const ph = (a, m) => { const p = a.photos[m]; if (!p) return null;
        if (p.etat === 0) { p.etat = 1; chargeur.load(p.url, t => { t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; p.tex = t; }, undefined, () => { p.etat = 2; }); }
        return p.tex; };
      const part = (a) => { const ta = ph(a, mom.a), tb = mom.f > 0 ? ph(a, mom.b) : null;
        return { ta, tb, w: (ta ? 1 - mom.f : 0) + (tb ? mom.f : 0) }; };
      for (const [id, a] of arrets) { const v = (voulus[id] || 0) * part(a).w, p = poids.get(id) || 0; poids.set(id, v > p ? v : p + (v - p) * 0.35); }
      let meilleur = null, w = 0;
      for (const [id, p] of poids) { const q = part(arrets.get(id)); if (p > w + 1e-4 && (q.ta || q.tb)) { meilleur = id; w = p; } }
      const U = pass.uniforms;
      if (etal) { U.uBdb.value.set(etal[0], etal[1], etal[2]); U.uCourbe.value.set(etal[3], etal[4]); }
      else { U.uBdb.value.set(1, 1, 1); U.uCourbe.value.set(1, 0); }
      const photoVisible = w > 0.003;
      pass.enabled = photoVisible || !!etal;
      U.uPoids.value = photoVisible ? w : 0;
      if (!photoVisible) return AUCUNE;
      const a = arrets.get(meilleur);
      if (!a.pos || a.cle !== cle) {   // carte de l'arrêt, refaite si l'étage ou l'état de la scène change
        const c = a.camera(); a.cam.fov = fovPhoto(c.fov); a.cam.position.copy(c.pos); a.cam.lookAt(c.cible); a.cam.updateProjectionMatrix(); a.cam.updateMatrixWorld();
        a.pos ||= new THREE.WebGLRenderTarget(768, 512, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
        rendrePositions(a.cam, a.pos); a.cle = cle;
      }
      // masque : { [id d'arrêt]: 0 | 1 | 2, facade: [nx, nz, décalage, hauteur] } ; masque 1 : carte en pleine résolution
      const mq = masque?.[meilleur] || 0, div = mq === 1 ? 1 : 2;
      const lw = Math.max(1, Math.round(largeur / div)), lh = Math.max(1, Math.round(hauteur / div));
      if (cibleCourante.width !== lw || cibleCourante.height !== lh) cibleCourante.setSize(lw, lh);
      cam.updateMatrixWorld();
      // carte de la vue courante : refaite seulement si la caméra, la taille ou l'état de la scène ont changé
      // (à l'arrêt, sans geste, rien ne bouge : on économise un second rendu de la scène à chaque image)
      vpCourante.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      const cleCourante = cle + '|' + lw + 'x' + lh;
      if (!vpCourante.equals(vpRendue) || cleCourante !== cleRendue) {
        rendrePositions(cam, cibleCourante); vpRendue.copy(vpCourante); cleRendue = cleCourante;
      }
      // ShaderPass clone ses uniformes et le clone d'une texture de cible de rendu vaut null : on les remet ici
      const q = part(a);
      U.uMasque.value = mq; if (mq === 2) U.uFacade.value.set(...masque.facade); U.uTexel.value.set(1 / lw, 1 / lh);
      U.uVol.value = enVol ? 1 : 0; U.tPos.value = cibleCourante.texture; U.tPosA.value = a.pos.texture;
      U.tPhoto.value = q.ta || q.tb; U.tPhoto2.value = q.tb || q.ta; U.uMix.value = q.ta && q.tb ? mom.f : 0;
      // proximité de la caméra de l'arrêt : 1 au même point, 0 dès qu'on s'en éloigne. La direction ne compte pas :
      // du même point, on voit les mêmes surfaces, quel que soit le regard (téléphone : on tourne la tête dans la photo)
      const ecart = cam.position.distanceTo(a.cam.position) / 0.4;
      U.uExact.value = THREE.MathUtils.clamp(1 - ecart, 0, 1);
      U.uVPA.value.multiplyMatrices(a.cam.projectionMatrix, a.cam.matrixWorldInverse); U.uCamA.value.copy(a.cam.position);
      U.uInvVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); U.uCam.value.copy(cam.position);
      // « plein » : la photo couvre tout l'écran, sans rien de la 3D (même point que l'arrêt, poids entier, pas de
      // masque). La page peut alors se passer de recalculer la 3D tant que « cle » ne change pas.
      const b = U.uBande.value;
      return { plein: !enVol && w > 0.998 && U.uExact.value === 1 && mq === 0 && !!(U.uMix.value > 0 ? q.ta && q.tb : q.ta || q.tb),
        cle: `${meilleur}|${w.toFixed(3)}|${U.tPhoto.value?.id}|${U.tPhoto2.value?.id}|${U.uMix.value.toFixed(4)}|${b.x.toFixed(2)}|${b.y.toFixed(2)}|${etal ? etal.map(x => x.toFixed(4)).join() : ''}` };
    },
    bande(y0, y1) { pass.uniforms.uBande.value.set(y0, y1); },
  };
}
