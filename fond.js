// Fond blanc animé de Gravitik : plis de lumière blanc, argent et graphite très doux, grain fin, léger glissement au
// défilement. WebGL nu, sans dépendance. Rendu en basse définition (les dégradés n'ont pas besoin de plus), 30 i/s
// au plus, arrêté quand aucune section blanche n'est à l'écran ou que l'onglet est caché. Image fixe si l'utilisateur
// réduit les animations ; fond blanc simple sans WebGL.
// Programme compilé à côté du processeur graphique quand le navigateur le permet (KHR_parallel_shader_compile) : le fond
// démarre avec la page sans bloquer son arrivée. Sinon, compilation une fois la page posée (elle bloquait ~80 ms).
(() => {
  const ici = performance.now();
  if (document.body.classList.contains('demo')) return;
  const c = document.createElement('canvas'); c.id = 'fond'; c.setAttribute('aria-hidden', 'true');
  const gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
  if (!gl) return;
  const par = gl.getExtension('KHR_parallel_shader_compile');
  const demarrer = () => {
  const derivees = !!gl.getExtension('OES_standard_derivatives');
  const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const fs = (derivees ? '#extension GL_OES_standard_derivatives : enable\n' : '#define fwidth(x) (.012)\n') + `precision mediump float;
uniform vec2 r;uniform float t,s,g;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int k=0;k<4;k++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
void main(){
 vec2 uv=gl_FragCoord.xy/r.y*.75; uv.y+=s;
 float T=t*.035;
 vec2 q=vec2(fbm(uv*1.1+vec2(0.,T)),fbm(uv*1.1+vec2(5.2,-T)));
 float f=fbm(uv*.9+1.6*q+vec2(T*.6,-T*.4));
 float fold=smoothstep(.36,.64,f);                 // plis larges
 float edge=clamp(pow(1.-abs(f-.5)*2.2,10.),0.,1.);  // arêtes de lumière le long des plis
 float ombre=smoothstep(.55,.9,f);
 vec3 blanc=vec3(.995,.995,.997),argent=vec3(.875,.882,.894),graphite=vec3(.74,.75,.77);
 vec3 col=mix(blanc,argent,fold);
 col=mix(col,graphite,ombre*.6);
 col=mix(col,vec3(1.),edge*.7);                    // reflet satiné, blanc pur sur la crête
 // accueil (g > 0) : grandes lueurs douces bleu et acier, une par case, qui flottent avec le fond
 if(g>0.){vec2 gp=uv*.55+vec2(0.,T*.25),gi=floor(gp),gf=fract(gp);float bl=0.,ac=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(float(x),float(y));
   vec2 c=o+.15+.7*vec2(h(gi+o+3.1),h(gi+o+7.7));float d=length(gf-c),w=exp(-d*d*9.);
   if(h(gi+o)<.55)bl+=w;else ac+=w;}
  col=mix(col,vec3(.247,.482,1.),clamp(bl,0.,1.)*g);
  col=mix(col,vec3(.616,.639,.682),clamp(ac,0.,1.)*g*.9);
  // lignes de niveau fines le long des plis : des détails nets qui défilent avec le fond
  float lv=f*16.,ln=abs(fract(lv)-.5)/fwidth(lv);
  col=mix(col,vec3(.55,.58,.64),(1.-clamp(ln,0.,1.))*.16);
  // poussière de points bleu et acier, plus proche : elle défile plus vite que les plis (deux profondeurs)
  vec2 dp=gl_FragCoord.xy/r.y*11.+vec2(0.,s*23.5),di=floor(dp),df=fract(dp);
  float hz=h(di+11.3);
  if(hz<.38){vec2 c=.2+.6*vec2(h(di+1.7),h(di+5.9));float d=length(df-c),pt=1.-smoothstep(.02,.065,d);
   col=mix(col,hz<.12?vec3(.247,.482,1.):vec3(.5,.53,.6),pt*.4);}}
 col+=(h(gl_FragCoord.xy+fract(t)*91.)-.5)*.018;    // grain fin
 gl_FragColor=vec4(col,1.);}`;
  const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
  const attendre = () => { if (par && !gl.getProgramParameter(pr, par.COMPLETION_STATUS_KHR)) requestAnimationFrame(attendre); else if (gl.getProgramParameter(pr, gl.LINK_STATUS)) lancer(); };
  attendre();
  function lancer() {
  document.body.prepend(c);
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uR = gl.getUniformLocation(pr, 'r'), uT = gl.getUniformLocation(pr, 't'), uS = gl.getUniformLocation(pr, 's'), uG = gl.getUniformLocation(pr, 'g');
  const taille = () => { const k = Math.min(.5, 900 / Math.max(innerWidth, innerHeight)); c.width = Math.round(innerWidth * k); c.height = Math.round(innerHeight * k); gl.viewport(0, 0, c.width, c.height); };
  taille(); addEventListener('resize', taille);
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // accueil « qui flotte » (15/12) : le fond monte à 40 % de la vitesse de la page (0,3 / 0,75), immobile si l'utilisateur
  // réduit les animations ; ailleurs, le léger glissement d'avant
  const flotte = document.body.classList.contains('flotte'), K = flotte ? (calme ? 0 : -.3) : .12, G = flotte ? .16 : 0;
  let visibles = 0, actif = true, dernier = 0, t0 = performance.now(), id = 0;
  const dessine = now => { gl.uniform2f(uR, c.width, c.height); gl.uniform1f(uT, (now - t0) / 1000 + 20); gl.uniform1f(uS, scrollY / innerHeight * K); gl.uniform1f(uG, G); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const boucle = now => { id = 0; if (!actif || !visibles || document.hidden) return; if (now - dernier > 32) { dernier = now; dessine(now); } id = requestAnimationFrame(boucle); };
  const relance = () => { if (!calme && !id) id = requestAnimationFrame(boucle); };
  // ne tourner que si une section blanche est à l'écran (les sections noires et la vidéo d'accueil couvrent le fond)
  const blanches = [...document.querySelectorAll('main > section:not(.dark):not(.end):not(.hero), main > .hero.hb, main > div, .page, .blk')];
  if (!blanches.length) visibles = 1;
  const io = new IntersectionObserver(es => { es.forEach(e => visibles += e.isIntersecting ? 1 : -1); visibles = Math.max(0, visibles); relance(); });
  blanches.forEach(b => io.observe(b));
  document.addEventListener('visibilitychange', relance);
  // au défilement, une image par image d'écran (pas de limite à 30 i/s) : le fond suit la page sans à-coups
  let att = 0;
  addEventListener('scroll', () => { if (calme && !flotte) { dessine(performance.now()); return; }
    if (flotte && !calme && !att) att = requestAnimationFrame(now => { att = 0; if (visibles) { dernier = now; dessine(now); } }); }, { passive: true });
  // première image dessinée, puis apparition en fondu à l'image suivante (dans la même image, le fondu ne partirait pas)
  dessine(performance.now()); requestAnimationFrame(() => c.classList.add('pret')); relance();
  }
  };
  if (par) demarrer();
  // sans compilation à côté (certains Safari) : compilé une fois le haut de la page posé (titre monté vers 0,8 s), pour ne
  // jamais accrocher son arrivée ; le fond apparaît alors en fondu juste après
  else { const reste = Math.max(0, 1000 - (performance.now() - ici)), plusTard = () => setTimeout(() => window.requestIdleCallback
      ? requestIdleCallback(demarrer, { timeout: 300 }) : demarrer(), reste);
    if (document.readyState === 'loading') addEventListener('DOMContentLoaded', plusTard, { once: true }); else plusTard(); }
})();
