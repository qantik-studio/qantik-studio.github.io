// Gravitik : barre flottante (repère qui glisse sous le lien survolé, compacte au défilement), fenêtre « Essayer en direct »
// (toute démo /demo/<nom>/ s'ouvre par-dessus la page, sans la quitter), transitions douces. Sans dépendance.
// Autres langues (23/12/2026) : /en/, /es/, /de/ et /it/ chargent d'abord leurs mots (window.GKT, écrits par
// outils/langues/genere.mjs). gkT rend la phrase dans la langue de la page, gkE écrit un prix, gkL est la langue des dates.
window.gkT = (s, v) => { let t = (window.GKT && GKT[s.replace(/\u00a0/g, ' ')]) || s; if (v) for (const k in v) t = t.replace('{' + k + '}', () => v[k]); return t; };
window.gkL = { en: 'en-GB', es: 'es-ES', de: 'de-DE', it: 'it-IT' }[document.documentElement.lang] || 'fr-FR';
window.gkE = n => { const c = s => String(n).replace(/\B(?=(\d{3})+$)/g, s); return gkL === 'en-GB' ? '€' + c(',') : c(gkL === 'fr-FR' ? ' ' : '.') + ' €'; };
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  if (document.body.classList.contains('demo')) return;

  /* barre flottante */
  const barre = $('#barre'), fl = $('.fl'), ind = $('.ind');
  if (barre) {
    let haut = true;
    const etat = () => { const h = scrollY < 24; if (h !== haut) { haut = h; barre.classList.toggle('compact', !h); } };
    addEventListener('scroll', etat, { passive: true }); etat();
    // sur fond sombre (vidéo d'accueil, sections noires), la barre passe en verre sombre
    const sombres = $$('.on-dark:not(.nav), .dark');
    if (sombres.length) {
      const maj = () => barre.classList.toggle('sombre', sombres.some(x => x._s));
      const io = new IntersectionObserver(es => { es.forEach(e => e.target._s = e.isIntersecting); maj(); }, { rootMargin: '-28px 0px -96% 0px' });
      sombres.forEach(x => io.observe(x));
    }
    if (fl && ind) {
      const vers = a => { if (!a) { ind.style.opacity = 0; return; } ind.style.opacity = 1; ind.style.width = a.offsetWidth + 'px'; ind.style.transform = `translateX(${a.offsetLeft}px)`; };
      $$('a', fl).forEach(a => { a.addEventListener('pointerenter', () => vers(a)); a.addEventListener('focus', () => vers(a)); });
      fl.addEventListener('pointerleave', () => vers($('a.ici', fl)));
      const ici = $$('a', fl).find(a => a.pathname === location.pathname && a.pathname !== '/');
      // première pose sans glisser depuis la gauche, pile sur le repère écrit dans la page, qui s'efface au même instant
      const poser = () => { ind.style.transition = 'none'; vers(ici); ind.offsetWidth; ind.style.transition = ''; fl.classList.add('pret'); };
      if (ici) { ici.classList.add('ici'); requestAnimationFrame(poser); if (document.fonts) document.fonts.ready.then(() => vers($('a.ici', fl))); }
      else fl.classList.add('pret');
    }
  }

  /* choix de la langue : un toucher ailleurs ou Échap referme la liste */
  const lg = $('.lg');
  if (lg) {
    document.addEventListener('click', e => { if (lg.open && !lg.contains(e.target)) lg.open = false; });
    lg.addEventListener('keydown', e => { if (e.key === 'Escape' && lg.open) { lg.open = false; lg.firstElementChild.focus(); } });
  }

  /* menu Tarifs : au doigt, le premier toucher ouvre le panneau, le second suit le lien (à la souris, le survol suffit) */
  const sm = $('#sm-tarifs'), lienT = fl && $('a[href$="/tarifs/"]', fl);
  if (sm && lienT) {
    let doigt = false;
    let delai = 0;
    const fermer = () => { clearTimeout(delai); sm.classList.remove('ouvert'); lienT.setAttribute('aria-expanded', 'false'); };
    const ouvrir = () => { clearTimeout(delai); sm.classList.add('ouvert'); lienT.setAttribute('aria-expanded', 'true'); };
    /* à la souris : ouverture au survol, fermeture un court instant après la sortie, pour laisser passer du mot au panneau */
    [lienT, sm].forEach(el => {
      el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') ouvrir(); });
      el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { clearTimeout(delai); delai = setTimeout(fermer, 260); } });
    });
    /* un choix dans le panneau le referme, même quand le lien mène plus bas sur la même page */
    sm.addEventListener('click', e => { if (e.target.closest('a')) { fermer(); if (sm.contains(document.activeElement)) document.activeElement.blur(); } });
    lienT.setAttribute('aria-controls', 'sm-tarifs'); lienT.setAttribute('aria-expanded', 'false');
    lienT.addEventListener('pointerdown', e => { doigt = e.pointerType === 'touch' || e.pointerType === 'pen'; });
    lienT.addEventListener('click', e => { if (!doigt || sm.classList.contains('ouvert')) return; e.preventDefault(); sm.classList.add('ouvert'); lienT.setAttribute('aria-expanded', 'true'); });
    document.addEventListener('pointerdown', e => { if (sm.classList.contains('ouvert') && !sm.contains(e.target) && e.target !== lienT) fermer(); });
    addEventListener('keydown', e => { if (e.key === 'Escape') fermer(); });
  }

  /* retour en haut */
  const haut = $('.haut');
  if (haut) {
    /* il n'apparaît que lorsqu'on remonte la page, ou tout en bas : il ne cache plus le texte pendant la lecture */
    let vis = false, monte = false, y0 = scrollY;
    const maj = () => { const y = scrollY;
      if (Math.abs(y - y0) > 6) { monte = y < y0; y0 = y; }
      const v = y > innerHeight * .9 && (monte || y + innerHeight >= document.documentElement.scrollHeight - 60);
      if (v !== vis) { vis = v; haut.classList.toggle('on', v); } };
    addEventListener('scroll', maj, { passive: true }); maj();
    haut.addEventListener('click', e => { e.preventDefault(); scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
  }

  /* menu préparé pendant un temps mort : images des tuiles décodées d'avance, sinon la toute première ouverture accroche */
  const prepare = () => $$('.tuile img').forEach(i => { i.loading = 'eager'; if (i.decode) i.decode().catch(() => {}); });
  // Safari n'a pas requestIdleCallback : on attend alors la fin des animations d'arrivée (avant, le décodage partait
  // tout de suite, en pleine montée du titre)
  addEventListener('load', () => window.requestIdleCallback ? requestIdleCallback(prepare, { timeout: 2500 }) : setTimeout(prepare, 1500));

  /* tuiles du menu : image qui zoome lentement (aucun décodage vidéo à l'ouverture du menu) ; la vidéo ne part qu'au survol */
  $$('.tuile').forEach(t => {
    const v = $('video', t); if (!v) return;
    t.addEventListener('pointerenter', e => { if (e.pointerType !== 'mouse') return; if (!v.src) v.src = v.dataset.t; v.play().then(() => t.classList.add('joue')).catch(() => {}); });
    t.addEventListener('pointerleave', () => { v.pause(); t.classList.remove('joue'); });
  });

  /* menu ou fenêtre de démo ouverts : les vidéos de la page, cachées dessous, s'arrêtent et reprennent ensuite */
  let suspendues = [];
  const suspendre = () => {
    const c = document.body.classList.contains('menu') || document.documentElement.classList.contains('essai-ouvert');
    if (c && !suspendues.length) { suspendues = $$('main video').filter(v => !v.paused); suspendues.forEach(v => v.pause()); }
    else if (!c && suspendues.length) { suspendues.forEach(v => v.play().catch(() => {})); suspendues = []; }
  };
  new MutationObserver(suspendre).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(suspendre).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  /* écrans des sections : même inclinaison qui suit le pointeur (souris seulement) */
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) $$('.cat .md').forEach(md => {
    const m = $('.media', md); if (!m) return; let raf = 0, cote = -1;
    md.addEventListener('pointerenter', () => { cote = Math.sign(parseFloat(getComputedStyle(m).getPropertyValue('--ry')) || -1); md.classList.add('suit'); });
    md.addEventListener('pointermove', e => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; const r = md.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      m.style.setProperty('--ry', (x * 8 + cote * 2).toFixed(2) + 'deg'); m.style.setProperty('--rx', (-y * 6 + 1).toFixed(2) + 'deg'); }); });
    md.addEventListener('pointerleave', () => { md.classList.remove('suit'); m.style.removeProperty('--ry'); m.style.removeProperty('--rx'); });
  });

  /* écran de l'accueil : suit légèrement le pointeur */
  const ecran = $('.ecran .media');
  if (ecran && matchMedia('(hover: hover)').matches) {
    const box = $('.ecran'); let raf = 0;
    box.addEventListener('pointermove', e => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; const r = box.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; ecran.style.transform = `rotateY(${-6 + x * 10}deg) rotateX(${3 - y * 8}deg)`; }); });
    box.addEventListener('pointerleave', () => { ecran.style.transform = ''; });
  }

  /* fenêtre « Essayer en direct » */
  const dlg = $('#essai'), data = $('#demos');
  if (!dlg || !data || !dlg.showModal) return;
  const { demos, onglets = [] } = JSON.parse(data.textContent);
  /* 21/12/2026, Teddy : « Essayer en direct » ouvre d'abord « Que voulez-vous essayer ? », chaque démo mise en avant
     à un clic ; un petit bouton met la démo en plein écran */
  const choixListe = [...onglets.map(([k, l]) => [k, l]), ['film', gkT('Film immersif')]].filter(([k]) => demos[k]);
  const ech = document.createElement('div'); ech.className = 'ech';
  const echT = document.createElement('p'); echT.className = 'ech-t'; echT.textContent = gkT('Que voulez-vous essayer ?');
  const echG = document.createElement('div'); echG.className = 'ech-g';
  choixListe.forEach(([k, l]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ech-c'; b.dataset.k = k;
    const im = document.createElement('img'); im.src = demos[k].p; im.alt = ''; im.loading = 'lazy'; im.decoding = 'async';
    const t = document.createElement('span'); const bb = document.createElement('b'); bb.textContent = l; const sm = document.createElement('small'); sm.textContent = demos[k].t;
    t.append(bb); if (demos[k].t !== l) t.append(sm); b.append(im, t); echG.append(b); });
  ech.append(echT, echG);
  // les démos elles-mêmes restent en français : on le dit sur les pages traduites
  if (gkL !== 'fr-FR') { const n = document.createElement('p'); n.className = 'ech-n'; n.textContent = gkT('Les démos sont en français pour le moment.'); echT.after(n); }
  $('.ef', dlg).before(ech);
  const plein = document.createElement('button'); plein.type = 'button'; plein.className = 'plein'; plein.setAttribute('aria-label', gkT('Plein écran'));
  plein.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  const ef0 = $('.ef', dlg), peutPlein = !!(ef0.requestFullscreen || ef0.webkitRequestFullscreen);
  if (peutPlein) $('.eh', dlg).append(plein);
  const enPlein = () => document.fullscreenElement || document.webkitFullscreenElement;
  const sortirPlein = () => { if (enPlein()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); };
  plein.addEventListener('click', () => { if (enPlein()) sortirPlein(); else (ef0.requestFullscreen || ef0.webkitRequestFullscreen).call(ef0); });
  let depuisChoix = false;
  const vid = $('video', dlg), ep = $('.ep', dlg), vp = $('.vp', dlg), titre = $('.et', dlg); let fr = $('iframe', dlg);
  // une iframe neuve à chaque démo (jamais src changé ni retiré) : aucune entrée d'historique ajoutée ; elle apparaît
  // une fois ses propres animations d'arrivée passées (sinon ses cartes semblaient coupées en glissant du haut, 13/12)
  const surCharge = () => { if (fr.getAttribute('src')) setTimeout(() => dlg.classList.add('pret'), 650); };
  const remplacer = u => { const n = fr.cloneNode(false); n.removeAttribute('src'); n.style.visibility = ''; n.style.pointerEvents = ''; n.addEventListener('load', surCharge); if (u) n.src = u; fr.replaceWith(n); fr = n; };
  const etroit = matchMedia('(max-width: 820px)');
  let courant = null, ouvert = false, minuteur = 0, source = null, jeton = 0;
  // mouvement de la fenêtre (13/12, Teddy : « le motion design qui enlève et remet la fenêtre ») : elle grandit depuis
  // le bouton ou l'image touchés et s'y replie en sortant ; sans source visible, elle s'ouvre depuis le centre
  const reduit = matchMedia('(prefers-reduced-motion: reduce)');
  const rectVisible = el => { if (!el || !el.isConnected) return null; const r = el.getBoundingClientRect(); return r.width > 2 && r.bottom > 0 && r.top < innerHeight ? r : null; };
  const morph = sens => {
    const R = dlg.getBoundingClientRect(), fin = parseFloat(getComputedStyle(dlg).borderTopLeftRadius) || 0, s = rectVisible(source);
    const ray = s ? Math.min(28, s.height / 2, parseFloat(getComputedStyle(source).borderTopLeftRadius) || 22) : 28;
    const depuis = s ? `inset(${s.top - R.top}px ${R.right - s.right}px ${R.bottom - s.bottom}px ${s.left - R.left}px round ${ray}px)`
      : `inset(${R.height * .1}px ${R.width * .1}px ${R.height * .1}px ${R.width * .1}px round 28px)`, plein = `inset(0px 0px 0px 0px round ${fin}px)`;
    if (reduit.matches) return dlg.animate([{ opacity: sens ? 0 : 1 }, { opacity: sens ? 1 : 0 }], { duration: 200, fill: 'forwards' });
    // fermeture (13/12, Teddy : « pas belle et pas pro ») : avant, la démo laissait place d'un coup à une image floue,
    // puis un rectangle droit se repliait sur la carte inclinée et disparaissait sec. Maintenant la démo reste nette et
    // la fenêtre glisse vers la carte en rétrécissant et en s'effaçant, sans rien qui saute (transformation et
    // opacité seulement : fluide même pendant que la 3D tourne)
    if (!sens) {
      const k = s ? Math.max(.42, Math.min(.92, Math.max(s.width / R.width, s.height / R.height))) : .94;
      const dx = s ? (s.left + s.width / 2) - (R.left + R.width / 2) : 0, dy = s ? (s.top + s.height / 2) - (R.top + R.height / 2) : 14;
      return dlg.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx * .55}px,${dy * .55}px) scale(${(1 + k) / 2})`, opacity: .55, offset: .55 },
        { transform: `translate(${dx}px,${dy}px) scale(${k})`, opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    }
    const a = { clipPath: depuis, opacity: s ? 1 : 0 }, b = { clipPath: plein, opacity: 1 };
    if (sens) $('.eh', dlg).animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 180, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'backwards' });
    return dlg.animate(sens ? [a, b] : [b, a], { duration: sens ? 640 : 460, easing: sens ? 'cubic-bezier(.32,.72,0,1)' : 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
  };
  // la démo 3D se charge sur le même fil que la page : on la lance APRÈS l'animation d'ouverture (ou le fondu de
  // l'onglet précédent), pendant que l'affiche floue et le chargement s'affichent, pour qu'aucun mouvement ne saccade
  const charger = (k, delai = 420) => {
    const d = demos[k]; if (!d || k === courant) return; courant = k;
    dlg.classList.remove('pret'); ep.src = d.p; ep.alt = ''; fr.title = d.t; titre.textContent = d.t;
    if (vp) { vp.hidden = !d.r; if (d.r) { vp.href = d.r; vp.setAttribute('aria-label', gkT('Le projet : {t}, son prix', { t: d.t })); } }
    if (d.v) { remplacer(); dlg.classList.add('film'); vid.src = etroit.matches && d.vm ? d.vm : d.v; vid.poster = d.p; vid.play().catch(() => {}); vid.oncanplay = () => dlg.classList.add('pret'); }
    else { dlg.classList.remove('film'); vid.pause(); vid.removeAttribute('src'); clearTimeout(minuteur);
      minuteur = setTimeout(() => { if (courant === k && ouvert) remplacer(d.u); }, delai); }
  };
  fr.addEventListener('load', surCharge);
  const montrerChoix = () => { clearTimeout(minuteur); remplacer(); vid.pause(); vid.removeAttribute('src'); courant = null;
    dlg.classList.remove('pret', 'film'); dlg.classList.add('choix'); titre.textContent = gkT('Démo en direct'); if (vp) vp.hidden = true; };
  echG.addEventListener('click', e => { const b = e.target.closest('.ech-c'); if (!b) return; depuisChoix = true; dlg.classList.remove('choix'); charger(b.dataset.k, 250); });
  const ouvrir = (k, src) => {
    if (k !== 'choix' && !demos[k]) return false;
    if (!ouvert) { jeton++; source = src || null; dlg.getAnimations().forEach(a => a.cancel()); dlg.classList.remove('sort'); dlg.classList.add('morph');
      if (!dlg.open) dlg.showModal(); ouvert = true; document.documentElement.classList.add('essai-ouvert'); history.pushState({ essai: k }, '');
      const an = morph(true); an.onfinish = () => an.cancel(); }
    if (k === 'choix') { depuisChoix = false; montrerChoix(); } else { depuisChoix = false; dlg.classList.remove('choix'); charger(k, 700); }
    return true;
  };
  const nettoyer = () => { sortirPlein(); dlg.close(); dlg.classList.remove('sort', 'pret', 'film', 'morph', 'choix'); dlg.getAnimations().forEach(a => a.cancel()); remplacer(); vid.pause(); vid.removeAttribute('src'); courant = null; document.documentElement.classList.remove('essai-ouvert'); };
  const fermer = (depuisHistorique) => {
    if (!ouvert) return; ouvert = false; clearTimeout(minuteur); dlg.classList.add('sort'); fr.style.pointerEvents = 'none'; vid.pause();
    const j = ++jeton, an = morph(false); an.onfinish = () => { if (j === jeton) nettoyer(); };
    if (!depuisHistorique && history.state && history.state.essai) history.back();
  };
  $('.ret', dlg).addEventListener('click', () => { if (depuisChoix && !dlg.classList.contains('choix')) { depuisChoix = false; sortirPlein(); montrerChoix(); } else fermer(); });
  // « Le projet » : la page du projet remplace l'entrée d'historique de la fenêtre (un seul retour ramène à la page
  // d'où l'on a ouvert la démo) ; la fenêtre reste affichée jusqu'au fondu vers la nouvelle page
  if (vp) vp.addEventListener('click', e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); clearTimeout(minuteur); location.replace(vp.href); });
  // retour arrière vers une page gardée en mémoire avec la fenêtre encore ouverte : on la referme sans animation
  addEventListener('pageshow', e => { if (e.persisted && ouvert && !(history.state && history.state.essai)) {
    ouvert = false; jeton++; nettoyer(); } });
  dlg.addEventListener('cancel', e => { e.preventDefault(); fermer(); });
  dlg.addEventListener('click', e => { if (e.target === dlg) fermer(); });
  addEventListener('popstate', () => { if (ouvert) fermer(true); });
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href*="/demo/"], [data-essai]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const k = a.dataset.essai || (a.getAttribute('href').match(/^(?:\/[a-z]{2})?\/demo\/([\w-]+)\//) || [])[1];
    // source du mouvement : l'image de la carte touchée si elle en a une, sinon le bouton lui-même
    const sec = a.closest('section'), src = a.querySelector('.media,img,video') || a.closest('.card,.tuile,.ecran') || (sec && sec.querySelector('.media,.ecran')) || a;
    if (k && ouvrir(k, src)) { e.preventDefault(); document.body.classList.remove('menu'); }
  });
})();

// barre du bas (téléphone) : une pastille glisse sous le bouton touché dès le contact du doigt (pointerdown, sans
// attendre le clic ni le chargement de la page suivante), puis reste sur la rubrique où l'on se trouve
{
  const dock = document.querySelector('.dock');
  if (dock) {
    const sel = document.createElement('i'); sel.className = 'sel'; sel.setAttribute('aria-hidden', 'true'); dock.prepend(sel);
    const liens = [...dock.querySelectorAll('a')];
    const placer = (a, doux = true) => {
      if (!a) { sel.style.opacity = 0; liens.forEach(x => x.removeAttribute('aria-current')); return; }
      if (!doux) sel.style.transition = 'none';
      // offsetLeft compte déjà la marge intérieure de la barre : la pastille tombe pile sous le bouton
      sel.style.width = a.offsetWidth + 'px'; sel.style.transform = `translateX(${a.offsetLeft}px)`; sel.style.opacity = 1;
      liens.forEach(x => x.toggleAttribute('aria-current', x === a));
      if (!doux) { sel.offsetWidth; sel.style.transition = ''; }
    };
    const page = location.pathname.replace(/^\/(en|es|de|it)(?=\/)/, ''), lien = h => liens.find(a => a.getAttribute('href').endsWith(h));
    let real = false;
    const ici = () => document.documentElement.classList.contains('essai-ouvert') ? dock.querySelector('a.e')
      : page.startsWith('/tarifs') ? lien('/tarifs/')
      : page.startsWith('/realisations') ? lien('/realisations/') : null;
    const sec = document.getElementById('realisations');
    if (sec && page === '/') new IntersectionObserver(es => es.forEach(e => { real = e.isIntersecting; placer(ici()); }), { rootMargin: '-40% 0px -40% 0px' }).observe(sec);
    let retour;
    dock.addEventListener('pointerdown', e => { const a = e.target.closest('a'); if (!a) return; clearTimeout(retour); placer(a);
      if (a.classList.contains('d') || false) retour = setTimeout(() => placer(ici()), 1400); });
    new MutationObserver(() => placer(ici())).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    addEventListener('pageshow', () => placer(ici(), false));
    // la pastille de la rubrique est déjà dessinée par la page ; le script la reprend au même endroit, sans glisser
    requestAnimationFrame(() => { placer(ici(), false); dock.classList.add('pret'); });
    if (document.fonts) document.fonts.ready.then(() => placer(ici(), false));
    addEventListener('resize', () => placer(ici(), false));
  }
}

// question rapide (13/12) : le site n'envoie rien lui-même ; la messagerie du visiteur s'ouvre avec la question écrite
for (const f of document.querySelectorAll('form.qr')) {
  const t = f.querySelector('textarea'), mail = f.dataset.mail, copie = f.querySelector('.qr-copie');
  const ajuster = () => { if (CSS.supports('field-sizing', 'content')) return; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, innerHeight * .4) + 'px'; };
  t.addEventListener('input', ajuster);
  t.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) f.requestSubmit(); });
  f.addEventListener('submit', e => {
    e.preventDefault(); const q = t.value.trim(); if (!q) { t.focus(); return; }
    const ty = f.querySelector('input[name=type]:checked');
    location.href = `mailto:${mail}?subject=${encodeURIComponent(ty ? 'Demande : ' + ty.value : 'Question depuis le site')}&body=${encodeURIComponent(q + '\n\n(Page : ' + document.title + ')')}`;
    f.classList.add('envoye');
  });
  // une offre touchée : l'exemple du champ s'adapte et l'on peut écrire tout de suite (souris ; au doigt, pas de clavier
  // qui surgit sans qu'on l'ait demandé)
  f.querySelectorAll('input[name=type]').forEach(r => r.addEventListener('change', () => { t.placeholder = r.dataset.ex;
    if (matchMedia('(pointer: fine)').matches && !t.value) t.focus({ preventScroll: true }); }));
  if (copie) copie.addEventListener('click', () => { (navigator.clipboard ? navigator.clipboard.writeText(mail) : Promise.reject()).then(() => { copie.textContent = gkT('Adresse copiée'); }, () => { copie.textContent = mail; }); });
}

// fenêtre « maquette d'essai gratuite » (13/12 au soir, Teddy : « que le pop-up atterrisse au milieu d'un défilement,
// attire fortement avec une phrase d'accroche, le fond devient flou et la fenêtre donne envie ») : au milieu de la page,
// une seule fois par visite, la fenêtre se pose au centre sur un fond flouté ; fermée, elle devient une pastille en bas à
// droite qui la rouvre. Jamais par-dessus le menu, la fenêtre de démo ni le formulaire du bas ; plus rien après envoi.
(() => {
  const r = document.getElementById('relance'); if (!r) return;
  const S = sessionStorage, p = r.querySelector('.rl-p'), f = r.querySelector('.rl-f'), champ = f.querySelector('input');
  const c = r.querySelector('.rl-c'), v = r.querySelector('.rl-v video'), html = document.documentElement;
  const doigt = matchMedia('(pointer: coarse)').matches;
  if (localStorage.getItem('rl-fait')) return;
  r.hidden = false;
  let avant = null;
  const ouvrir = auto => { if (html.classList.contains('essai-ouvert') || document.body.classList.contains('menu')) return false;
    avant = document.activeElement; r.classList.remove('reduit'); r.classList.add('ouvert'); html.classList.add('rl-ouvert');
    p.setAttribute('aria-expanded', 'true'); S.setItem('rl-vue', '1');
    if (v && !v.src && v.dataset.src) v.src = v.dataset.src; if (v) v.play().catch(() => {});
    // 14/12 (Teddy : « faut pas ennuyer le client ») : au doigt, pas de clavier qui surgit tout seul ; au clavier, le champ reste prêt
    if (!doigt) setTimeout(() => champ.focus({ preventScroll: true }), auto ? 700 : 350); return true; };
  const fermer = () => { if (!r.classList.contains('ouvert')) return; r.classList.remove('ouvert'); r.classList.add('reduit'); html.classList.remove('rl-ouvert');
    p.setAttribute('aria-expanded', 'false'); if (v) v.pause(); if (avant && avant.focus && avant !== document.body) avant.focus({ preventScroll: true }); };
  if (S.getItem('rl-vue')) r.classList.add('reduit');
  r.querySelector('.rl-x').addEventListener('click', fermer);
  r.querySelector('.rl-fond').addEventListener('click', fermer);
  p.addEventListener('click', () => ouvrir(false));
  addEventListener('keydown', e => { if (!r.classList.contains('ouvert')) return;
    if (e.key === 'Escape') fermer();
    if (e.key === 'Tab') { const z = [...c.querySelectorAll('button, input, a[href]')].filter(x => x.offsetParent); const a = z[0], b = z[z.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); } } });
  f.addEventListener('submit', e => { e.preventDefault(); const q = champ.value.trim(); if (!q) return champ.focus();
    // 20/12 (Teddy : on garde la maquette d'essai) : la fenêtre remplit le formulaire de devis de la page
    const dv = document.getElementById('devis'), choix = dv && dv.querySelector('input[name=type][data-prefixe]');
    if (choix) { choix.checked = true; dv.elements.projet.value = q; choix.dispatchEvent(new Event('change', { bubbles: true })); fermer();
      const cible = document.getElementById('contact') || dv; cible.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); } });
  // déclenchement : à la moitié de la page (au milieu du défilement), au plus tôt 8 s après l'arrivée, une fois par visite
  // 14/12 : jamais au milieu d'un geste (la page se figeait sous le doigt) : elle attend que le doigt soit levé et que la page
  // soit immobile depuis 450 ms ; un glissé sur le fond flouté la range en pastille et le défilement continue
  const t0 = performance.now(); let calme = 0, pose = false;
  addEventListener('touchstart', () => { pose = true; clearTimeout(calme); }, { passive: true });
  addEventListener('touchend', () => { pose = false; }, { passive: true });
  // jamais d'interruption sur « Votre projet » (le client est en train d'envoyer) ni sur « L'agence »
  const calmes = document.querySelector('#vp,.ag');
  const essayer = () => { if (S.getItem('rl-vue') || pose || calmes) return;
    if (performance.now() - t0 < 8000 || html.classList.contains('fin-vue')) return;
    if (scrollY > (html.scrollHeight - innerHeight) * .45) ouvrir(true); };
  // la pastille, au doigt, s'efface pendant le défilement (elle masquait des boutons) et revient dès que la page s'arrête
  // Ne pas faire revenir la pastille au-dessus des commandes du contenu.
  const verifierPlace = () => {
    if (!r.classList.contains('reduit')) return;
    const x = p.getBoundingClientRect();
    const occupe = [...document.querySelectorAll('main .btn, main .tabs, main .sv-c, main summary, main .opt button')].some(el => {
      const b = el.getBoundingClientRect();
      return b.width && b.bottom > x.top - 22 && b.top < x.bottom + 8 && b.right > x.left && b.left < x.right;
    });
    r.classList.toggle('rl-occupe', occupe);
  };
  let range = 0;
  const replacer = () => {
    clearTimeout(range);
    range = setTimeout(() => { verifierPlace(); r.classList.remove('rl-file'); }, doigt ? 650 : 200);
  };
  addEventListener('resize', replacer);
  addEventListener('load', replacer);
  new MutationObserver(changes => {
    if (r.classList.contains('reduit') && changes.some(e => !e.oldValue?.split(' ').includes('reduit'))) replacer();
  }).observe(r, { attributes:true, attributeOldValue:true, attributeFilter:['class'] });
  addEventListener('scroll', () => {
    if (r.classList.contains('reduit')) {
      if (doigt && !r.classList.contains('rl-file')) r.classList.add('rl-file');
      replacer();
    }
    if (S.getItem('rl-vue')) return; clearTimeout(calme); calme = setTimeout(essayer, 450); }, { passive: true });
  // sur téléphone la fenêtre couvre presque tout l'écran : un glissé franc, sur le fond comme sur la fenêtre, la range
  let y0 = null;
  r.addEventListener('touchstart', e => { y0 = r.classList.contains('ouvert') && e.target !== champ ? e.touches[0].clientY : null; }, { passive: true });
  r.addEventListener('touchmove', e => { if (y0 !== null && Math.abs(e.touches[0].clientY - y0) > 40) { y0 = null; fermer(); } }, { passive: true });
  new MutationObserver(() => { if (html.classList.contains('essai-ouvert')) fermer(); }).observe(html, { attributes: true, attributeFilter: ['class'] });
})();

// grand nom du pied de page (13/12) : les lettres montent quand on arrive en bas, le reflet ne tourne qu'à l'écran
for (const ft of document.querySelectorAll('.ft')) {
  const w = ft.querySelector('.ft-w'); if (!w) continue;
  const lettres = [...w.querySelectorAll('span')];
  // taille ajustée à la largeur réelle du bloc (13/12 au soir : sur grand écran le Q et le k étaient coupés) : on mesure
  // le mot à 100 px puis on le porte à 96 % de la place disponible
  const ajuster = () => { w.style.fontSize = '100px'; const cs = getComputedStyle(w);
    const place = w.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const large = lettres.reduce((s, l) => s + l.offsetWidth + parseFloat(getComputedStyle(l).marginLeft) + parseFloat(getComputedStyle(l).marginRight), 0);
    w.style.fontSize = (100 * place * .96 / large).toFixed(2) + 'px'; };
  const poser = () => { ajuster(); const W = lettres.reduce((m, l) => Math.max(m, l.offsetLeft + l.offsetWidth), 0) - lettres[0].offsetLeft;
    lettres.forEach(l => { l.style.setProperty('--x', (l.offsetLeft - lettres[0].offsetLeft) + 'px'); l.style.setProperty('--w', W + 'px'); }); };
  if (document.fonts) document.fonts.ready.then(poser); else poser();
  addEventListener('resize', poser);
  new IntersectionObserver(es => es.forEach(e => { ft.classList.toggle('joue', e.isIntersecting); if (e.isIntersecting) ft.classList.add('vu'); }), { rootMargin: '0px 0px -12% 0px' }).observe(w);
}

// tarifs (13/12, Teddy : « on doit voir les offres d'un coup d'œil ») : les options de chaque formule se replient derrière
// un bouton ; elles restent ouvertes si l'une d'elles est déjà cochée
for (const o of document.querySelectorAll('.tarifs .offre .opt')) {
  const n = o.querySelectorAll(':scope > label').length; if (n < 2) continue;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'opt-b';
  b.innerHTML = '<span>' + gkT('Ajouter des options') + '</span><small>' + n + '</small><i aria-hidden="true"></i>';
  const ouvrir = v => { b.setAttribute('aria-expanded', v); o.classList.toggle('replie', !v); };
  ouvrir(!!o.querySelector('input:checked')); o.before(b);
  b.addEventListener('click', () => ouvrir(b.getAttribute('aria-expanded') !== 'true'));
}

const calmeUi = matchMedia('(prefers-reduced-motion: reduce)');

// FAQ (13/12, Teddy : « quand on déplie une question, que ce soit bien motion design ») : la réponse s'ouvre en douceur,
// son texte monte et se précise ; elle se referme de même ; une seule question ouverte à la fois
for (const d of document.querySelectorAll('details.faq-q')) {
  const s = d.querySelector('summary'), r = d.querySelector('.faq-r'), p = r && r.querySelector('p');
  if (!r || !p) continue;
  const fermer = q => { const rr = q.querySelector('.faq-r'), pp = rr.querySelector('p'); q.classList.add('ferme');
    q._a = rr.animate([{ height: rr.offsetHeight + 'px' }, { height: '0px' }], { duration: 420, easing: 'cubic-bezier(.65,0,.35,1)' });
    pp.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-6px)' }], { duration: 240, easing: 'ease-in', fill: 'forwards' });
    q._a.onfinish = () => { q.open = false; q.classList.remove('ferme'); pp.getAnimations().forEach(a => a.cancel()); q._a = null; }; };
  s.addEventListener('click', e => {
    if (calmeUi.matches) return;
    e.preventDefault();
    if (d._a) { d._a.onfinish = null; d._a.cancel(); d._a = null; }
    if (d.open && !d.classList.contains('ferme')) return fermer(d);
    d.classList.remove('ferme'); d.open = true;
    d.parentElement.querySelectorAll('details.faq-q[open]').forEach(q => { if (q !== d && !q.classList.contains('ferme')) fermer(q); });
    const h = r.scrollHeight;
    d._a = r.animate([{ height: '0px' }, { height: h + 'px' }], { duration: 560, easing: 'cubic-bezier(.22,1,.36,1)' });
    d._a.onfinish = () => { d._a = null; };
    p.animate([{ opacity: 0, transform: 'translateY(14px)', filter: 'blur(6px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
      { duration: 620, delay: 70, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
  });
}

// Sélecteurs de projets et Standard / Ultra : suivre la sélection réelle.
// Une transition CSS interrompue repart de la position affichée.
for (const g of document.querySelectorAll('.cat .tabs, .offre.visite .seg')) {
  const tabs = g.classList.contains('tabs'), bs = [...g.querySelectorAll('button')];
  const attr = tabs ? 'aria-selected' : 'aria-pressed';
  const i = document.createElement('i');
  i.className = tabs ? 'tab-i' : 'seg-i'; i.setAttribute('aria-hidden', 'true');
  g.prepend(i); g.classList.add('glisse');
  const poser = () => {
    const b = bs.find(x => x.getAttribute(attr) === 'true');
    if (!b) return;
    i.style.transform = 'translateX(' + b.offsetLeft + 'px)';
    i.style.width = b.offsetWidth + 'px';
    if (tabs) bs.forEach(x => x.tabIndex = x === b ? 0 : -1);
  };
  poser();
  new MutationObserver(poser).observe(g, {subtree:true, attributes:true, attributeFilter:[attr]});
  const ro = new ResizeObserver(poser); bs.forEach(b => ro.observe(b));
  if (tabs) g.addEventListener('keydown', e => {
    const k = bs.indexOf(e.target), n = bs.length;
    const dest = {ArrowLeft:(k+n-1)%n, ArrowRight:(k+1)%n, Home:0, End:n-1}[e.key];
    if (k < 0 || dest === undefined) return;
    e.preventDefault(); bs[dest].focus({preventScroll:true}); bs[dest].click();
  });
}

// demande de fin de page (13/12) : le site n'envoie rien lui-même ; la messagerie du visiteur s'ouvre avec la demande
// rédigée, champ par champ ; un champ obligatoire vide est signalé à côté de lui
for (const f of document.querySelectorAll('form.dm')) {
  if (!f.dataset.mail) continue; // le formulaire de devis (#devis) est envoyé par tarifs/devis.js, pas par la messagerie
  const mail = f.dataset.mail, ok = f.querySelector('.dm-ok'), projet = f.elements.projet;
  const v = n => ((f.elements[n] && f.elements[n].value) || '').trim();
  const coches = n => [...f.querySelectorAll(`input[name=${n}]:checked`)].map(x => x.value).join(', ');
  f.querySelectorAll('input[name=type]').forEach(r => r.addEventListener('change', () => { if (r.dataset.ex) projet.placeholder = r.dataset.ex; }));
  f.addEventListener('input', e => { const c = e.target.closest('.dm-c'); if (c) c.classList.remove('manque'); });
  f.addEventListener('submit', e => {
    e.preventDefault();
    const manque = ['nom', 'email', 'projet'].map(n => f.elements[n]).find(c => !c.value.trim() || !c.checkValidity());
    if (manque) { manque.closest('.dm-c').classList.add('manque'); manque.focus();
      ok.textContent = manque.name === 'email' && manque.value.trim() ? 'Vérifiez votre adresse e-mail.' : 'Il manque : ' + manque.labels[0].firstChild.textContent.trim().toLowerCase() + '.'; return; }
    const offre = coches('type');
    const lignes = [['Offre', offre], ['Nom', v('nom')], ['E-mail', v('email')], ['Téléphone', v('tel')], ['Société', v('societe')],
      ['Le projet', v('lieu')], ['Où', v('ville')], ['Déjà prêt', coches('deja')], ['Pour quand', coches('quand')]].filter(l => l[1]).map(l => l[0] + ' : ' + l[1]);
    const corps = lignes.join('\n') + '\n\n' + v('projet') + '\n\n(Page : ' + document.title + ')';
    location.href = `mailto:${mail}?subject=${encodeURIComponent('Demande' + (offre ? ' : ' + offre : '') + ' · ' + v('nom'))}&body=${encodeURIComponent(corps)}`;
    ok.innerHTML = `Votre messagerie s’ouvre avec la demande, il ne reste qu’à l’envoyer. Rien ne s’ouvre ? Écrivez à <a href="mailto:${mail}">${mail}</a>.`;
  });
}

// la pastille « maquette d'essai gratuite » s'efface quand le formulaire ou le pied de page sont à l'écran
(() => {
  const fins = document.querySelectorAll('.demande, .end.pied'); if (!fins.length) return;
  const vus = new Set();
  const io = new IntersectionObserver(es => { es.forEach(e => e.isIntersecting ? vus.add(e.target) : vus.delete(e.target));
    document.documentElement.classList.toggle('fin-vue', vus.size > 0); });
  fins.forEach(x => io.observe(x));
})();
