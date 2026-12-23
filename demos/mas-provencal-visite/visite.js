// Visite guidée posée sur le lecteur : étiquettes cliquables plantées dans la scène, barre de lieux, fiche, et vol de la caméra d'un lieu à l'autre.
// Le lecteur (splat.js) appelle voler() avant chaque image et poser() après. Rien n'est calculé quand rien ne bouge.
import { LIEUX, BATI } from './lieux.js?v=3906342e'

const R = Math.PI / 180, borne = (x, a, b) => Math.min(b, Math.max(a, x)), doux = u => u < .5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2
const cree = (nom, classe, texte) => { const e = document.createElement(nom); if (classe) e.className = classe; if (texte) e.textContent = texte; return e }

// Un point de l'air est-il dans un bâtiment, toit compris ? (toit à deux pentes, ou en pyramide pour la tour)
function dedans(x, y, z) {
  for (const b of BATI) {
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1 || y < b.sol) continue
    const px = 1 - Math.abs(2 * (x - b.x0) / (b.x1 - b.x0) - 1), pz = 1 - Math.abs(2 * (z - b.z0) / (b.z1 - b.z0) - 1)
    if (y < b.sol + b.egout + (b.faite - b.egout) * (b.axe === 'x' ? pz : b.axe === 'y' ? px : Math.min(px, pz))) return true
  }
  return false
}
// Un mur entre l'œil et le point ? On avance de 40 cm en 40 cm, et on s'arrête un peu avant le point.
export function cache(o, p) {
  const dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z, d = Math.hypot(dx, dy, dz), n = Math.floor((d - .8) / .4)
  for (let i = 1; i <= n; i++) { const k = i * .4 / d; if (dedans(o.x + dx * k, o.y + dy * k, o.z + dz * k)) return true }
  return false
}

export function visite({ THREE, S, camera, ctl, cv, spark, debout, marque }) {
  const zone = document.getElementById('points'), barre = document.getElementById('lieux'), fiche = document.getElementById('fiche')
  const calme = matchMedia('(prefers-reduced-motion: reduce)'), V = a => new THREE.Vector3(...a), p = new THREE.Vector3()
  let lieu = null, vol = null

  const ensemble = () => debout.matches ? { ...S, ...S.portrait } : S
  const reglages = l => l ? debout.matches ? { ...l, ...l.portrait } : l : ensemble()

  // ---- étiquettes et barre
  const points = LIEUX.map(l => {
    const b = cree('button', 'pt'); b.type = 'button'; b.append(cree('span', '', l.nom)); b.setAttribute('aria-label', `${l.nom} : s’approcher`)
    b.addEventListener('click', () => aller(l)); zone.append(b); return { l, b, v: V(l.point), vu: null }
  })
  const boutons = [{ id: '', nom: 'Ensemble' }, ...LIEUX].map(l => {
    const b = cree('button', '', l.nom); b.type = 'button'; b.addEventListener('click', () => aller(l.id ? l : null)); barre.append(b); return { id: l.id, b }
  })
  const marquer = () => { for (const { id, b } of boutons) b.setAttribute('aria-pressed', id === (lieu?.id ?? '')) }
  marquer()

  // ---- fiche
  const titre = fiche.querySelector('h2'), texte = fiche.querySelector('p'), faits = fiche.querySelector('dl')
  function ouvrirFiche(l) {
    titre.textContent = l.nom; texte.textContent = l.texte
    faits.replaceChildren(...l.faits.map(([a, b]) => { const d = cree('div'); d.append(cree('dt', '', a), cree('dd', '', b)); return d }))
    fiche.hidden = false
  }
  fiche.querySelector('button').addEventListener('click', () => { fiche.hidden = true; boutons.find(x => x.id === lieu?.id)?.b.focus({ preventScroll: true }) })
  addEventListener('keydown', e => { if (e.key !== 'Escape' || !document.body.classList.contains('ouverte')) return; if (!fiche.hidden) fiche.hidden = true; else if (lieu) aller(null) })

  // ---- caméra : place = regard de la cible, distance, hauteur et azimut en radians
  const place = () => { const d = camera.position.distanceTo(ctl.target); p.copy(camera.position).sub(ctl.target)
    return { cible: ctl.target.clone(), d, h: Math.asin(borne(p.y / d, -1, 1)), az: Math.atan2(p.x, p.z) } }
  function mettre(q) {
    ctl.target.copy(q.cible)
    camera.position.set(Math.cos(q.h) * Math.sin(q.az), Math.sin(q.h), Math.cos(q.h) * Math.cos(q.az)).multiplyScalar(q.d).add(q.cible)
    camera.lookAt(q.cible)
  }
  function limites(C) {
    ctl.minDistance = C.distance[0]; ctl.maxDistance = C.distance[2]; ctl.minPolarAngle = (90 - C.hauteur_deg[2]) * R
    ctl.minAzimuthAngle = C.azimut_deg ? C.azimut_deg[0] * R : -Infinity; ctl.maxAzimuthAngle = C.azimut_deg ? C.azimut_deg[2] * R : Infinity
  }
  // Pendant un vol, les gestes attendent ; un autre bouton, lui, repart aussitôt de là où est la caméra.
  function partir() {
    const C = reglages(lieu), de = place(), a = { cible: V(C.cible), d: C.distance[1], h: C.hauteur_deg[1] * R, az: C.azimut_deg ? C.azimut_deg[1] * R : de.az }
    let tour = (a.az - de.az) % (2 * Math.PI); if (tour > Math.PI) tour -= 2 * Math.PI; if (tour < -Math.PI) tour += 2 * Math.PI
    const loin = de.cible.distanceTo(a.cible) + Math.abs(a.d - de.d) * .5
    ctl.enabled = false; ctl._sphericalDelta.set(0, 0, 0); document.body.classList.add('vol')
    vol = { de, a, tour, part: Math.abs(tour) / Math.PI, duree: borne(1100 + Math.abs(tour) / R * 9 + loin * 14, 1200, 3200), t0: null }
    if (calme.matches) couper(); else marque()
  }
  function arriver() {
    mettre(vol.a); limites(reglages(lieu)); vol = null; ctl.enabled = true; document.body.classList.remove('vol'); marque()
  }
  // Animations réduites : pas de vol. L'image s'efface le temps que les points soient triés pour la nouvelle vue.
  function couper() {
    cv.style.opacity = 0
    setTimeout(() => { if (vol) arriver(); const t0 = performance.now()
      const montrer = () => spark.sorting || performance.now() - t0 < 350 ? setTimeout(montrer, 60) : cv.style.opacity = ''; montrer() }, 200)
  }
  function aller(l) {
    if (l === lieu && !vol) { if (l) ouvrirFiche(l); if (l) return }
    document.getElementById('aide').classList.add('cache')   // compris : l'aide ne doit pas couvrir la fiche
    lieu = l; marquer(); if (l) ouvrirFiche(l); else fiche.hidden = true
    partir()
  }

  return {
    get lieu() { return lieu }, get vole() { return !!vol }, aller: id => aller(LIEUX.find(l => l.id === id) ?? null), points,
    recadrer() { partir() },
    // hauteur la plus basse permise dans le lieu, en degrés ; vide pour la vue d'ensemble, que le lecteur règle lui-même
    get bas() { return lieu?.hauteur_deg[0] },
    // avance le vol d'une image ; vrai tant que la caméra est menée par lui
    voler(t) {
      if (!vol) return false
      if (calme.matches) return true
      vol.t0 ??= t
      const u = borne((t - vol.t0) / vol.duree, 0, 1); if (u >= 1) { arriver(); return true }
      const k = doux(u), { de, a, tour, part } = vol, arc = Math.sin(Math.PI * k) * part   // plus le tour est grand, plus on prend du recul et de la hauteur
      mettre({ cible: de.cible.clone().lerp(a.cible, k), d: (de.d + (a.d - de.d) * k) * (1 + .5 * arc), h: de.h + (a.h - de.h) * k + 12 * R * arc, az: de.az + tour * k })
      return true
    },
    // après chaque image : étiquettes à leur place, cachées derrière un mur, hors de l'écran, ou si l'on y est déjà
    poser() {
      const w = cv.clientWidth, h = cv.clientHeight
      for (const q of points) {
        p.copy(q.v).project(camera)
        const x = (p.x + 1) / 2 * w, y = (1 - p.y) / 2 * h, vu = !vol && q.l !== lieu && p.z < 1 && x > 44 && x < w - 44 && y > 70 && y < h - 90 && !cache(camera.position, q.v)
        if (vu) { q.b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`; q.b.style.zIndex = 1000 - Math.round(camera.position.distanceTo(q.v)) }
        if (vu !== q.vu) { q.vu = vu; q.b.classList.toggle('vu', vu); q.b.tabIndex = vu ? 0 : -1; q.b.setAttribute('aria-hidden', !vu) }
      }
    },
  }
}
