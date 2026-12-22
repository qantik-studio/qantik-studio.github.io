/* Lecteur de visite Gravitik (Villa Céleste).
   Écrit pour Gravitik, sans reprise d'un gabarit tiers. Fonctionne servi en http(s) ou ouvert en local (file://) :
   aucune lecture de pixels, aucun fetch obligatoire. Les données viennent de donnees.js (window.VISITE). */
(() => {
'use strict'
const D = window.VISITE
const GRILLE_L = 1170, GRILLE_H = 1080, ASPECT = GRILLE_L / GRILLE_H
const $ = id => document.getElementById(id)
const cadre = $('cadre'), vue = $('vue'), fondu = $('vue-fondu'), passage = $('passage'), lumiere = $('lumiere')
const reperes = $('reperes'), voile = $('voile'), legende = $('legende'), aide = $('aide')
const jour = $('jour'), curseur = $('jour-curseur'), etapesNav = $('etapes'), cartes = $('cartes')
const piece = $('piece'), canvas = $('pano'), ctx = canvas.getContext('2d')
const enLigne = /^https?:$/.test(location.protocol)

let etape = 0, occupe = false, pieceOuverte = null

/* ---------- chargement ---------- */
const cache = new Map()
function image(src) {
  if (!cache.has(src)) cache.set(src, new Promise((ok, ko) => {
    const im = new Image()
    im.decoding = 'async'
    im.onload = () => ok(im)
    im.onerror = () => { cache.delete(src); ko(new Error('Image introuvable : ' + src)) }
    im.src = src
  }))
  return cache.get(src)
}
const economie = () => !!(navigator.connection && navigator.connection.saveData)
const attendre = ms => new Promise(r => setTimeout(r, ms))
const memoire = new Map()
function enMemoire(src) {                  // fichier entier en mémoire : ensuite, plus rien n'attend le réseau. À défaut, son adresse
  if (!enLigne) return Promise.resolve(src)
  if (!memoire.has(src)) memoire.set(src, fetch(src)
    .then(r => r.ok ? r.blob() : Promise.reject(new Error(r.status))).then(b => URL.createObjectURL(b))
    .catch(() => { memoire.delete(src); return src }))
  return memoire.get(src)
}
function voileVisible(oui) { voile.classList.toggle('parti', !oui) }

/* ---------- repères et étapes ---------- */
function boite() {                          // zone occupée par l'image dans le cadre (cover ou contain)
  const W = cadre.clientWidth, H = cadre.clientHeight
  const contenir = document.body.classList.contains('plein') || document.fullscreenElement === cadre
  let w = W, h = H
  if (contenir ? W / H > ASPECT : W / H < ASPECT) w = H * ASPECT; else h = W / ASPECT
  return { x: (W - w) / 2, y: (H - h) / 2, w, h }
}
function placerReperes() {
  const b = boite()
  Object.assign(reperes.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px', right: 'auto', bottom: 'auto' })
}
function dessinerReperes() {
  reperes.replaceChildren()
  const liste = D.reperes.filter(r => r.etape === etape)
    .concat(D.pieces.filter(p => p.etape === etape).map(p => ({ x: p.x, y: p.y, texte: p.numero, titre: p.nom, piece: p.id })))
  for (const r of liste) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = r.piece ? 'repere repere-piece' : 'repere repere-aller'
    b.textContent = r.texte
    b.title = r.titre
    b.setAttribute('aria-label', r.titre)
    b.style.left = (100 * r.x / GRILLE_L) + '%'
    b.style.top = (100 * r.y / GRILLE_H) + '%'
    b.onclick = () => r.piece ? ouvrirPiece(r.piece) : aller(r.vers)
    reperes.appendChild(b)
  }
  placerReperes()
}
function majInterface() {
  const e = D.etapes[etape]
  legende.textContent = e.legende
  aide.textContent = e.aide
  for (const [i, b] of [...etapesNav.children].entries()) {
    if (i === etape) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current')
    b.disabled = occupe
  }
  const avecLumiere = D.lumiere && D.lumiere.etape === etape && !occupe
  jour.hidden = !avecLumiere
  if (!avecLumiere) { curseur.value = 0; eteindreLumiere() }
  reperes.hidden = occupe
}
let attentePrechargement = 0
function precharger() {                    // la suite probable, une fois l'écran posé et au repos ; jamais pendant une pièce ou un passage
  clearTimeout(attentePrechargement)
  if (economie()) return                    // mode économie de données : rien d'avance
  const ici = etape, curseurVisible = D.lumiere && D.lumiere.etape === ici && !pieceOuverte
  const lumierePrete = curseurVisible && enMemoire(D.lumiere.video)   // le curseur est sous les yeux : sa vidéo passe avant le reste
  attentePrechargement = setTimeout(async () => {
    const suite = [[ici, ici + 1], [ici + 1, ici + 2], [ici, ici - 1]].filter(([a, b]) => D.passages[a + '-' + b])
    libererClips(suite.map(([a, b]) => D.passages[a + '-' + b]))
    await lumierePrete
    const libre = () => !pieceOuverte && !occupe && etape === ici
    for (const [a, b] of suite) {           // un à la fois, le plus probable d'abord
      if (!libre()) return
      image(D.etapes[b].image).catch(() => {})
      await enMemoire(D.passages[a + '-' + b])
      if (!libre()) return                  // rien ne s'ouvre pendant qu'un autre passage se joue
      await preparerClip(D.passages[a + '-' + b])
    }
    if (ici > 0) image(D.etapes[ici - 1].image).catch(() => {})
  }, 500)
}

/* ---------- passages d'une étape à l'autre ---------- */
async function poserImage(i) {
  const im = await image(D.etapes[i].image)
  if (vue.src !== im.src) { vue.src = im.src; try { await vue.decode() } catch (_) {} }
}
const clips = new Map()                     // un lecteur par passage, chargé et posé sous l'image fixe avant le clic
function preparerClip(src) {
  if (!clips.has(src)) {
    const v = passage.cloneNode()
    v.removeAttribute('id')
    v.muted = true
    v.hidden = false
    v.style.zIndex = -1
    passage.before(v)
    clips.set(src, { v, pret: enMemoire(src).then(adresse => new Promise(ok => {
      v.oncanplay = () => ok(v)
      v.onerror = () => { if (v.getAttribute('src') !== src) v.src = src; else ok(null) }   // copie en mémoire refusée : adresse du fichier
      v.src = adresse
    })) })
  }
  return clips.get(src).pret
}
function libererClips(utiles) {
  for (const [src, { v }] of clips) if (!utiles.includes(src)) {
    clips.delete(src)
    v.oncanplay = v.onerror = null
    v.removeAttribute('src')
    v.load()
    v.remove()
  }
}
async function jouer(src, suivante) {       // faux si le passage n'est pas prêt à temps : un fondu vaut mieux qu'une vidéo qui s'arrête en route
  const v = await Promise.race([preparerClip(src), attendre(2500)])
  if (!v) return false
  try {
    await Promise.race([v.play(), attendre(1500).then(() => Promise.reject(new Error('Lecture refusée')))])
  } catch (_) { v.pause(); return false }
  v.style.zIndex = 1
  await new Promise(ok => {
    v.onended = ok
    setTimeout(ok, ((v.duration || 4) + 2) * 1000)
  })
  await poserImage(suivante)
  await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)))   // l'image fixe est peinte avant de retirer la vidéo
  v.style.zIndex = -1
  setTimeout(() => { v.currentTime = 0 }, 300)   // prête à resservir ; pas tout de suite, sinon sa première image passe à l'écran
  return true
}
async function fondre(suivante) {
  const im = await image(D.etapes[suivante].image)
  fondu.src = im.src
  fondu.style.opacity = 0
  fondu.hidden = false
  await new Promise(requestAnimationFrame)
  fondu.style.opacity = 1
  await attendre(620)
  await poserImage(suivante)
  fondu.hidden = true
}
async function aller(cible, direct = false) {
  if (occupe || cible < 0 || cible >= D.etapes.length) return
  fermerPiece()
  if (cible === etape) return
  occupe = true
  majInterface()
  try {
    if (direct) { await fondre(cible); etape = cible }
    while (etape !== cible) {
      const suivante = etape + (cible > etape ? 1 : -1)
      const clip = D.passages[etape + '-' + suivante]
      if (clip) preparerClip(clip)          // en même temps que l'image d'arrivée
      await image(D.etapes[suivante].image)
      if (!clip || !await jouer(clip, suivante)) await fondre(suivante)
      etape = suivante
    }
  } catch (err) {
    legende.textContent = err.message
  } finally {
    occupe = false
    dessinerReperes()
    majInterface()
    precharger()
  }
}

/* ---------- lumière du soir au midi ---------- */
let lumiereAmorcee = false, lumiereSuit = false
function eteindreLumiere() {                // le midi s'efface par-dessus le passage, sans retour brusque au soir
  if (lumiere.hidden) return
  const fin = () => { if (!+curseur.value) lumiere.hidden = true }
  if (lumiere.animate) lumiere.animate([{ opacity: 1 }, { opacity: 0 }], 350).onfinish = fin; else fin()
}
function ouvrirLumiere(src) {               // vrai si le navigateur accepte cette source
  return new Promise(ok => {
    const fin = oui => { clearTimeout(garde); lumiere.onloadedmetadata = lumiere.onerror = null; ok(oui) }
    const garde = setTimeout(fin, 6000, false)
    lumiere.onloadedmetadata = () => fin(true)
    lumiere.onerror = () => fin(false)
    lumiere.src = src
  })
}
function instantLumiere(v) {                // milieu de l'image visée ; à défaut du nombre d'images, simple proportion
  const d = lumiere.duration || 3, n = D.lumiere.images
  return n ? (Math.round(v / 100 * (n - 1)) + 0.5) * d / n : Math.min(d - 0.04, v / 100 * d)
}
function lumierePosee() {                   // la position demandée est à l'écran ; une seconde au plus, pour ne jamais bloquer le curseur
  return new Promise(ok => {
    const fin = () => { clearTimeout(garde); lumiere.removeEventListener('seeked', fin); requestAnimationFrame(ok) }
    const garde = setTimeout(fin, 1000)
    lumiere.addEventListener('seeked', fin)
  })
}
async function suivreLumiere() {            // une demande à la fois : la dernière position voulue part quand la précédente est affichée
  if (lumiereSuit) return
  lumiereSuit = true
  if (!lumiere.src) {
    lumiere.preload = 'auto'
    if (!await ouvrirLumiere(await enMemoire(D.lumiere.video))) await ouvrirLumiere(D.lumiere.video)   // copie en mémoire refusée : adresse du fichier
  }
  if (!lumiereAmorcee) {                    // iPhone : une lecture courte autorise ensuite le positionnement
    try { await Promise.race([lumiere.play(), attendre(1500)]); lumiereAmorcee = true } catch (_) {}
    lumiere.pause()
  }
  let demandee = -1, posee = -1, essais = 0
  while (+curseur.value) {
    const t = instantLumiere(+curseur.value)
    if (t === posee) break
    if (t !== demandee) lumiere.currentTime = demandee = t
    await lumierePosee()
    if (lumiere.seeking) continue           // réseau lent : viser la position du moment
    if (Math.abs(lumiere.currentTime - demandee) > 0.05 && ++essais <= 3) { demandee = -1; continue }   // WebKit répond parfois à côté juste après l'amorce
    posee = demandee
    essais = 0
    if (+curseur.value) lumiere.hidden = false
  }
  lumiereSuit = false
}
curseur.addEventListener('input', () => { if (+curseur.value) suivreLumiere(); else lumiere.hidden = true })

/* ---------- panorama 360° x 64° (bande équirectangulaire) ---------- */
const DEMI_HAUTEUR = 32 * Math.PI / 180, T = Math.tan(DEMI_HAUTEUR)
const P = { cylindre: null, L: 0, H: 0, cap: 0, zoom: 1, dpr: 1, vitesse: 0, image: null }

function cylindre(im) {                     // passe la bande en projection cylindrique (lignes en tan(latitude))
  const L = im.naturalWidth, H = im.naturalHeight
  const c = document.createElement('canvas')
  c.width = L; c.height = H
  const g = c.getContext('2d')
  for (let r = 0; r < H; r++) {
    const t = T - (r + 0.5) / H * 2 * T
    const lat = Math.atan(t)
    const source = Math.min(H - 1, Math.max(0, Math.floor((DEMI_HAUTEUR - lat) / (2 * DEMI_HAUTEUR) * H)))
    g.drawImage(im, 0, source, L, 1, 0, r, L, 1)
  }
  return c
}
function tailleCanvas() {
  P.dpr = Math.min(2, window.devicePixelRatio || 1)
  const w = Math.round(canvas.clientWidth * P.dpr), h = Math.round(canvas.clientHeight * P.dpr)
  if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h }
}
function focale() { return canvas.height / (2 * T) * P.zoom }
let demandeDessin = 0
function redessiner() { if (!demandeDessin) demandeDessin = requestAnimationFrame(dessinerPano) }
function dessinerPano() {
  demandeDessin = 0
  if (!P.cylindre || piece.hidden) return
  tailleCanvas()
  const w = canvas.width, h = canvas.height, f = focale(), L = P.L, H = P.H
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, w, h)
  ctx.imageSmoothingEnabled = true
  const pas = Math.max(1, Math.round(1.5 * P.dpr))
  for (let x = 0; x < w; x += pas) {
    const xm = x + pas / 2 - w / 2
    const angle = Math.atan(xm / f)
    const lon = P.cap + angle
    const largeur = pas * f / (f * f + xm * xm) * L / (2 * Math.PI) + 0.6
    let u = (((lon / (2 * Math.PI)) + 0.5) % 1 + 1) % 1 * L - largeur / 2
    if (u < 0) u += L
    const hauteur = 2 * f * T / Math.cos(angle), y = h / 2 - hauteur / 2
    if (u + largeur <= L) ctx.drawImage(P.cylindre, u, 0, largeur, H, x, y, pas, hauteur)
    else {
      const a = L - u, part = Math.round(pas * a / largeur) // pixels entiers : sinon une ligne sombre au raccord
      ctx.drawImage(P.cylindre, u, 0, a, H, x, y, part, hauteur)
      ctx.drawImage(P.cylindre, 0, 0, largeur - a, H, x + part, y, pas - part, hauteur)
    }
  }
  $('boussole').firstElementChild.style.rotate = (P.cap * 180 / Math.PI) + 'deg'
}
function tourner(radians) { P.cap = (P.cap + radians) % (2 * Math.PI); redessiner() }
function zoomer(facteur) { P.zoom = Math.min(2.4, Math.max(1, P.zoom * facteur)); redessiner() }

async function ouvrirPiece(id) {
  const p = D.pieces.find(q => q.id === id)
  if (!p || occupe) return
  pieceOuverte = p
  voileVisible(true)
  try {
    const im = await image(p.image)
    if (P.image !== im) { P.cylindre = cylindre(im); P.L = im.naturalWidth; P.H = im.naturalHeight; P.image = im }
  } catch (err) { voileVisible(false); legende.textContent = err.message; return }
  if (etape !== p.etape) { etape = p.etape; await poserImage(etape); dessinerReperes(); majInterface() }
  P.cap = (p.cap || 0) * Math.PI / 180
  P.zoom = 1
  $('piece-nom').textContent = p.nom
  $('piece-detail').textContent = p.detail
  $('piece-aide').style.opacity = 1
  piece.hidden = false
  jour.hidden = true
  legende.textContent = p.nom + ' · glissez pour tourner'
  history.replaceState(null, '', '#' + p.id)
  dessinerPano()
  voileVisible(false)
  $('fermer').focus({ preventScroll: true })
}
function fermerPiece() {
  if (piece.hidden) return
  piece.hidden = true
  pieceOuverte = null
  history.replaceState(null, '', location.pathname + location.search)
  majInterface()
  precharger()
}

/* gestes : glisser, inertie, pincer, molette, clavier */
const pointeurs = new Map()
let ecartPincement = 0, dernierX = 0, dernierT = 0
canvas.addEventListener('pointerdown', e => {
  try { canvas.setPointerCapture(e.pointerId) } catch (_) {}
  pointeurs.set(e.pointerId, e)
  canvas.classList.add('tire')
  P.vitesse = 0
  dernierX = e.clientX; dernierT = performance.now()
  $('piece-aide').style.opacity = 0
  if (pointeurs.size === 2) { const [a, b] = [...pointeurs.values()]; ecartPincement = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) }
})
canvas.addEventListener('pointermove', e => {
  if (!pointeurs.has(e.pointerId)) return
  pointeurs.set(e.pointerId, e)
  if (pointeurs.size === 2) {
    const [a, b] = [...pointeurs.values()], ecart = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
    if (ecartPincement) zoomer(ecart / ecartPincement)
    ecartPincement = ecart
    return
  }
  const dx = e.clientX - dernierX, t = performance.now()
  const radians = -dx * P.dpr / focale()
  tourner(radians)
  P.vitesse = radians / Math.max(8, t - dernierT)
  dernierX = e.clientX; dernierT = t
})
function lacher(e) {
  pointeurs.delete(e.pointerId)
  if (pointeurs.size < 2) ecartPincement = 0
  if (pointeurs.size) return
  canvas.classList.remove('tire')
  let v = P.vitesse, avant = performance.now()
  const glisse = maintenant => {
    const dt = maintenant - avant; avant = maintenant
    v *= Math.pow(0.992, dt)
    if (Math.abs(v) < 0.00002 || piece.hidden || pointeurs.size) return
    tourner(v * dt)
    requestAnimationFrame(glisse)
  }
  if (Math.abs(v) > 0.0001) requestAnimationFrame(glisse)
}
canvas.addEventListener('pointerup', lacher)
canvas.addEventListener('pointercancel', lacher)
canvas.addEventListener('wheel', e => { e.preventDefault(); zoomer(Math.exp(-e.deltaY * 0.0015)) }, { passive: false })
window.addEventListener('keydown', e => {
  const cible = e.target instanceof Element ? e.target : document.body
  if (cible.matches('input')) return
  if (!piece.hidden) {
    if (e.key === 'Escape') fermerPiece()
    else if (e.key === 'ArrowLeft') tourner(-0.08)
    else if (e.key === 'ArrowRight') tourner(0.08)
    else if (e.key === '+' || e.key === '=') zoomer(1.1)
    else if (e.key === '-') zoomer(1 / 1.1)
    else return
    e.preventDefault()
  } else if (e.key === 'ArrowUp' && !cible.matches('button')) { e.preventDefault(); aller(etape + 1) }
  else if (e.key === 'ArrowDown' && !cible.matches('button')) { e.preventDefault(); aller(etape - 1) }
})
$('fermer').onclick = fermerPiece

/* ---------- plein écran ---------- */
$('plein').onclick = async () => {
  if (document.fullscreenElement) return document.exitFullscreen()
  if (document.body.classList.contains('plein')) { document.body.classList.remove('plein'); return apresTaille() }
  if (cadre.requestFullscreen) { try { await cadre.requestFullscreen(); return } catch (_) {} }
  document.body.classList.add('plein')      // repli (iPhone)
  apresTaille()
}
function apresTaille() { placerReperes(); redessiner(); $('plein').textContent = (document.fullscreenElement || document.body.classList.contains('plein')) ? 'Quitter le plein écran' : 'Plein écran' }
document.addEventListener('fullscreenchange', apresTaille)
new ResizeObserver(apresTaille).observe(cadre)

/* ---------- démarrage ---------- */
for (const [i, e] of D.etapes.entries()) {
  const b = document.createElement('button')
  b.type = 'button'; b.textContent = e.nom
  b.onclick = () => aller(i, Math.abs(i - etape) > 1 && !D.enchainer)
  etapesNav.appendChild(b)
}
for (const p of D.pieces) {
  const li = document.createElement('li'), b = document.createElement('button'), im = document.createElement('img'), s = document.createElement('span')
  b.type = 'button'; im.src = p.vignette; im.alt = ''; im.loading = 'lazy'; s.textContent = p.nom
  b.append(im, s); b.onclick = () => { cadre.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); ouvrirPiece(p.id) }
  li.appendChild(b); cartes.appendChild(li)
}
function suivreAdresse() {                  // #salon, #suite… ouvre une pièce ; #rez, #etage… mène à une étape
  const id = location.hash.slice(1)
  if (D.pieces.some(p => p.id === id)) return ouvrirPiece(id)
  const i = D.etapes.findIndex(e => e.id === id)
  if (i >= 0) return aller(i, Math.abs(i - etape) > 1)
}
window.addEventListener('hashchange', suivreAdresse)

poserImage(0).then(async () => {
  dessinerReperes(); majInterface(); voileVisible(false)
  await suivreAdresse()                     // l'adresse directe d'abord, le préchargement ensuite
  precharger()
}).catch(err => { legende.textContent = err.message; voileVisible(false) })
})()
