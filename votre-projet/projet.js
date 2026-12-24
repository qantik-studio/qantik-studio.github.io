// Page « Votre projet » (22/12/2026) : récapitulatif de la sélection, coordonnées, rappel au jour et à l'heure choisis.
// La sélection vient de compose.js (sessionStorage « gk-projet »). L'envoi part au même service et avec les mêmes champs
// que le formulaire de devis ; la sélection et le rappel sont écrits en tête du champ « projet ».
(() => {
  const f = document.querySelector('#vp'); if (!f) return;
  const $ = s => document.querySelector(s), T = window.gkT || (s => s), eur = window.gkE || (n => n + ' €'), L = window.gkL || 'fr-FR';
  // page traduite : ce que lit le client est dans sa langue, ce qui part vers Gravitik reste en français, avec la langue du client
  const eurFr = n => String(n).replace(/\B(?=(\d{3})+$)/g, ' ') + ' €', langue = { en: 'anglais', es: 'espagnol', de: 'allemand', it: 'italien' }[document.documentElement.lang];

  // « Demande sur mesure » (/votre-projet/?sur-mesure) : la description passe en premier, une sélection éventuelle est gardée
  // « Demander un appel » (/votre-projet/?rappel) : le rappel est déjà choisi et le calendrier ouvert
  const demande = new URLSearchParams(location.search), surMesure = demande.has('sur-mesure'), appel = demande.has('rappel');

  // récapitulatif
  let sel = null; try { sel = JSON.parse(sessionStorage.getItem('gk-projet')); } catch (e) {}
  const choix = sel && Array.isArray(sel.choix) ? sel.choix.filter(c => c && typeof c.n === 'string') : [];
  // ce que le client a dit de son projet (type, construit ou non, taille…) : i.t dans sa langue, i.n en français pour la demande
  const infos = sel && Array.isArray(sel.infos) ? sel.infos.filter(i => i && typeof i.n === 'string' && typeof i.t === 'string') : [];
  const total = choix.reduce((n, c) => n + (+c.p || 0), 0), mois = choix.reduce((n, c) => n + (+c.m || 0), 0);
  if (choix.length) {
    const ul = $('.vp-l'); ul.textContent = '';
    choix.forEach(c => { const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
      a.textContent = T(c.n, { x: c.x }); b.textContent = c.d ? T('Sur devis') : c.m ? T('{p} / mois', { p: eur(c.m) }) : eur(+c.p || 0); li.append(a, b); ul.append(li); });
    if (infos.length) { const p = document.createElement('p'); p.className = 'vp-i'; p.textContent = infos.map(i => i.t).join(' · '); ul.after(p); }
    if (total) { $('.vp-tot b').textContent = eur(total); $('.vp-tot').hidden = false; }
    if (mois) { $('.vp-mois').textContent = T('Puis {p} / mois', { p: eur(mois) }); $('.vp-mois').hidden = false; }
    $('.vp-mod').textContent = T(sel.grand ? 'Modifier ma simulation' : 'Modifier ma sélection');
    const page = (/\/(tarifs\/(grands-projets\/)?)$/.exec(sel.page) || ['', ''])[1];
    $('.vp-mod').href = $('.vp-mod').getAttribute('href').replace(/#.*$/, '') + page + (sel.grand ? '#simuler' : '#compose');
  }
  if (surMesure) {
    $('.vp-p h1').textContent = T('Votre demande sur mesure.');
    $('.vp-p > .l').textContent = T('Dites-nous ce que vous imaginez. On vous répond sous 48 heures, avec un prix fixe.');
    const ul = $('.vp-l'), li = document.createElement('li'); li.innerHTML = '<span>' + T('Demande sur mesure') + '</span><span>' + T('Sur devis') + '</span>';
    if (!choix.length) ul.textContent = ''; ul.append(li);
    f.prepend($('.vp-mo'));
  }
  if (appel) {
    $('.vp-p h1').textContent = T('Choisissez votre heure.');
    $('.vp-p > .l').textContent = T('Un appel de 20 minutes, offert. On vous rappelle au jour et à l’heure que vous choisissez.');
    f.querySelector('[name=reponse][value=rappel]').checked = true;
  }
  if (!choix.length) $('.vp-n').textContent = T('Prix fixe donné au devis. Prix nets, TVA non applicable.');

  // calendrier : jours ouvrés, de 8 h à 18 h, heure de Paris
  const paris = () => { const p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
    .formatToParts(new Date()).forEach(x => { p[x.type] = +x.value; }); return p; };
  const jour = (a, m, j) => new Date(Date.UTC(a, m, j)), cle = d => d.toISOString().slice(0, 10);
  const feries = a => { const c = a % 19, k = Math.floor(a / 100), l = a % 100, g = Math.floor((8 * k + 13) / 25), h = (19 * c + k - Math.floor(k / 4) - g + 15) % 30,
      q = (32 + 2 * (k % 4) + 2 * Math.floor(l / 4) - h - l % 4) % 7, z = Math.floor((c + 11 * h + 22 * q) / 451), n = h + q - 7 * z + 114, pm = Math.floor(n / 31) - 1, pj = n % 31 + 1;
    return ['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'].map(x => a + '-' + x).concat([1, 39, 50].map(x => cle(jour(a, pm, pj + x)))); };
  const HEURES = []; for (let t = 480; t < 1080; t += 30) HEURES.push(t);
  const hhFr = t => Math.floor(t / 60) + ' h' + (t % 60 ? ' ' + t % 60 : ''), hh = t => langue ? Math.floor(t / 60) + ':' + (t % 60 ? t % 60 : '00') : hhFr(t);
  // on laisse au moins deux heures avant le rappel
  const libres = d => { const p = paris(), auj = jour(p.year, p.month - 1, p.day), js = d.getUTCDay();
    if (d < auj || d > jour(p.year, p.month - 1, p.day + 60) || js === 0 || js === 6 || feries(d.getUTCFullYear()).includes(cle(d))) return [];
    return +d === +auj ? HEURES.filter(t => t >= p.hour * 60 + p.minute + 120) : HEURES; };
  const long = (d, l) => d.toLocaleDateString(l || L, { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const maj1 = s => s[0].toUpperCase() + s.slice(1);
  const boite = $('.vp-cal'), grille = $('.vp-j'), heures = $('.vp-h'), titre = $('.vp-m b'), avant = $('.vp-av'), apres = $('.vp-ap'), quand = $('.vp-q'), tel = f.elements.tel;
  const p0 = paris(); let a = p0.year, m = p0.month - 1, d0 = null, h0 = null;
  if (![...Array(31)].some((_, i) => { const d = jour(a, m, i + 1); return d.getUTCMonth() === m && libres(d).length; })) { m++; if (m > 11) { m = 0; a++; } }
  const bouton = (t, on, dit) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', String(!!on)); if (dit) b.setAttribute('aria-label', dit); return b; };
  function mois1() {
    titre.textContent = maj1(jour(a, m, 1).toLocaleDateString(L, { timeZone: 'UTC', month: 'long', year: 'numeric' }));
    avant.disabled = a === p0.year && m === p0.month - 1; apres.disabled = jour(a, m + 1, 1) > jour(p0.year, p0.month - 1, p0.day + 60);
    grille.textContent = '';
    for (let i = (jour(a, m, 1).getUTCDay() + 6) % 7; i > 0; i--) grille.append(document.createElement('i'));
    for (let j = 1; jour(a, m, j).getUTCMonth() === m; j++) { const d = jour(a, m, j), b = bouton(j, d0 && +d === +d0, maj1(long(d)));
      if (!libres(d).length) b.disabled = true;
      b.addEventListener('click', () => { d0 = d; if (!libres(d).includes(h0)) h0 = null; mois1(); creneaux(); grille.querySelector('[aria-pressed=true]').focus({ preventScroll: true }); }); grille.append(b); }
  }
  function creneaux() {
    heures.textContent = ''; heures.hidden = !d0;
    if (d0) libres(d0).forEach(t => { const b = bouton(hh(t), t === h0); b.addEventListener('click', () => { h0 = t; creneaux(); heures.querySelector('[aria-pressed=true]').focus({ preventScroll: true }); }); heures.append(b); });
    quand.textContent = !d0 ? T('Choisissez un jour.') : h0 === null ? T('{j} : choisissez une heure.', { j: maj1(long(d0)) }) : T('{j} à {h}, heure de Paris.', { j: maj1(long(d0)), h: hh(h0) });
    quand.classList.toggle('ok', h0 !== null); quand.classList.remove('err');
  }
  const pas = n => { m += n; if (m < 0) { m = 11; a--; } if (m > 11) { m = 0; a++; } mois1(); };
  avant.addEventListener('click', () => pas(-1)); apres.addEventListener('click', () => pas(1));
  const rappel = () => f.elements.reponse.value === 'rappel';
  // sans sélection, quelques mots sont nécessaires pour répondre par écrit ; inutiles si on se rappelle
  const libre = surMesure || !choix.length;
  function mode() { const r = rappel(); boite.hidden = !r; tel.required = r; $('.vp-tel small').hidden = r;
    f.elements.mots.required = libre && !r; $('.vp-mo small').hidden = libre && !r; }
  f.querySelectorAll('[name=reponse]').forEach(x => x.addEventListener('change', mode));
  mois1(); creneaux(); mode(); addEventListener('pageshow', mode); // au retour sur la page, le navigateur remet les choix après ce script

  // envoi
  const etat = f.querySelector('.dm-ok'), envoi = f.querySelector('button[type=submit]');
  const dire = (t, err) => { etat.textContent = t; etat.classList.toggle('error', !!err); etat.scrollIntoView({ block: 'nearest' }); };
  f.addEventListener('submit', async e => {
    e.preventDefault(); if (envoi.disabled) return;
    if (rappel() && h0 === null) { quand.classList.add('err'); boite.scrollIntoView({ block: 'center' }); return; }
    // le jour choisi a pu passer pendant que la page restait ouverte
    if (rappel() && !libres(d0).includes(h0)) { h0 = null; mois1(); creneaux(); quand.textContent = T('Ce créneau est passé, choisissez-en un autre.'); quand.classList.add('err'); boite.scrollIntoView({ block: 'center' }); return; }
    const fichiers = [...f.elements.plans.files];
    if (fichiers.length > 3 || fichiers.reduce((n, x) => n + x.size, 0) > 10000000) return dire(T('Sélectionnez 3 fichiers maximum, 10 Mo au total.'), true);
    const lignes = langue ? ['Langue du client : ' + langue + '.'] : []; if (surMesure) lignes.push('Demande sur mesure.');
    if (choix.length) lignes.push((sel.grand ? 'Ma simulation : ' : 'Ma sélection : ') + choix.map(c => c.n.replace('{x}', c.x)).join(', ') + (total ? ' (à partir de ' + eurFr(total) + (mois ? ', puis ' + mois + ' € / mois' : '') + ').' : '.'));
    if (choix.length && infos.length) lignes.push('Mon projet : ' + infos.map(i => i.n).join(', ') + '.');
    const rdv = rappel() ? long(d0, 'fr-FR') + ' à ' + hhFr(h0) : '';
    lignes.push(rdv ? 'Rappel souhaité : ' + rdv + ' (heure de Paris).' : 'Réponse souhaitée par e-mail.');
    const mots = f.elements.mots.value.trim(); if (mots) lignes.push(mots);
    const data = new FormData();
    data.set('type', libre ? 'Sur mesure' : sel.formule || 'À la carte');
    ['lieu', 'ville', 'budget'].forEach(n => data.set(n, ''));
    data.set('projet', lignes.join('\n').slice(0, 2000));
    fichiers.forEach(x => data.append('plans', x));
    ['nom', 'email', 'tel', 'website'].forEach(n => data.set(n, f.elements[n].value)); data.set('societe', '');
    envoi.disabled = true; envoi.textContent = T('Envoi…');
    try {
      const r = await fetch(f.action, { method: 'POST', body: data, headers: { 'X-Gravitik': 'devis' } }), o = await r.json();
      if (!r.ok || !o.ref || !o.sent) return dire((!langue && o.error) || T('Demande non envoyée. Vérifiez les champs.'), true);
      try { sessionStorage.removeItem('gk-projet'); sessionStorage.removeItem('gk-simu'); localStorage.setItem('rl-fait', '1'); } catch (x) {}
      f.reset(); // les coordonnées ne doivent pas réapparaître si on revient en arrière
      const fin = $('.vp-fin'); fin.querySelector('p').textContent = rdv ? T('Rappel demandé : {j} à {h}, heure de Paris.', { j: long(d0), h: hh(h0) }) : T('On vous répond par e-mail sous 48 heures, avec un prix fixe.');
      fin.querySelector('small').textContent = T('Référence') + ' ' + o.ref; $('.vp-p h1').textContent = T('Merci.'); $('.vp-p > .l').hidden = true; f.hidden = true; $('.vp-mod').hidden = true; fin.hidden = false; fin.focus(); fin.scrollIntoView({ block: 'center' });
    } catch (x) { dire(T('Envoi non confirmé. Vérifiez votre connexion ou écrivez à contact@gravitik.fr.'), true); }
    finally { envoi.disabled = false; envoi.textContent = T('Envoyer mon projet'); }
  });
})();
