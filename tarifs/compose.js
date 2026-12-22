// « Composez votre projet » : récapitulatif et prix de départ calculés à partir des prix affichés sur la page.
// Le bouton garde la sélection et ouvre la page « Votre projet » (/votre-projet/). Aucun envoi ici.
(() => {
  const b = document.querySelector('#compose'); if (!b) return;
  const liste = b.querySelector('.cp-r ul'), tot = b.querySelector('.cp-tot b'), mois = b.querySelector('.cp-mois'), go = b.querySelector('.cp-go');
  const eur = n => n.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ') + ' €';
  // le prix monte ou descend jusqu'au nouveau total ; direct si l'utilisateur réduit les animations
  let affiche = 0, anim = 0;
  function compter(but, vide) {
    cancelAnimationFrame(anim);
    const fin = () => { affiche = but; tot.textContent = vide ? '– €' : eur(but); };
    if (but === affiche || matchMedia('(prefers-reduced-motion: reduce)').matches) return fin();
    const de = affiche, t0 = performance.now(), d = 650;
    const pas = t => { const k = Math.min(1, Math.max(0, (t - t0) / d)); if (k === 1) return fin();
      affiche = Math.round((de + (but - de) * (1 - Math.pow(1 - k, 3))) / 10) * 10; tot.textContent = eur(affiche); anim = requestAnimationFrame(pas); };
    anim = requestAnimationFrame(pas);
  }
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
    compter(s, !choix.length);
    mois.hidden = !m; mois.textContent = 'Puis ' + m + ' € / mois';
    go.setAttribute('aria-disabled', choix.length ? 'false' : 'true');
  }
  // retour depuis « Votre projet » : la sélection est encore cochée
  try { const g = JSON.parse(sessionStorage.getItem('gk-projet')); if (g) b.querySelectorAll('input').forEach(i => { if (g.valeurs.includes(i.value)) i.checked = true; }); } catch (e) {}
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
  go.addEventListener('click', () => {
    const c = [...b.querySelectorAll('input:checked')].filter(i => i.value);
    try { sessionStorage.setItem('gk-projet', JSON.stringify({ page: location.pathname, formule: b.querySelector('input[name=cp-f]:checked')?.value || '',
      valeurs: c.map(i => i.value), choix: c.map(i => ({ n: i.dataset.n, p: +i.dataset.p || 0, m: +i.dataset.m || 0 })) })); } catch (e) {}
  });
})();
