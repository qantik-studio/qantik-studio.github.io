// « Composez votre projet » : récapitulatif et prix de départ calculés à partir des prix affichés sur la page.
// Le bouton pré-remplit le formulaire de demande (#devis) puis y descend. Aucun envoi ici.
(() => {
  const b = document.querySelector('#compose'); if (!b) return;
  const liste = b.querySelector('.cp-r ul'), tot = b.querySelector('.cp-tot b'), mois = b.querySelector('.cp-mois'), go = b.querySelector('.cp-go');
  const eur = n => n.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ') + ' €';
  function maj() {
    const f = b.querySelector('input[name=cp-f]:checked')?.value || '';
    b.querySelectorAll('[data-si]').forEach(l => { const ok = l.dataset.si === f; l.hidden = !ok; if (!ok) l.querySelector('input').checked = false; });
    const choix = [...b.querySelectorAll('input:checked')].filter(i => i.value);
    let s = 0, m = 0; liste.innerHTML = '';
    choix.forEach(i => {
      const p = +i.dataset.p || 0, pm = +i.dataset.m || 0; s += p; m += pm;
      const li = document.createElement('li');
      li.innerHTML = '<span></span><span></span>';
      li.children[0].textContent = i.dataset.n;
      li.children[1].textContent = pm ? pm + ' € / mois' : (i.type === 'radio' ? '' : '+ ') + eur(p);
      liste.append(li);
    });
    if (!choix.length) liste.innerHTML = '<li class="vide">Cochez ce qui vous intéresse.</li>';
    tot.textContent = choix.length ? eur(s) : '– €';
    mois.hidden = !m; mois.textContent = 'Puis ' + m + ' € / mois';
    go.setAttribute('aria-disabled', choix.length ? 'false' : 'true');
  }
  b.addEventListener('change', maj); maj();
  // la fenêtre « maquette d'essai » ne s'ouvre pas toute seule sur quelqu'un qui compose
  b.addEventListener('change', () => { try { sessionStorage.setItem('rl-vue', '1'); } catch (e) {} }, { once: true });
  // « En savoir plus » : l'explication s'ouvre dans la case, la sélection ne bouge pas
  b.addEventListener('click', e => {
    const t = e.target.closest('.cp-sv'); if (!t) return;
    const d = document.getElementById(t.getAttribute('aria-controls')); d.hidden = !d.hidden;
    t.setAttribute('aria-expanded', String(!d.hidden)); t.textContent = d.hidden ? 'En savoir plus' : 'Réduire';
    t.setAttribute('aria-label', t.textContent + ' : ' + t.closest('.cp-o').querySelector('input').dataset.n);
  });
  go.addEventListener('click', e => {
    const f = document.querySelector('#devis'); if (!f) return;
    e.preventDefault();
    const formule = b.querySelector('input[name=cp-f]:checked')?.value;
    const r = f.querySelector('input[name=type][value="' + (formule || 'À la carte') + '"]'); if (r) r.checked = true;
    const txt = 'Ma sélection : ' + [...b.querySelectorAll('input:checked')].filter(i => i.value).map(i => i.dataset.n).join(', ') + ' (à partir de ' + tot.textContent + ').\n';
    const p = f.elements.projet; p.value = txt + p.value.replace(/^Ma sélection : .*\n/, '');
    f.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
})();
