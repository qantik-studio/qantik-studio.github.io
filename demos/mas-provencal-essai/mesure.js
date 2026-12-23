// Mesure de fluidité de la page d'essai : images par seconde pendant les gestes, puis comparaison des deux versions sur le même parcours.
// Rien n'est envoyé : les chiffres restent à l'écran.
const $ = i => document.getElementById(i), attendre = ms => new Promise(r => setTimeout(r, ms))
while (!window.__vue?.pret) await attendre(200)
const V = window.__vue; $('panneau').hidden = false

// En direct, pendant les gestes seulement : à l'arrêt, rien n'est dessiné
let n = 0, duree = 0
const direct = (dt, bouge) => { if (!bouge || dt > 500) return; n++; duree += dt; if (duree > 500) { $('ips').textContent = Math.round(1000 * n / duree); n = duree = 0 } }
V.mesurer(direct)

// Rythme propre de l'écran, rien n'étant dessiné : 16,7 ms à 60 images par seconde, 33 ms en économie d'énergie
const rythme = () => new Promise(ok => { const T = []; let a = 0; const f = t => { if (a) T.push(t - a); a = t; T.length < 45 ? requestAnimationFrame(f) : ok(T.sort((x, y) => x - y)[22]) }; requestAnimationFrame(f) })

// Un parcours : quatre gestes de 1,3 s avec élan et arrêt, séparés d'une pause où l'image s'affine, comme un visiteur
const GESTES = [[60, 0, 0], [-40, 6, -30], [70, -4, 10], [-90, -2, 20]], GESTE = 1300, PAUSE = 550
function parcours(depart) {
  return new Promise((ok, non) => {
    const T = [], { camera, ctl } = V, [az0, el0, d0] = depart; let i = 0, debut = 0, az = az0, el = el0, d = d0
    V.mesurer((dt, bouge) => { if (bouge) T.push(dt) })
    const conduire = t => {
      if (document.hidden) { V.conduire(null); return non(Error('page masquée')) }
      debut ||= t; const g = GESTES[i], u = (t - debut) / GESTE, e = 1 - (1 - Math.min(u, 1)) ** 3
      conduire.bouge = u < 1
      if (u <= 1.05) camera.position.setFromSphericalCoords(d + g[2] * e, (90 - el - g[1] * e) * Math.PI / 180, (az + g[0] * e) * Math.PI / 180).add(ctl.target)
      if (t - debut > GESTE + PAUSE) { az += g[0]; el += g[1]; d += g[2]; debut = t; if (++i === GESTES.length) { V.conduire(null); ok(T) } }
    }
    V.conduire(conduire)
  })
}
const poser = ([az, el, d]) => { V.camera.position.setFromSphericalCoords(d, (90 - el) * Math.PI / 180, az * Math.PI / 180).add(V.ctl.target); V.ctl.update() }

$('comparer').addEventListener('click', async () => {
  const b = $('comparer'), bilan = $('bilan'); b.disabled = true; b.textContent = 'Mesure en cours'; bilan.innerHTML = '<p>30 secondes, sans toucher l’écran.</p>'
  const DEPART = [-41.3, 16, 80], R = { false: [], true: [] }
  try {
    V.conduire(() => {}); poser(DEPART); await attendre(1500); const r = await rythme()
    for (const a of [false, true, true, false]) { V.version(a); poser(DEPART); await attendre(900); R[a].push(...await parcours(DEPART)); }
    // à-coup : image qui dure une fois et demie le rythme habituel de cette version, donc une irrégularité que l'œil remarque
    const milieu = T => [...T].sort((x, y) => x - y)[T.length >> 1], bilanDe = T => ({ ips: Math.round(1000 * T.length / T.reduce((x, y) => x + y, 0)), accrocs: T.filter(x => x > 1.5 * Math.max(r, milieu(T))).length, pire: Math.round(Math.max(...T)), images: T.length })
    const L = bilanDe(R.false), A = bilanDe(R.true); window.__mesures = { rythme: r, enligne: L, allegee: A }
    const ligne = (nom, x, y) => `<tr><td>${nom}</td><td>${x}</td><td>${y}</td></tr>`
    bilan.innerHTML = `<table><thead><tr><th></th><th>En ligne</th><th>Allégée</th></tr></thead><tbody>${ligne('Images/s', L.ips, A.ips)}${ligne('À-coups', L.accrocs, A.accrocs)}${ligne('Plus long', L.pire + ' ms', A.pire + ' ms')}</tbody></table>
      <p>Écran : ${Math.round(1000 / r)} images/s au plus${r > 25 ? '. Mode économie d’énergie : à couper pour un vrai essai' : ''}.</p>`
  } catch (e) { bilan.innerHTML = '<p>Mesure interrompue. Relancez sans quitter la page.</p>'; console.warn(e) }
  V.version(true); V.conduire(null); V.mesurer(direct); b.disabled = false; b.textContent = 'Refaire'
})
