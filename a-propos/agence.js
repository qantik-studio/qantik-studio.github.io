// L'agence : le défilement construit la villa. Chaque étape recouvre la précédente derrière un trait fluo.
(() => {
  const m = document.querySelector('.ag-m'); if (!m) return;
  const lis = [...m.querySelectorAll('.ag-e li')], im = [...m.querySelectorAll('.ag-c img')], trait = m.querySelector('.ag-c i');
  const doux = matchMedia('(prefers-reduced-motion: reduce)'), petit = matchMedia('(max-width: 860px)');
  let prevu = 0, vu = false;
  function poser() {
    prevu = 0; const h = innerHeight, r = lis.map(l => l.getBoundingClientRect());
    // au téléphone l'image occupe le haut : le texte arrive plus bas
    const a = petit.matches ? h * .98 : h * .72, b = petit.matches ? h * .62 : h * .2;
    const p = r.map((x, i) => { if (!i) return 1; const k = Math.min(1, Math.max(0, (a - x.top) / (a - b))); return doux.matches ? +(k > .5) : k; });
    let ici = 0, ligne = -1;
    im.forEach((e, i) => { const s = p[i + 1] || 0; e.style.clipPath = `inset(0 ${(1 - p[i]) * 100}% 0 ${s * 100}%)`; if (p[i] > .5) ici = i; if (i && p[i] > 0 && p[i] < 1) ligne = p[i]; });
    trait.style.opacity = ligne < 0 ? 0 : 1; if (ligne >= 0) trait.style.left = ligne * 100 + '%';
    lis.forEach((l, i) => l.classList.toggle('on', i === ici));
  }
  const demander = () => { if (vu && !prevu) prevu = requestAnimationFrame(poser); };
  new IntersectionObserver(es => { vu = es[0].isIntersecting; demander(); }, { rootMargin: '30% 0px' }).observe(m);
  addEventListener('scroll', demander, { passive: true }); addEventListener('resize', demander); poser();
})();
