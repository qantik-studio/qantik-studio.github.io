// Comparateur avant / après : on glisse au doigt ou à la souris, flèches au clavier.
(() => {
  for (const c of document.querySelectorAll('.av-ap')) {
    const poignee = c.querySelector('.av-ap-p');
    let p = 50, actif = false;
    const pose = v => {
      p = Math.max(0, Math.min(100, v));
      c.style.setProperty('--av', p + '%');
      poignee.setAttribute('aria-valuenow', Math.round(p));
      c.classList.toggle('g0', p < 24); c.classList.toggle('d0', p > 76);
    };
    const depuis = e => {
      const r = c.getBoundingClientRect();
      pose((e.clientX - r.left) / r.width * 100);
    };
    c.addEventListener('pointerdown', e => {
      actif = true; try { c.setPointerCapture(e.pointerId); } catch (_) {} depuis(e);
    });
    c.addEventListener('pointermove', e => { if (actif) depuis(e); });
    const fin = () => { actif = false; };
    c.addEventListener('pointerup', fin);
    c.addEventListener('pointercancel', fin);
    poignee.addEventListener('keydown', e => {
      const pas = e.shiftKey ? 10 : 2;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { pose(p - pas); e.preventDefault(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { pose(p + pas); e.preventDefault(); }
      else if (e.key === 'Home') { pose(0); e.preventDefault(); }
      else if (e.key === 'End') { pose(100); e.preventDefault(); }
    });
  }
})();
