// Barre des heures du Mas (maquette). Même geste que la barre approuvée de la tour d'Arenc : on glisse la poignée
// (l'heure suit le doigt, en continu) ou on touche un moment (fondu d'une à deux secondes) ; flèches au clavier.
// Ce qui change vraiment : le ciel et tout le lointain (bande en relief), rendus dans Blender pour chaque moment.
// Ce qui est seulement étalonné : le splat, le sol et les brins (un splat ne se réeclaire pas, ses ombres restent
// celles du jour).
export function heures(HE, { THREE, scene, splat, uB, uT, marque }) {
  const M = HE.moments, n = M.length - 1, tl = new THREE.TextureLoader()
  const charge = (u, eq) => { const t = tl.load(u, marque); t.colorSpace = THREE.SRGBColorSpace
    if (!eq) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping }
    return t }
  const bandes = M.map((m, i) => i === 0 ? null : charge(m.atlas)), ciels = M.map(m => charge(m.ciel, true))
  // ciel : dôme qui suit la caméra, deux panoramas fondus
  const uC = { tA: { value: ciels[0] }, tB: { value: ciels[0] }, f: { value: 0 } }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({ uniforms: uC, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }`,
    fragmentShader: `uniform sampler2D tA, tB; uniform float f; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); vec2 t = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1., 1.)) * 0.31830989 + 0.5);
        gl_FragColor = vec4(mix(texture2D(tA, t).rgb, texture2D(tB, t).rgb, f), 1.);
        #include <colorspace_fragment>
      }` }))
  dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome); scene.background = null

  const bandeDe = i => i === 0 ? uB.tB0 : bandes[i]
  uB.tB0 = uB.tB.value
  const doux = t => t * t * (3 - 2 * t)
  let h = 0
  function appliquer(x) {
    h = THREE.MathUtils.clamp(x, 0, n)
    const i = Math.min(n - 1, Math.floor(h)), f = doux(h - i), A = M[i], B = M[i + 1]
    uB.tB0 = uB.tB0 ?? uB.tB.value
    uB.tB.value = bandeDe(i) ?? uB.tB.value; uB.tB2.value = bandeDe(i + 1); uB.uMix.value = f
    uC.tA.value = ciels[i]; uC.tB.value = ciels[i + 1]; uC.f.value = f
    const t = A.teinte.map((a, k) => a + (B.teinte[k] - a) * f)
    uT.value.set(...t); splat.recolor.setRGB(...t)
    majCurseur(); marque()
  }

  // interface
  const st = document.createElement('style'); st.textContent = `
  #heures { box-sizing: border-box; position: fixed; top: max(18px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); z-index: 8; width: min(420px, calc(100% - 32px));
    padding: 13px 34px 9px; border-radius: 22px; outline: none; -webkit-user-select: none; user-select: none;
    background: rgba(14, 16, 20, .38); border: 1px solid rgba(246, 241, 232, .16); box-shadow: 0 24px 60px rgba(0, 0, 0, .28);
    backdrop-filter: blur(22px) saturate(1.2); -webkit-backdrop-filter: blur(22px) saturate(1.2); font: 500 11px/1.2 system-ui, -apple-system, "Segoe UI", sans-serif; color: #f6f1e8 }
  #heures .piste { position: relative; height: 22px; cursor: pointer; touch-action: none }
  #heures .fond { position: absolute; left: 0; right: 0; top: 10px; height: 2px; border-radius: 2px; opacity: .55; pointer-events: none;
    background: linear-gradient(90deg, #bfd8ea 0%, #f0a25a 33%, #4a6aa8 66%, #1d2748 100%) }
  #heures .poignee { position: absolute; top: 11px; left: 0; width: 18px; height: 18px; margin: -9px 0 0 -9px; border-radius: 50%; pointer-events: none;
    background: radial-gradient(circle at 40% 35%, #fff6e6, #e7c28d 70%); box-shadow: 0 2px 10px rgba(0,0,0,.35), 0 0 0 4px rgba(227,192,143,.16); transition: transform .15s }
  #heures.nuit .poignee { background: radial-gradient(circle at 40% 35%, #fff, #b9c8e6 70%); box-shadow: 0 2px 10px rgba(0,0,0,.35), 0 0 0 4px rgba(170,190,235,.18) }
  #heures.actif .poignee { transform: scale(1.18) }
  #heures ol { position: relative; list-style: none; margin: 2px 0 0; padding: 0; height: 16px }
  #heures li { position: absolute; top: 0; transform: translateX(-50%); cursor: pointer; white-space: nowrap; color: rgba(246,241,232,.42); padding: 2px 4px; transition: color .3s }
  #heures li.actif { color: #f6f1e8 }
  #heures li:first-child { transform: none; left: -8px !important } #heures li:last-child { transform: translateX(-100%); left: calc(100% + 8px) !important }`
  document.head.append(st)
  const el = document.createElement('div'); el.id = 'heures'; el.tabIndex = 0; el.setAttribute('role', 'slider'); el.setAttribute('aria-label', 'Heure du jour')
  el.innerHTML = `<div class="piste"><span class="fond"></span><span class="poignee"></span></div><ol>${M.map((m, i) => `<li data-h="${i}" style="left:${100 * i / n}%">${m.nom}</li>`).join('')}</ol>`
  document.body.append(el)
  const piste = el.querySelector('.piste'), poignee = el.querySelector('.poignee'), lis = [...el.querySelectorAll('li')]
  function majCurseur() {
    poignee.style.left = `${(100 * h / n).toFixed(2)}%`; const k = Math.round(h)
    lis.forEach((li, i) => li.classList.toggle('actif', i === k)); el.classList.toggle('nuit', k >= n - 1)
    el.setAttribute('aria-valuenow', h.toFixed(2)); el.setAttribute('aria-valuetext', M[k].nom)
  }
  const depuisX = x => { const r = piste.getBoundingClientRect(); return THREE.MathUtils.clamp((x - r.left) / r.width, 0, 1) * n }
  const aimanter = x => { const k = Math.round(x); return Math.abs(x - k) < 0.07 ? k : x }
  let anim = null, glisse = null
  piste.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); piste.setPointerCapture(e.pointerId); glisse = e.pointerId; anim = null; el.classList.add('actif'); appliquer(aimanter(depuisX(e.clientX))) })
  piste.addEventListener('pointermove', e => { if (glisse === e.pointerId) appliquer(aimanter(depuisX(e.clientX))) })
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) piste.addEventListener(ev, () => { glisse = null; el.classList.remove('actif') })
  const aller = v => { const d = Math.abs(v - h); if (d < 1e-3) return; anim = { de: h, vers: v, t0: performance.now(), duree: 900 + 600 * Math.min(d, 2) }; requestAnimationFrame(pas) }
  function pas(now) { if (!anim) return; const t = Math.min(1, (now - anim.t0) / anim.duree); appliquer(anim.de + (anim.vers - anim.de) * doux(t)); if (t < 1) requestAnimationFrame(pas); else anim = null }
  el.querySelector('ol').addEventListener('click', e => { const li = e.target.closest('li'); if (li) aller(+li.dataset.h) })
  el.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); aller(THREE.MathUtils.clamp(Math.round(h) + d, 0, n)) })
  window.__heure = appliquer
  const attendre = () => uB.tB.value ? appliquer(0) : setTimeout(attendre, 100); attendre()
}
