// Visite 3D Ultra : interface Gravitik autour du moteur (copiée par preparer_pages.py, chargée en fin de page).
// Couverture en français, barre du haut (logo, aide, fermer), points de vue au pouce, aide au premier lancement.
(() => {
  const $ = (id) => document.getElementById(id);
  const doigt = matchMedia('(pointer: coarse)').matches;
  const CUBE = '<svg viewBox="19 13.5 62 72" aria-hidden="true" focusable="false"><path d="M50 15.8 78.1 32 50 48.2 21.9 32Z" fill="currentColor"/>'
    + '<path d="M20.4 34.3 48.4 50.9V83.3L20.4 67.1Z" fill="#9DA3AE"/><path d="M51.6 50.9 79.6 34.3V67.1L51.6 83.3Z" fill="#3F7BFF"/></svg>';
  document.title = 'Visite 3D Ultra, le salon · Gravitik';
  document.documentElement.lang = 'fr';

  // couverture
  const titre = $('cover-title'), bloc = titre && titre.parentNode;
  if (bloc) {
    const marque = document.createElement('div'); marque.className = 'gk-marque'; marque.innerHTML = CUBE + '<span>Gravitik</span>';
    bloc.insertBefore(marque, titre);
    titre.textContent = 'Visite 3D Ultra';
    const sous = document.createElement('p'); sous.className = 'gk-sous'; sous.textContent = 'Le salon, en marche libre';
    titre.after(sous);
    const entrer = document.createElement('button'); entrer.type = 'button'; entrer.className = 'gk-entrer'; entrer.textContent = 'Entrer dans la visite';
    $('loader').after(entrer);
  }
  // le texte d'avancement du moteur, en français et sans détail technique
  const nombre = (s) => String(Math.round(parseFloat(s)));
  const regles = [
    [/^Downloading ([\d.]+) of ([\d.]+) MB/, (m) => `Téléchargement de la visite : ${nombre(m[1])} sur ${nombre(m[2])} Mo`],
    [/^Downloading/, () => 'Téléchargement de la visite…'],
    [/^Starting the engine/, () => 'Démarrage du moteur…'],
    [/^Loading textures/, () => 'Chargement des matières…'],
    [/^Loading the level/, () => 'Ouverture du salon…'],
    [/^Preparing shaders ([\d]+) \/ ([\d]+)/, (m) => `Préparation de l’image : ${Math.round(100 * m[1] / Math.max(1, m[2]))} %`],
    [/^(Ready: preparing|Prêt : préparation)/, () => 'Préparation de l’image…'],
    [/^(Ready|Prêt)/, () => '__pret__'],
    [/^(Tap to start|Touchez)/, () => 'Touchez l’écran pour commencer'],
    [/^(Starting|Démarrage)/, () => 'Démarrage…'],
    [/^(Switching|Restarting)/, () => 'Redémarrage…'],
  ];
  const texte = $('progress-text'), cover = $('cover');
  let ecrit = false;
  const traduire = () => {
    if (ecrit || !texte) return;
    const t = texte.textContent.trim();
    for (const [re, f] of regles) {
      const m = t.match(re);
      if (!m) continue;
      const fr = f(m);
      if (fr === '__pret__') { cover.classList.add('gk-pret'); return; }
      if (fr !== t) { ecrit = true; texte.textContent = fr; ecrit = false; }
      return;
    }
  };
  if (texte) { new MutationObserver(traduire).observe(texte, { childList: true, characterData: true, subtree: true }); traduire(); }

  // barre du haut et points de vue
  const cv = $('canvas'), pts = $('qk-pts'), aide = $('qk-aide'), ab = $('qk-aide-b');
  const haut = document.createElement('div'); haut.id = 'gk-haut';
  haut.innerHTML = '<a class="gk-logo" href="/" aria-label="Gravitik, accueil">' + CUBE + '<span>Gravitik</span></a><div class="gk-droite"></div>';
  const droite = haut.querySelector('.gk-droite');
  // interrupteur : passe du jour au soir, lampes allumées (touche L du pion, fondu dans le moteur)
  const lum = document.createElement('button'); lum.type = 'button'; lum.className = 'gk-lumiere';
  lum.setAttribute('aria-label', 'Allumer ou éteindre les lumières');
  lum.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Lumières</span>';
  droite.appendChild(lum);
  droite.appendChild(ab);
  const fermer = document.createElement('a'); fermer.className = 'gk-fermer'; fermer.href = '/'; fermer.textContent = 'Fermer';
  fermer.addEventListener('click', (e) => { if (document.referrer.startsWith(location.origin) && history.length > 1) { e.preventDefault(); history.back(); } });
  droite.appendChild(fermer);
  document.body.appendChild(haut);

  $('qk-aide-l').innerHTML = (doigt
    ? ['Glissez le doigt pour regarder autour de vous', 'Touchez un endroit pour vous y rendre', 'Touchez une lampe pour allumer ou éteindre', 'Ou choisissez un point de vue en bas']
    : ['Glissez avec la souris pour regarder', 'Cliquez un endroit pour vous y rendre', 'Cliquez une lampe pour allumer ou éteindre', 'Ou marchez avec Z Q S D ou les flèches', 'Les points de vue sont en bas']).map((t) => '<li>' + t + '</li>').join('');
  // les boutons envoient la touche du point de vue, tenue 200 ms : le pion lit l'état des touches à chaque image
  const touche = (k) => { const o = { key: String(k), code: 'Digit' + k, keyCode: 48 + k, which: 48 + k, bubbles: true };
    [cv, document].forEach((c) => c.dispatchEvent(new KeyboardEvent('keydown', o)));
    setTimeout(() => [cv, document].forEach((c) => c.dispatchEvent(new KeyboardEvent('keyup', o))), 200); };
  lum.addEventListener('click', (e) => { e.stopPropagation(); const o = { key: 'l', code: 'KeyL', keyCode: 76, which: 76, bubbles: true };
    [cv, document].forEach((c) => c.dispatchEvent(new KeyboardEvent('keydown', o)));
    setTimeout(() => [cv, document].forEach((c) => c.dispatchEvent(new KeyboardEvent('keyup', o))), 200); cv.focus(); });
  pts.querySelectorAll('button').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation();
    pts.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); touche(+b.dataset.k); cv.focus(); }));
  // libellés courts sur téléphone : les cinq points de vue tiennent sur une rangée
  const COURTS = { 1: 'Entrée', 2: 'Salon', 3: 'Repas', 4: 'Baie', 5: 'Lecture' };
  const longs = {}; pts.querySelectorAll('button').forEach((b) => { longs[b.dataset.k] = b.textContent; b.title = b.textContent; });
  const etroit = matchMedia('(max-width:640px)');
  const libelles = () => pts.querySelectorAll('button').forEach((b) => { b.textContent = etroit.matches ? COURTS[b.dataset.k] : longs[b.dataset.k]; });
  libelles(); etroit.addEventListener('change', libelles);
  // L'anneau est rendu en 3D par le pion. L'invite tactile laisse passer le geste.
  const invite = document.createElement('div');
  invite.className = 'gk-invite';
  invite.setAttribute('role','status');
  invite.hidden = true;
  invite.innerHTML = '<span aria-hidden="true"></span>Touchez le sol pour avancer';
  document.body.appendChild(invite);
  let attente, debut, guider = doigt && !sessionStorage.gkMarche;
  const cacher = () => { clearTimeout(attente); invite.hidden = true; };
  const indiquer = () => {
    if (!guider || aide.style.display === 'block') return;
    invite.hidden = false;
    attente = setTimeout(() => { guider = false; cacher(); }, 9500);
  };
  const montrer = v => {
    aide.style.display = v ? 'block' : 'none';
    ab.setAttribute('aria-expanded', String(v));
    if (v) cacher(); else indiquer();
  };
  cv.addEventListener('pointerdown', e => {
    debut = e.isPrimary && { x:e.clientX, y:e.clientY, id:e.pointerId };
  });
  cv.addEventListener('pointercancel', () => { debut = null; });
  cv.addEventListener('pointerup', e => {
    if (!debut || e.pointerId !== debut.id) return;
    const d = Math.hypot(e.clientX - debut.x, e.clientY - debut.y);
    debut = null;
    if (d > Math.max(8, innerWidth * .035)) return;
    guider = false; cacher();
    if (doigt) sessionStorage.gkMarche = '1';
    pts.querySelectorAll('button').forEach(b => b.removeAttribute('aria-pressed'));
  });
  pts.addEventListener('click', () => { guider = false; cacher(); });
  $('qk-aide-ok').addEventListener('click', () => { montrer(false); cv.focus(); });
  ab.addEventListener('click', () => montrer(aide.style.display !== 'block'));
  // l'interface apparaît quand la couverture du moteur s'est levée
  const pret = () => { document.documentElement.classList.add('gk-visite');
    if (doigt) { touche(0); indiquer(); }
    else if (!sessionStorage.qkAide) { sessionStorage.qkAide = 1; montrer(true); } };
  const t = setInterval(() => { const c = $('cover');
    if (!c || getComputedStyle(c).display === 'none' || c.hidden || +getComputedStyle(c).opacity < .05) { clearInterval(t); pret(); } }, 300);
})();
