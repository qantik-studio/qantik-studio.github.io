// Zone de dépôt des plans et photos du formulaire de devis (20/12/2026).
// Le champ <input type="file" name="plans"> reste la source : devis.js l'envoie tel quel.
(() => {
  const zone = document.querySelector('#dz'); if (!zone) return;
  const champ = zone.querySelector('input[type=file]'), cible = zone.querySelector('.dz-z');
  const ul = zone.querySelector('.dz-l'), note = zone.querySelector('.dz-n'), form = champ.form;
  const MAX = 3, POIDS = 10000000, TYPES = /\.(pdf|jpe?g|png)$/i, base = note.textContent;
  let liste = [];
  const T = window.gkT || (s => s), fr = document.documentElement.lang === 'fr';
  const taille = n => n < 1048576 ? Math.max(1, Math.round(n / 1024)) + (fr ? ' Ko' : ' KB') : (n / 1048576).toFixed(1).replace('.', document.documentElement.lang === 'en' ? '.' : ',') + (fr ? ' Mo' : ' MB');
  const dire = (t, err) => { note.textContent = t; note.classList.toggle('err', !!err); };

  function poser() {
    try { const d = new DataTransfer(); liste.forEach(f => d.items.add(f)); champ.files = d.files; } catch (e) { /* navigateur ancien : le champ garde son propre choix */ }
  }
  function afficher(alerte) {
    ul.textContent = '';
    liste.forEach((f, i) => {
      const li = document.createElement('li'), nom = document.createElement('b'), p = document.createElement('span'), x = document.createElement('button');
      nom.textContent = f.name; p.textContent = taille(f.size);
      x.type = 'button'; x.textContent = T('Retirer'); x.setAttribute('aria-label', T('Retirer') + ' ' + f.name);
      x.addEventListener('click', () => { liste.splice(i, 1); poser(); afficher(); });
      li.append(nom, p, x); ul.append(li);
    });
    zone.classList.toggle('plein', liste.length > 0);
    const total = liste.reduce((n, f) => n + f.size, 0);
    if (alerte) dire(alerte, true);
    else if (liste.length) dire(liste.length + ' ' + T(liste.length > 1 ? 'fichiers' : 'fichier') + ' · ' + T('{t} sur 10 Mo', { t: taille(total) }));
    else dire(base);
  }
  function ajouter(fichiers) {
    let alerte = '';
    for (const f of fichiers) {
      if (!TYPES.test(f.name)) { alerte = T('Format refusé : {f}. PDF, JPEG ou PNG seulement.', { f: f.name }); continue; }
      if (liste.some(g => g.name === f.name && g.size === f.size)) continue;
      if (liste.length >= MAX) { alerte = T('Trois fichiers au maximum.'); break; }
      if (liste.reduce((n, g) => n + g.size, 0) + f.size > POIDS) { alerte = T('{f} dépasse la limite de 10 Mo au total.', { f: f.name }); continue; }
      liste.push(f);
    }
    poser(); afficher(alerte);
  }

  champ.addEventListener('change', () => { const choix = [...champ.files]; if (choix.length) ajouter(choix); });
  ['dragenter', 'dragover'].forEach(n => cible.addEventListener(n, e => { e.preventDefault(); zone.classList.add('survol'); }));
  ['dragleave', 'drop'].forEach(n => cible.addEventListener(n, e => { e.preventDefault(); zone.classList.remove('survol'); }));
  cible.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files.length) ajouter([...e.dataTransfer.files]); });
  addEventListener('pageshow', () => { if (!liste.length && champ.files.length) ajouter([...champ.files]); }); // retour sur la page : les fichiers encore joints réapparaissent
  form.addEventListener('reset', () => { liste = []; setTimeout(afficher); });
})();
