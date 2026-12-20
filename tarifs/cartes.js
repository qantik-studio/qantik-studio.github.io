// Page Tarifs : cartes interactives, bloc Promoteurs et défilement amorti (20/12/2026). Styles : cartes.css.
// La soie est le shader des sections noires (shader.js), avec une réaction à la souris. Deux canevas WebGL : un pour le
// bloc Promoteurs, un seul pour toutes les cartes (glissé dans la carte active). 30 images par seconde au plus, à
// l'arrêt hors écran ; image fixe et pas d'inclinaison si l'utilisateur réduit les animations.
(() => {
  document.documentElement.classList.add('g-js');
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const survol = matchMedia('(hover: hover)').matches;
  const tel = matchMedia('(max-width: 820px)').matches;
  const eco = !!(navigator.connection && navigator.connection.saveData);
  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const BRUIT = `float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}`;

  // Petit moteur commun : un triangle plein écran, des uniformes r (taille), t (temps), g (gain), m (souris), k (force).
  function moteur(c, fs) {
    const gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const sh = (ty, src) => { const o = gl.createShader(ty); gl.shaderSource(o, src); gl.compileShader(o); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = {}; ['r', 't', 'g', 'm', 'k', 's'].forEach(n => u[n] = gl.getUniformLocation(pr, n));
    const t0 = performance.now();
    const o = { mx: -9999, my: -9999, k: 0, kc: 0, g: 0, s: 0,
      taille(ech) { const b = c.getBoundingClientRect(), w = Math.max(2, Math.round(b.width * ech)), hh = Math.max(2, Math.round(b.height * ech));
        if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; gl.viewport(0, 0, w, hh); } o.ech = ech; },
      dessine(now) { o.g = Math.min(1, o.g + .06); o.k += (o.kc - o.k) * .12;
        gl.uniform2f(u.r, c.width, c.height); gl.uniform1f(u.t, (now - t0) / 1000 + 40); gl.uniform1f(u.g, calme ? 1 : o.g);
        gl.uniform2f(u.m, o.mx * o.ech, c.height - o.my * o.ech); gl.uniform1f(u.k, o.k); gl.uniform1f(u.s, o.s);
        gl.drawArrays(gl.TRIANGLES, 0, 3); } };
    return o;
  }

  // ---- 1. Fond blanc du site (plis argent), repris de fond.g-js ----
  const fond = null; // le fond blanc est dessiné par fond.js

  // ---- 2. Soie bleue et filaments fluo des sections noires, reprise de shader.g-js, avec la souris en plus ----
  const SOIE = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 r,m;uniform float t,g,k,s;${BRUIT}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.02+vec2(3.1,1.7);a*=.5;}return v;}
void main(){
 vec2 uv=(gl_FragCoord.xy-.5*r)/r.y;
 // la soie se creuse autour de la souris
 vec2 d=uv-(m-.5*r)/r.y; float L=dot(d,d);
 uv-=d*exp(-L*7.)*.45*k;
 uv=uv*(1.+s)+vec2(s*.9,s*.4);   // s : motif plus serré dans les petites cartes
 float T=t*.05;
 vec2 q=vec2(fbm(uv*1.3+vec2(0.,T)),fbm(uv*1.3+vec2(4.7,-T*.8)));
 vec2 w=vec2(fbm(uv*1.1+2.6*q+vec2(T*.7,1.3)),fbm(uv*1.1+2.6*q+vec2(-T*.5,6.1)));
 float f=fbm(uv*.9+2.2*w);
 float soie=smoothstep(.25,.85,f);
 float bande=.5+.5*sin(f*14.+w.x*6.-T*3.);
 float fil=pow(1.-abs(sin(f*22.+uv.x*2.)),18.)*smoothstep(.42,.7,f);
 vec3 violet=vec3(0.25,0.48,1.00),nuit=vec3(0.05,0.10,0.20),fluo=vec3(0.93,1.00,0.12);
 vec3 col=vec3(.012,.01,.02);
 col+=nuit*soie*1.6;
 col+=violet*pow(soie,1.9)*(.45+.55*bande);
 col+=mix(violet,fluo,smoothstep(.45,.9,w.y))*fil*1.15;
 col+=fluo*pow(max(0.,f-.6)*2.6,3.)*.75;
 vec2 gq=gl_FragCoord.xy/r.y*170.,gi=floor(gq),gf=fract(gq)-.5;
 float pd=step(.993,h(gi+floor(T*8.)))*smoothstep(.42,.08,length(gf))*smoothstep(.3,.8,f);
 col+=vec3(.9,.95,1.)*pd*.7;
 // halo de lumière sous la souris
 col+=mix(violet,fluo,.25)*exp(-L*11.)*.42*k;
 col+=(h(gl_FragCoord.xy+fract(t)*97.)-.5)*.02;
 gl_FragColor=vec4(col*g,1.);}`;

  // Bloc Promoteurs : la soie tourne quand le bloc est à l'écran
  const promo = document.querySelector('.g-promo'), cPromo = promo.querySelector('canvas'), soiePromo = moteur(cPromo, SOIE);
  let promoVu = false;
  new IntersectionObserver(e => { promoVu = e[0].isIntersecting; relance(); }).observe(promo);
  promo.addEventListener('pointermove', e => { if (!soiePromo) return; const b = cPromo.getBoundingClientRect(); soiePromo.mx = e.clientX - b.left; soiePromo.my = e.clientY - b.top; soiePromo.kc = 1; });
  promo.addEventListener('pointerleave', () => { if (soiePromo) soiePromo.kc = 0; });

  // Cartes : un seul canevas, glissé dans la carte active
  const cCarte = document.createElement('canvas'); cCarte.className = 'g-soie'; cCarte.setAttribute('aria-hidden', 'true');
  const soieCarte = moteur(cCarte, SOIE); if (soieCarte) soieCarte.s = .7;
  let active = null;
  const jouer = (carte, oui) => {
    const v = carte.querySelector('video[data-src]'); if (!v || eco) return;
    if (!oui) { v.pause(); return; }
    if (!v.src) { v.src = (tel && v.dataset.m) || v.dataset.src; v.addEventListener('playing', () => v.classList.add('g-pret'), { once: true }); }
    v.play().catch(() => {});
  };
  const activer = carte => {
    if (active === carte) return;
    if (active) { active.classList.remove('g-on', 'g-bouge'); active.style.setProperty('--rx', '0deg'); active.style.setProperty('--ry', '0deg'); jouer(active, false); }
    active = carte;
    if (!carte) return;
    if (soieCarte) { carte.prepend(cCarte); soieCarte.g = 0; soieCarte.kc = 0; soieCarte.mx = soieCarte.my = -9999; }
    carte.classList.add('g-on'); jouer(carte, true); relance();
  };

  const cartes = [...document.querySelectorAll('.g-carte')];
  if (survol) cartes.forEach(c => {
    c.addEventListener('pointerenter', e => {
      const v = c.querySelector('.g-visuel');
      if (v) { const b = v.getBoundingClientRect(); c.style.setProperty('--ex', Math.max(0, Math.min(100, (e.clientX - b.left) / b.width * 100)) + '%'); c.style.setProperty('--ey', Math.max(0, Math.min(100, (e.clientY - b.top) / b.height * 100)) + '%'); }
      activer(c);
    });
    c.addEventListener('pointermove', e => {
      const b = c.getBoundingClientRect(), px = (e.clientX - b.left) / b.width, py = (e.clientY - b.top) / b.height;
      c.style.setProperty('--mx', px * 100 + '%'); c.style.setProperty('--my', py * 100 + '%');
      if (!calme) { c.classList.add('g-bouge'); c.style.setProperty('--rx', (.5 - py) * 7 + 'deg'); c.style.setProperty('--ry', (px - .5) * 9 + 'deg'); }
      if (soieCarte) { soieCarte.mx = e.clientX - b.left; soieCarte.my = e.clientY - b.top; soieCarte.kc = 1; }
    });
    c.addEventListener('pointerleave', () => activer(null));
    c.addEventListener('focusin', () => activer(c));
    c.addEventListener('focusout', () => { if (!c.matches(':hover')) activer(null); });
  });
  else {
    // téléphone : la carte la plus proche du centre de l'écran s'allume toute seule
    let prevu = 0;
    const choisir = () => { prevu = 0; const cx = innerWidth / 2, cy = innerHeight / 2; let best = null, dm = 1e9;
      cartes.forEach(c => { const b = c.getBoundingClientRect(); if (b.bottom < 0 || b.top > innerHeight || b.right < 0 || b.left > innerWidth) return;
        const d = Math.abs(b.left + b.width / 2 - cx) * 1.5 + Math.abs(b.top + b.height / 2 - cy); if (d < dm) { dm = d; best = c; } });
      activer(dm < innerHeight * .42 ? best : null); };
    addEventListener('scroll', () => { if (!prevu) prevu = requestAnimationFrame(choisir); }, { passive: true, capture: true });
    choisir();
  }
  // les cartes du bloc Promoteurs s'inclinent aussi
  if (survol && !calme) document.querySelectorAll('.g-niv').forEach(c => {
    c.addEventListener('pointermove', e => { const b = c.getBoundingClientRect(); c.style.transition = 'transform .08s linear,background .3s,border-color .3s';
      c.style.setProperty('--rx', (.5 - (e.clientY - b.top) / b.height) * 5 + 'deg'); c.style.setProperty('--ry', ((e.clientX - b.left) / b.width - .5) * 6 + 'deg'); });
    c.addEventListener('pointerleave', () => { c.style.transition = ''; c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
  });


  // ---- Défilement amorti (même principe que Lenis) : la molette donne une cible, la page la rejoint en freinant ----
  // Souris et pavé tactile seulement ; au doigt, le téléphone garde son défilement naturel.
  let vit = 0;
  if (survol && !calme) {
    let cible = scrollY, pos = scrollY, enCours = 0, avant = 0;
    const max = () => document.documentElement.scrollHeight - innerHeight;
    const pas = now => { const dt = Math.min(.05, (now - avant) / 1000); avant = now;
      const p0 = pos; pos += (cible - pos) * (1 - Math.exp(-dt * 7.5)); vit = (pos - p0) / Math.max(dt, .001);
      if (Math.abs(cible - pos) < .4) { pos = cible; vit = 0; scrollTo({ top: pos, behavior: 'instant' }); enCours = 0; return; }
      scrollTo({ top: pos, behavior: 'instant' }); enCours = requestAnimationFrame(pas); };
    // la molette laisse la main au menu, à la fenêtre de démo et aux zones qui défilent seules (formulaire, listes)
    const libre = el => { if (document.body.classList.contains('menu') || document.documentElement.classList.contains('essai-ouvert') || document.querySelector('dialog[open]')) return true;
      for (; el && el !== document.body && el.nodeType === 1; el = el.parentNode) { const s = getComputedStyle(el).overflowY; if ((s === 'auto' || s === 'scroll') && el.scrollHeight > el.clientHeight + 1) return true; } return false; };
    addEventListener('wheel', e => { if (e.ctrlKey || libre(e.target)) return; e.preventDefault();
      const d = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY;
      if (!enCours) { pos = cible = scrollY; avant = performance.now(); }
      cible = Math.max(0, Math.min(max(), cible + d));
      if (!enCours) enCours = requestAnimationFrame(pas); }, { passive: false });
    // clavier, barre de défilement, ancres : on se recale sans animer
    addEventListener('scroll', () => { if (!enCours) pos = cible = scrollY; }, { passive: true });
  }

  // ---- Images qui glissent dans leur cadre pendant le défilement ----
  if (!calme) { const vis = [...document.querySelectorAll('.g-visuel')]; let prevu = 0;
    const glisse = () => { prevu = 0; const h = innerHeight;
      vis.forEach(v => { const b = v.getBoundingClientRect(); if (b.bottom < -80 || b.top > h + 80) return;
        v.style.setProperty('--py', (((b.top + b.height / 2) / h - .5) * -22).toFixed(1) + 'px'); }); };
    addEventListener('scroll', () => { if (!prevu) prevu = requestAnimationFrame(glisse); }, { passive: true }); glisse(); }

  // ---- Boutons aimantés : le bouton suit un peu la souris ----
  if (survol && !calme) document.querySelectorAll('.g-btn').forEach(b => {
    b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); b.classList.add('g-suit');
      b.style.setProperty('--bx', ((e.clientX - r.left - r.width / 2) * .22).toFixed(1) + 'px'); b.style.setProperty('--by', ((e.clientY - r.top - r.height / 2) * .32).toFixed(1) + 'px'); });
    b.addEventListener('pointerleave', () => { b.classList.remove('g-suit'); b.style.setProperty('--bx', '0px'); b.style.setProperty('--by', '0px'); });
  });

  // Arrivée des cartes en cascade
  const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; const el = e.target, i = [...el.parentNode.children].indexOf(el);
    el.style.transitionDelay = i * 70 + 'ms'; el.classList.add('g-vu'); setTimeout(() => el.style.transitionDelay = '', 900 + i * 70); io.unobserve(el); }), { threshold: .12 });
  document.querySelectorAll('.g-carte,.g-niv,.g-famille h3,.g-zone>h2,.g-promo h2').forEach(el => io.observe(el));

  // Boucle unique, 30 images par seconde au plus, arrêtée quand rien n'est à dessiner
  let id = 0, dernier = 0;
  if (fond) { const tf = () => fond.taille(Math.min(.5, 900 / Math.max(innerWidth, innerHeight))); tf(); addEventListener('resize', tf); fond.dessine(performance.now()); requestAnimationFrame(() => document.getElementById('fond').classList.add('g-pret')); }
  const boucle = now => { id = 0; if (document.hidden) return;
    if (now - dernier > 32) { dernier = now;
      if (fond) { fond.s = scrollY / innerHeight * .12; fond.dessine(now); }
      if (soiePromo && promoVu) { soiePromo.taille(tel ? .38 : .6); soiePromo.dessine(now); }
      if (soieCarte && active) { soieCarte.taille(tel ? .5 : .7); soieCarte.dessine(now); } }
    if (!calme) id = requestAnimationFrame(boucle); };
  function relance() { if (!id) id = requestAnimationFrame(boucle); }
  document.addEventListener('visibilitychange', relance);
  relance();
})();
