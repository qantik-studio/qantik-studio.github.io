// Vue 3D libre d'un bien en Gaussian splatting (Spark) : on tourne et on monte autour du bien, du doigt ou à la souris.
// scene.json : { splat, transform: {position, quaternion, scale}, cible: [x,y,z], distance: [min, depart, max],
//               hauteur_deg: [min, depart, max], azimut_depart_deg, fov }   (repère three.js, mètres, Y en haut)
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { SparkRenderer, SplatMesh } from '@sparkjsdev/spark'

const cv = document.getElementById('vue'), aide = document.getElementById('aide'), charge = document.getElementById('charge')
const S = await fetch('scene.json').then(r => r.json())
const deg = THREE.MathUtils.degToRad

const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, alpha: true, powerPreference: 'high-performance' })
renderer.setClearColor(0x000000, 0)
let dpr = Math.min(devicePixelRatio || 1, 2)
renderer.setPixelRatio(dpr)
const scene = new THREE.Scene()
const uFond = { value: null }, aFond = { value: 0 }   // panorama, partagé avec le bord du sol opaque
const Q = new URLSearchParams(location.search), REL = Q.get('relief') === '0' ? null : S.relief
// Fond en relief (au-delà du splat) : bande de panorama rendue dans Blender avec sa profondeur. Le maillage est posé à la
// distance réelle de chaque point vu depuis l'œil du rendu, la couleur y est reprojetée depuis cet œil : les collines
// gardent leur place quand on tourne, pour le poids d'une image. Le ciel seul reste à l'infini.
// Heures (maquette) : chaque moment a sa bande et son ciel rendus dans Blender ; entre deux moments on fond l'une dans
// l'autre. Le splat, le sol et les brins ne peuvent pas être réeclairés : ils sont seulement étalonnés (teinte).
const HE = REL && S.heures && Q.get('heures') !== '0' ? S.heures : null
const uT = { value: new THREE.Vector3(1, 1, 1) }
const uB = { tB: { value: null }, tB2: { value: null }, uMix: { value: 0 }, oeilB: { value: new THREE.Vector3(...(REL?.oeil ?? [0, 0, 0])) },
  bP: { value: new THREE.Vector4(...(REL ? [THREE.MathUtils.degToRad(REL.el[0]), THREE.MathUtils.degToRad(REL.el[1]), REL.h, REL.pad] : [0, 1, 1, 0])) } }
const BANDE = `uniform sampler2D tB, tB2; uniform float uMix; uniform vec3 oeilB; uniform vec4 bP;
  vec3 bande(vec3 p){ vec3 d = normalize(p - oeilB);
    float u = atan(d.z, d.x) * 0.15915494 + 0.5, vb = clamp((asin(clamp(d.y, -1., 1.)) - bP.x) / (bP.y - bP.x), 0., 1.);
    float H = bP.z + 2. * bP.w, moitie = step(0.5, u), y = moitie * H + bP.w + (1. - vb) * bP.z;
    vec2 t = vec2(fract(u * 2.), 1. - y / (2. * H));
    return uMix > 0. ? mix(texture2D(tB, t).rgb, texture2D(tB2, t).rgb, uMix) : texture2D(tB, t).rgb; }`
if (REL) {
  if (!HE) new THREE.TextureLoader().load(REL.ciel, t => { t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; scene.background = t; dirty = true })
  new THREE.TextureLoader().load(REL.atlas, t => { t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; uB.tB.value = t; aFond.value = 1; reliefMaillage(REL); dirty = true })
} else if (S.fond) {   // lointain (ciel, plaine, collines) rendu dans Unreal en panorama : assez loin pour ne pas bouger quand on tourne
  new THREE.TextureLoader().load(new URLSearchParams(location.search).get('fond') ?? S.fond, t => {
    t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; scene.background = t
    uFond.value = t; aFond.value = 1
    if (S.sol) scene.add(solProjete(t, S.sol))
    dirty = true
  })
}

// Sol lointain : un vrai plan, sur lequel le panorama est projeté depuis le point où il a été rendu. Le fond seul est à
// l'infini : vu de haut, le sol paraissait sans fond ; projeté sur un plan, il reste à sa place quand on tourne.
function solProjete(tex, o) {
  const [r0, r1] = o.rayon, geo = new THREE.RingGeometry(r0, r1, 160, 24)
  geo.rotateX(-Math.PI / 2); geo.translate(S.cible[0], o.hauteur, S.cible[2])
  const mat = new THREE.ShaderMaterial({
    uniforms: { t: { value: tex }, oeil: { value: new THREE.Vector3(...o.oeil) }, c: { value: new THREE.Vector2(S.cible[0], S.cible[2]) }, r0: { value: r0 } },
    vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D t; uniform vec3 oeil; uniform vec2 c; uniform float r0; varying vec3 vP;
      void main(){ vec3 d = normalize(vP - oeil);
        vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1., 1.)) * 0.31830989 + 0.5);
        vec4 col = texture2D(t, uv);
        float a = smoothstep(r0, r0 + 18., length(vP.xz - c));   // fondu sous le bord du splat
        gl_FragColor = vec4(col.rgb, a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  })
  const m = new THREE.Mesh(geo, mat); m.renderOrder = -1; return m
}
async function reliefMaillage(o) {
  const im = new Image(); im.src = o.prof; await im.decode()
  const c2 = document.createElement('canvas'); c2.width = o.nc; c2.height = o.nr
  const g = c2.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const px = g.getImageData(0, 0, o.nc, o.nr).data
  const nc = o.nc, nr = o.nr, pos = new Float32Array(nc * nr * 3), L = Math.log(o.dmax / o.dmin), D2R = Math.PI / 180
  const E = o.oeil, eh = o.el[1] * D2R, eb = o.el[0] * D2R, cx = S.cible[0], cz = S.cible[2]
  for (let r = 0; r < nr; r++) {
    const el = eh + (eb - eh) * (r * (o.h - 1) / (nr - 1) + 0.5) / o.h, ce = Math.cos(el), se = Math.sin(el)
    for (let j = 0; j < nc; j++) {
      const k = r * nc + j, q = px[k * 4] * 256 + px[k * 4 + 1], d = o.dmin * Math.exp(q / 65535 * L)
      const th = ((Math.floor(j * o.w / nc) + 0.5) / o.w - 0.5) * 2 * Math.PI
      let x = E[0] + d * ce * Math.cos(th), y = E[1] + d * se, z = E[2] + d * ce * Math.sin(th)
      if (Math.hypot(x - cx, z - cz) < 135) y -= 0.4   // sous le sol opaque du proche, qui le recouvre
      pos.set([x, y, z], k * 3)
    }
  }
  const idx = new Uint32Array((nr - 1) * nc * 6); let n = 0
  for (let r = 0; r < nr - 1; r++) for (let j = 0; j < nc; j++) {
    const a = r * nc + j, b = r * nc + (j + 1) % nc, c = a + nc, d = b + nc; idx.set([a, c, b, b, c, d], n); n += 6 }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1))
  const mat = new THREE.ShaderMaterial({ uniforms: uB, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: BANDE + `varying vec3 vP;
      void main(){ gl_FragColor = vec4(bande(vP), 1.);
        #include <colorspace_fragment>
      }` })
  const m = new THREE.Mesh(geo, mat); m.renderOrder = -2; m.frustumCulled = false; m.name = 'relief'; scene.add(m); dirty = true
  window.__relief = { sommets: nc * nr, triangles: idx.length / 3 }
}

// Sol opaque sous le splat : le relief réel, texturé par deux vues verticales d'Unreal projetées depuis leur point de prise
// (large ±130 m, proche ±32 m). Vu de bas, l'herbe du splat est en partie transparente : derrière, on voit le vrai sol, plus le ciel.
async function solMaillage(o) {
  const h = new Int16Array(await fetch(o.h).then(r => r.arrayBuffer())), n = o.n, R = (n - 1) * o.pas / 2
  const geo = new THREE.PlaneGeometry(2 * R, 2 * R, n - 1, n - 1); geo.rotateX(-Math.PI / 2)
  const p = geo.attributes.position
  for (let k = 0; k < p.count; k++) {   // PlaneGeometry tourné : sommets par lignes de z croissant, colonnes de x croissant
    const row = Math.floor(k / n), col = k % n
    p.setXYZ(k, o.centre[0] - R + col * o.pas, h[row * n + col] / 100, o.centre[1] - R + row * o.pas)
  }
  geo.computeBoundingSphere()
  const tl = new THREE.TextureLoader(), tex = u => { const t = tl.load(u, () => { dirty = true }); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t }
  const pr = nom => { const q = o.prises[nom]; return { e: new THREE.Vector3(...q.oeil), a: new THREE.Vector3(...q.avant), r: new THREE.Vector3(...q.droite), u: new THREE.Vector3(...q.haut), f: q.f } }
  const mat = new THREE.ShaderMaterial({
    uniforms: { tL: { value: tex(Q.get('pre') === '0' ? o.large : (o.pre ?? o.large)) }   /* sol_mesh.pre : vue du dessus refaite (pré sec, ombres des arbres), cf. splat-360/pre/ */, tP: { value: tex(o.proche) }, L: { value: pr('large') }, P: { value: pr('proche') },
      teinte: uT, pre: { value: o.pre && Q.get('pre') !== '0' ? (S.brins?.demi ?? 22) : 0 }, c: { value: new THREE.Vector2(...o.centre) }, fondu: { value: new THREE.Vector2(...o.fondu) }, fond: uFond, aFond, brins: { value: new THREE.Vector4(...(o.brins ?? [1, 1, 1, 0])) },
      oeil: { value: new THREE.Vector3(...(S.sol?.oeil ?? [0, 25, 0])) }, ...uB },
    vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: (REL ? '#define RELIEF\n' + BANDE : '') + `struct Prise { vec3 e; vec3 a; vec3 r; vec3 u; float f; };
      uniform vec3 teinte; uniform float pre; uniform sampler2D tL, tP, fond; uniform Prise L, P; uniform vec2 c, fondu; uniform float aFond; uniform vec3 oeil; uniform vec4 brins; varying vec3 vP;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }
      vec2 proj(Prise q){ vec3 d = vP - q.e; float z = dot(d, q.a); return vec2(.5 + q.f * dot(d, q.r) / z, .5 + q.f * dot(d, q.u) / z); }
      void main(){
        vec2 uL = proj(L), uP = proj(P);
        vec3 col = texture2D(tL, uL).rgb;
        vec2 q = abs(vP.xz - c), b = min(uP, 1. - uP); float wP = smoothstep(0., .06, min(b.x, b.y));   // la vue proche, fondue vers ses bords
        if (pre > 0.) wP *= 1. - smoothstep(pre, pre + 4., max(q.x, q.y));   // au-delà du carré d'herbe haute : le pré refait
        col = mix(col, texture2D(tP, uP).rgb, wP);
        // herbe haute (carré des brins) : vue de biais, ses brins éclairés la rendent plus claire que d'en haut
        if (pre > 0.) {   // grain de touffes sur le pré refait (0,8 et 0,25 m), estompé quand il passe sous le pixel
          vec2 pg = vP.xz; float px = length(fwidth(pg));
          float g = (vn(pg * 1.25) - .5) * (1. - smoothstep(.12, .45, px / .8)) + (vn(pg * 4.) - .5) * .7 * (1. - smoothstep(.12, .45, px / .25));
          col *= 1. + g * .4 * smoothstep(pre - 4., pre + 2., max(q.x, q.y));
        }
        float zb = (1. - smoothstep(brins.w - 1.5, brins.w + .5, max(q.x, q.y))) * step(.01, brins.w);
        col *= mix(vec3(1.), brins.rgb, zb * (1. - abs(normalize(cameraPosition - vP).y)));
        float r = length(vP.xz - c); if (r > fondu.y) discard;   // au-delà : l'anneau du panorama
        vec3 d = normalize(vP - oeil);   // vers le bord, fondu dans le panorama projeté (même calcul que l'anneau)
        #ifdef RELIEF
        vec3 loin = bande(vP);
        #else
        vec3 loin = texture2D(fond, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1., 1.)) * 0.31830989 + 0.5)).rgb;
        #endif
        col *= teinte;   // étalonnage de l'heure (le lointain est déjà rendu à cette heure)
        col = mix(col, loin, smoothstep(fondu.x, fondu.y, r) * aFond);
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  })   // opaque : dessiné avant le splat, qui n'écrit pas la profondeur (transparent, il recouvrait arbres et ombres)
  const m = new THREE.Mesh(geo, mat); m.renderOrder = -1; m.name = 'sol'; scene.add(m); dirty = true
}

// Brins d'herbe en vraie 3D sur le pré : le splat ne sait pas dessiner des brins un par un (trop fins), il les rend en
// flou. Chaque brin est un triangle instancié, posé sur le relief, coloré par la vue du dessus d'Unreal (base sombre,
// pointe éclairée). Rien sur la terrasse, le chemin ni la maison (couleur de la vue : pierre claire, tuile rouge).
async function solBrins(o, b) {
  b = { ...b, ...JSON.parse(new URLSearchParams(location.search).get('brinsp') ?? '{}') }   // essais : ?brinsp={"larg":.02}
  const N = +(new URLSearchParams(location.search).get('brins') ?? b.n); if (!N) return
  const h = new Int16Array(await fetch(o.h).then(r => r.arrayBuffer())), n = o.n, R = (n - 1) * o.pas / 2
  const H = (x, z) => { const fx = (x - o.centre[0] + R) / o.pas, fz = (z - o.centre[1] + R) / o.pas, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j
    const g = (c, r) => h[Math.min(n - 1, Math.max(0, r)) * n + Math.min(n - 1, Math.max(0, c))] / 100
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v }
  const im = new Image(); im.src = o.proche; await im.decode()
  const W = im.width, cv2 = document.createElement('canvas'); cv2.width = cv2.height = W
  const g2 = cv2.getContext('2d', { willReadFrequently: true }); g2.drawImage(im, 0, 0); const px = g2.getImageData(0, 0, W, W).data
  const q = o.prises.proche, V3 = a => new THREE.Vector3(...a), E = V3(q.oeil), A = V3(q.avant), Rr = V3(q.droite), U = V3(q.haut), d = new THREE.Vector3()
  const off = new Float32Array(N * 3), prm = new Float32Array(N * 4), col = new Float32Array(N * 3)
  let k = 0, essais = 0, rnd = 12345; const al = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647
  while (k < N && essais++ < N * 4) {
    const x = o.centre[0] + (al() * 2 - 1) * b.demi, z = o.centre[1] + (al() * 2 - 1) * b.demi
    d.set(x, 0, z).sub(E); const zz = d.dot(A), tu = .5 + q.f * d.dot(Rr) / zz, tv = .5 + q.f * d.dot(U) / zz
    const i = (Math.floor((1 - tv) * W) * W + Math.floor(tu * W)) * 4, r = px[i] / 255, gg = px[i + 1] / 255, bb = px[i + 2] / 255
    const L = .3 * r + .59 * gg + .11 * bb
    if (L > .42 || gg < r * .85 || gg - bb < .03) continue   // pierre, tuile, lavande : pas de brin
    const bord = Math.max(Math.abs(x - o.centre[0]), Math.abs(z - o.centre[1])); if (al() < (bord - b.demi + 3) / 3) continue
    off.set([x, H(x, z), z], k * 3); prm.set([al() * 6.283, b.haut[0] + al() * (b.haut[1] - b.haut[0]), (al() - .5) * .9, al()], k * 4); col.set([r, gg, bb], k * 3); k++
  }
  const geo = new THREE.InstancedBufferGeometry(); geo.instanceCount = k
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 0, 1, 0], 3))
  geo.setAttribute('off', new THREE.InstancedBufferAttribute(off, 3)); geo.setAttribute('prm', new THREE.InstancedBufferAttribute(prm, 4)); geo.setAttribute('col', new THREE.InstancedBufferAttribute(col, 3))
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide,
    uniforms: { teinte: uT, larg: { value: b.larg }, pointe: { value: new THREE.Vector3(...b.pointe) }, base: { value: b.base }, gain: { value: b.gain ?? 1 }, loin: { value: new THREE.Vector2(...(b.loin ?? [10, 25])) } },
    vertexShader: `attribute vec3 off, col; attribute vec4 prm; uniform float larg; uniform vec2 loin; varying vec3 vC; varying float vH; varying float vL; varying float vW;
      void main(){ vW = prm.w; float t = position.y, c = cos(prm.x), s = sin(prm.x), ht = prm.y;
        vec3 p = vec3(position.x * larg * (1. - t) * c, t * ht, position.x * larg * (1. - t) * s);
        vec3 pl = vec3(-s, 0., c) * prm.z * ht * t * t;               // courbure : la pointe penche
        vec4 w = modelMatrix * vec4(off + p + pl, 1.); vC = col; vH = t;
        gl_Position = projectionMatrix * viewMatrix * w;
        vL = smoothstep(loin.x, loin.y, distance(cameraPosition, w.xyz)); }`,
    fragmentShader: `uniform vec3 teinte, pointe; uniform float base, gain; varying vec3 vC; varying float vH; varying float vL; varying float vW;
      void main(){ vec3 c = vC * gain * (.7 + .6 * vW) * mix(base, 1., vH);
        c = mix(c, c * pointe, vH * vH * step(.55, vW));   // une partie des pointes prend le soleil
        c = mix(c, vC * gain * mix(base, 1., .5), vL);   // au loin, moins de contraste : pas de scintillement
        gl_FragColor = vec4(c * teinte, 1.);
        #include <colorspace_fragment>
      }` })
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = -1; m.name = 'brins'; scene.add(m); dirty = true
  window.__brins = k
}
if (S.sol_mesh) { solMaillage(S.sol_mesh); if (S.brins) solBrins(S.sol_mesh, S.brins) }
const camera = new THREE.PerspectiveCamera(S.fov ?? 45, 1, 0.1, REL ? 70000 : 3000)   // le relief va jusqu'aux monts lointains
let dirty = true
const spark = new SparkRenderer({ renderer, onDirty: () => { dirty = true } })
scene.add(spark)
const splat = new SplatMesh({ url: new URLSearchParams(location.search).get('splat') ?? S.splat, onProgress: e => { if (e.total) charge.style.width = (100 * e.loaded / e.total) + '%' } })
const tr = S.transform
splat.position.set(...tr.position); splat.quaternion.set(...tr.quaternion); splat.scale.setScalar(tr.scale ?? 1)
scene.add(splat)

const cible = new THREE.Vector3(...S.cible)
const [dmin, d0, dmax] = S.distance, [hmin, h0, hmax] = S.hauteur_deg
const az = deg(S.azimut_depart_deg ?? 0), el = deg(h0)
camera.position.set(cible.x + d0 * Math.cos(el) * Math.sin(az), cible.y + d0 * Math.sin(el), cible.z + d0 * Math.cos(el) * Math.cos(az))
const ctl = new OrbitControls(camera, cv)
ctl.target.copy(cible); ctl.enablePan = false; ctl.enableDamping = true; ctl.dampingFactor = 0.08
ctl.rotateSpeed = 0.55; ctl.zoomSpeed = 0.6
ctl.minDistance = dmin; ctl.maxDistance = dmax
ctl.minPolarAngle = deg(90 - hmax); ctl.maxPolarAngle = deg(90 - hmin)   // jamais sous le sol ni à la verticale
ctl.addEventListener('change', () => { dirty = true })
ctl.addEventListener('start', () => aide.classList.add('cache'))
ctl.update()

function taille() {
  const w = innerWidth, h = innerHeight
  renderer.setSize(w, h, false); camera.aspect = w / h
  // champ horizontal au plus 70° (objectif normal, jamais fisheye) ; en portrait on garde la maison entière
  const hfov = deg(70), vfovH = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / camera.aspect))
  camera.fov = Math.min(Math.max(S.fov ?? 45, camera.aspect < 1 ? vfovH : 0), 75, vfovH)
  camera.updateProjectionMatrix(); dirty = true
}
addEventListener('resize', taille); taille()

// résolution adaptative : si l'appareil peine (images > 20 ms), on baisse la densité de pixels, puis on remonte
let lent = 0, vite = 0, last = performance.now()
function boucle(t) {
  requestAnimationFrame(boucle)
  const dt = t - last; last = t
  const bouge = ctl.update()
  if (!dirty && !bouge) return
  dirty = false
  renderer.render(scene, camera)
  if (dt > 21) { if (++lent > 20 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); renderer.setPixelRatio(dpr); taille(); lent = 0 } } else lent = 0
  if (dt < 12) { if (++vite > 240 && dpr < Math.min(devicePixelRatio || 1, 2)) { dpr = Math.min(2, dpr + 0.25); renderer.setPixelRatio(dpr); taille(); vite = 0 } } else vite = 0
}
requestAnimationFrame(boucle)
splat.initialized.then(() => { charge.style.opacity = 0; dirty = true })
setTimeout(() => aide.classList.add('cache'), 6000)
window.__vue = { renderer, spark, splat, camera, ctl, scene }
if (HE) import('./heures.js').then(m => m.heures(HE, { THREE, scene, splat, uB, uT, marque: () => { dirty = true } }))
