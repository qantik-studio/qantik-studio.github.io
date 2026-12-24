// « Simulez votre grand projet » (24/12/2026) : cinq questions, un niveau et un prix de départ. Aucun envoi ici :
// le résultat est gardé dans l'onglet (sessionStorage « gk-projet ») et repris par la page « Votre projet ».
// Règles : les limites et les prix affichés sur /tarifs/grands-projets/. On ne propose jamais moins que ce qui est demandé.
(() => {
  const b = document.querySelector('#simuler'); if (!b) return;
  const $ = s => b.querySelector(s), $$ = s => [...b.querySelectorAll(s)], T = window.gkT || (s => s), eur = window.gkE || (n => n + ' €');
  const NOMS = ['Essentiel', 'Commercialisation', 'Signature'], PRIX = [3490, 4990, 7990], LOTS = [15, 30, 50], MODELES = [2, 4, 6], BATIMENTS = [1, 2, 3], ETAGES = [0, 6, 10];
  const PLUS = { page: 1, tri: 1, film: 2, drone: 2, qualite: 2, suivi: 0 }, ORDRE = ['type', 'etat', 'taille', 'dedans', 'plus'];
  const UNITE = { maisons: 'maisons', immeuble: 'logements', tour: 'lots', immeubles: 'logements', camping: 'hébergements', hotel: 'espaces', entreprise: 'espaces', quartier: 'logements' };
  const DEPART = { maisons: [12, 2, 1], immeuble: [12, 1, 1], tour: [15, 1, 1], immeubles: [24, 1, 2], camping: [20, 2, 1], hotel: [6, 1, 1], entreprise: [6, 1, 1], quartier: [60, 1, 4] };
  const form = $('form'), etapes = Object.fromEntries(ORDRE.map(k => [k, $('[data-e=' + k + ']')])), resultat = $('.sg-r'), calme = matchMedia('(prefers-reduced-motion: reduce)');
  let ici = 0, vu = 0; // question affichée, question la plus loin déjà atteinte

  const choix = n => form.querySelector('[name=sg-' + n + ']:checked'), val = n => { const c = choix(n); return c ? c.value : ''; };
  const bloc = k => $('.sg-n[data-cle=' + k + ']'), actif = k => bloc(k).dataset.pour.split(' ').includes(k === 'pieces' ? val('dedans') : val('type'));
  const nb = k => { const i = bloc(k).querySelector('[type=number]'), n = Math.round(+i.value) || +i.min; return Math.min(+i.max, Math.max(+i.min, n)); };

  // ---- le calcul : chaque réponse demande un niveau minimum, le plus haut l'emporte ----
  const rang = (n, limites) => { const i = limites.findIndex(l => n <= l); return i < 0 ? 3 : i; };
  function calcul(jusque) {
    const r = []; const demande = (niv, texte, fr) => r.push({ niv, texte, fr }), ty = val('type'); let lots = 0, sup = 0, pieces = 0, devis = false;
    // un camping, un hôtel ou un domaine : jamais moins que Commercialisation, comme sur la page des grands projets
    if (ty === 'camping' || ty === 'hotel') demande(1, choix('type').parentNode.querySelector('b').textContent, choix('type').dataset.n);
    // plusieurs immeubles : deux bâtiments au moins, donc jamais Essentiel, même avant la question sur la taille
    if (ty === 'immeubles' && jusque < 3) demande(1, choix('type').parentNode.querySelector('b').textContent, 'Plusieurs immeubles');
    if (ty === 'quartier') demande(3, choix('type').parentNode.querySelector('b').textContent, 'Un quartier');
    if (jusque > 2) {
      lots = nb('lots');
      if (actif('modeles')) { const n = nb('modeles'); demande(rang(n, MODELES), T(n > 1 ? '{n} modèles' : '{n} modèle', { n }), n + ' modèles'); }
      if (actif('batiments')) { const n = nb('batiments'); demande(rang(n, BATIMENTS), T(n > 1 ? '{n} bâtiments' : '{n} bâtiment', { n }), n + ' bâtiments'); }
      if (actif('etages') && nb('batiments') > 1) { const n = nb('etages'); demande(rang(n, ETAGES), T('{n} étages', { n }), n + ' étages'); }
    }
    if (jusque > 3) {
      const d = choix('dedans'), v = val('dedans'); if (d) demande(v === 'deux' ? 2 : v === 'un' ? 1 : 0, d.parentNode.querySelector('b').textContent, d.dataset.n);
      if (v === 'un' || v === 'deux') { pieces = Math.max(0, nb('pieces') - 5) * (v === 'deux' ? 2 : 1); if (pieces > 3) { devis = true; pieces = 3; } }
    }
    if (jusque > 4) form.querySelectorAll('[name=sg-plus]:checked').forEach(c => demande(PLUS[c.value], c.parentNode.querySelector('b').textContent, c.dataset.n));
    let niv = r.reduce((m, x) => Math.max(m, x.niv), 0);
    // cinq lots de plus au maximum se prennent en option, sans changer de niveau
    if (lots && niv < 3) { let k = niv; while (k < 3 && lots > LOTS[k] + 5) k++; niv = k; if (k < 3) sup = Math.max(0, lots - LOTS[k]);
      const u = UNITE[ty]; r.unshift({ niv: k < 3 && lots <= (LOTS[k - 1] || 0) + 5 ? -1 : k, texte: T('{n} ' + u, { n: lots }), fr: lots + ' ' + u }); }
    const suivi = jusque > 4 && !!form.querySelector('[value=suivi]:checked') && niv < 2;
    const lignes = niv > 2 ? [] : [{ n: NOMS[niv], p: PRIX[niv] }];
    if (niv < 3 && sup) lignes.push({ n: sup > 1 ? '{x} lots en plus' : '{x} lot en plus', x: sup, p: 50 * sup });
    if (niv < 3 && pieces) lignes.push({ n: pieces > 1 ? '{x} pièces à visiter en plus' : '{x} pièce à visiter en plus', x: pieces, p: 120 * pieces });
    if (niv < 3 && devis) lignes.push({ n: 'Autres pièces à visiter', p: 0, d: 1 });
    if (suivi) lignes.push({ n: 'Suivi professionnel', p: 0, m: 59 });
    return { niv, lignes, total: lignes.reduce((s, l) => s + l.p, 0), pourquoi: r.filter(x => x.niv === niv && niv > 0).map(x => x.texte),
      grand: ty === 'quartier' || lots > 100 || (jusque > 2 && actif('batiments') && nb('batiments') > 5) };
  }

  // ---- le prix, qui monte et descend ----
  const px = $('.sg-px'), prix = px.querySelector('b'); let affiche = 0, anim = 0;
  function compter(but) {
    cancelAnimationFrame(anim); const fin = () => { affiche = but; prix.textContent = eur(but); };
    if (but === affiche || calme.matches) return fin();
    const de = affiche || 0, t0 = performance.now();
    const pas = t => { const k = Math.min(1, Math.max(0, (t - t0) / 650)); if (k === 1) return fin();
      affiche = Math.round((de + (but - de) * (1 - Math.pow(1 - k, 3))) / 10) * 10; prix.textContent = eur(affiche); anim = requestAnimationFrame(pas); };
    anim = requestAnimationFrame(pas);
  }
  function montrerPrix() {
    px.hidden = !val('type'); if (px.hidden) return;
    const c = calcul(Math.max(vu, ici) + 1), sur = c.niv > 2; $$('.sg-lm li').forEach((l, i) => l.classList.toggle('ici', i === c.niv)); px.classList.toggle('sg-sur', sur);
    $('.sg-pn').textContent = T(sur ? 'Sur mesure' : NOMS[c.niv]);
    if (sur) { cancelAnimationFrame(anim); affiche = 0; prix.textContent = T('Sur devis'); } else compter(c.total);
  }

  // ---- les champs utiles à ce type de projet ----
  function adapter(neuf) {
    const ty = val('type');
    $$('.sg-n').forEach(d => { const k = d.dataset.cle, cle = k === 'pieces' ? val('dedans') : ty; d.hidden = !actif(k) || (k === 'etages' && nb('batiments') < 2);
      d.querySelectorAll('label span').forEach(s => { s.hidden = s.dataset.pour !== cle; }); });
    if (neuf && DEPART[ty]) ['lots', 'modeles', 'batiments'].forEach((k, i) => poser(k, DEPART[ty][i]));
    $('.sg-pi').hidden = !['un', 'deux'].includes(val('dedans'));
    etapes.dedans.querySelector('.sg-ok').hidden = !val('dedans');
  }
  function poser(k, n) { const i = bloc(k).querySelector('[type=number]'), g = bloc(k).querySelector('[type=range]'); n = Math.min(+i.max, Math.max(+i.min, n)); i.value = n; if (g) { g.value = n; g.style.setProperty('--k', Math.min(100, (n - g.min) / (g.max - g.min) * 100) + '%'); }
    const [m, p] = bloc(k).querySelectorAll('button'); m.disabled = n <= +i.min; p.disabled = n >= +i.max; }

  // ---- une question à la fois ----
  function aller(n, doux) {
    ici = n; vu = Math.max(vu, Math.min(n, 4)); const fini = n > 4;
    ORDRE.forEach((k, i) => { etapes[k].hidden = i !== n; }); resultat.hidden = !fini;
    $('.sg-av').hidden = !n; $('.sg-no').textContent = fini ? T('Votre résultat') : T('Question {n} sur {m}', { n: n + 1, m: 5 });
    $('.sg-b i').style.width = (fini ? 100 : (n + 1) / 6 * 100) + '%'; b.classList.toggle('sg-fini', fini);
    if (fini) conclure(); montrerPrix(); garder();
    if (doux) return;
    const cible = fini ? resultat.querySelector('[data-niv]:not([hidden]) h3') : etapes[ORDRE[n]].querySelector('legend');
    cible.focus({ preventScroll: true }); const h = Math.min(form.getBoundingClientRect().top, fini ? px.getBoundingClientRect().top : 1e6), haut = (document.querySelector('#barre') || { offsetHeight: 0 }).offsetHeight + 24;
    if (h < haut || h > innerHeight * .6) scrollTo({ top: scrollY + h - haut, behavior: calme.matches ? 'instant' : 'smooth' });
  }
  function conclure() {
    const c = calcul(5); resultat.querySelectorAll('[data-niv]').forEach(d => { d.hidden = +d.dataset.niv !== c.niv; });
    const ul = $('.sg-li'); ul.textContent = ''; ul.hidden = c.lignes.length < 2;
    c.lignes.forEach(l => { const li = document.createElement('li'), a = document.createElement('span'), p = document.createElement('span'); a.textContent = T(l.n, { x: l.x });
      p.textContent = l.d ? T('Sur devis') : l.m ? T('{p} / mois', { p: eur(l.m) }) : eur(l.p); li.append(a, p); ul.append(li); });
    const po = $('.sg-po'); po.hidden = !c.pourquoi.length || c.niv > 2; po.querySelector('span').textContent = c.pourquoi.join(' · ');
    $('.sg-dix').hidden = !c.grand; $('.sg-nt').hidden = c.niv > 2; const voir = $('.sg-vo'); voir.hidden = c.niv > 2;
    if (c.niv < 3) voir.setAttribute('href', voir.getAttribute('href').replace(/[^/]+\/$/, NOMS[c.niv].toLowerCase() + '/'));
  }

  // ---- mémoire de l'onglet : on retrouve ses réponses en revenant sur la page ----
  function garder() { try { sessionStorage.setItem('gk-simu', JSON.stringify({ ici, vu, type: val('type'), etat: val('etat'), dedans: val('dedans'), plus: [...form.querySelectorAll('[name=sg-plus]:checked')].map(c => c.value),
    n: Object.fromEntries($$('.sg-n').map(d => [d.dataset.cle, nb(d.dataset.cle)])) })); } catch (e) {} }
  function reprendre() {
    let g = null; try { g = JSON.parse(sessionStorage.getItem('gk-simu')); } catch (e) {} if (!g || !g.type) return false;
    ['type', 'etat', 'dedans'].forEach(k => { const c = g[k] && form.querySelector('[name=sg-' + k + '][value="' + CSS.escape(g[k]) + '"]'); if (c) c.checked = true; });
    form.querySelectorAll('[name=sg-plus]').forEach(c => { c.checked = (g.plus || []).includes(c.value); }); Object.entries(g.n || {}).forEach(([k, n]) => bloc(k) && poser(k, n));
    adapter(); vu = Math.min(4, g.vu || 0); aller(Math.min(5, g.ici || 0), true); return true;
  }

  // ---- gestes ----
  const suivant = () => aller(ici + 1);
  form.addEventListener('submit', e => e.preventDefault());
  form.addEventListener('change', e => {
    if (e.target.name === 'sg-type') { adapter(true); vu = ici; } else if (e.target.name === 'sg-dedans') adapter();
    montrerPrix(); garder();
  });
  // au doigt ou à la souris, choisir suffit ; au clavier, les flèches choisissent et Entrée continue
  form.addEventListener('click', e => {
    const i = e.target.closest('input[type=radio]'); if (!i || !e.detail && !toucher) return; toucher = false;
    if (i.name === 'sg-type' || i.name === 'sg-etat' || (i.name === 'sg-dedans' && ['piece', 'rien'].includes(i.value))) setTimeout(suivant, calme.matches ? 0 : 220);
  });
  let toucher = false; form.addEventListener('pointerdown', e => { toucher = !!e.target.closest('.sg-c'); }); form.addEventListener('keydown', e => { toucher = false;
    if (e.key === 'Enter' && e.target.matches('input[type=radio]') && e.target.checked) { e.preventDefault(); suivant(); } });
  $$('.sg-ok').forEach(x => x.addEventListener('click', suivant)); $('.sg-av').addEventListener('click', () => aller(ici - 1));
  $$('.sg-n').forEach(d => { const k = d.dataset.cle, i = d.querySelector('[type=number]'), g = d.querySelector('[type=range]'), apres = () => { if (k === 'batiments') adapter(); montrerPrix(); garder(); };
    d.querySelectorAll('button').forEach(x => x.addEventListener('click', () => { poser(k, nb(k) + +x.dataset.d); apres(); }));
    if (g) g.addEventListener('input', () => { poser(k, +g.value); apres(); });
    i.addEventListener('input', () => { if (g) { g.value = nb(k); g.style.setProperty('--k', Math.min(100, (nb(k) - g.min) / (g.max - g.min) * 100) + '%'); } if (i.value) apres(); });
    i.addEventListener('blur', () => { poser(k, nb(k)); apres(); }); i.addEventListener('focus', () => i.select());
    i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); poser(k, nb(k)); suivant(); } }); });

  // « Envoyer ma simulation » : le niveau, le prix et les réponses partent avec la demande
  $('.sg-go').addEventListener('click', () => {
    const c = calcul(5), t = choix('type'), e = choix('etat'), d = choix('dedans'), infos = [], dire = (n, x) => infos.push({ n, t: x }), nom = i => i.parentNode.querySelector('b').textContent;
    if (t) dire(t.dataset.n, nom(t)); if (e) dire(e.dataset.n, e.value === 'chantier' ? nom(e) : T(e.dataset.n));
    ['lots', 'modeles', 'batiments', 'etages'].forEach(k => { if (bloc(k).hidden) return; const n = nb(k), m = k === 'lots' ? '{n} ' + UNITE[t.value] : k === 'modeles' ? (n > 1 ? '{n} modèles' : '{n} modèle') : k === 'batiments' ? (n > 1 ? '{n} bâtiments' : '{n} bâtiment') : '{n} étages';
      dire(m.replace('{n}', n), T(m, { n })); });
    if (d) { dire(d.dataset.n, nom(d)); if (!$('.sg-pi').hidden) { const n = nb('pieces'); dire(n + ' pièces à visiter' + (d.value === 'deux' ? ' par logement' : ''), T(d.value === 'deux' ? '{n} pièces à visiter par logement' : '{n} pièces à visiter', { n })); } }
    form.querySelectorAll('[name=sg-plus]:checked').forEach(x => { if (x.value !== 'suivi' || c.niv > 2) dire(x.dataset.n, nom(x)); });
    try { sessionStorage.setItem('gk-projet', JSON.stringify({ page: location.pathname, grand: 1, formule: c.niv > 2 ? 'Sur mesure' : 'Commercialiser', valeurs: [], infos,
      choix: c.niv > 2 ? [{ n: 'Grand projet sur mesure', p: 0, d: 1 }] : c.lignes })); } catch (x) {}
  });

  // « Un grand projet » choisi dans le composeur : on arrive ici
  $$('.sg-n').forEach(d => poser(d.dataset.cle, nb(d.dataset.cle))); adapter(); form.classList.add('sg-js');
  if (!reprendre()) aller(0, true);
  // la fenêtre « maquette d'essai » ne s'ouvre pas toute seule sur quelqu'un qui simule
  form.addEventListener('change', () => { try { sessionStorage.setItem('rl-vue', '1'); } catch (e) {} }, { once: true });
})();
