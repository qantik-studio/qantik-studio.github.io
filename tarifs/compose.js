// « Simulez votre projet » (24/12/2026) : on choisit « Projet classique » ou « Grand projet », puis quelques questions donnent un prix de départ.
// Ce fichier tient le choix entre les deux et le parcours classique (#classique) ; le parcours des grands projets est dans simule.js (#simuler).
// Prix : ceux des pages de chaque service. La sélection est gardée à chaque clic et reprise par la page « Votre projet ». Aucun envoi ici.
(() => {
  const b = document.querySelector('#compose'), k = document.querySelector('#classique'); if (!b || !k) return;
  const T = window.gkT || (s => s), eur = window.gkE || (n => n + ' €'), calme = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = s => k.querySelector(s), $$ = s => [...k.querySelectorAll(s)], form = $('form'), resultat = $('.sg-r');
  const etapes = Object.fromEntries($$('fieldset').map(f => [f.dataset.e, f]));
  const coche = n => form.querySelector('[name=cl-' + n + ']:checked'), type = () => (coche('type') || {}).value || '';
  // un service compte s'il est coché et s'il va avec ce qu'on montre ; idem pour les précisions
  const va = (d, x) => d.dataset.pour.split(d.closest('[data-e=details],.sg-rc') ? '|' : ' ').includes(x);
  const services = () => $$('[name=cl-service]:checked').filter(i => va(i.closest('[data-pour]'), type()));
  const a = v => services().some(i => i.value === v), utile = d => services().some(i => va(d, i.value));
  const plus = v => { const i = form.querySelector('[name=cl-plus][value=' + v + ']'); return i.checked && utile(i.closest('[data-pour]')); };
  const bloc = c => $('.sg-n[data-cle=' + c + ']'), champ = c => bloc(c).querySelector('input');
  const nb = c => { const i = champ(c), n = Math.round(+i.value) || +i.min; return Math.min(+i.max, Math.max(+i.min, n)); };

  // les questions utiles à ce projet : une machine ou un site à suivre n'ont pas de « déjà construit ? »
  const ordre = () => ['type', 'etat', 'services', 'details'].filter(e => e === 'etat' ? !['machine', 'site'].includes(type())
    : e !== 'details' || !services().length || $$('[data-e=details] [data-pour]').some(utile));
  let ici = 'type';

  // ---- le calcul ----
  function lignes() {
    const l = []; services().forEach(i => {
      const v = i.value, p = +i.dataset.p, n = i.dataset.n;
      if (v === 'Faire le tour' && plus('photo')) l.push({ n: 'Tour à 360°, photoréaliste', p: 1390 });
      else if (v === 'Images' && plus('trois')) l.push({ n: 'Trois images 3D sur plans', p: 690 });
      else l.push({ n, p });
      const extra = (c, un, des, prix, base) => { const x = nb(c) - base; if (x > 0) l.push(prix ? { n: x > 1 ? des : un, x, p: prix * x } : { n: x > 1 ? des : un, x, p: 0, d: 1 }); };
      if (v === 'Présenter') extra('images', '{x} image 3D en plus', '{x} images 3D en plus', 90, 3);
      if (v === 'Faire visiter') extra('vues', '{x} vue à 360° en plus', '{x} vues à 360° en plus', 120, 5);
      if (v === 'Visite Standard') extra('pieces', '{x} pièce à visiter en plus', '{x} pièces à visiter en plus', 190, 1);
      // avec Ultra, le prix d'une pièce en plus est fixé au devis, comme sur sa page
      if (v === 'Visite Ultra') extra('pieces', '{x} pièce à visiter en plus', '{x} pièces à visiter en plus', 0, 1);
    });
    if (plus('suivi')) l.push({ n: 'Suivi professionnel', p: 0, m: 59 });
    return l;
  }
  const px = $('.sg-px'), prix = px.querySelector('b'); let affiche = 0, anim = 0;
  function compter(but) {
    cancelAnimationFrame(anim); const fin = () => { affiche = but; prix.textContent = eur(but); };
    if (but === affiche || calme.matches) return fin();
    const de = affiche, t0 = performance.now();
    const pas = t => { const q = Math.min(1, Math.max(0, (t - t0) / 650)); if (q === 1) return fin();
      affiche = Math.round((de + (but - de) * (1 - Math.pow(1 - q, 3))) / 10) * 10; prix.textContent = eur(affiche); anim = requestAnimationFrame(pas); };
    anim = requestAnimationFrame(pas);
  }
  const ecrire = (ul, l) => { ul.textContent = ''; l.forEach(x => { const li = document.createElement('li'), n = document.createElement('span'), p = document.createElement('span');
    n.textContent = T(x.n, { x: x.x }); p.textContent = x.d ? T('Sur devis') : x.m ? T('{p} / mois', { p: eur(x.m) }) : eur(x.p); li.append(n, p); ul.append(li); }); };

  // ---- tout remettre à jour après un choix ----
  function maj() {
    const ty = type(), l = lignes(), s = services(), fini = ici === 'fin';
    $$('.sg-o,.sg-cc,.sg-lm li').forEach(d => { d.hidden = !!ty && !va(d, ty); });
    $$('[data-e=details] [data-pour]').forEach(d => { d.hidden = !utile(d); });
    $('[data-e=services] .sg-ok').disabled = !s.length;
    const dernier = ordre().slice(-1)[0] === 'services'; $('[data-e=services] .sg-ok').textContent = T(dernier && s.length ? 'Voir mon résultat' : 'Continuer');
    px.hidden = !s.length; if (s.length) compter(l.reduce((n, x) => n + x.p, 0));
    const vl = $('.sg-vl'); ecrire(vl, l); vl.hidden = !s.length || fini; $('.sg-lm').hidden = !!s.length;
    if (fini) {
      ecrire($('.sg-li'), l); $$('.sg-rc li').forEach(d => { d.hidden = d.dataset.pour === 'Suivi' ? !plus('suivi') : !a(d.dataset.pour); if (d.dataset.pour === 'Faire le tour') { const t = d.querySelector('.sg-d'); if (t) t.hidden = plus('photo'); } });
      const dedans = ['Faire visiter', 'Visite Standard', 'Visite Ultra'].some(a), lieu = !['machine', 'site'].includes(ty), tour = va($('.sg-o:has([value="Faire le tour"])'), ty);
      $('[data-plus=visite]').hidden = !lieu || dedans; $('[data-plus=tour]').hidden = !lieu || !dedans || a('Faire le tour') || !tour;
    }
    const garde = { ici, type: ty, etat: (coche('etat') || {}).value || '', s: $$('[name=cl-service]:checked').map(i => i.value), plus: $$('[name=cl-plus]:checked').map(i => i.value), n: Object.fromEntries($$('.sg-n').map(d => [d.dataset.cle, nb(d.dataset.cle)])) };
    try { sessionStorage.setItem('gk-classique', JSON.stringify(garde)); } catch (e) {}
    ranger(l, s);
  }
  // pour la page « Votre projet » : une seule des trois formules, c'est elle ; sinon la demande part « À la carte », avec le détail
  let pret = false;
  function ranger(l, s, force) {
    const f = s.filter(i => ['Présenter', 'Faire le tour', 'Faire visiter'].includes(i.value)), nom = i => i.parentNode.querySelector('b').textContent;
    const infos = ['type', 'etat'].map(coche).filter(i => i && (i.name !== 'cl-etat' || ordre().includes('etat'))).map(i => ({ n: i.dataset.n, t: i.name === 'cl-etat' && i.value !== 'chantier' ? T(i.dataset.n) : nom(i) }));
    try {
      const avant = JSON.parse(sessionStorage.getItem('gk-projet')) || {};
      if (!force && avant.grand && !pret) return; // on revient d'une simulation de grand projet : elle reste en attente tant qu'on ne touche à rien
      if (s.length) sessionStorage.setItem('gk-projet', JSON.stringify({ page: location.pathname, formule: f.length === 1 ? f[0].value : '', valeurs: s.map(i => i.value), infos, choix: l }));
      else if (pret && !avant.grand) sessionStorage.removeItem('gk-projet');
    } catch (e) {}
  }

  // ---- une question à la fois ----
  function aller(e, doux) {
    ici = e; const o = ordre(), fini = e === 'fin', n = o.indexOf(e);
    Object.entries(etapes).forEach(([c, f]) => { f.hidden = c !== e; }); resultat.hidden = !fini; k.classList.toggle('sg-fini', fini);
    $('.sg-av').hidden = !n; $('.sg-no').textContent = fini ? T('Votre résultat') : T('Question {n} sur {m}', { n: n + 1, m: o.length });
    $('.sg-b i').style.width = (fini ? 100 : (n + 1) / (o.length + 1) * 100) + '%'; maj();
    if (doux) return;
    const cible = fini ? resultat.querySelector('h3') : etapes[e].querySelector('legend'); cible.focus({ preventScroll: true });
    const h = Math.min(form.getBoundingClientRect().top, fini ? px.getBoundingClientRect().top : 1e6), haut = (document.querySelector('#barre') || { offsetHeight: 0 }).offsetHeight + 24;
    if (h < haut || h > innerHeight * .6) scrollTo({ top: scrollY + h - haut, behavior: calme.matches ? 'instant' : 'smooth' });
  }
  const suivant = () => { const o = ordre(); aller(o[o.indexOf(ici) + 1] || 'fin'); };
  const retour = () => { const o = ordre(); aller(ici === 'fin' ? o[o.length - 1] : o[o.indexOf(ici) - 1] || 'type'); };

  function poser(c, n) { const i = champ(c); n = Math.min(+i.max, Math.max(+i.min, n)); i.value = n; const [m, p] = bloc(c).querySelectorAll('button'); m.disabled = n <= +i.min; p.disabled = n >= +i.max; }
  // Standard ou Ultra : cocher l'une décoche l'autre ; une machine ou un site à suivre n'ont qu'un service principal, déjà coché
  const seul = i => { if (i.dataset.seul && i.checked) $$('[data-seul]').forEach(x => { if (x !== i) x.checked = false; }); };
  form.addEventListener('submit', e => e.preventDefault());
  form.addEventListener('change', e => { const i = e.target; seul(i);
    if (i.name === 'cl-type') { const m = { machine: 'Machine', site: 'Tableau de bord' }[i.value]; if (m) $('[name=cl-service][value="' + m + '"]').checked = true; }
    maj(); });
  let toucher = false;
  form.addEventListener('pointerdown', e => { toucher = !!e.target.closest('.sg-c'); });
  form.addEventListener('keydown', e => { toucher = false; if (e.key === 'Enter' && e.target.matches('input[type=radio]') && e.target.checked) { e.preventDefault(); suivant(); } });
  // au doigt ou à la souris, choisir suffit ; au clavier, les flèches choisissent et Entrée continue
  form.addEventListener('click', e => { const i = e.target.closest('input[type=radio]'); if (!i || !e.detail && !toucher) return; toucher = false; setTimeout(suivant, calme.matches ? 0 : 220); });
  $$('.sg-ok').forEach(x => x.addEventListener('click', suivant)); $('.sg-av').addEventListener('click', retour); $('.sg-re').addEventListener('click', () => aller('services'));
  $$('.sg-n').forEach(d => { const c = d.dataset.cle, i = champ(c); poser(c, nb(c));
    d.querySelectorAll('button').forEach(x => x.addEventListener('click', () => { poser(c, nb(c) + +x.dataset.d); maj(); }));
    i.addEventListener('input', () => { if (i.value) maj(); }); i.addEventListener('blur', () => { poser(c, nb(c)); maj(); }); i.addEventListener('focus', () => i.select());
    i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); poser(c, nb(c)); suivant(); } }); });
  $('.sg-go').addEventListener('click', () => ranger(lignes(), services(), true));

  // petites vignettes du téléphone : l'affiche sans texte, dès le départ
  if (matchMedia('(max-width:599px)').matches) $$('video[data-m]').forEach(v => { v.poster = v.dataset.m.replace('.mp4', '.webp'); });
  // on retrouve ses réponses en revenant sur la page
  let g = null; try { g = JSON.parse(sessionStorage.getItem('gk-classique')); } catch (e) {}
  if (g) {
    ['type', 'etat'].forEach(n => { const i = g[n] && form.querySelector('[name=cl-' + n + '][value="' + CSS.escape(g[n]) + '"]'); if (i) i.checked = true; });
    $$('[name=cl-service]').forEach(i => { i.checked = (g.s || []).includes(i.value); }); $$('[name=cl-plus]').forEach(i => { i.checked = (g.plus || []).includes(i.value); });
    Object.entries(g.n || {}).forEach(([c, n]) => { if (bloc(c)) poser(c, n); });
  }
  // arrivé depuis la page d'un service : il est déjà coché
  else { const v = { presenter: 'Présenter', 'faire-le-tour': 'Faire le tour', 'faire-visiter': 'Faire visiter', 'visite-standard': 'Visite Standard', 'visite-ultra': 'Visite Ultra' }[(/\/tarifs\/([a-z-]+)\/$/.exec(document.referrer) || [])[1]];
    if (v && document.referrer.startsWith(location.origin)) $('[name=cl-service][value="' + v + '"]').checked = true; }
  const o0 = ordre(); aller(g && type() && (g.ici === 'fin' ? services().length : o0.includes(g.ici)) ? g.ici : 'type', true); pret = true;
  addEventListener('pageshow', e => { if (e.persisted) maj(); }); // retour après un envoi : la sélection affichée redevient la sélection envoyée
  // la fenêtre « maquette d'essai » ne s'ouvre pas toute seule sur quelqu'un qui simule
  k.addEventListener('change', () => { try { sessionStorage.setItem('rl-vue', '1'); } catch (e) {} }, { once: true });

  // ---- « Projet classique » ou « Grand projet » : un seul parcours à la fois. Un lien vers #simuler ou #compose choisit aussi. ----
  const simu = document.querySelector('#simuler'), modes = [...b.querySelectorAll('input[name=cp-mode]')];
  const mode = m => { const gd = m === 'grand'; modes.forEach(i => { i.checked = i.value === m; }); k.hidden = gd; if (simu) simu.hidden = !gd; try { sessionStorage.setItem('gk-mode', m); } catch (e) {} };
  const vise = h => h === '#simuler' ? 'grand' : h === '#compose' ? 'classique' : '';
  if (simu && modes.length) {
    let garde = ''; try { garde = sessionStorage.getItem('gk-mode'); } catch (e) {}
    const nav = performance.getEntriesByType('navigation')[0], neuf = !nav || nav.type === 'navigate', v = vise(location.hash);
    mode((neuf && v) || garde || v || 'classique');
    if (neuf && v === 'grand') { const y = () => simu.scrollIntoView({ block: 'start', behavior: 'instant' }); y(); addEventListener('load', y, { once: true }); }
    modes.forEach(i => i.addEventListener('change', () => mode(i.value)));
    document.addEventListener('click', e => { const l = e.target.closest('a[href="#simuler"],a[href="#compose"]'); if (l && !l.closest('.dots')) mode(vise(l.hash)); }, true);
    addEventListener('hashchange', () => { const m = vise(location.hash); if (m) mode(m); });
  }
  // « En savoir plus » ouvre la page complète dans le même onglet ; retour.js y affiche « Retour à mon projet ».
  // On retient la page, le lien touché et sa hauteur à l'écran : au retour, la sélection et l'endroit sont les mêmes.
  const lire = () => { try { return JSON.parse(sessionStorage.getItem('gk-retour')); } catch (e) { return null; } };
  document.addEventListener('click', e => {
    const l = e.target.closest('#classique .cp-sv,#classique .cp-tous,#promoteurs .g-voir'); if (!l) return;
    try { sessionStorage.setItem('rl-vue', '1'); sessionStorage.setItem('gk-retour', JSON.stringify({ page: location.pathname, lien: l.getAttribute('href'),
      zone: l.closest('#classique') ? 'compose' : 'promoteurs', y: Math.round(l.getBoundingClientRect().top), cle: window.navigation && navigation.currentEntry ? navigation.currentEntry.key : '' })); } catch (e) {}
  });
  const revenir = () => {
    const g = lire(); try { sessionStorage.removeItem('gk-retour'); } catch (e) {}
    if (!g || !g.va || g.page !== location.pathname) return;
    const l = [...document.querySelectorAll((g.zone === 'compose' ? '#classique a' : '#promoteurs .g-voir') + '[href="' + CSS.escape(g.lien) + '"]')].find(x => x.getClientRects().length); if (!l) return;
    let bouge = false; const stop = () => { bouge = true; };
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(n => addEventListener(n, stop, { once: true, passive: true }));
    const place = () => { if (!bouge) { const d = l.getBoundingClientRect().top - g.y; if (Math.abs(d) > 1) scrollTo({ top: scrollY + d, behavior: 'instant' }); } };
    place(); requestAnimationFrame(place); addEventListener('load', place); [120, 400, 900].forEach(n => setTimeout(place, n));
  };
  revenir(); addEventListener('pageshow', e => { if (e.persisted) revenir(); });
})();
