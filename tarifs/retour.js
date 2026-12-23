// Pages « En savoir plus » : quand on vient de « Composez votre projet », une barre en bas de l'écran ramène exactement où on était.
// Rien ne s'affiche pour un visiteur arrivé autrement. La mémoire est celle de l'onglet (sessionStorage), aucun envoi.
(() => {
  let g = null, p = null;
  try { g = JSON.parse(sessionStorage.getItem('gk-retour')); p = JSON.parse(sessionStorage.getItem('gk-projet')); } catch (e) {}
  if (!g || !/^\/((en|es|de|it)\/)?(tarifs\/)?$/.test(g.page)) return;
  const compose = g.zone === 'compose', choix = compose && p && Array.isArray(p.choix) ? p.choix : [];
  const total = choix.reduce((n, c) => n + (+c.p || 0), 0), mois = choix.reduce((n, c) => n + (+c.m || 0), 0);
  const T = window.gkT || (s => s), eur = window.gkE || (n => n + ' €');
  const b = document.createElement('div'); b.className = 'rt'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', T('Retour'));
  b.innerHTML = '<p><b></b><span></span></p><a class="btn"><i aria-hidden="true">←</i><span></span></a>';
  b.querySelector('b').textContent = T(compose ? 'Votre projet' : 'Grands projets');
  b.querySelector('p span').textContent = !compose ? T('Essentiel, Commercialisation, Signature')
    : choix.length ? [total ? T('À partir de {p}', { p: eur(total) }) : '', mois ? T('{p} / mois', { p: eur(mois) }) : ''].filter(Boolean).join(' + ') : T('Rien de choisi pour l’instant');
  const a = b.querySelector('a'); a.href = g.page + '#' + (compose ? 'compose' : 'promoteurs');
  a.querySelector('span').textContent = T(compose ? 'Retour à mon projet' : 'Retour aux trois niveaux');
  a.addEventListener('click', e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault(); g.va = 1; try { sessionStorage.setItem('gk-retour', JSON.stringify(g)); } catch (e) {}
    const aller = () => { location.href = g.page; };
    // le navigateur revient à la page telle qu'elle était ; sinon elle se rouvre et compose.js la remet en place
    try { if (g.cle && window.navigation && navigation.entries().some(n => n.key === g.cle)) { navigation.traverseTo(g.cle).committed.catch(aller); return; } } catch (e) {}
    aller();
  });
  document.body.append(b); document.documentElement.classList.add('a-rt');
})();
