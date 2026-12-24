// « Composez votre projet » : récapitulatif et prix de départ calculés à partir des prix affichés sur la page.
// Un ou plusieurs services, plus le suivi. La sélection est gardée à chaque clic et reprise par la page « Votre projet » (/votre-projet/). Aucun envoi ici.
(() => {
  const b = document.querySelector('#compose'); if (!b) return;
  const liste = b.querySelector('.cp-r ul'), tot = b.querySelector('.cp-tot b'), mois = b.querySelector('.cp-mois'), go = b.querySelector('.cp-go');
  const T = window.gkT || (s => s), eur = window.gkE || (n => n + ' €');
  // le prix monte ou descend jusqu'au nouveau total ; direct si l'utilisateur réduit les animations
  let affiche = 0, anim = 0, pret = false;
  function compter(but, vide) {
    cancelAnimationFrame(anim);
    const fin = () => { affiche = but; tot.textContent = vide ? T('– €') : eur(but); };
    if (but === affiche || matchMedia('(prefers-reduced-motion: reduce)').matches) return fin();
    const de = affiche, t0 = performance.now(), d = 650;
    const pas = t => { const k = Math.min(1, Math.max(0, (t - t0) / d)); if (k === 1) return fin();
      affiche = Math.round((de + (but - de) * (1 - Math.pow(1 - k, 3))) / 10) * 10; tot.textContent = eur(affiche); anim = requestAnimationFrame(pas); };
    anim = requestAnimationFrame(pas);
  }
  // « Votre projet » : ce qu'on montre, et si c'est construit ; facultatif, joint à la demande
  const champs = [...b.querySelectorAll('.cp-qs select')];
  const infos = () => champs.filter(s => s.value).map(s => ({ n: s.value, t: s.dataset.cle === 'etat' ? T(s.value) : s.selectedOptions[0].textContent }));
  function maj() {
    const f = [...b.querySelectorAll('input[name=cp-f]:checked')].map(i => i.value);
    const choix = [...b.querySelectorAll('.cp-g input:checked')];
    let s = 0, m = 0; liste.innerHTML = '';
    choix.forEach((i, k) => {
      const p = +i.dataset.p || 0, pm = +i.dataset.m || 0; s += p; m += pm;
      const li = document.createElement('li');
      li.innerHTML = '<span></span><span></span>';
      li.children[0].textContent = T(i.dataset.n);
      li.children[1].textContent = pm ? T('{p} / mois', { p: eur(pm) }) : (k ? '+ ' : '') + eur(p);
      liste.append(li);
    });
    if (choix.length < 2) liste.insertAdjacentHTML('beforeend', '<li class="vide">' + T(choix.length ? 'Ajoutez autre chose si besoin.' : 'Ajoutez une ou plusieurs choses.') + '</li>');
    compter(s, !choix.length);
    mois.hidden = !m; mois.textContent = T('Puis {p} / mois', { p: eur(m) });
    go.setAttribute('aria-disabled', choix.length ? 'false' : 'true'); go.parentElement.classList.toggle('cp-vide', !choix.length);
    // « formule » reste vide s'il y en a plusieurs : la demande part alors en « À la carte », avec le détail en tête du message
    try { if (choix.length) sessionStorage.setItem('gk-projet', JSON.stringify({ page: location.pathname, formule: f.length === 1 ? f[0] : '',
      valeurs: choix.map(i => i.value), infos: infos(), choix: choix.map(i => ({ n: i.dataset.n, p: +i.dataset.p || 0, m: +i.dataset.m || 0 })) }));
      else if (pret && !(JSON.parse(sessionStorage.getItem('gk-projet')) || {}).grand) sessionStorage.removeItem('gk-projet'); } catch (e) {}
    try { sessionStorage.setItem('gk-bien', JSON.stringify(champs.map(s => s.value))); } catch (e) {}
  }
  // retour depuis « Votre projet » : la sélection est encore cochée
  try { const g = JSON.parse(sessionStorage.getItem('gk-projet')); if (g && !g.grand) b.querySelectorAll('.cp-g input').forEach(i => { if (g.valeurs.includes(i.value)) i.checked = true; }); } catch (e) {}
  try { (JSON.parse(sessionStorage.getItem('gk-bien')) || []).forEach((v, k) => { if (champs[k]) champs[k].value = v; }); } catch (e) {}
  const plein = () => champs.forEach(s => s.classList.toggle('ok', !!s.value));
  plein(); champs.forEach(s => s.addEventListener('change', plein)); go.addEventListener('click', maj); // une simulation a pu être faite entre-temps
  // Standard ou Ultra : cocher l'une décoche l'autre ; un second clic enlève tout
  const seul = i => { if (i.dataset.seul && i.checked) b.querySelectorAll('input[data-seul="' + i.dataset.seul + '"]').forEach(a => { if (a !== i) a.checked = false; }); };
  b.querySelectorAll('input[data-seul]').forEach(seul);
  b.addEventListener('change', e => { seul(e.target); maj(); }); maj(); pret = true;
  addEventListener('pageshow', e => { if (e.persisted) maj(); }); // retour après un envoi : la sélection affichée redevient la sélection envoyée
  // la fenêtre « maquette d'essai » ne s'ouvre pas toute seule sur quelqu'un qui compose
  b.addEventListener('change', () => { try { sessionStorage.setItem('rl-vue', '1'); } catch (e) {} }, { once: true });
  // « Projet classique » ou « Grand projet » : le composeur ou le simulateur, un seul à la fois. Un lien vers #simuler ou #compose choisit aussi.
  const simu = document.querySelector('#simuler'), modes = [...b.querySelectorAll('input[name=cp-mode]')];
  const mode = m => { const g = m === 'grand'; modes.forEach(i => { i.checked = i.value === m; }); b.classList.toggle('cp-grand', g); if (simu) simu.hidden = !g; try { sessionStorage.setItem('gk-mode', m); } catch (e) {} };
  const vise = h => h === '#simuler' ? 'grand' : h === '#compose' ? 'classique' : '';
  if (simu && modes.length) {
    let garde = ''; try { garde = sessionStorage.getItem('gk-mode'); } catch (e) {}
    const nav = performance.getEntriesByType('navigation')[0], neuf = !nav || nav.type === 'navigate', v = vise(location.hash);
    mode((neuf && v) || garde || v || 'classique');
    if (neuf && v === 'grand') { const va = () => simu.scrollIntoView({ block: 'start', behavior: 'instant' }); va(); addEventListener('load', va, { once: true }); }
    modes.forEach(i => i.addEventListener('change', () => mode(i.value)));
    document.addEventListener('click', e => { const l = e.target.closest('a[href="#simuler"],a[href="#compose"]'); if (l && !l.closest('.dots')) mode(vise(l.hash)); }, true);
    addEventListener('hashchange', () => { const m = vise(location.hash); if (m) mode(m); });
  }
  // « En savoir plus » ouvre la page complète dans le même onglet ; retour.js y affiche « Retour à mon projet ».
  // On retient la page, le lien touché et sa hauteur à l'écran : au retour, la sélection et l'endroit sont les mêmes.
  const lire = () => { try { return JSON.parse(sessionStorage.getItem('gk-retour')); } catch (e) { return null; } };
  document.addEventListener('click', e => {
    const l = e.target.closest('#compose .cp-sv,#compose .cp-tous,#promoteurs .g-voir'); if (!l) return;
    try { sessionStorage.setItem('rl-vue', '1'); sessionStorage.setItem('gk-retour', JSON.stringify({ page: location.pathname, lien: l.getAttribute('href'),
      zone: l.closest('#compose') ? 'compose' : 'promoteurs', y: Math.round(l.getBoundingClientRect().top), cle: window.navigation && navigation.currentEntry ? navigation.currentEntry.key : '' })); } catch (e) {}
  });
  const revenir = () => {
    const g = lire(); try { sessionStorage.removeItem('gk-retour'); } catch (e) {}
    if (!g || !g.va || g.page !== location.pathname) return;
    const l = document.querySelector((g.zone === 'compose' ? '#compose .cp-l a' : '#promoteurs .g-voir') + '[href="' + CSS.escape(g.lien) + '"]'); if (!l) return;
    let bouge = false; const stop = () => { bouge = true; };
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(n => addEventListener(n, stop, { once: true, passive: true }));
    const place = () => { if (!bouge) { const d = l.getBoundingClientRect().top - g.y; if (Math.abs(d) > 1) scrollTo({ top: scrollY + d, behavior: 'instant' }); } };
    place(); requestAnimationFrame(place); addEventListener('load', place); [120, 400, 900].forEach(n => setTimeout(place, n));
  };
  revenir(); addEventListener('pageshow', e => { if (e.persisted) revenir(); });
})();
