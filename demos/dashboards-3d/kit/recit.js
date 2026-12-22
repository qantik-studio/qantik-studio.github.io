// Gravitik · la fenêtre unique des tableaux de bord 3D (22/12/2026).
// Une seule fenêtre dit une phrase à la fois : ce qui compte maintenant, et quoi faire. Un trait la relie à l'endroit exact dans la maquette.
// La courbe de la journée sert de curseur pour l'heure. Les chiffres et les tableaux ne s'ouvrent qu'à la demande, dans la même fenêtre.
const FL = (d, t) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>${t || ''}`;
const HAUT = FL('M4 10l4-4 4 4'), GAUCHE = FL('M10 4L6 8l4 4'), DROITE = FL('M6 4l4 4-4 4');
const marque = t => t.replace(/\*(.+?)\*/g, '<mark>$1</mark>');            // *valeur clé* : surlignée au feutre fluo

/**
 * o.THREE, o.camera   pour le trait
 * o.sujets()          points à traiter, du plus urgent au moins urgent : [{ ou, txt, suite, lvl, pos, act: [texte, fonction] }]
 * o.choisi()          même objet pour ce que l'utilisateur a choisi dans la maquette, sinon null
 *                     pos : point atteint par le haut (étiquette) ; bas : point atteint par le dessous (pied du bâtiment), facultatif
 * o.accueil           [texte, fonction] du retour à la vue d'ensemble
 * o.parle(sujet)      la maquette met en valeur le sujet de la phrase
 * o.courbe()          valeurs de la journée ; o.part() position actuelle de 0 à 1
 * o.detail            identifiant du panneau de détail ; o.vie fil des dernières minutes
 */
export function recit(o) {
  const app = document.getElementById('app') || document.body, $ = id => document.getElementById(id);
  const el = document.createElement('section'); el.id = 'recit'; el.className = 'carte'; el.setAttribute('aria-label', 'Ce qui compte maintenant');
  el.innerHTML = `<div class="rc-t"><span class="rc-ou"></span><span class="rc-g"></span><button class="rc-b rc-o" type="button">${HAUT}</button></div>
    <div class="rc-p" aria-live="polite"><p></p><small></small></div>
    <div class="rc-a"><button class="btn main" type="button"></button><span class="rc-n"></span><button class="rc-b" type="button" aria-label="Point précédent">${GAUCHE}</button><button class="rc-b" type="button" aria-label="Point suivant">${DROITE}</button></div>
    <div class="rc-c"><div class="rc-j"></div></div>
    <div class="rc-r"><div class="rc-k"><svg viewBox="0 0 240 40" preserveAspectRatio="none" aria-hidden="true"><path class="tout"/><path class="fait"/><path class="ligne"/></svg><i></i></div></div>`;
  app.append(el);
  const q = s => el.querySelector(s), corps = q('.rc-c'), ruban = q('.rc-r'), kr = q('.rc-k'), [act, prec, suiv] = el.querySelectorAll('.rc-a button');
  // les éléments de la page rejoignent la fenêtre
  const gain = $('k-gain'); q('.rc-g').append(gain, ' évités');
  corps.prepend($('bande')); corps.append($(o.detail)); if (o.vie) corps.append(o.vie.el);
  for (const id of ['prev', 'date', 'next']) if ($(id)) q('.rc-j').append($(id));
  if (!$('date')) q('.rc-j').remove();
  for (const id of ['play', 'tour']) if ($(id)) ruban.prepend($(id));
  if ($('slider')) kr.append($('slider')); const h = $('hour') || $('clock'); if (h) ruban.append(h);
  document.querySelector('footer')?.remove();
  const ns = 'http://www.w3.org/2000/svg', trait = document.createElementNS(ns, 'svg'); trait.id = 'rc-trait'; trait.innerHTML = '<path/><path/>'; ($('scene') || app).append(trait);
  const chemins = trait.querySelectorAll('path');

  let k = 0, s = null, sig = '', C = null;
  const mesure = () => { C = { l: el.offsetLeft, t: el.offsetTop, r: el.offsetLeft + el.offsetWidth }; };
  new ResizeObserver(mesure).observe(el); addEventListener('resize', mesure);
  const ouvre = v => { el.classList.toggle('ouvert', v); const b = q('.rc-o'); b.setAttribute('aria-label', v ? 'Fermer le détail' : 'Voir le détail'); b.title = v ? 'Fermer le détail' : 'Voir le détail'; b.setAttribute('aria-expanded', v); corps.scrollTop = 0; mesure(); };
  q('.rc-o').onclick = () => ouvre(!el.classList.contains('ouvert'));
  const va = n => { k = n; maj(); };
  prec.onclick = () => va(k - 1); suiv.onclick = () => va(k + 1);
  act.onclick = () => s?.act?.[1]();
  let d0 = null;                                                            // au doigt : glisser sur le côté change de point, vers le haut ouvre le détail
  const zone = [q('.rc-t'), q('.rc-p')];
  zone.forEach(z => { z.addEventListener('pointerdown', e => { d0 = [e.clientX, e.clientY]; }); z.addEventListener('pointerup', e => {
    if (!d0 || e.pointerType === 'mouse') return; const x = e.clientX - d0[0], y = e.clientY - d0[1]; d0 = null;
    if (Math.abs(x) > 44 && Math.abs(x) > Math.abs(y) * 1.4) { if (!o.choisi()) va(k + (x < 0 ? 1 : -1)); } else if (Math.abs(y) > 36) ouvre(y < 0);
  }); });

  function courbe() {
    const v = o.courbe(), mx = Math.max(...v) * 1.08, n = v.length - 1, x = o.part() * 240, P = v.map((y, i) => [i / n * 240, 39 - y / mx * 36]);
    const d = P.map(([a, b], i) => (i ? 'L' : 'M') + a.toFixed(1) + ' ' + b.toFixed(1)).join(''), [tout, fait, ligne] = el.querySelectorAll('.rc-k path');
    const i = Math.min(n - 1, Math.floor(o.part() * n)), yx = P[i][1] + (P[i + 1][1] - P[i][1]) * (o.part() * n - i);
    tout.setAttribute('d', d + 'L240 40L0 40Z'); ligne.setAttribute('d', d);
    fait.setAttribute('d', P.slice(0, i + 1).map(([a, b], j) => (j ? 'L' : 'M') + a.toFixed(1) + ' ' + b.toFixed(1)).join('') + `L${x.toFixed(1)} ${yx.toFixed(1)}L${x.toFixed(1)} 40L0 40Z`);
    q('.rc-k i').style.left = (o.part() * 100).toFixed(2) + '%';
  }
  function maj() {
    const c = o.choisi(), L = c ? [c] : o.sujets(); k = ((k % L.length) + L.length) % L.length; s = L[k];
    const n = [s.ou, s.txt, s.suite, s.lvl, s.act?.[0], !!c, k, L.length].join('|');
    courbe();
    if (n === sig) return; const neuf = sig.split('|')[1] !== s.txt; sig = n;
    const ou = q('.rc-ou'); ou.className = 'rc-ou ' + (s.lvl || '');
    if (c) { ou.innerHTML = `<button type="button" title="${o.accueil[0]}" aria-label="${o.accueil[0]}">${GAUCHE}</button>`; ou.firstChild.append(s.ou); ou.firstChild.onclick = () => o.accueil[1](); } else ou.textContent = s.ou;
    q('.rc-p p').innerHTML = marque(s.txt); q('.rc-p small').innerHTML = marque(s.suite || '');
    if (neuf) { const p = q('.rc-p'); p.classList.remove('neuf'); void p.offsetWidth; p.classList.add('neuf'); }
    act.hidden = !s.act; act.textContent = s.act?.[0] || ''; prec.hidden = suiv.hidden = L.length < 2; q('.rc-n').textContent = L.length > 1 ? `${k + 1} sur ${L.length}` : '';
    q('.rc-a').hidden = !s.act && L.length < 2; el.classList.toggle('choisi', !!c);
    o.parle?.(s, !!c);
  }
  const v = new o.THREE.Vector3();
  /** à appeler à chaque image, après le rendu */
  const lieu = p => { v.copy(typeof p === 'function' ? p() : p).project(o.camera); return [(v.x * 0.5 + 0.5) * app.clientWidth, (0.5 - v.y * 0.5) * app.clientHeight]; };
  function relie() {
    const W = app.clientWidth, H = app.clientHeight; let d = '';
    if (s?.pos && C && !el.classList.contains('choisi')) {          // déjà sur place : le trait n'apporte plus rien
      let e = (s.demi ?? 21) + 3, [x, y] = lieu(s.pos);
      if (s.bas) { const [a, b] = lieu(s.bas); if (b < (a < C.l - 12 ? C.t + 30 : C.t) - 14) { x = a; y = b; e = 2; } }
      if (v.z < 1 && x > 12 && x < W - 12 && y > 12 && y < H - 12) {
        if (x < C.l - 12) { const y0 = C.t + 30; if (Math.abs(y - y0) > e + 8) d = `M${C.l} ${y0}H${x.toFixed(1)}V${(y + (y < y0 ? e : -e)).toFixed(1)}`; }
        else if (y < C.t - e - 8) { const x0 = Math.max(C.l + 22, Math.min(C.r - 22, x)); d = Math.abs(x0 - x) < 2 ? `M${x.toFixed(1)} ${C.t}V${(y + e).toFixed(1)}` : `M${x0} ${C.t}V${((C.t + y + e) / 2).toFixed(1)}H${x.toFixed(1)}V${(y + e).toFixed(1)}`; }
      }
    }
    chemins[0].setAttribute('d', d); chemins[1].setAttribute('d', d);
  }
  ouvre(false);
  return { el, maj, va, ouvre, relie };
}
