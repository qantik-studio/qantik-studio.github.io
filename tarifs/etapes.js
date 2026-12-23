// Formulaire de devis en trois étapes (20/12/2026).
// Sans ce script, les trois blocs .et restent affichés à la suite : le formulaire marche tel quel.
// L'envoi reste fait par devis.js, les fichiers par depot.js.
(() => {
  const form = document.querySelector('#devis'); if (!form) return;
  const etapes = [...form.querySelectorAll(':scope > .et')]; if (etapes.length < 2) return;
  const calme = matchMedia('(prefers-reduced-motion: reduce)');
  let ici = 0;
  const T = window.gkT || (s => s);

  const tete = document.createElement('div'); tete.className = 'et-h';
  const liste = document.createElement('ol');
  const barre = document.createElement('div'); barre.className = 'et-b'; barre.append(document.createElement('i'));
  etapes.forEach((e, n) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.innerHTML = '<span>' + (n + 1) + '</span>'; b.append(e.dataset.t);
    b.addEventListener('click', () => { if (n < ici || valider(ici, n)) aller(n); });
    li.append(b); liste.append(li);
    e.setAttribute('role', 'group'); e.setAttribute('aria-label', T('Étape {n} sur {m}', { n: n + 1, m: etapes.length }) + ' : ' + e.dataset.t);

    const nav = document.createElement('div'); nav.className = 'et-a';
    if (n > 0) { const r = document.createElement('button'); r.type = 'button'; r.className = 'btn o et-r'; r.textContent = T('Retour'); r.addEventListener('click', () => aller(n - 1)); nav.append(r); }
    if (n < etapes.length - 1) {
      const c = document.createElement('button'); c.type = 'button'; c.className = 'btn et-c'; c.textContent = T('Continuer');
      c.addEventListener('click', () => { if (valider(n, n + 1)) aller(n + 1); });
      nav.append(c); e.append(nav);
    } else {
      const fin = e.querySelector('.dm-e'); if (fin && nav.firstChild) fin.prepend(nav.firstChild);
    }
  });
  tete.append(liste, barre); form.prepend(tete); form.classList.add('et-js');

  // On ne passe à une étape plus loin que si toutes celles d'avant sont remplies.
  function valider(de, vers) {
    for (let n = de; n < vers; n++) {
      const faux = [...etapes[n].querySelectorAll('input,select,textarea')].find(c => !c.checkValidity());
      if (faux) { if (n !== ici) aller(n); signaler(faux); return false; }
    }
    return true;
  }
  // Le champ bloquant est encadré en rouge, avec une phrase sous lui : la bulle du navigateur seule passe inaperçue sur téléphone.
  function signaler(c) {
    const bloc = c.closest('.dm-c') || c.parentNode; bloc.classList.add('manque');
    let m = bloc.querySelector('.et-m'); if (!m) { m = document.createElement('p'); m.className = 'et-m'; m.setAttribute('role', 'alert'); bloc.append(m); }
    m.textContent = T(c.validity.valueMissing ? 'À remplir pour continuer.' : c.type === 'email' ? 'Vérifiez votre adresse e-mail.' : 'À vérifier pour continuer.');
    c.setAttribute('aria-invalid', 'true'); c.focus();
  }
  form.addEventListener('input', e => { const c = e.target; if (!c.matches('[aria-invalid]') || !c.checkValidity()) return;
    c.removeAttribute('aria-invalid'); const bloc = c.closest('.dm-c') || c.parentNode; bloc.classList.remove('manque'); const m = bloc.querySelector('.et-m'); if (m) m.remove(); });
  function aller(n, sansDefiler) {
    ici = n;
    etapes.forEach((e, k) => { e.hidden = k !== n; });
    [...liste.children].forEach((li, k) => { li.classList.toggle('ici', k === n); li.classList.toggle('fait', k < n); li.firstChild.setAttribute('aria-current', k === n ? 'step' : 'false'); });
    barre.firstChild.style.transform = 'scaleX(' + (n + 1) / etapes.length + ')';
    if (sansDefiler) return;
    const haut = form.getBoundingClientRect().top;
    if (haut < 80 || haut > innerHeight * .6) scrollTo({ top: scrollY + haut - 96, behavior: calme.matches ? 'auto' : 'smooth' });
  }

  // Entrée dans un champ d'une étape intermédiaire : étape suivante, pas un envoi incomplet.
  form.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || ici === etapes.length - 1) return;
    if (e.target.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]),select')) { e.preventDefault(); if (valider(ici, ici + 1)) aller(ici + 1); }
  });
  // Un envoi refusé par le navigateur pour un champ d'une autre étape : on y revient.
  form.addEventListener('invalid', e => { const n = etapes.findIndex(x => x.contains(e.target)); if (n > -1 && n !== ici) aller(n); }, true);
  form.addEventListener('reset', () => aller(0, true));
  // Maquette d'essai gratuite : le serveur reçoit ce type ; la demande elle-même commence aussi par la mention, pour qu'elle se lise à la réception.
  const essai = form.querySelector('input[name=type][data-prefixe]');
  const mention = () => { if (!essai) return; const t = form.elements.projet, pre = essai.dataset.prefixe;
    if (essai.checked) { if (!t.value.includes(pre)) t.value = pre + t.value; }
    else if (t.value.includes(pre)) t.value = t.value.replace(pre, ''); };
  form.addEventListener('change', e => { if (e.target.name !== 'type') return; mention(); if (!e.isTrusted) aller(0, true); });
  // Un bouton d'offre (data-pack) change le type sans événement : devis.js passe d'abord, puis la mention suit.
  document.querySelectorAll('[data-pack]').forEach(a => a.addEventListener('click', () => { mention(); aller(0, true); }));
  aller(0, true);
})();
