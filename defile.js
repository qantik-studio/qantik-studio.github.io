// Défilement amorti de Gravitik (20/12/2026, même principe que Lenis) : la molette donne une cible, la page la rejoint en
// freinant. Souris et pavé tactile seulement ; au doigt, le téléphone garde son défilement natif. Rien si l'utilisateur
// réduit les animations, ni sur les pages de démo plein écran. La molette garde son comportement normal sur le menu, la
// fenêtre de démo, les zones qui défilent seules (formulaire, listes), le zoom (Ctrl) et les gestes horizontaux.
// Un clic, une touche ou un toucher arrête l'élan, pour laisser la main aux ancres, au clavier et à la barre de défilement.
(() => {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (document.body.classList.contains('demo')) return;
  const FREIN = 7.5; // plus bas : glisse plus longue ; plus haut : arrêt plus sec
  let cible = scrollY, pos = scrollY, id = 0, avant = 0;
  const max = () => document.documentElement.scrollHeight - innerHeight;
  const aller = y => scrollTo({ top: y, behavior: 'instant' });
  const pas = now => {
    const dt = Math.min(.05, (now - avant) / 1000); avant = now;
    pos += (cible - pos) * (1 - Math.exp(-dt * FREIN));
    if (Math.abs(cible - pos) < .4) { pos = cible; aller(pos); id = 0; return; }
    aller(pos); id = requestAnimationFrame(pas);
  };
  const arreter = () => { if (id) { cancelAnimationFrame(id); id = 0; } pos = cible = scrollY; };
  const libre = el => {
    if (document.body.classList.contains('menu') || document.documentElement.classList.contains('essai-ouvert') || document.querySelector('dialog[open]')) return true;
    for (; el && el !== document.body && el.nodeType === 1; el = el.parentNode) {
      const s = getComputedStyle(el).overflowY;
      if ((s === 'auto' || s === 'scroll') && el.scrollHeight > el.clientHeight + 1) return true;
    }
    return false;
  };
  addEventListener('wheel', e => {
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || libre(e.target)) return;
    e.preventDefault();
    const d = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY;
    if (!id) { pos = cible = scrollY; avant = performance.now(); }
    cible = Math.max(0, Math.min(max(), cible + d));
    if (!id) id = requestAnimationFrame(pas);
  }, { passive: false });
  for (const t of ['pointerdown', 'keydown', 'touchstart']) addEventListener(t, arreter, { passive: true });
  addEventListener('scroll', () => { if (!id) pos = cible = scrollY; }, { passive: true });
  addEventListener('resize', () => { cible = Math.min(cible, max()); }, { passive: true });
})();
