// Choix d'un logement sur la vue 3D réaliste : étiquettes de prix plantées dans le bâti, tri par budget et par pièces, fiche avec plan, volume éclairé.
// Le lecteur (splat.js) appelle voler() avant chaque image et poser() après, comme pour demos/mas-provencal-visite.
// ?niveau=essentiel : la liste sans le tri, comme dans l'offre Essentiel.
import { LOTS } from './lots.js?v=ff19aae1'
import { cache } from '../mas-provencal-visite/visite.js?v=5b121e12'

const R = Math.PI / 180, borne = (x, a, b) => Math.min(b, Math.max(a, x)), doux = u => u < .5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2
const cree = (nom, classe, texte) => { const e = document.createElement(nom); if (classe) e.className = classe; if (texte != null) e.textContent = texte; return e }
const euros = p => p.toLocaleString('fr-FR').replace(/\s/g, '\u202f') + '\u00a0€', court = p => p / 1000 + '\u00a0k€'
// l'adresse de la page qui contient la démo compte aussi (/demo/mas-lots/?niveau=essentiel)
let page = ''; try { page = parent.location.search } catch { /* démo intégrée sur un autre site */ }
const libres = LOTS.filter(l => l.etat === 'Disponible'), essentiel = [location.search, page].some(q => new URLSearchParams(q).get('niveau') === 'essentiel')
const MAX = Math.max(...libres.map(l => l.prix)), MIN = Math.min(...libres.map(l => l.prix))

function dessin(plan) {
  const larg = plan.map(n => Math.max(...n.map(r => r[0] + r[2]))), haut = Math.max(...plan.flat().map(r => r[1] + r[3])), jeu = 1.4, W = larg.reduce((a, b) => a + b, 0) + jeu * (plan.length - 1)
  let x0 = 0, s = ''
  plan.forEach((n, k) => {
    for (const [x, y, w, h, nom] of n) {
      s += `<rect x="${x0 + x}" y="${y}" width="${w}" height="${h}"/>`
      if (!nom) continue
      const m = Math.round(w * h), cx = x0 + x + w / 2, cy = y + h / 2, t = Math.min(.8, w / (nom.length * .7))
      s += `<text x="${cx}" y="${cy - .1}" font-size="${t.toFixed(2)}">${nom}</text><text class="m" x="${cx}" y="${cy + .1 + t}" font-size="${(t * .88).toFixed(2)}">${m} m²</text>`
    }
    s += `<path d="M${x0} 0H${x0 + larg[k]}V${haut}H${x0}Z"/>`; x0 += larg[k] + jeu
  })
  return `<svg viewBox="-.3 -.3 ${W + .6} ${haut + .6}" role="img" aria-label="Plan du logement">${s}</svg>`
}

export function visite({ THREE, S, camera, ctl, cv, spark, debout, marque }) {
  const [zone, tete, liste, fiche] = ['points', 'tete', 'liste', 'fiche'].map(i => document.getElementById(i))
  const calme = matchMedia('(prefers-reduced-motion: reduce)'), V = a => new THREE.Vector3(...a), p = new THREE.Vector3()
  let lot = null, vol = null, budget = MAX, pieces = 0, ouverte = innerWidth > 760, dec = { x: 0, y: 0 }

  tete.querySelector('dl').innerHTML = `<div><dt>Disponibles</dt><dd>${libres.length} sur ${LOTS.length}</dd></div><div><dt>À partir de</dt><dd>${court(MIN)}</dd></div>`
  const garde = l => l.etat === 'Disponible' && l.prix <= budget && (!pieces || l.pieces === pieces)

  // ---- étiquettes
  const points = LOTS.map(l => {
    const b = cree('button', 'pt'), s = cree('span', '', `Lot ${l.n}`); s.append(cree('b', '', court(l.prix))); b.type = 'button'; b.append(s)
    b.setAttribute('aria-label', `Lot ${l.n}, ${l.lieu}, ${euros(l.prix)} : ouvrir la fiche`); b.addEventListener('click', () => aller(l)); zone.append(b)
    return { l, b, v: V(l.point), vu: null, leve: 0 }
  })

  // ---- liste et tri
  const barre = cree('button', 'ouvre'); barre.type = 'button'
  const corps = cree('div', 'corps'), tri = cree('div', 'tri'), rangs = cree('ul')
  if (!essentiel) {
    tri.innerHTML = `<label>Budget maximum <output></output><input type="range" min="${Math.floor(MIN / 1e4) * 1e4}" max="${MAX}" step="5000" value="${MAX}"></label><div class="pc" role="group" aria-label="Nombre de pièces"><span>Pièces</span></div>`
    tri.querySelector('input').addEventListener('input', e => { budget = +e.target.value; trier() })
    for (const n of [0, ...new Set(libres.map(l => l.pieces).sort())]) {
      const b = cree('button', '', n || 'Toutes'); b.type = 'button'; if (n) b.setAttribute('aria-label', n + ' pièces'); b.dataset.n = n; b.addEventListener('click', () => { pieces = n; trier() }); tri.querySelector('.pc').append(b)
    }
    corps.append(tri)
  }
  corps.append(rangs); liste.append(barre, corps); liste.hidden = false
  barre.addEventListener('click', () => { ouverte = !ouverte; trier(); decaler(); marque() })
  function trier() {
    const bons = LOTS.filter(garde), autres = budget === MAX && !pieces ? LOTS.filter(l => l.etat !== 'Disponible') : []
    barre.innerHTML = `<b>${essentiel ? 'Les logements' : 'Trouver son logement'}</b><small>${bons.length} disponible${bons.length > 1 ? 's' : ''}${bons.length === libres.length ? '' : ' avec vos critères'}</small><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 9l5-5 5 5"/></svg>`
    barre.setAttribute('aria-expanded', ouverte); corps.hidden = !ouverte
    if (!essentiel) {
      const i = tri.querySelector('input'); tri.querySelector('output').textContent = euros(budget); i.style.setProperty('--p', (budget - i.min) / (i.max - i.min) * 100 + '%')
      for (const b of tri.querySelectorAll('.pc button')) b.setAttribute('aria-pressed', +b.dataset.n === pieces)
    }
    rangs.replaceChildren(...[...bons, ...autres].map(l => {
      const li = cree('li'), b = cree('button'); b.type = 'button'
      b.innerHTML = `<i>${l.n}</i><span><b>${l.lieu}</b><small>${l.etage} · ${l.surface} m² · ${l.pieces} pièces</small></span><em>${l.etat === 'Disponible' ? euros(l.prix) : l.etat}</em>`
      if (l.etat !== 'Disponible') b.className = 'pris'; b.addEventListener('click', () => aller(l)); li.append(b); return li
    }))
    if (!bons.length) rangs.replaceChildren(cree('li', 'vide', 'Aucun logement avec ces critères'))
    marque()
  }

  // ---- fiche
  function ouvrirFiche(l) {
    const dispo = l.etat === 'Disponible'
    fiche.innerHTML = `<button type="button" class="ferme" aria-label="Fermer la fiche"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M1.5 1.5l11 11M12.5 1.5l-11 11"/></svg></button>
      <h2>Lot ${l.n} · ${l.lieu}</h2><p class="et ${dispo ? '' : 'pris'}">${l.etat}</p>
      <dl><div><dt>Prix</dt><dd>${euros(l.prix)}</dd></div><div><dt>Surface</dt><dd>${l.surface} m²</dd></div><div><dt>Pièces</dt><dd>${l.pieces}</dd></div><div><dt>Niveau</dt><dd>${l.etage}</dd></div><div><dt>Orientation</dt><dd>${l.cote}</dd></div><div><dt>Livraison</dt><dd>Printemps 2028</dd></div></dl>
      <div class="plan">${dessin(l.plan)}</div><div class="act"><button type="button" class="dem">${dispo ? 'Demander une visite' : 'Me prévenir'}</button><button type="button" class="ret">Autres lots</button></div><p class="ok" role="status"></p>`
    fiche.querySelector('.ferme').onclick = fiche.querySelector('.ret').onclick = () => aller(null)
    fiche.querySelector('.dem').onclick = () => { fiche.querySelector('.ok').textContent = 'Sur votre page, cette demande vous arrive directement par e-mail.' }
    fiche.hidden = false; fiche.scrollTop = 0; liste.hidden = true
  }
  addEventListener('keydown', e => { if (e.key === 'Escape' && lot) aller(null) })

  // ---- volume du logement ouvert
  const g = new THREE.BoxGeometry(1, 1, 1)
  const vol3 = new THREE.Group(), plein = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xcc3150, transparent: true, opacity: .3, depthFunc: THREE.AlwaysDepth, depthWrite: true, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }))
  const trait = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .95 }))
  plein.renderOrder = 20; trait.renderOrder = 21; vol3.add(plein, trait); vol3.visible = false; vol3.name = 'lot'
  function eclairer(l) {
    vol3.visible = !!l; if (!l) return
    const [x0, x1, y0, y1, z0, z1] = l.boite, e = .15; vol3.scale.set(x1 - x0 + 2 * e, y1 - y0, z1 - z0 + 2 * e); vol3.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
  }

  // ---- caméra : place = regard de la cible, distance, hauteur et azimut en radians. L'image glisse pour laisser le bien au centre de la partie libre de l'écran.
  const ensemble = () => { const C = debout.matches ? { ...S, ...S.portrait } : S; return { ...C, distance: [C.distance[0], debout.matches ? 60 : 67, C.distance[2]], hauteur_deg: [C.hauteur_deg[0], 18, C.hauteur_deg[2]] } }, reglages = l => l ? l.vue : ensemble()
  const place = () => { const d = camera.position.distanceTo(ctl.target); p.copy(camera.position).sub(ctl.target)
    return { cible: ctl.target.clone(), d, h: Math.asin(borne(p.y / d, -1, 1)), az: Math.atan2(p.x, p.z), dec: { ...dec } } }
  function libre() {
    const w = cv.clientWidth, h = cv.clientHeight, e = lot ? fiche : liste, r = e.getBoundingClientRect()
    if (!r.width) return { x: 0, y: 0 }
    if (r.width > w * .7) return { x: 0, y: ((h - r.top) - tete.getBoundingClientRect().bottom) / 2 }
    return { x: r.left < w / 2 ? -r.right / 2 : (w - r.left) / 2, y: 0 }
  }
  function decaler(d = libre()) { dec = d; const w = cv.clientWidth, h = cv.clientHeight; camera.setViewOffset(w, h, d.x, d.y, w, h) }
  function mettre(q) {
    ctl.target.copy(q.cible)
    camera.position.set(Math.cos(q.h) * Math.sin(q.az), Math.sin(q.h), Math.cos(q.h) * Math.cos(q.az)).multiplyScalar(q.d).add(q.cible)
    camera.lookAt(q.cible); decaler(q.dec)
  }
  function limites(C) {
    ctl.minDistance = C.distance[0]; ctl.maxDistance = C.distance[2]; ctl.minPolarAngle = (90 - C.hauteur_deg[2]) * R
    ctl.minAzimuthAngle = C.azimut_deg ? C.azimut_deg[0] * R : -Infinity; ctl.maxAzimuthAngle = C.azimut_deg ? C.azimut_deg[2] * R : Infinity
  }
  function partir() {
    const C = reglages(lot), de = place(), a = { cible: V(C.cible), d: C.distance[1] * (lot && debout.matches ? 1.12 : 1), h: C.hauteur_deg[1] * R, az: (C.azimut_deg ? C.azimut_deg[1] : C.azimut_depart_deg) * R, dec: libre() }
    let tour = (a.az - de.az) % (2 * Math.PI); if (tour > Math.PI) tour -= 2 * Math.PI; if (tour < -Math.PI) tour += 2 * Math.PI
    const loin = de.cible.distanceTo(a.cible) + Math.abs(a.d - de.d) * .5
    ctl.enabled = false; ctl._sphericalDelta.set(0, 0, 0); document.body.classList.add('vol')
    vol = { de, a, tour, part: Math.abs(tour) / Math.PI, duree: borne(1100 + Math.abs(tour) / R * 9 + loin * 14, 1200, 3200), t0: null }
    if (calme.matches) couper(); else marque()
  }
  function arriver() { mettre(vol.a); limites(reglages(lot)); vol = null; ctl.enabled = true; document.body.classList.remove('vol'); marque() }
  function couper() {
    cv.style.opacity = 0
    setTimeout(() => { if (vol) arriver(); const t0 = performance.now()
      const montrer = () => spark.sorting || performance.now() - t0 < 350 ? setTimeout(montrer, 60) : cv.style.opacity = ''; montrer() }, 200)
  }
  function aller(l) {
    if (l === lot && !vol) return
    document.getElementById('aide').classList.add('cache'); lot = l; eclairer(l)
    const dedans = fiche.contains(document.activeElement)
    if (l) ouvrirFiche(l); else { fiche.hidden = true; liste.hidden = false; if (dedans) barre.focus({ preventScroll: true }) }
    partir()
  }
  trier(); addEventListener('resize', () => { if (!vol) decaler() }); let pose = false, approche = false

  return {
    get lieu() { return lot }, get vole() { return !!vol }, points, objet: vol3, aller: n => aller(LOTS.find(l => l.n === n) ?? null),
    recadrer() { partir() },
    get bas() { return lot?.vue.hauteur_deg[0] },
    voler(t) {
      if (!pose) { pose = true; marque() }
      if (!approche && document.body.classList.contains('ouverte')) { approche = true; partir() }   // l'image d'ouverture est prise de loin : on s'approche une fois la vue prête
      if (!vol) return false
      if (calme.matches) return true
      vol.t0 ??= t
      const u = borne((t - vol.t0) / vol.duree, 0, 1); if (u >= 1) { arriver(); return true }
      const k = doux(u), { de, a, tour, part } = vol, arc = Math.sin(Math.PI * k) * part, m = (x, y) => x + (y - x) * k
      mettre({ cible: de.cible.clone().lerp(a.cible, k), d: m(de.d, a.d) * (1 + .5 * arc), h: m(de.h, a.h) + 12 * R * arc, az: de.az + tour * k, dec: { x: m(de.dec.x, a.dec.x), y: m(de.dec.y, a.dec.y) } })
      return true
    },
    // étiquettes à leur place : cachées derrière un mur, hors critères ou hors de l'écran ; deux étiquettes trop proches s'étagent
    poser() {
      const w = cv.clientWidth, h = cv.clientHeight, haut = tete.getBoundingClientRect().bottom, e = (lot ? fiche : liste).getBoundingClientRect(), mis = []
      const vus = points.map(q => {
        p.copy(q.v).project(camera); const x = (p.x + 1) / 2 * w, y = (1 - p.y) / 2 * h
        const sous = x > e.left - 40 && x < e.right + 40 && y > e.top - 4 && y < e.bottom
        return { q, x, y, d: camera.position.distanceTo(q.v), vu: !vol && !lot && garde(q.l) && p.z < 1 && x > 48 && x < w - 48 && y > haut + 66 && y < h - 20 && !sous && !cache(camera.position, q.v) }
      }).sort((a, b) => b.y - a.y)
      for (const { q, x, y, d, vu } of vus) {
        if (vu) {
          const L = (q.large ||= q.b.offsetWidth || 110) + 8, H = (q.haut ||= q.b.firstChild.offsetHeight || 34) + 6; let leve = 0
          while (leve < 200 && mis.some(m => Math.abs(m.x - x) < (m.L + L) / 2 && Math.abs(m.y - (y - leve)) < H)) leve += 8
          mis.push({ x, y: y - leve, L })
          q.b.style.setProperty('--tige', 22 + leve + 'px'); q.b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`; q.b.style.zIndex = 1000 - Math.round(d)
        }
        if (vu !== q.vu) { q.vu = vu; q.b.classList.toggle('vu', vu); q.b.tabIndex = vu ? 0 : -1; q.b.setAttribute('aria-hidden', !vu) }
      }
    },
  }
}
