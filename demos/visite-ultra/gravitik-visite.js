// Visite 3D Ultra : interface Gravitik autour du moteur (copiée par preparer_pages.py, chargée en fin de page).
// Couverture en français, barre du haut (logo, aide, fermer), points de vue au pouce, aide au premier lancement.
(() => {
  const $ = (id) => document.getElementById(id);
  const doigt = matchMedia('(pointer: coarse)').matches;
  const CUBE = '<svg viewBox="-1 -1 109.5 102" aria-hidden="true" focusable="false"><path d="M77.3 26.7 50-.61V20.61L66.7 37.3Z" fill="#CC3150"/><path d="M50-.61-.61 50H20.61L50 20.61Z" fill="#841D40"/><path d="M-.61 50 50 100.61V79.39L20.61 50Z" fill="#CC3150"/><path d="M50 100.61 108.11 42.5 71.89 57.5 50 79.39Z" fill="#841D40"/><path d="M108.11 42.5H52V57.5H71.89Z" fill="#CC3150"/></svg>';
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
  // Panneau de lumière et deux accès directs aux fenêtres.
  const lum = document.createElement('button'); lum.type = 'button'; lum.className = 'gk-lumiere';
  lum.setAttribute('aria-label', 'Régler l’heure et les lampes');
  lum.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Ambiance</span>';
  droite.appendChild(lum);
  droite.appendChild(ab);
  const fermer = document.createElement('a'); fermer.className = 'gk-fermer'; fermer.href = '/'; fermer.textContent = 'Fermer';
  fermer.addEventListener('click', (e) => { if (document.referrer.startsWith(location.origin) && history.length > 1) { e.preventDefault(); history.back(); } });
  droite.appendChild(fermer);
  document.body.appendChild(haut);

  $('qk-aide-l').innerHTML = (doigt
    ? ['Glissez le doigt pour regarder autour de vous', 'Touchez un endroit pour vous y rendre', 'Touchez une lampe pour allumer ou éteindre', 'Choisissez Mer ou Fenêtre en bas']
    : ['Glissez avec la souris pour regarder', 'Cliquez un endroit pour vous y rendre', 'Cliquez une lampe pour allumer ou éteindre', 'Ou marchez avec Z Q S D ou les flèches', 'Réglez l’heure avec le bouton Ambiance']).map((t) => '<li>' + t + '</li>').join('');
  // les boutons envoient la touche du point de vue, tenue 200 ms : le pion lit l'état des touches à chaque image
  const touche = (k) => { const o = { key: String(k), code: 'Digit' + k, keyCode: 48 + k, which: 48 + k, bubbles: true };
    [cv, document].forEach((c) => c.dispatchEvent(new KeyboardEvent('keydown', o)));
    setTimeout(() => [cv, document].forEach((c) => c.dispatchEvent(new KeyboardEvent('keyup', o))), 200); };
  const mer = pts.querySelector('[data-k="4"]');
  mer.textContent = 'Vue mer';
  const fen = document.createElement('button');
  fen.type = 'button'; fen.dataset.k = '6'; fen.textContent = 'Fenêtre';
  pts.firstElementChild.after(mer, fen);
  const panel = document.createElement('section');
  panel.id = 'gk-reglages'; panel.hidden = true;
  panel.setAttribute('aria-label', 'Ambiance du salon');
  panel.innerHTML = '<div class="gk-presets"><button type="button">Jour</button><button type="button">Soir</button><button type="button">Nuit</button></div>'
    + '<label for="gk-heure">Heure <output id="gk-h"></output></label><input id="gk-heure" type="range" min="0" max="31" value="0">'
    + '<label for="gk-lampes">Éclairage intérieur <output id="gk-l"></output></label><input id="gk-lampes" type="range" min="0" max="31" value="0">';
  haut.appendChild(panel);
  const heure = $('gk-heure'), lampes = $('gk-lampes'), choix = [...panel.querySelectorAll('button')];
  lum.setAttribute('aria-controls', panel.id); lum.setAttribute('aria-expanded', 'false');
  const ouvrir = visible => { panel.hidden = !visible; lum.setAttribute('aria-expanded', String(visible)); };
  lum.addEventListener('click', () => { montrer(false); cacher(); ouvrir(panel.hidden); });
  document.addEventListener('pointerdown', e => {
    if (!panel.hidden && !panel.contains(e.target) && !lum.contains(e.target)) ouvrir(false);
  }, true);
  document.addEventListener('keydown', e => {
    if (e.code === 'KeyL' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !panel.contains(e.target)) {
      lampes.value = +lampes.value > 1 ? 0 : 27;
      manuel = true; afficher(false);
    }
    if (e.key === 'Escape' && !panel.hidden) { ouvrir(false); lum.focus(); }
  });
  // Même canal clavier que les points de vue. Deux valeurs à 32 niveaux,
  // échantillonnées ensemble par le pion, puis fondu continu dans Unreal.
  const bits = 'BCFGHIJKMN';
  let relache, demande = 0, actifs = new Set();
  const emettre = (k, appui) => {
    const n = k.charCodeAt(0);
    cv.dispatchEvent(new KeyboardEvent(appui ? 'keydown' : 'keyup', {
      key:k.toLowerCase(), code:'Key'+k, keyCode:n, which:n, bubbles:true }));
  };
  const liberer = () => {
    emettre('P', false); actifs.delete('P'); actifs.forEach(k => emettre(k, false)); actifs.clear();
  };
  const envoyer = () => {
    demande = 0; clearTimeout(relache);
    const code = +heure.value | (+lampes.value << 5);
    [...bits].forEach((k,i) => {
      const on = !!(code & (1 << i));
      if (actifs.has(k) !== on) { emettre(k, on); if (on) actifs.add(k); else actifs.delete(k); }
    });
    if (!actifs.has('P')) { emettre('P', true); actifs.add('P'); }
    relache = setTimeout(liberer, 160);
  };
  window.addEventListener('blur', () => { cancelAnimationFrame(demande); demande = 0; clearTimeout(relache); liberer(); });
  let manuel = false;
  const presets = [[0,0],[22,25],[31,17]];
  const afficher = (transmettre = true) => {
    const min = 12*60 + Math.round(+heure.value*600/31/5)*5;
    $('gk-h').textContent = Math.floor(min/60)+' h '+String(min%60).padStart(2,'0');
    $('gk-l').textContent = Math.round(+lampes.value*100/31)+' %';
    heure.setAttribute('aria-valuetext', $('gk-h').textContent);
    lampes.setAttribute('aria-valuetext', $('gk-l').textContent);
    choix.forEach((b,i) => b.setAttribute('aria-pressed', +heure.value === presets[i][0]));
    if (transmettre && !demande) demande = requestAnimationFrame(envoyer);
  };
  choix.forEach((b,i) => b.addEventListener('click', () => {
    manuel = false;
    [heure.value,lampes.value] = presets[i]; afficher();
  }));
  heure.addEventListener('input', () => {
    if (!manuel) lampes.value = Math.round(25*Math.max(0, Math.min(1,(+heure.value-9)/13)) - Math.max(0,+heure.value-22)*8/9);
    afficher();
  });
  lampes.addEventListener('input', () => { manuel = true; afficher(); });
  afficher(false);
  // Z Q S D (ou W A S D) traversent le panneau : on referme et on rend la main à la visite.
  const lettreMarche = e => /^Key[WASDZQ]$/.test(e.code) || /^[zqsdwa]$/i.test(e.key);
  panel.addEventListener('keydown', e => {
    if (lettreMarche(e)) {
      // le moteur ignore les touches tapées dans un curseur : on la renvoie à la vue 3D
      e.preventDefault(); e.stopPropagation(); ouvrir(false); cv.focus({ preventScroll:true });
      cv.dispatchEvent(new KeyboardEvent('keydown', { key:e.key, code:e.code, keyCode:e.keyCode, which:e.which, bubbles:true }));
      return;
    }
    if (e.key !== 'Escape') e.stopPropagation();
  });
  panel.addEventListener('keyup', e => { if (!lettreMarche(e)) e.stopPropagation(); });
  pts.querySelectorAll('button').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation();
    ouvrir(false);
    pts.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); touche(+b.dataset.k); cv.focus(); }));
  // libellés courts sur téléphone : les vues extérieures restent à portée de pouce
  const COURTS = { 1: 'Entrée', 2: 'Salon', 3: 'Repas', 4: 'Mer', 5: 'Lecture', 6: 'Fenêtre' };
  const longs = {}; pts.querySelectorAll('button').forEach((b) => { longs[b.dataset.k] = b.textContent; b.title = b.textContent; });
  const etroit = matchMedia('(max-width:640px)');
  const libelles = () => pts.querySelectorAll('button').forEach((b) => { b.textContent = etroit.matches ? COURTS[b.dataset.k] : longs[b.dataset.k]; });
  libelles(); etroit.addEventListener('change', libelles);
  // L'anneau est rendu en 3D par le pion. L'invite tactile laisse passer le geste.
  const invite = document.createElement('div');
  invite.className = 'gk-invite';
  invite.setAttribute('role','status');
  invite.hidden = true;
  invite.innerHTML = doigt ? '<span aria-hidden="true"></span>Touchez le sol pour avancer'
    : '<b aria-hidden="true"><kbd>Z</kbd><kbd>Q</kbd><kbd>S</kbd><kbd>D</kbd></b>ou les flèches pour marcher';
  document.body.appendChild(invite);
  let attente, debut, guider = !sessionStorage.gkMarche;
  const cacher = () => { clearTimeout(attente); invite.hidden = true; };
  const indiquer = () => {
    if (!guider || aide.style.display === 'block') return;
    invite.hidden = false;
    attente = setTimeout(() => { guider = false; cacher(); }, 9500);
  };
  const montrer = v => {
    aide.style.display = v ? 'block' : 'none';
    ab.setAttribute('aria-expanded', String(v));
    if (v) { ouvrir(false); cacher(); } else indiquer();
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
  // au clavier, l'invite disparaît dès le premier pas
  document.addEventListener('keydown', e => {
    if (!guider || !(/^Key[WASDZQ]$/.test(e.code) || /^Arrow/.test(e.key))) return;
    guider = false; cacher(); sessionStorage.gkMarche = '1';
  });
  $('qk-aide-ok').addEventListener('click', () => { montrer(false); cv.focus(); });
  ab.addEventListener('click', () => montrer(aide.style.display !== 'block'));
  // l'interface apparaît quand la couverture du moteur s'est levée
  const pret = () => { document.documentElement.classList.add('gk-visite');
    cv.focus({ preventScroll:true });
    if (doigt) { touche(0); indiquer(); }
    else if (sessionStorage.qkAide) indiquer();
    else if (!sessionStorage.qkAide) { sessionStorage.qkAide = 1; montrer(true); } };
  const t = setInterval(() => { const c = $('cover');
    if (!c || getComputedStyle(c).display === 'none' || c.hidden || +getComputedStyle(c).opacity < .05) { clearInterval(t); pret(); } }, 300);
})();
