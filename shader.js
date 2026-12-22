// Fonds animés des sections noires de Gravitik ([data-shader]) : soie liquide violette, filaments jaune fluo, poussière
// lumineuse. Écrit pour Gravitik (inspiration seulement : les fonds « iridescent flow » et « silk current » de HorizonX).
// Un seul contexte WebGL partagé, dessiné dans la section visible seulement, en basse définition, 30 i/s au plus ;
// image fixe si l'utilisateur réduit les animations ; rien du tout sans WebGL (la section reste noire).
// Compiler le programme d'un coup bloque le processeur graphique (~80 ms la première fois), ce qui figeait l'arrivée sur
// la page. Avec KHR_parallel_shader_compile il se compile à côté, sans rien bloquer : le fond démarre avec la page et
// arrive avec elle. Sans l'extension, on attend que la page soit posée pour compiler.
(() => {
  const ici = performance.now();
  const zones = [...document.querySelectorAll('[data-shader]')];
  if (!zones.length) return;
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
  if (!gl) return;
  c.className = 'shader'; c.setAttribute('aria-hidden', 'true');
  const par = gl.getExtension('KHR_parallel_shader_compile');
  const demarrer = () => {
  const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  // haute précision si la carte l'offre : en mediump, le bruit faisait des marches et des blocs (13/12, Teddy : « sans pixel »)
  const fs = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 r;uniform float t,g;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int k=0;k<5;k++){v+=a*n(p);p=p*2.02+vec2(3.1,1.7);a*=.5;}return v;}
void main(){
 vec2 uv=(gl_FragCoord.xy-.5*r)/r.y;
 float T=t*.05;
 vec2 q=vec2(fbm(uv*1.3+vec2(0.,T)),fbm(uv*1.3+vec2(4.7,-T*.8)));
 vec2 w=vec2(fbm(uv*1.1+2.6*q+vec2(T*.7,1.3)),fbm(uv*1.1+2.6*q+vec2(-T*.5,6.1)));
 float f=fbm(uv*.9+2.2*w);
 // soie : bandes douces le long des plis
 float soie=smoothstep(.25,.85,f);
 float bande=.5+.5*sin(f*14.+w.x*6.-T*3.);
 // filaments fins sur les arêtes
 float fil=pow(1.-abs(sin(f*22.+uv.x*2.)),18.)*smoothstep(.42,.7,f);
 vec3 violet=vec3(0.071,0.149,0.310),nuit=vec3(0.05,0.10,0.20),fluo=vec3(0.64,1.00,0.07);
 vec3 col=vec3(.012,.01,.02);
 col+=nuit*soie*1.6;
 col+=violet*pow(soie,1.9)*(.45+.55*bande);
 col+=mix(violet,fluo,smoothstep(.45,.9,w.y))*fil*1.15;
 col+=fluo*pow(max(0.,f-.6)*2.6,3.)*.75;
 // poussière lumineuse
 // poussière : des points ronds et doux posés dans une grille à l'échelle de l'écran, plus des pixels carrés
 vec2 gq=gl_FragCoord.xy/r.y*170.,gi=floor(gq),gf=fract(gq)-.5;
 float pd=step(.993,h(gi+floor(T*8.)))*smoothstep(.42,.08,length(gf))*smoothstep(.3,.8,f);
 col+=vec3(.9,.95,1.)*pd*.7;
 // vignette vers le bas-gauche, là où est le texte, pour garder la lecture
 vec2 v=gl_FragCoord.xy/r;
 col*=mix(.5,1.,smoothstep(.0,.75,v.x*.75+v.y*.55));
 col+=(h(gl_FragCoord.xy+fract(t)*97.)-.5)*.02;
 gl_FragColor=vec4(col*g,1.);}`;
  const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
  const attendre = () => { if (par && !gl.getProgramParameter(pr, par.COMPLETION_STATUS_KHR)) requestAnimationFrame(attendre); else if (gl.getProgramParameter(pr, gl.LINK_STATUS)) lancer(); };
  attendre();
  function lancer() {
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uR = gl.getUniformLocation(pr, 'r'), uT = gl.getUniformLocation(pr, 't'), uG = gl.getUniformLocation(pr, 'g');
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tel = matchMedia('(max-width: 820px)').matches;
  let zone = null, id = 0, dernier = 0, t0 = performance.now(), gain = 0;
  const taille = () => {
    if (!zone) return;
    const b = c.getBoundingClientRect(), k = Math.min(tel ? .38 : .75, (tel ? 900 : 1440) / Math.max(b.width, b.height));
    const w = Math.max(2, Math.round(b.width * k)), hh = Math.max(2, Math.round(b.height * k));
    if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; gl.viewport(0, 0, w, hh); }
  };
  // montée du fond : rapide s'il démarre avec la page (il arrive alors avec le titre), douce sinon et quand on passe
  // d'une section noire à l'autre
  let pas = performance.now() - ici < 500 ? .1 : .04, premier = true;
  const dessine = now => { gain = Math.min(1, gain + pas); gl.uniform2f(uR, c.width, c.height); gl.uniform1f(uT, (now - t0) / 1000 + 40); gl.uniform1f(uG, calme ? 1 : gain); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  // rien à dessiner sous le menu plein écran ni sous la fenêtre de démo : on s'arrête, on reprend à la fermeture
  const cache = () => document.body.classList.contains('menu') || document.documentElement.classList.contains('essai-ouvert');
  new MutationObserver(() => relance()).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(() => relance()).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  const boucle = now => { id = 0; if (!zone || document.hidden || cache()) return; if (now - dernier > 32) { dernier = now; dessine(now); } if (!calme) id = requestAnimationFrame(boucle); };
  const relance = () => { if (!id && zone) id = requestAnimationFrame(boucle); };
  const vus = new Map();   // zone visible -> part visible ; le fond va à la plus visible
  const html = document.documentElement, pile = () => html.classList.contains('pile');
  // sections empilées (site.js, 14/12) : une section posée reste « à l'écran » pour l'observateur même recouverte ; le
  // fond allait donc à une section cachée et n'arrivait sur la suivante qu'à la fin, d'un coup. En empilement, il va à la
  // dernière section noire entrée à l'écran et pas recouverte ; celle qu'il quitte garde sa dernière image, figée
  const choisir = () => {
    let z = null; const H = innerHeight;
    if (pile()) for (const k of zones) { if (!vus.has(k) || k.classList.contains('pile-cache')) continue;
      const q = k.getBoundingClientRect(); if (q.top < H * .9 && q.bottom > 0) z = k; }
    if (!z) { let m = -1; vus.forEach((r, k) => { if (r > m && !k.classList.contains('pile-cache')) { m = r; z = k; } }); }
    if (z === zone) return;
    if (zone && z && pile() && !zone.classList.contains('pile-cache')) figer(zone);
    zone = z; if (zone) { if (!premier) pas = .04; premier = false; gain = 0; if (zone._fige) zone._fige.remove(); zone.prepend(c); taille(); relance(); }
  };
  const figer = k => { try { dessine(performance.now());
    const f = k._fige || (k._fige = Object.assign(document.createElement('canvas'), { className: 'shader' }));
    f.setAttribute('aria-hidden', 'true'); f.width = c.width; f.height = c.height; f.getContext('2d').drawImage(c, 0, 0); k.prepend(f); } catch (e) {} };
  const io = new IntersectionObserver(es => {
    es.forEach(e => e.isIntersecting ? vus.set(e.target, e.intersectionRatio) : vus.delete(e.target));
    choisir();
  // le fond est choisi et monté un peu avant que le bloc noir n'arrive à l'écran : on ne voit plus de bande noire
  // brute le temps qu'il apparaisse (13/12)
  }, { threshold: [0, .1, .25, .4, .55, .7, .85, 1], rootMargin: '35% 0px 35% 0px' });
  zones.forEach(z => { z.classList.add('a-shader'); io.observe(z); });
  let att = false; addEventListener('scroll', () => { if (att || !pile()) return; att = true; requestAnimationFrame(() => { att = false; choisir(); }); }, { passive: true });
  addEventListener('resize', taille);
  document.addEventListener('visibilitychange', relance);
  }
  };
  if (par) demarrer();
  // sans compilation à côté (certains Safari) : compilé une fois le haut de la page posé (titre monté vers 0,8 s), pour ne
  // jamais accrocher son arrivée ; le fond apparaît alors en fondu juste après
  else { const reste = Math.max(0, 1000 - (performance.now() - ici)), plusTard = () => setTimeout(() => window.requestIdleCallback
      ? requestIdleCallback(demarrer, { timeout: 300 }) : demarrer(), reste);
    if (document.readyState === 'loading') addEventListener('DOMContentLoaded', plusTard, { once: true }); else plusTard(); }
})();
