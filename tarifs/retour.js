// Pages « En savoir plus » : quand on vient de « Composez votre projet », une barre en bas de l'écran ramène exactement où on était.
// Rien ne s'affiche pour un visiteur arrivé autrement. La mémoire est celle de l'onglet (sessionStorage), aucun envoi.
(() => {
  let g = null, p = null;
  try { g = JSON.parse(sessionStorage.getItem('gk-retour')); p = JSON.parse(sessionStorage.getItem('gk-projet')); } catch (e) {}
  if (!g || !/^\/(tarifs\/)?$/.test(g.page)) return;
  const compose = g.zone === 'compose', choix = compose && p && Array.isArray(p.choix) ? p.choix : [];
  const total = choix.reduce((n, c) => n + (+c.p || 0), 0), mois = choix.reduce((n, c) => n + (+c.m || 0), 0);
  const eur = n => n.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ') + ' €';
  const b = document.createElement('div'); b.className = 'rt'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'Retour');
  b.innerHTML = '<p><b></b><span></span></p><a class="btn"><i aria-hidden="true">←</i><span></span></a>';
  b.querySelector('b').textContent = compose ? 'Votre projet' : 'Grands projets';
  b.querySelector('p span').textContent = !compose ? 'Essentiel, Commercialisation, Signature'
    : choix.length ? [total ? 'À partir de ' + eur(total) : '', mois ? mois + ' € / mois' : ''].filter(Boolean).join(' + ') : 'Rien de choisi pour l’instant';
  const a = b.querySelector('a'); a.href = g.page + '#' + (compose ? 'compose' : 'promoteurs');
  a.querySelector('span').textContent = compose ? 'Retour à mon projet' : 'Retour aux trois niveaux';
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
