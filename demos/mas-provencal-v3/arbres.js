// Arbres du fond : ni dans le splat ni dans la bande. Chacun est une image debout, toujours tournée vers le visiteur.
// Atlas (atlas_v3.py) : prototype après prototype, une case par côté d'où on le voit. Le soleil est fixe : la case dépend du
// seul azimut caméra -> arbre ; un arbre n'a ni rotation propre ni miroir, sa lumière tournerait avec lui.
// o = { atlas, liste } ; facultatif : relief et sol (S.relief et S.sol_mesh), sinon lus dans scene.json comme le fait le lecteur.
export async function arbres(o, { THREE, scene, camera, uT, marque }) {
  const lire = u => fetch(u).then(r => r.json())
  const [J, tex, S] = await Promise.all([lire(o.liste), new THREE.TextureLoader().loadAsync(o.atlas), o.relief ? { relief: o.relief, sol_mesh: o.sol } : lire('scene.json')])
  const A = J.arbres, n = A.length, N = J.azimuts, [cw, ch] = J.case, cosE = Math.cos(J.elevation * Math.PI / 180)
  tex.colorSpace = THREE.SRGBColorSpace
  const geo = new THREE.InstancedBufferGeometry(); geo.instanceCount = n
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 2, 0, 1, 2, 0], 3)); geo.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4])   // trois rangs : bas de l'image, pied, haut
  const [pied, vue, cadre, reste] = [['pied', 4], ['vue', 3], ['cadre', 4], ['reste', 4]].map(([nom, k]) => {
    const q = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); q.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(nom, q); return q })
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { atlas: { value: tex }, taille: { value: new THREE.Vector2(tex.image.width, tex.image.height) }, cas: { value: new THREE.Vector4(cw, ch, J.bord, J.colonnes) }, a0: { value: J.alpha0 }, teinte: uT },
    vertexShader: `attribute vec4 pied, cadre, reste; attribute vec3 vue; uniform vec4 cas; varying vec2 vA, vB, vM; varying vec3 vV; varying vec4 vC;
      void main(){
        vec2 w = normalize(pied.xz - cameraPosition.xz); float d = (.5 * cas.x - cas.z) * cadre.z, m = mix(min(cadre.x, cadre.y) - d, max(cadre.x, cadre.y) + d, position.x), y = position.y < .5 ? cas.z : position.y < 1.5 ? reste.x : cas.y - cas.z, bas = (y - reste.x) * cadre.w;
        vA = vec2((m - cadre.x) / cadre.z + .5 * cas.x, y); vB = vec2((m - cadre.y) / cadre.z + .5 * cas.x, y); vM = vec2(m, bas); vV = vue; vC = vec4(reste.yzw, pied.w);
        vec4 v = viewMatrix * vec4(pied.xyz + vec3(-w.y * m, bas, w.x * m), 1.);
        float h = cameraPosition.y - pied.y;   // sous la ligne du pied, l'image se couche sur le sol, vers la caméra : il ne coupe pas les branches basses
        gl_Position = projectionMatrix * vec4(v.xyz * .995 * (h > 0. ? h / (h - min(bas, 0.)) : 1.), 1.);
      }`,
    fragmentShader: `uniform sampler2D atlas; uniform vec2 taille; uniform vec4 cas; uniform vec3 teinte; uniform float a0; varying vec2 vA, vB, vM; varying vec3 vV; varying vec4 vC;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float grain(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }
      vec4 lire(vec2 p, float i){ i = floor(i + .5); float r = floor((i + .5) / cas.w); p = clamp(p, vec2(cas.z), cas.xy - cas.z);   // jamais dans la case voisine
        vec4 t = texture2D(atlas, vec2((i - r * cas.w) * cas.x + p.x, taille.y - (r + 1.) * cas.y + p.y) / taille, -1.);   // un cran plus net : le feuillage garde le grain du rendu
        t.a = max(0., (t.a - a0) / (1. - a0)); return vec4(t.rgb * t.a, t.a); }
      void main(){
        float q = grain(vM / .45), g = clamp((vV.z * 1.25 - q) / .25, 0., 1.);   // d'un azimut au suivant, touffe par touffe : un fondu uniforme rendrait l'arbre flou à mi-chemin
        vec4 c = mix(lire(vA, vV.x), lire(vB, vV.y), g);
        if (vC.w > 0.) c *= smoothstep(.5, 1.3, vM.y / vC.w + .8 * (q - .5));   // pied caché par les haies et l'herbe peintes dans la bande
        if (c.a < .004) discard;
        gl_FragColor = vec4(c.rgb / c.a * vC.rgb * teinte, c.a);
        #include <colorspace_fragment>
      }` })
  const m = new THREE.Mesh(geo, mat); m.name = 'arbres'; m.renderOrder = -1; m.frustumCulled = false; m.visible = false; scene.add(m)

  const ordre = A.map((_, i) => i), dist = new Float32Array(n), vu = new THREE.Vector3(Infinity, 0, 0); let pose = false
  function tourner() {
    if (!pose) { if (S.relief && !(scene.getObjectByName('relief') && scene.getObjectByName('sol'))) return
      if (S.relief) poser(A, S, { THREE, scene }); pose = m.visible = true }
    const c = camera.position; if (vu.equals(c)) return; vu.copy(c)
    A.forEach((t, i) => { dist[i] = Math.hypot(t[0] - c.x, t[2] - c.z) }); ordre.sort((i, j) => dist[j] - dist[i])   // le plus loin d'abord
    ordre.forEach((i, k) => {
      const [x, y, z, p, h, l, R, V, B, cache] = A[i], P = J.protos[p], az = Math.atan2(z - c.z, x - c.x), u = (az / 2 / Math.PI * N + N) % N, a = Math.floor(u), b = (a + 1) % N
      pied.setXYZW(k, x, y, z, cache); vue.setXYZ(k, p * N + a, p * N + b, u - a)
      cadre.setXYZW(k, P.dec[a] * l, P.dec[b] * l, P.px * l, P.px * h / P.h / cosE); reste.setXYZW(k, -P.bas / P.px, R, V, B) })
    for (const q of [pied, vue, cadre, reste]) q.needsUpdate = true
  }
  const avant = scene.onBeforeRender; scene.onBeforeRender = function (...a) { avant.apply(this, a); tourner() }   // avant l'envoi des attributs de la même image
  marque(); return m
}

// Pieds posés sur la surface que le lecteur dessine (maillages « relief » et « sol »), plus grossière que le vrai terrain.
// Au loin, le pied glisse le long du rayon œil de la bande -> pied jusqu'à la maille : l'arbre reste au bout de son ombre, peinte depuis cet œil.
function poser(A, { relief: R, sol_mesh: s }, { THREE, scene }) {
  const lit = nom => { const g = scene.getObjectByName(nom).geometry.attributes.position; return k => new THREE.Vector3().fromBufferAttribute(g, k) }
  const V = lit('relief'), H = lit('sol'), ray = new THREE.Ray(new THREE.Vector3(...R.oeil)), E = ray.origin, d = ray.direction, q = new THREE.Vector3(), nc = R.nc
  for (const t of A) {
    if (Math.hypot(t[0] - s.centre[0], t[2] - s.centre[1]) < s.fondu[1]) {   // encore sur le sol proche
      const f = k => (t[k] - s.centre[k / 2]) / s.pas + (s.n - 1) / 2, i = Math.floor(f(0)), j = Math.floor(f(2)), u = f(0) - i, v = f(2) - j, h = (a, b) => H((j + b) * s.n + i + a).y
      t[1] = (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v; continue }
    d.set(t[0], t[1], t[2]).sub(E); const L = d.length(); d.divideScalar(L)
    const j = Math.round((Math.atan2(d.z, d.x) / 2 / Math.PI + .5) * nc); let r = 0, D = Infinity
    while (r < R.nr - 1 && V(r * nc + (j + nc) % nc).sub(E).normalize().y > d.y) r++   // lignes de haut en bas
    for (let a = Math.max(0, r - 2); a < Math.min(R.nr - 1, r + 2); a++) for (let b = j - 2; b < j + 2; b++) {
      const [e, f, g, h] = [a * nc + (b + nc) % nc, a * nc + (b + 1 + nc) % nc, (a + 1) * nc + (b + nc) % nc, (a + 1) * nc + (b + 1 + nc) % nc].map(V)
      for (const T of [[e, g, f], [f, g, h]]) if (ray.intersectTriangle(...T, false, q)) D = Math.min(D, q.distanceTo(E)) }
    if (Math.abs(D - L) < 30) [t[0], t[1], t[2]] = E.clone().addScaledVector(d, D).toArray()
  }
}
