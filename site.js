// Gravitik : menu, vidéos (bon format selon l'écran, lecture seulement à l'écran), onglets, points de progression.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const mobile = matchMedia('(max-width: 820px)'), calme = matchMedia('(prefers-reduced-motion: reduce)');

// menu plein écran
const burger = $('.burger');
const nav = $("#nav"); if (nav) nav.inert = true;
const menu = on => { if (nav) nav.inert = !on; document.body.classList.toggle("menu", on); burger.setAttribute('aria-expanded', on); burger.setAttribute('aria-label', on ? 'Fermer le menu' : 'Ouvrir le menu'); if (on) $('.nav a').focus({ preventScroll: true }); };
burger.addEventListener('click', () => menu(!document.body.classList.contains('menu')));
$$('.nav a').forEach(a => a.addEventListener('click', () => menu(false)));
addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
// lien vers la page où l'on est déjà (le logo Gravitik sur l'accueil, Tarifs sur la page des tarifs) : on remonte en
// douceur au lieu de recharger la page, ce qui rejouait toute l'arrivée comme un second clic
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('a[href]');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (a.target && a.target !== '_self')) return;
  const u = new URL(a.href, location.href);
  if (u.origin !== location.origin || u.pathname !== location.pathname || u.search !== location.search || u.hash) return;
  e.preventDefault(); if (document.body.classList.contains('menu')) menu(false);
  scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' });
});

// vidéos : data-d (paysage) / data-m (vertical) ; chargées à l'approche, jouées seulement quand visibles
// les boîtes en paysage (cartes, aperçus des tarifs) gardent la vidéo paysage : la verticale y serait rognée de moitié
const src = v => (mobile.matches && v.dataset.m && !v.closest('.card, .ap')) ? v.dataset.m : v.dataset.d;
const charger = v => { const s = src(v); if (v.dataset.cur === s) return; v.dataset.cur = s; v.poster = s.replace('.mp4', '.webp'); v.preload = 'auto'; v.src = s; v.load(); };
// à l'arrivée sur une page, l'affiche (première image de la vidéo) reste le temps que le haut de la page se pose,
// puis la vidéo part de cette même image : le démarrage du décodeur ne tombe plus pendant l'animation d'arrivée
const debut = performance.now();
// défilement rapide (15/12, Teddy : « les vidéos s'affichent très vite et buggent entre elles ») : une vidéo ne démarre
// qu'une fois bien à l'écran (un tiers au moins) et le défilement calmé ; pendant un défilement rapide, elles gardent leur
// affiche au lieu de démarrer et s'arrêter dix fois par seconde (le décodeur saturait)
let vitesse = 0, dernierY = scrollY, dernierT = performance.now(), calmeT = 0;
const enAttente = new Set();
const relancer = () => { calmeT = 0; enAttente.forEach(v => { enAttente.delete(v); if (v._vu) jouer(v); }); };
addEventListener('scroll', () => { const t = performance.now(), dt = Math.max(16, t - dernierT);
  vitesse = Math.abs(scrollY - dernierY) / dt * 1000 / innerHeight; dernierY = scrollY; dernierT = t;   // écrans par seconde
  clearTimeout(calmeT); calmeT = setTimeout(() => { vitesse = 0; relancer(); }, 140); }, { passive: true });
const jouer = v => { if (calme.matches && !v.closest('.hero')) return;
  const reste = 650 - (performance.now() - debut); if (reste > 0) { clearTimeout(v._j); v._j = setTimeout(() => { if (v._vu) jouer(v); }, reste); return; }
  if (vitesse > 1.5 && !v.closest('.hero')) { enAttente.add(v); return; }
  const p = v.play(); if (p) p.catch(() => {}); };
const proche = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { charger(e.target); proche.unobserve(e.target); } }), { rootMargin: '120% 0px' });
const vue = new IntersectionObserver(es => es.forEach(e => { const v = e.target; v._vu = e.isIntersecting && e.intersectionRatio >= .33;
  if (v._vu) { charger(v); jouer(v); } else { enAttente.delete(v); if (!e.isIntersecting || !v.paused) v.pause(); } }), { threshold: [0, .33] });
$$('video[data-d]').forEach(v => { v.muted = true; v.playsInline = true; v.poster = src(v).replace('.mp4', '.webp'); proche.observe(v); vue.observe(v); });
mobile.addEventListener('change', () => $$('video[data-cur]').forEach(v => { charger(v); if (v.getBoundingClientRect().top < innerHeight) jouer(v); }));
document.addEventListener('visibilitychange', () => { if (document.hidden) $$('video').forEach(v => v.pause()); });

// onglets du pilotage 3D (garage, camping, villa) et de la maquette (villa, entrepôt) : fondu enchaîné, sans rejouer
// l'apparition de la section ; le nouveau média ne réapparaît qu'une fois prêt (jamais de blanc ni de saut)
$$('section .tabs').forEach(t => t.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.getAttribute('aria-selected') === 'true') return;
  $$('button', t).forEach(x => x.setAttribute('aria-selected', x === b));
  const sec = t.closest('section'), v = $('video', sec), img = $('img[data-forma]', sec);
  clearTimeout(sec._t); sec.classList.add('bascule');
  sec._t = setTimeout(() => {
    const montre = () => { clearTimeout(sec._s); requestAnimationFrame(() => sec.classList.remove('bascule')); };
    sec._s = setTimeout(montre, 1500);
    if (b.dataset.image && img) {
      img.onload = montre; img.src = b.dataset.image; img.alt = b.textContent + ' en 3D';
      img.style.backgroundColor = b.textContent === 'Villa' ? '#f4f3ea' : '#eef3f6';
      $('.media a.cover', sec).ariaLabel = 'Explorer en 3D · ' + b.textContent;
    } else if (v) {
      v.addEventListener('loadeddata', montre, { once: true });
      v.dataset.d = b.dataset.d; v.dataset.m = b.dataset.m; delete v.dataset.cur; charger(v); jouer(v);
    }
    const h2 = $('h2', sec); h2.innerHTML = b.dataset.h.split(' ').map(m => `<span class="w"><span>${m}</span></span>`).join(' ');
    $('p.l', sec).textContent = b.dataset.p; const d = $('.demo', sec); if (d) d.href = b.dataset.u; $('.media a.cover', sec).href = b.dataset.u;
  }, 280);
}));

// points de progression (ordinateur)
const dots = $$('.dots a');
if (dots.length) { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) dots.forEach(d => d.classList.toggle('on', d.hash === '#' + e.target.id)); }), { threshold: .55 });
  dots.forEach(d => { const s = $(d.hash); if (s) io.observe(s); }); }

// motion design : chaque bloc s'anime une fois quand il entre à l'écran (classe .vu), rien n'est calculé au défilement
const blocs = $$('.cat, .sv, .end, .page, .blk, .card');
const apparait = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('vu'); apparait.unobserve(e.target); } }), { threshold: 0, rootMargin: '0px 0px -10% 0px' });
// ce qui est déjà passé au-dessus de l'écran (retour arrière, rechargement plus bas) reste affiché, sans rejouer son apparition
blocs.forEach(b => { if (b.getBoundingClientRect().bottom < 0) b.classList.add('vu'); else apparait.observe(b); });
const hero = $('.hero'); if (hero) requestAnimationFrame(() => requestAnimationFrame(() => hero.classList.add('vu')));

// reflet des boutons qui suit le pointeur
document.addEventListener('pointermove', e => { const b = e.target.closest && e.target.closest('.btn'); if (!b) return; const r = b.getBoundingClientRect(); b.style.setProperty('--mx', (e.clientX - r.left) + 'px'); b.style.setProperty('--my', (e.clientY - r.top) + 'px'); }, { passive: true });

// La maison en 3D (Gaussian splatting) pèse ~20 Mo : on la télécharge dès que le visiteur montre de l'intérêt
// (survol, toucher, ou la section de la maison à l'écran), pour qu'elle s'ouvre tout de suite au clic.
{
  const MAS = '/demos/mas-provencal/', fichiers = ['scene.json', 'mas.spz', 'sol_h.bin', 'sol_proche.jpg', 'sol_large.jpg', 'fond_ciel_b.jpg'];
  const c = navigator.connection, econome = c && (c.saveData || /2g/.test(c.effectiveType || ''));
  let fait = false;
  const precharger = () => { if (fait || econome) return; fait = true;
    fichiers.forEach(f => fetch(MAS + f, { priority: 'low', credentials: 'same-origin' }).then(r => r.ok && r.arrayBuffer()).catch(() => {})); };
  const vise = e => { const t = e.target.closest && e.target.closest('a[href^="/demo/mas/"], button[data-k="mas"]'); if (t) precharger(); };
  ['pointerover', 'touchstart', 'focusin'].forEach(ev => addEventListener(ev, vise, { passive: true, capture: true }));
  const sec = document.getElementById('rendu-photo');
  if (sec && 'IntersectionObserver' in window) {
    let minuterie; const io = new IntersectionObserver(es => es.forEach(e => {
      clearTimeout(minuterie); if (e.isIntersecting) minuterie = setTimeout(() => { precharger(); io.disconnect(); }, 1200); }), { threshold: .3 });
    io.observe(sec);
  }
}

// images des onglets de section décodées pendant que le navigateur ne fait rien : au premier clic, l'image est prête
// (sinon le décodage d'une grande image tombe pile au moment du fondu et le fait saccader)
{
  const decoder = () => $$('.tabs button[data-image]').forEach(b => { const i = new Image(); i.decoding = 'async'; i.src = b.dataset.image; if (i.decode) i.decode().catch(() => {}); });
  // Safari n'a pas requestIdleCallback : après les animations d'arrivée (avant, le décodage partait tout de suite)
  addEventListener('load', () => window.requestIdleCallback ? requestIdleCallback(decoder, { timeout: 3000 }) : setTimeout(decoder, 1500));
}

// défilement en diapositives (13/12, Teddy : « comme si ça restait sur la même section mais le titre et la vidéo
// changent ») : sur ordinateur, une section à onglets reste à l'écran le temps de plusieurs écrans de défilement, chaque
// part montre un onglet ; toucher un onglet amène le défilement à sa diapositive
(() => {
  const pins = [...document.querySelectorAll('.pin')]; if (!pins.length) return;
  const actif = matchMedia('(min-width: 901px) and (min-height: 560px) and (prefers-reduced-motion: no-preference)');
  const onglets = p => [...p.querySelectorAll('.tabs button')];
  let att = false;
  const maj = () => { att = false; if (!actif.matches) return;
    pins.forEach(p => { const r = p.getBoundingClientRect(), h = p.offsetHeight - innerHeight; if (r.bottom < 0 || r.top > innerHeight || h <= 0) return;
      const bs = onglets(p), pr = Math.min(1, Math.max(0, -r.top / h)); p.style.setProperty('--p', pr.toFixed(4));
      const b = bs[Math.min(bs.length - 1, Math.floor(pr * bs.length))];
      if (b && b.getAttribute('aria-selected') !== 'true') { p._auto = true; b.click(); p._auto = false; } }); };
  addEventListener('scroll', () => { if (!att) { att = true; requestAnimationFrame(maj); } }, { passive: true });
  addEventListener('resize', maj); maj();
  pins.forEach(p => p.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('button');
    if (!b || p._auto || !actif.matches) return;
    const bs = onglets(p), h = p.offsetHeight - innerHeight, haut = p.getBoundingClientRect().top + scrollY;
    scrollTo({ top: haut + (bs.indexOf(b) + .5) / bs.length * h, behavior: 'smooth' }); }));
})();

// arrivée des tarifs sur l'accueil (13/12, Teddy : « un défilement animé hyper moderne jusqu'aux tarifs ») : le titre
// monte, puis chaque carte se redresse et monte en place au rythme du défilement, l'une après l'autre ; une fois posée,
// une carte redevient normale (survol, options). Rien de tout cela si l'utilisateur réduit les animations.
(() => {
  const s = document.querySelector('.tarifs-a'); if (!s || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const grille = s.querySelector('.prix'), titre = s.querySelector('.ta-t'), cartes = [...s.querySelectorAll('.prix > .offre')];
  const doux = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  s.classList.add('arrivee');
  let att = false;
  const maj = () => { att = false; const H = innerHeight, r = s.getBoundingClientRect();
    if (r.top > H * 1.5 || r.bottom < -H) return;
    const t = doux((H - titre.getBoundingClientRect().top) / (H * .45));
    s.style.setProperty('--t', t.toFixed(3)); s.style.setProperty('--g', doux((H - r.top) / (H * 1.1)).toFixed(3));
    const g = grille.getBoundingClientRect().top, cote = cartes.length > 1 && cartes[0].offsetTop === cartes[1].offsetTop;
    cartes.forEach((c, i) => {
      const haut = g + c.offsetTop, e = doux((H - haut) / (H * .62) - (cote ? i * .14 : 0));
      c.style.setProperty('--e', e.toFixed(3)); c.classList.toggle('pose', e > .995); }); };
  addEventListener('scroll', () => { if (!att) { att = true; requestAnimationFrame(maj); } }, { passive: true });
  addEventListener('resize', maj); maj();
})();

// sections à onglets (13/12, Teddy : « quand au défilement les maquettes changent, une animation de toute la section ») :
// une pastille glisse d'un onglet à l'autre en s'étirant ; la démo part en s'inclinant vers le haut et la suivante
// arrive par le bas (l'inverse en remontant) ; le titre remonte mot à mot, le texte et les boutons suivent.
// Écrit pour Gravitik, HorizonX en inspiration seulement.
(() => {
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('.cat .tabs').forEach(t => {
    const sec = t.closest('.cat'), bs = [...t.querySelectorAll('button')];
    const i = document.createElement('i'); i.className = 'tab-i'; i.setAttribute('aria-hidden', 'true'); t.prepend(i); t.classList.add('glisse');
    let cur = Math.max(0, bs.findIndex(b => b.getAttribute('aria-selected') === 'true'));
    const poser = () => { const b = bs[cur]; i.style.transform = `translateX(${b.offsetLeft}px)`; i.style.width = b.offsetWidth + 'px'; };
    poser(); if (document.fonts) document.fonts.ready.then(poser); addEventListener('resize', poser);
    t.addEventListener('click', e => {
      const b = e.target.closest('button'), k = bs.indexOf(b); if (k < 0 || k === cur) return;
      const a = bs[cur], dir = k > cur ? 1 : -1; cur = k; sec.style.setProperty('--dir', dir); poser();
      if (calme) return;
      const l0 = a.offsetLeft, w0 = a.offsetWidth, l1 = b.offsetLeft, w1 = b.offsetWidth, g0 = Math.min(l0, l1), large = Math.max(l0 + w0, l1 + w1) - g0;
      i.animate([
        { transform: `translateX(${l0}px)`, width: w0 + 'px', easing: 'cubic-bezier(.5,0,.75,0)' },
        { transform: `translateX(${g0}px)`, width: large + 'px', offset: .42, easing: 'cubic-bezier(.25,1,.5,1)' },
        { transform: `translateX(${l1 + dir * 4}px)`, width: (w1 - 2) + 'px', offset: .8, easing: 'ease-in-out' },
        { transform: `translateX(${l1}px)`, width: w1 + 'px' }], { duration: 640 });
    });
    if (calme) return;
    // fin de la bascule (site.js retire .bascule quand le nouveau média est prêt) : entrée depuis l'autre côté
    let avant = sec.classList.contains('bascule');
    new MutationObserver(() => {
      const maintenant = sec.classList.contains('bascule'); if (avant && !maintenant) entrer(); avant = maintenant;
    }).observe(sec, { attributes: true, attributeFilter: ['class'] });
    const entrer = () => {
      const dir = +sec.style.getPropertyValue('--dir') || 1, m = sec.querySelector('.md .media'), doux = 'cubic-bezier(.16,1,.3,1)';
      if (m) m.animate([{ opacity: 0, transform: `perspective(1600px) translate3d(0,${dir * 70}px,0) rotateX(${-dir * 12}deg) scale(.92)`,
        clipPath: dir > 0 ? 'inset(22% 0 0 0 round 28px)' : 'inset(0 0 22% 0 round 28px)' }, { opacity: 1, clipPath: 'inset(0 0 0 0 round 28px)' }],
        { duration: 900, easing: doux });
      sec.querySelectorAll('h2 .w > span').forEach((w, n) => w.animate([{ transform: 'translateY(105%)' }, { transform: 'none' }],
        { duration: 760, delay: n * 45, easing: doux, fill: 'backwards' }));
      [sec.querySelector('p.l'), sec.querySelector('.row')].forEach((x, n) => x && x.animate(
        [{ opacity: 0, transform: `translateY(${dir * 18}px)`, filter: 'blur(4px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
        { duration: 700, delay: 160 + n * 90, easing: doux, fill: 'backwards' }));
    };
  });
})();

// arrivée des sections au défilement (13/12, Teddy : « pareil pour le reste ») : chaque démo monte en se redressant,
// le texte, les questions, le formulaire et les étapes montent en place, au rythme du défilement ; une fois posé,
// l'élément redevient normal. Rien si l'utilisateur réduit les animations.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const els = [...document.querySelectorAll('.cat .md, .cat .tx, .faq-t, .faq-l > .faq-q, .dm-t, form.dm, .end.cta > h2, .end.cta > p.l, .end.cta .fin-etapes li')];
  if (!els.length) return;
  const doux = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  els.forEach(x => x.classList.add('monte'));
  let att = false;
  const maj = () => { att = false; const H = innerHeight;
    els.forEach(x => {
      const sec = x.closest('section') || x, r = sec.getBoundingClientRect();   // la section, jamais transformée : pas d'emballement
      if (r.top > H * 1.3 || r.bottom < -H * .3) { if (r.bottom < 0) { x.style.setProperty('--e', 1); x.classList.add('pose'); } return; }
      // les éléments en ligne (étapes, questions) partent l'un après l'autre
      const rang = x.matches('.fin-etapes li, .faq-q') ? [...x.parentNode.children].indexOf(x) : 0;
      const e = doux((H - r.top) / (H * (x.matches('.md') ? .75 : .55)) - rang * .06);
      x.style.setProperty('--e', e.toFixed(3)); x.classList.toggle('pose', e > .995);
    }); };
  addEventListener('scroll', () => { if (!att) { att = true; requestAnimationFrame(maj); } }, { passive: true });
  addEventListener('resize', maj); maj();
})();

// film au défilement (13/12 au soir, Teddy : « un scroll où tu te dis : ah ouais, ça rigole pas »). La maison à 360°
// filmée en un seul plan ; le film ne se lit pas, la position dans la page est sa tête de lecture. Il n'avance pas à
// vitesse constante : sous une phrase, un écran de défilement n'avance que d'une fraction de seconde ; entre deux
// phrases, la caméra file. Les vitesses sont reliées par une courbe sans angle (cubique monotone), donc la caméra
// ralentit avant un arrêt au lieu de piler. On ne demande une image que si c'est une autre image que celle à l'écran et
// que la précédente est arrivée (un décodeur sollicité soixante fois par seconde n'affiche plus rien). Le film est
// encodé pour ça : une image complète toutes les demi-secondes, aucune image qui dépend d'une image future.
// Technique inspirée du composant « Stone House » (21st.dev) ; code écrit pour Gravitik.
(() => {
  const sec = document.querySelector('.fd'); if (!sec) return;
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const s = sec.querySelector('.fd-s'), c = sec.querySelector('.fd-c'), v = sec.querySelector('.fd-v'), o = sec.querySelector('.fd-o'),
    bas = sec.querySelector('.fd-b'), barre = sec.querySelector('.fd-p i'), blocs = [...sec.querySelectorAll('.fd-t')], k = sec.querySelector('.fd-k');
  if (calme || !v) return;
  const IPS = 30, ARRET = 20.9;   // film rendu dans Unreal à 30 images par seconde, 21 s : on s'arrête quelques images avant la fin (« ended » ferait revenir au début)
  // défilement (0 à 1) → secondes de film ; les paliers presque plats sont ceux où une phrase se lit
  const T = [[0, 0], [0.03, 0.35], [0.17, 2.4], [0.3, 7.6], [0.34, 8.5], [0.48, 9.9], [0.56, 12.3], [0.6, 13.0], [0.75, 14.9],
    [0.87, 19.5], [0.93, ARRET], [1, ARRET]];
  const pentes = (() => { const n = T.length, d = [], m = new Array(n);
    for (let i = 0; i < n - 1; i++) d.push((T[i + 1][1] - T[i][1]) / (T[i + 1][0] - T[i][0]));
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (let i = 0; i < n - 1; i++) { if (!d[i]) { m[i] = m[i + 1] = 0; continue; }
      const a = m[i] / d[i], b = m[i + 1] / d[i], q = a * a + b * b; if (q > 9) { const t = 3 / Math.sqrt(q); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; } }
    return m; })();
  const temps = p => { let i = 0; while (i < T.length - 2 && p > T[i + 1][0]) i++;
    const [x0, y0] = T[i], [x1, y1] = T[i + 1], h = x1 - x0, t = Math.min(1, Math.max(0, (p - x0) / h)), t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * pentes[i] + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * pentes[i + 1]; };
  const borne = x => x < 0 ? 0 : x > 1 ? 1 : x, doux = t => t * t * (3 - 2 * t);
  const courbe = (pts, p) => { if (p <= pts[0][0]) return pts[0][1];
    for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; if (p <= x1) return y0 + (y1 - y0) * doux((p - x0) / (x1 - x0)); }
    return pts[pts.length - 1][1]; };
  // voile sombre en bas de l'image, seulement sous les phrases posées sur l'herbe
  const VOILE = [[0, .9], [0.17, .9], [0.22, 0], [0.55, 0], [0.585, .85], [0.75, .85], [0.79, 0], [0.86, 0], [0.92, 1], [1, 1]];
  // les blocs : lignes qui montent de leur masque à l'entrée, bloc qui s'efface en montant un peu à la sortie
  const B = blocs.map(el => ({ el, i: el.dataset.in.split(',').map(Number), o: el.dataset.out ? el.dataset.out.split(',').map(Number) : null,
    l: [...el.querySelectorAll('.fd-z > span')], autres: [...el.children].filter(x => !x.matches('.fd-g, .fd-m')), act: el.querySelector('a') }));
  const ecrits = new Map(), ecrire = (el, k, val) => { let m = ecrits.get(el); if (!m) ecrits.set(el, m = {}); if (m[k] === val) return; m[k] = val; el.style.setProperty(k, val); };

  // la source suit l'écran ; le décodeur est réveillé tout de suite (un téléphone ne charge pas une vidéo qu'on ne lit pas)
  const tel = matchMedia('(max-width: 820px)').matches;
  let charge = false, reveil = false;
  const charger = () => { if (charge) return; charge = true; // trois films, rendus en 4K dans Unreal puis réduits : coupe verticale 864 x 1440 pour les téléphones,
    // 1600 x 900 pour les écrans courants, 1920 x 1080 à partir de 2 600 pixels réels de large (écran dense)
    v.src = tel ? v.dataset.filmM : (innerWidth * (devicePixelRatio || 1) >= 2600 && v.dataset.filmK ? v.dataset.filmK : v.dataset.filmD); v.muted = true; v.defaultMuted = true; v.setAttribute('muted', ''); v.load(); reveiller();
    // serveur sans requêtes partielles : la vidéo n'est pas « déplaçable » ; on la charge en entier en mémoire, une adresse
    // locale l'est toujours
    v.addEventListener('loadedmetadata', () => { if (v.seekable.length && v.seekable.end(0) > 0) return;
      fetch(v.currentSrc).then(r => r.blob()).then(b => { v.src = URL.createObjectURL(b); reveil = false; reveiller(); }).catch(() => {}); }, { once: true }); };
  const reveiller = () => { if (reveil || !charge) return; const r = v.play(); if (r) r.then(() => { reveil = true; v.pause(); }).catch(() => {}); };
  addEventListener('touchend', reveiller, { passive: true }); addEventListener('pointerup', reveiller, { passive: true });

  // la souris (ordinateur) décale un peu l'image dans le cadre, comme à travers une fenêtre ; le cadre centré
  // (ordinateur) garde son décalage de centrage dans la transformation écrite ici
  let mx = 0, my = 0, sx = 0, sy = 0;
  const centre = matchMedia('(min-width: 768px)');
  if (matchMedia('(pointer: fine)').matches) addEventListener('pointermove', e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  let ok = false, id = 0, suivi = 0, premier = true, tPrec = 0;
  const image = now => {
    if (!ok) return; id = requestAnimationFrame(image);
    const dt = tPrec ? Math.min(64, now - tPrec) : 16.7; tPrec = now;
    const H = c.clientHeight, r = s.getBoundingClientRect(), course = Math.max(1, r.height - H), fait = -r.top;
    const but = borne(fait / course);
    if (premier) { suivi = but; premier = false; }
    suivi += (but - suivi) * (1 - Math.pow(1 - .2, dt / 16.7)); if (Math.abs(but - suivi) < 3e-4) suivi = but;
    const p = suivi, t = Math.min(temps(p), ARRET);
    const cible = Math.min((Math.floor(t * IPS) + .5) / IPS, ARRET);
    if (v.readyState >= 1 && !v.seeking && Math.abs(v.currentTime - cible) > .02) v.currentTime = cible;
    // l'image figée de la fin se rapproche encore un peu (2,5 % au plus), le bas se fond dans la suite de la page
    const fin = doux(borne((p - .93) / .07)), sortie = borne((fait - course) / H);
    // entrée et sortie du cadre (14/12, Teddy : « le cadre de l'image qui apparaît en parallaxe ») : il monte moins vite
    // que la page, penché en arrière, plus petit et à demi éteint, puis se redresse en arrivant ; l'image, agrandie à
    // l'intérieur, se pose plus lentement que lui (profondeur). À la fin, il recule, monte et s'assombrit. Calé sur le
    // défilement lui-même, sans retard ; seule la souris est lissée. Une fois arrivé, le cadre reste à plat (sans
    // perspective) : penché, ses coins arrondis seraient redécoupés à chaque image du film (mesuré : 432 images
    // affichées en 6 s au lieu de 1 040).
    const E = 1 - Math.pow(1 - borne(1 + fait / H), 3), S = doux(sortie);
    const lis = 1 - Math.pow(1 - .07, dt / 16.7); sx += (mx - sx) * lis; sy += (my - sy) * lis;
    if (Math.abs(mx - sx) < 2e-3) sx = mx; if (Math.abs(my - sy) < 2e-3) sy = my;
    const base = centre.matches ? 'translate(-50%,-50%) ' : '', y = ((1 - E) * 120 - S * 70).toFixed(1), z = (.8 + .2 * E - .08 * S).toFixed(4);
    ecrire(k, 'transform', E < .999 ? `${base}perspective(1800px) translate3d(0,${y}px,0) rotateX(${((1 - E) * 16).toFixed(2)}deg) scale(${z})`
      : `${base}translate3d(0,${y}px,0) scale(${z})`);
    ecrire(k, 'opacity', ((.25 + .75 * E) * (1 - .55 * S)).toFixed(3));
    ecrire(v, 'transform', `translate3d(${(-sx * .9).toFixed(2)}%,${(-(1 - E) * 5 - sy * .7).toFixed(2)}%,0) scale(${(1.025 + .02 * fin + .005 * sortie + .16 * (1 - E)).toFixed(4)})`);
    ecrire(o, 'opacity', courbe(VOILE, p).toFixed(3));
    ecrire(bas, 'opacity', doux(borne((fait - (course - H * .6)) / (H * .6))).toFixed(3));
    ecrire(barre, 'transform', `scaleX(${p.toFixed(4)})`);
    for (const b of B) {
      const e = doux(borne((p - b.i[0]) / (b.i[1] - b.i[0]))), x = b.o ? doux(borne((p - b.o[0]) / (b.o[1] - b.o[0]))) : 0, vis = e * (1 - x);
      b.l.forEach((l, j) => ecrire(l, 'transform', `translate3d(0,${((1 - doux(borne((p - b.i[0] - j * .006) / (b.i[1] - b.i[0])))) * 108).toFixed(2)}%,0)`));
      b.autres.forEach((a, j) => { const ea = doux(borne((p - b.i[0] - .012 - j * .008) / (b.i[1] - b.i[0])));
        ecrire(a, 'opacity', ea.toFixed(3)); ecrire(a, 'transform', `translate3d(0,${((1 - ea) * 16).toFixed(1)}px,0)`); });
      ecrire(b.el, 'opacity', (b.l.length ? Math.min(1, vis * 1.6) : vis).toFixed(3));
      ecrire(b.el, 'transform', `translate3d(0,${(-x * 10).toFixed(1)}px,0)`);
      ecrire(b.el, 'filter', x > .02 && vis > .002 ? `blur(${(x * 2).toFixed(2)}px)` : 'none');
      if (b.act) ecrire(b.el, 'visibility', vis < .02 ? 'hidden' : 'visible');
    }
  };
  new IntersectionObserver(([en]) => { const dedans = en.isIntersecting;
    if (dedans) charger();
    if (dedans && !ok) { ok = true; tPrec = 0; id = requestAnimationFrame(image); } else if (!dedans && ok) { ok = false; cancelAnimationFrame(id); } },
    { rootMargin: '60% 0px' }).observe(s);
  // chargé dès que la page est prête, pour que le film soit là quand on y arrive
  if (document.readyState === 'complete') setTimeout(charger, 300); else addEventListener('load', () => setTimeout(charger, 300));
})();

// sections empilées (14/12, Teddy, d'après le reel « 500 € vs 20 000 € », n° 1 « transitions entre sections ») : sur
// ordinateur, chaque bloc de l'accueil reste posé quand on arrive à sa fin, et le suivant monte par-dessus comme une
// carte ; celui du dessous recule un peu, s'arrondit et s'efface. Une section blanche qui monte est opaque (gris très
// clair) pendant qu'elle couvre la précédente, puis redevient transparente une fois arrivée, sur le fond blanc animé.
// Un bloc plus haut que l'écran (diapositives) défile normalement et ne se pose qu'à sa dernière image.
// Hors empilement (14/12, Teddy) : le film de la maison, qui garde son propre défilement, et la fin de la page à partir
// des tarifs, pour que tarifs, questions et formulaire restent entiers à l'écran ; le bloc qui les précède ne se pose pas.
// Rien sur téléphone ni si l'utilisateur réduit les animations : le défilement y reste simple.
(() => {
  const main = document.querySelector('main'); if (!main || !document.querySelector('main > .nuit > .hero')) return;
  const actif = matchMedia('(min-width: 901px) and (min-height: 560px) and (prefers-reduced-motion: no-preference)');
  const blocs = [...main.children].filter(x => !x.matches('script, .ancre'));
  // accueil « qui flotte » (15/12, Teddy : « au début, ça bug un petit peu ») : rien ne s'empile, la page
  // défile librement au-dessus du fond
  const fin = document.body.classList.contains('flotte') ? 0 : blocs.findIndex(x => x.matches('.blk')), hors = i => i < 0 || i >= blocs.length || blocs[i].matches('.fd') || (fin >= 0 && i >= fin);
  // posé (collant) : dans l'empilement et suivi d'un bloc qui l'est aussi ; « monte » : arrive par-dessus un bloc posé
  const pose = i => !hors(i) && !hors(i + 1), monte = i => i > 0 && pose(i - 1);
  const borne = x => x < 0 ? 0 : x > 1 ? 1 : x, doux = t => t * t * (3 - 2 * t);
  let H = innerHeight, att = false, on = false;
  const regler = () => {
    on = actif.matches; H = innerHeight; document.documentElement.classList.toggle('pile', on);
    blocs.forEach((b, i) => {
      b.classList.toggle('pile-pose', on && pose(i)); b.classList.toggle('pile-monte', on && monte(i));
      if (!on) { b.style.removeProperty('--pile-h'); b.style.removeProperty('--pile-z'); b.style.removeProperty('transform-origin'); return; }
      const h = b.offsetHeight;
      b.style.setProperty('--pile-h', Math.min(0, H - h) + 'px'); b.style.setProperty('--pile-z', i + 1);
      b.style.transformOrigin = `50% ${Math.max(H / 2, h - H / 2)}px`;   // le centre de la partie visible quand il est posé
    });
    maj();
  };
  const ecrits = new WeakMap(), ecrire = (el, k, v) => { let m = ecrits.get(el); if (!m) ecrits.set(el, m = {}); if (m[k] === v) return; m[k] = v; el.style.setProperty(k, v); };
  const maj = () => { att = false; if (!on) return;
    blocs.forEach((b, i) => {
      const n = blocs[i + 1];
      // couverture : 0 quand le haut du bloc suivant est en bas de l'écran, 1 quand il touche le haut
      const c = pose(i) ? doux(borne(1 - n.getBoundingClientRect().top / H)) : 0;
      ecrire(b, '--pile-c', c.toFixed(3));
      // arrivée du bloc lui-même : 0 tant qu'il monte, 1 posé
      const a = monte(i) ? borne(1 - b.getBoundingClientRect().top / (H * .12)) : 1;
      ecrire(b, '--pile-a', a.toFixed(3));
      // un bloc entièrement recouvert reste à sa place sous les autres : on le cache et on arrête ses vidéos
      const cache = c > .995;
      if (cache !== !!b._cache) { b._cache = cache; b.classList.toggle('pile-cache', cache);
        b.querySelectorAll('video').forEach(v => { if (cache) v.pause(); else if (v._vu && !v.closest('.fd')) { const r = v.play(); if (r) r.catch(() => {}); } }); }
    });
    // points de progression : les blocs posés restent « à l'écran » pour l'observateur ; on prend le dernier arrivé
    if (dots.length) { let k = 0; blocs.forEach((b, i) => { if (b.getBoundingClientRect().top <= H * .5) k = i; });
      let d = null; for (let i = k; i >= 0 && !d; i--) d = dots.find(x => { const t = document.querySelector(x.hash); return t && blocs[i].contains(t); });
      dots.forEach(x => x.classList.toggle('on', x === d)); }
  };
  const dots = [...document.querySelectorAll('.dots a')];
  addEventListener('scroll', () => { if (!att) { att = true; requestAnimationFrame(maj); } }, { passive: true });
  addEventListener('resize', regler); actif.addEventListener('change', regler);
  // les hauteurs bougent quand les médias et les polices arrivent
  if ('ResizeObserver' in window) { let t; const ro = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(regler, 120); }); blocs.forEach(b => ro.observe(b)); }
  regler();
})();

// visite du salon (accueil, 14/12) : le cadre de la démo automatique entre en parallaxe, comme celui du film. Il monte
// moins vite que la page, arrive penché et plus petit, puis se redresse ; l'image se pose plus lentement que lui. Penché
// seulement pendant l'entrée : à plat, le cadre arrondi n'est pas redécoupé à chaque image (même mesure que le film)
(() => {
  const sec = document.querySelector('.sv'), k = sec && sec.querySelector('.sv-k'), v = k && k.querySelector('video');
  if (!k || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const borne = x => x < 0 ? 0 : x > 1 ? 1 : x;
  const ecrits = {}, ecrire = (el, p, x) => { const c = (el === k ? 'k' : 'v') + p; if (ecrits[c] === x) return; ecrits[c] = x; el.style.setProperty(p, x); };
  let att = false;
  const maj = () => { att = false;
    const r = k.getBoundingClientRect(), H = innerHeight;
    if (r.top > H * 1.2 || r.bottom < -H * .2) return;
    // 0 quand le haut du cadre touche le bas de l'écran, 1 quand il en a parcouru les deux tiers
    const E = 1 - Math.pow(1 - borne((H - r.top) / (H * .66)), 3);
    const y = ((1 - E) * 90).toFixed(1), z = (.86 + .14 * E).toFixed(4);
    ecrire(k, 'transform', E < .999 ? `perspective(1600px) translate3d(0,${y}px,0) rotateX(${((1 - E) * 14).toFixed(2)}deg) scale(${z})` : 'none');
    ecrire(k, 'opacity', (.3 + .7 * E).toFixed(3));
    if (v) ecrire(v, 'transform', E < .999 ? `translate3d(0,${(-(1 - E) * 6).toFixed(2)}%,0) scale(${(1 + .14 * (1 - E)).toFixed(4)})` : 'none');
  };
  addEventListener('scroll', () => { if (!att) { att = true; requestAnimationFrame(maj); } }, { passive: true });
  addEventListener('resize', maj); maj();
})();

// accueil « qui flotte » (15/12, Teddy) : textes et images glissent un peu en décalage pendant le défilement, les textes
// un peu plus lents que la page, les images un peu plus rapides ; avec le fond qui monte encore plus lentement (fond.js),
// la page semble flotter. Positions mesurées une fois (et quand les hauteurs bougent), puis rien que des calculs à chaque
// image : aucune lecture de mise en page pendant le défilement. Propriété « translate », qui s'ajoute aux animations
// d'arrivée (transform) sans les déranger. Rien si l'utilisateur réduit les animations ; amplitude moitié sur téléphone.
(() => {
  if (!document.body.classList.contains('flotte') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const regles = [['main > .cat > .tx', .06], ['main > .cat > .md', -.05], ['main > .sv > .sv-tx', .05], ['main > .tarifs > .ta-t', .05],
    ['main > .end.cta > h2, main > .end.cta > .l', .06], ['main > .end.cta > .fin-etapes', -.04], ['.faq-t', .05], ['.dm-t', .04],
    ['.qui-p', -.05], ['.qui-t', .04]];
  const els = [];
  regles.forEach(([sel, v]) => document.querySelectorAll(sel).forEach(el => { el.classList.add('flt'); els.push({ el, v, y: 0, h: 0, d: 0 }); }));
  if (!els.length) return;
  let H = innerHeight, k = 1, att = false;
  const mesurer = () => { H = innerHeight; k = innerWidth < 821 ? .5 : 1;
    els.forEach(o => { const r = o.el.getBoundingClientRect(); o.y = r.top + scrollY - o.d; o.h = r.height; }); maj(); };
  const maj = () => { att = false; const Y = scrollY;
    els.forEach(o => { const c = o.y + o.h / 2 - Y - H / 2;            // distance du centre de l'élément au centre de l'écran
      if (c > H * 1.6 || c < -H * 1.6) return;                         // loin de l'écran : on n'y touche pas
      const p = Math.max(-1.2, Math.min(1.2, c / H)), d = Math.round(p * H * o.v * k * 10) / 10;
      if (d !== o.d) { o.d = d; o.el.style.translate = '0 ' + d + 'px'; } }); };
  addEventListener('scroll', () => { if (!att) { att = true; requestAnimationFrame(maj); } }, { passive: true });
  addEventListener('resize', mesurer);
  if ('ResizeObserver' in window) { let t; new ResizeObserver(() => { clearTimeout(t); t = setTimeout(mesurer, 150); }).observe(document.body); }
  addEventListener('load', mesurer); mesurer();
})();
