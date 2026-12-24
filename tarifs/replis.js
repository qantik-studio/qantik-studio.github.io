/* Sur téléphone, des blocs secondaires se replient : on voit leur titre et une flèche, le contenu est à un toucher.
   Pages de détail : « Comment ça se passe », « Limites et options », « Quelle formule pour quel résultat ».
   Accueil et page Tarifs : la liste de ce qui est compris dans chaque formule ; pour les grands projets, seulement après la quatrième phrase. Sur tablette et ordinateur, rien ne change. */
(() => {
  let n = 0;
  const T = window.gkT || (s => s);
  const fleche = () => { const i = document.createElement('i'); i.className = 'pli-i'; i.setAttribute('aria-hidden', 'true'); return i; };

  for (const id of ['t-etapes', 't-lim', 't-comp', 't-docs', 't-services']) {
    const h = document.getElementById(id), s = h && h.closest('section.fiche');
    if (!s) continue;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pli-t'; b.setAttribute('aria-expanded', 'false');
    const t = document.createElement('span'); t.textContent = h.textContent.trim();
    b.append(t, fleche()); h.textContent = ''; h.append(b);
    s.classList.add('pli-s');
    b.addEventListener('click', () => b.setAttribute('aria-expanded', s.classList.toggle('ouvert')));
  }

  const compris = document.querySelectorAll('.flotte #tarifs .offre ul, .page.tarifs > .prix > .offre .inc');
  if (compris.length) {
    compris.forEach(ul => {
      if (!ul.id) ul.id = 'pli-' + (++n);
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'pli-b';
      b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', ul.id);
      b.append(document.createTextNode(T('Ce qui est compris')), fleche());
      ul.before(b); ul.classList.add('pli-u');
      b.addEventListener('click', () => b.setAttribute('aria-expanded', ul.classList.toggle('ouvert')));
    });
  }

  /* grands projets : les quatre premières phrases restent visibles, la suite est à un toucher */
  document.querySelectorAll('.g-n2 .g-niv ul').forEach(ul => {
    if (ul.children.length < 6) return;
    if (!ul.id) ul.id = 'pli-' + (++n);
    const b = document.createElement('button'), t = document.createElement('span');
    b.type = 'button'; b.className = 'pli-b pli-q'; t.textContent = T('Voir toute la liste');
    b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', ul.id);
    b.append(t, fleche()); ul.after(b); ul.classList.add('pli-4');
    b.addEventListener('click', () => { const o = ul.classList.toggle('ouvert'); b.setAttribute('aria-expanded', o); t.textContent = T(o ? 'Réduire la liste' : 'Voir toute la liste'); });
  });

  /* un lien vers un bloc replié l'ouvre */
  const ouvrir = () => {
    const c = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    const s = c && c.closest('.pli-s');
    if (s) { s.classList.add('ouvert'); s.querySelector('.pli-t').setAttribute('aria-expanded', 'true'); }
  };
  ouvrir(); addEventListener('hashchange', ouvrir);
})();
