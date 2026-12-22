// Gravitik · la fenêtre unique des tableaux de bord 3D (22/12/2026).
// Une seule fenêtre dit une phrase à la fois : ce qui compte maintenant, et quoi faire. Un trait la relie à l'endroit exact dans la maquette.
// La courbe de la journée sert de curseur pour l'heure. Les chiffres et les tableaux ne s'ouvrent qu'à la demande, dans la même fenêtre.
const FL = (d, t) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>${t || ''}`;
const HAUT = FL('M4 10l4-4 4 4'), GAUCHE = FL('M10 4L6 8l4 4'), DROITE = FL('M6 4l4 4-4 4');
const SOLEIL = FL('M8 5.2a2.8 2.8 0 100 5.6 2.8 2.8 0 000-5.6zM8 1.4v1M8 13.6v1M1.4 8h1M13.6 8h1M3.3 3.3l.7.7M12 12l.7.7M12.7 3.3l-.7.7M4 12l-.7.7'), LUNE = FL('M13.4 9.6A5.8 5.8 0 016.4 2.6a5.8 5.8 0 107 7z');
/** Espaces insécables : jamais de « : », de « € » ou de « h 30 » seul au début d'une ligne. */
export const fine = t => t.replace(/ (?=[:;!?%€»])/g, '\u00a0').replace(/« /g, '«\u00a0').replace(/(\d) (?=(?:\d{3}|k?W|[kM]Wh|h|min|s|°C|km|kg|t|ppm|m²|W\/m²|u\/h|cl)(?![\wÀ-ÿ]))/g, '$1\u00a0').replace(/(\d\u00a0h) (?=\d)/g, '$1\u00a0').replace(/(lignes?|quais?|tages?|allées?) (?=\d)/gi, '$1\u00a0');
const marque = t => fine(t).replace(/\*(.+?)\*/g, '<mark>$1</mark>');            // *valeur clé* : surlignée au feutre vert citron

/**
 * o.THREE, o.camera   pour le trait
 * o.sujets(tenu)      points à traiter, du plus urgent au moins urgent ; tenu : nom du sujet affiché, à garder s'il existe encore : [{ ou, txt, suite, lvl, pos, act: [texte, fonction] }]
 * o.choisi()          même objet pour ce que l'utilisateur a choisi dans la maquette, sinon null
 *                     rang : [position, total, aller(sens)], facultatif : sur place, les flèches mènent au point suivant
 *                     pos : point atteint par le haut (étiquette) ; bas : point atteint par le dessous (pied du bâtiment), facultatif ; vu() : faux si ce pied est caché, le trait va alors à l'étiquette
 * o.parle(sujet)      la maquette met en valeur le sujet de la phrase
 * o.courbe()          valeurs de la journée ; o.part() position actuelle de 0 à 1
 * o.reperes()         deux ou trois informations posées sur la maquette : [{ id, nom, val, lvl, pos, go }]
 * o.heure             { lit(), pose(h), jour, soir, fin() } : le bouton lune fait passer la maquette du jour au soir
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
  let tj = 0;
  if (o.heure) {                                                            // jour ou soir : un seul bouton, la lumière change en douceur
    const b = document.createElement('button'); b.type = 'button'; b.className = 'rc-b rc-s'; if (h) h.before(b); else ruban.append(b);
    const dessine = n => { b.innerHTML = n ? SOLEIL : LUNE; b.title = n ? 'Voir de jour' : 'Voir de nuit'; b.setAttribute('aria-label', b.title); b.dataset.nuit = n ? 1 : ''; };
    const nuit = () => { if (o.heure.nuit) return o.heure.nuit(); const x = o.heure.lit(); return x > 17.1 || x < 8.5; }; dessine(nuit());
    setInterval(() => { if (!tj && !!b.dataset.nuit !== nuit()) dessine(nuit()); }, 400);
    b.onclick = () => {
      cancelAnimationFrame(tj); const a = o.heure.lit(), z = b.dataset.nuit ? o.heure.jour : o.heure.soir, t0 = performance.now(), T = matchMedia('(prefers-reduced-motion:reduce)').matches ? 1 : 2400; dessine(!b.dataset.nuit);
      const pas = t => { const k = Math.min(1, Math.max(0, (t - t0) / T)), e = k * k * (3 - 2 * k); o.heure.pose(a + (z - a) * e); if (k < 1) tj = requestAnimationFrame(pas); else { tj = 0; o.heure.fin?.(z); } };
      tj = requestAnimationFrame(pas);
    };
    kr.addEventListener('pointerdown', () => { cancelAnimationFrame(tj); tj = 0; });
  }
  document.querySelector('footer')?.remove();
  const ns = 'http://www.w3.org/2000/svg', trait = document.createElementNS(ns, 'svg'); trait.id = 'rc-trait'; trait.innerHTML = '<path/><path/>'; ($('scene') || app).append(trait);
  const chemins = trait.querySelectorAll('path');

  const pins = document.createElement('div'); pins.id = 'rc-pins'; ($('scene') || app).append(pins); const P = new Map();

  let k = 0, s = null, sig = '', C = null, tenu = null, choix = '', dit = '';          // tenu : sujet affiché, gardé quand la liste change avec l'heure ; choix : lieu choisi, son détail s'ouvre à son début
  const mesure = () => { C = { l: el.offsetLeft, t: el.offsetTop, r: el.offsetLeft + el.offsetWidth }; };
  new ResizeObserver(mesure).observe(el); addEventListener('resize', mesure);
  const ouvre = v => { el.classList.toggle('ouvert', v); const b = q('.rc-o'); b.setAttribute('aria-label', v ? 'Fermer le détail' : 'Voir le détail'); b.title = v ? 'Fermer le détail' : 'Voir le détail'; b.setAttribute('aria-expanded', v); corps.scrollTop = 0; mesure(); };
  q('.rc-o').onclick = () => ouvre(!el.classList.contains('ouvert'));
  const va = n => { if (n > k && tenu && !o.sujets().some(x => x.ou === tenu.ou)) n--; k = n; tenu = null; maj(); };   // le sujet affiché n'est plus dans la liste : le suivant a pris sa place
  const tourne = d => { const g = o.choisi()?.rang; g ? g[2](d) : va(k + d); };
  prec.onclick = () => tourne(-1); suiv.onclick = () => tourne(1);
  let ta = -1e9; act.onclick = e => { const t = e.timeStamp, suite = t - ta < 500; ta = t; if (!suite) s?.act?.[1](); };   // double clic : le deuxième appui ne valide pas le point suivant
  let tp = -1e9; el.addEventListener('pointerdown', () => { tp = performance.now(); }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { tp = -1e9; });   // appui en cours : la page attend pour réécrire ses listes
  let d0 = null;                                                            // au doigt : glisser sur le côté change de point, vers le haut ouvre le détail
  const zone = [q('.rc-t'), q('.rc-p')];
  zone.forEach(z => { z.addEventListener('pointerdown', e => { d0 = [e.clientX, e.clientY]; }); z.addEventListener('pointerup', e => {
    if (!d0 || e.pointerType === 'mouse') return; const x = e.clientX - d0[0], y = e.clientY - d0[1]; d0 = null;
    if (Math.abs(x) > 44 && Math.abs(x) > Math.abs(y) * 1.4) { const c = o.choisi(); if (!c || c.rang) tourne(x < 0 ? 1 : -1); } else if (Math.abs(y) > 36) ouvre(y < 0);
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
    const c = o.choisi(), L = c ? [c] : o.sujets(tenu?.ou);
    if (!c) { if (tenu) { let i = L.findIndex(x => x.ou === tenu.ou && x.txt === tenu.txt); if (i < 0) i = L.findIndex(x => x.ou === tenu.ou); k = i < 0 ? 0 : i; } k = ((k % L.length) + L.length) % L.length; tenu = L[k]; }
    s = c || L[k]; const lu = c ? c.ou : ''; if (lu !== choix) { choix = lu; corps.scrollTop = 0; }
    const [i, nb] = c?.rang || [k, L.length], n = [s.ou, s.txt, s.suite, s.lvl, s.act?.[0], !!c, i, nb].join('|');
    courbe(); reperes(!!c);
    if (n === sig) return; const neuf = sig.split('|')[1] !== s.txt; sig = n;
    const lieu = [s.ou, s.lvl, i].join(); q('.rc-p').setAttribute('aria-live', lieu === dit ? 'off' : 'polite'); dit = lieu;      // lecteur d'écran : le même point n'est pas relu à chaque chiffre qui bouge
    const ou = q('.rc-ou'); ou.className = 'rc-ou ' + (s.lvl || ''); ou.textContent = s.ou;   // le retour à la vue d'ensemble est le bouton en haut à gauche (rail.js)
    q('.rc-p p').innerHTML = marque(s.txt); q('.rc-p small').innerHTML = marque(s.suite || '');
    if (neuf) { const p = q('.rc-p'); p.classList.remove('neuf'); void p.offsetWidth; p.classList.add('neuf'); }
    act.hidden = !s.act; act.textContent = s.act?.[0] || ''; prec.hidden = suiv.hidden = nb < 2; q('.rc-n').textContent = nb > 1 ? `${i + 1} sur ${nb}` : '';
    q('.rc-a').hidden = !s.act && nb < 2; el.classList.toggle('choisi', !!c);
    o.parle?.(s, !!c);
  }
  function reperes(cache) {                                                 // deux ou trois repères, jamais celui dont parle déjà la phrase
    const L = cache || !o.reperes ? [] : o.reperes().filter(x => x.id !== s.id), vus = new Set();
    for (const x of L) {
      vus.add(x.id); let p = P.get(x.id);
      if (!p) { const e = document.createElement('button'); e.type = 'button'; e.innerHTML = '<span><b></b><small></small></span>'; pins.append(e); p = { e, h: 0 }; P.set(x.id, p); e.onclick = ev => { ev.stopPropagation(); p.x.go(); }; }
      p.x = x; p.e.className = 'pin ' + (x.lvl || '') + (p.e.classList.contains('la') ? ' la' : ''); const [b, m] = p.e.firstChild.children; if (b.textContent !== x.nom) b.textContent = x.nom; if (m.textContent !== x.val) m.textContent = x.val;
      p.l = p.e.firstChild.offsetWidth; p.ht = p.e.firstChild.offsetHeight;
    }
    for (const [id, p] of P) if (!vus.has(id)) { p.e.remove(); P.delete(id); }
  }
  let range = 0;
  const enVue = (p, t) => {                                                 // un véhicule passe derrière un immeuble : son repère ne s'efface et ne revient que si cela dure
    if (!p.x.vu) return true; const q = p.x.vu() !== false;
    if (q !== p.q) { p.q = q; p.tq = t; } if (p.v === undefined || t - p.tq > (q ? 1500 : 900)) p.v = q; return p.v;
  };
  function pose() {
    if (!P.size) return; const W = app.clientWidth, H = app.clientHeight, t = performance.now(), neuf = t - range > 180, pris = [];
    if (neuf) { range = t; const c0 = app.getBoundingClientRect(); for (const e of document.querySelectorAll('#recit,#rail-open,#retour,.tag.on,.tag.parle,.tag.vise,.tag.fixe,.bulle')) if (e.offsetWidth && !e.classList.contains('efface')) { const r = e.getBoundingClientRect(); pris.push([r.left - c0.left, r.top - c0.top, r.right - c0.left, r.bottom - c0.top]); } pris.push(...bandes);
      if (s?.pos && s.bas) { const [a, b] = lieu(s.pos), [, d] = lieu(s.bas), e = (d - b) / 2; if (v.z < 1 && e > 0) pris.push([a - e, b, a + e, d]); } }           // ni sur le bâtiment dont on parle
    let n = app.clientWidth < 640 ? 2 : 3;                                  // au plus trois à l'écran, deux sur téléphone
    for (const p of P.values()) {
      const [x, y] = lieu(p.x.pos), ok = v.z < 1 && (!neuf || enVue(p, t)); p.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      if (!neuf) continue;
      const boite = h => [x - p.l / 2 - 5, y - h - p.ht - 4, x + p.l / 2 + 5, y - h + 4], libre = h => { const [a, b, c, d] = boite(h); return a > 2 && c < W - 2 && b > 2 && !pris.some(q => a < q[2] && c > q[0] && b < q[3] && d > q[1]) && !pris.some(q => x > q[0] - 5 && x < q[2] + 5 && y > q[1] - 5 && y - h < q[3] + 2); };   // ni l'étiquette ni sa tige ne croisent une voisine
      const h = n > 0 && ok && y < H && [p.h, 30, 64, 98].find(z => z && libre(z)); p.e.classList.toggle('la', !!h); if (h) { n--; if (h !== p.h) p.e.style.setProperty('--h', h + 'px'); p.h = h; pris.push(boite(h), [x - 3, y - h, x + 3, y + 5]); } else if (p.x.vu) n--;      // masqué, il garde sa place : aucun autre repère ne vient clignoter à sa place
    }
  }
  const v = new o.THREE.Vector3();
  /** à appeler à chaque image, après le rendu */
  const lieu = p => { v.copy(typeof p === 'function' ? p() : p).project(o.camera); return [(v.x * 0.5 + 0.5) * app.clientWidth, (0.5 - v.y * 0.5) * app.clientHeight]; };
  let bandes = [], luE = 0, boiteE = null;                                  // bandes : place prise par le trait, aucun repère ne se pose dessus
  const etiquette = () => {                                                 // la place de l'étiquette du sujet, relue huit fois par seconde
    const t = performance.now(); if (t - luE < 120) return boiteE; luE = t; boiteE = null;
    const e = [...document.querySelectorAll('.tag.parle:not(.efface),.bulle:not(.efface)')].find(x => x.offsetWidth); if (!e) return null;
    const r = e.getBoundingClientRect(), c = app.getBoundingClientRect(); return boiteE = [r.left - c.left - 2, r.top - c.top - 2, r.right - c.left + 2, r.bottom - c.top + 2];
  };
  const coupe = (T, g) => {                                                 // le trait s'arrête au bord de l'étiquette, il ne barre pas son texte
    for (let i = 1; g && i < T.length; i++) {
      const [a, b] = T[i - 1], [x, y] = T[i], k = b === y ? 0 : 1, de = [a, b][k], a_ = [x, y][k], autre = k ? a : b;       // k : axe suivi par ce morceau
      if (autre <= g[1 - k] || autre >= g[3 - k]) continue;
      const bord = de >= g[2 + k] ? g[2 + k] : de <= g[k] ? g[k] : null;
      if (bord !== null && (a_ - bord) * (bord - de) > 0) return [...T.slice(0, i), k ? [a, bord] : [bord, b]];
    }
    return T;
  };
  function relie() {
    const W = app.clientWidth, H = app.clientHeight; let T = [];
    if (s?.pos && C && !el.classList.contains('choisi')) {          // déjà sur place : le trait n'apporte plus rien
      let e = (s.demi ?? 21) + 3, [x, y] = lieu(s.pos);
      if (s.bas && s.vu?.() !== false) { const [a, b] = lieu(s.bas); if (a > 12 && a < W - 12 && b < (a < C.l - 12 ? C.t + 30 : C.t) - 14) { x = a; y = b; e = 2; } }
      if (v.z < 1 && x > 12 && x < W - 12 && y > 12 && y < H - 12) {
        if (x < C.l - 12) {
          const h = C.t + 30, y0 = Math.abs(y - h) > e + 8 ? h : y < C.t + 8 ? y + e + 8 : y;                     // point à la hauteur du haut de la fenêtre : trait droit
          T = y0 !== y ? [[C.l, y0], [x, y0], [x, y + (y < y0 ? e : -e)]] : x + e + 8 < C.l ? [[C.l, y], [x + e, y]] : [];
        }
        else if (y < C.t - e - 8) { const x0 = Math.max(C.l + 22, Math.min(C.r - 22, x)); const ym = (C.t + y + e) / 2; T = Math.abs(x0 - x) < 2 ? [[x, C.t], [x, y + e]] : [[x0, C.t], [x0, ym], [x, ym], [x, y + e]]; }
      }
    }
    T = coupe(T, T.length && etiquette()); const d = T.map((p, i) => (i ? 'L' : 'M') + p.map(v => v.toFixed(1)).join(' ')).join('');
    chemins[0].setAttribute('d', d); chemins[1].setAttribute('d', d);
    bandes = T.slice(1).map(([x, y], i) => [Math.min(T[i][0], x) - 5, Math.min(T[i][1], y) - 5, Math.max(T[i][0], x) + 5, Math.max(T[i][1], y) + 5]); pose();
  }
  // le fil : une unité ne passe jamais seule à la ligne ; quand on remonte le temps, il ne garde rien de plus tardif que l'horloge
  let tard = -1; if (o.vie) { const pousse = o.vie.push; o.vie.push = function (e) { tard = Math.max(tard, o.heure.lit()); pousse.call(this, { ...e, txt: fine(e.txt) }); }; }
  const remonte = force => { if (!force && o.heure.lit() >= tard - 0.01) return false; o.vie.el.querySelectorAll('.vie-l li:not(.vie-t)').forEach(li => li.remove()); tard = -1; return true; };
  ouvre(false);
  return { el, maj, va, ouvre, relie, remonte, heure: o.heure, get presse() { return performance.now() - tp < 6000; } };
}
