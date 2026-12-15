// Accueil de Gravitik « qui flotte » (15/12, Teddy : « pas assez flottant », « du bleu comme d'hab », « moins flou »,
// « les sections noires mais en dégradé, qu'on ne voie pas la différence »).
// Un seul fond pour toute la page : la soie bleue de l'en-tête (shader.js), en clair (bleu très pâle) ou en nuit (bleu
// nuit) selon la section à l'écran, avec un long dégradé entre les deux. Les sections sombres sont marquées data-nuit :
// leur place à l'écran, lue à chaque image, dit au shader où mettre la nuit. Filaments et lignes fines nets (largeur
// calculée au pixel près), dessin à pleine définition sur ordinateur.
// Flottement : le fond et les blocs de texte et d'image suivent le défilement avec un peu d'inertie (ils finissent de
// glisser après l'arrêt) et en décalage (fond le plus lent, textes un peu lents, images un peu rapides).
// Si l'utilisateur réduit les animations : rien ne bouge ni ne glisse, le fond reste une image (mise à jour au défilement
// pour suivre les sections sombres). Sans WebGL : les sections gardent leurs couleurs unies (classe flotte-sans).
(() => {
  if (!document.body.classList.contains('flotte')) return;
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Écran tactile (15/12, Teddy sur iPhone : « ça saccade », puis « le fond ne bouge plus au scroll, reviens à avant et
  // améliore ») : Safari fait défiler la page sur un autre fil que le JavaScript ; tout ce qui va à une autre vitesse que
  // la page et qu'on replace à chaque image arrive en retard sur le doigt et tremble. Là, la soie, la poussière et les
  // dégradés nuit / clair sont dessinés collés à la page (ils défilent avec elle, à sa vitesse), sur un canevas de 2,6
  // écrans posé dans la page : Safari le fait défiler lui-même, sans attendre le JavaScript. Pendant le geste, on ne
  // redessine que quand l'écran approche d'un bord du canevas (on le recentre alors, dessin et place dans la même image).
  // Les blocs de texte et d'image ne flottent pas.
  const fixe = matchMedia('(pointer: coarse)').matches;
  if (fixe) document.documentElement.classList.add('flotte-page');
  // Tactile (15/12, Teddy : « c'était mieux quand le fond était décalé du front ») : le fond défile plus lentement que la
  // page (35 % de sa vitesse), mais c'est Safari qui le fait glisser (animation CSS liée au défilement, style.css
  // « flotte-para ») : rien n'attend le JavaScript. La soie est dessinée pour suivre ce glissement ; seules les limites
  // nuit / clair, collées aux sections, sont recalculées à chaque image. Sans cette fonction CSS : fond collé à la page.
  const para = fixe && !calme && CSS.supports && CSS.supports('animation-timeline: scroll()'), KP = para ? .35 : 1;
  if (para) document.documentElement.classList.add('flotte-para');
  // Glissement appliqué par Safari au canevas, en px (lu sur le style calculé, au même défilement que scrollY).
  const glisse = () => { if (!para || gel) return 0; const v = getComputedStyle(c).translate; const m = v && v !== 'none' ? v.split(' ') : 0; return m && m[1] ? parseFloat(m[1]) : 0; };
  const nuits = [...document.querySelectorAll('[data-nuit]')];
  const c = document.createElement('canvas'); c.id = 'flotte-fond'; c.setAttribute('aria-hidden', 'true');
  const gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: false });
  if (!gl) { document.documentElement.classList.add('flotte-sans'); return; }
  const der = !!gl.getExtension('OES_standard_derivatives');
  const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const fs = (der ? '#extension GL_OES_standard_derivatives : enable\n' : '#define fwidth(x) (.04)\n') + `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 r;uniform float t,s,F,o,dv;uniform vec4 b0,b1;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int k=0;k<4;k++){v+=a*n(p);p=p*2.02+vec2(3.1,1.7);a*=.5;}return v;}
float bd(vec2 a,float y){return smoothstep(a.x-F,a.x+F,y)*(1.-smoothstep(a.y-F,a.y+F,y));}
float trait(float x,float l){float d=abs(fract(x)-.5),w=fwidth(x);return 1.-smoothstep(l*w,(l+1.2)*w,d);}
void main(){
 // P : pixel rapporté à l'écran (le canevas le déborde en haut et en bas)
 vec2 P=gl_FragCoord.xy+vec2(0.,o);
 float y=r.y-P.y;
 vec2 uv=(P-.5*r)/r.y;uv.y+=s;
 float T=t*.045;
 vec2 q=vec2(fbm(uv*1.25+vec2(0.,T)),fbm(uv*1.25+vec2(4.7,-T*.8)));
 float f=fbm(uv*.9+2.5*q+vec2(T*.6,1.3));
 y+=F*.32*(q.x-.5);
 float N=max(max(bd(b0.xy,y),bd(b0.zw,y)),max(bd(b1.xy,y),bd(b1.zw,y)));
 float soie=smoothstep(.25,.85,f);
 float onde=.5+.5*sin(f*14.+q.x*6.-T*3.);
 // filaments nets sur les arêtes, et lignes très fines entre eux (du détail qui défile)
 float fil=trait(f*16.+q.x*2.,.35)*smoothstep(.38,.72,f);
 float fin=trait(f*48.,.15)*(.35+.65*soie);
 vec3 bleu=vec3(.25,.48,1.),ciel=vec3(.55,.72,1.);
 // nuit : la soie bleue de l'en-tête
 vec3 dk=vec3(.012,.012,.03)+vec3(.05,.10,.22)*soie*1.6+bleu*pow(soie,1.9)*(.42+.58*onde);
 dk+=mix(bleu,ciel,onde)*fil*1.1+ciel*fin*.10;
 vec2 v=P/r;dk*=mix(.55,1.,smoothstep(0.,.75,v.x*.75+v.y*.55));
 // clair : bleu très pâle, la même soie en reflets, filaments bleus
 vec3 lt=vec3(.955,.965,.985);
 lt=mix(lt,vec3(.83,.88,.97),soie*.6);
 lt=mix(lt,vec3(.40,.63,1.),pow(soie,2.2)*onde*.55);
 lt=mix(lt,bleu,fil*.68);
 lt=mix(lt,vec3(.45,.55,.78),fin*.10);
 float bord=4.*N*(1.-N);
 // Attenuer les reflets sous les petits textes, surtout en portrait.
 float portrait=1.-smoothstep(.72,1.15,r.x/r.y);
 dk=mix(dk,min(dk,vec3(.18,.37,.78)),.55+.45*portrait);
 vec3 col=mix(lt,dk,N);
 col=mix(col,vec3(.17,.39,.94),bord*bord*(.30+.24*onde));
 col+=vec3(.02,.07,.14)*fil*bord;
 // poussière : petits points nets, plus proches, qui défilent plus vite que la soie
 vec2 dp=P/r.y*12.+vec2(0.,s*dv),di=floor(dp),df=fract(dp)-.5;
 float hz=h(di+11.3);
 if(hz<.3){vec2 o=(vec2(h(di+1.7),h(di+5.9))-.5)*.6;float d=length(df-o),w=fwidth(dp.x);
  float pt=1.-smoothstep(.03,.03+w*1.5,d);col=mix(col,mix(vec3(.35,.45,.7),vec3(.8,.88,1.),N),pt*(hz<.1?.7:.4));}
 col+=(h(gl_FragCoord.xy+fract(t)*97.)-.5)*.012;
 gl_FragColor=vec4(col,1.);}`;
  const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { document.documentElement.classList.add('flotte-sans'); return; }
  // Le canevas défile avec la page (voir style.css, #flotte-cadre) : entre deux images WebGL, la limite des dégradés
  // reste collée aux sections même si Safari suspend le rendu pendant le geste ou lit le défilement en retard.
  const cadre = document.createElement('div'); cadre.id = 'flotte-cadre'; cadre.setAttribute('aria-hidden', 'true');
  cadre.append(c); (document.querySelector('main') || document.body).append(cadre);
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = k => gl.getUniformLocation(pr, k), uR = U('r'), uT = U('t'), uS = U('s'), uF = U('F'), uB0 = U('b0'), uB1 = U('b1'), uO = U('o'), uDV = U('dv');

  // définition : pleine sur ordinateur (jusqu'à 1600 px de large), réduite sur téléphone
  // Le canevas fait 1,6 écran : 0,3 écran de marge en haut et en bas.
  let W = innerWidth, H = innerHeight, k = 1, tel = false, debord = 0, haut0 = 0, dpr = 1, pose = NaN;
  // Tactile : H = hauteur d'écran barre rétractée (lvh, stable quand la barre de Safari bouge, sinon la soie changerait
  // d'échelle) ; canevas de 2,6 H, centré sur l'écran au moment du dessin ; définition 0,7 (3 fois plus de surface).
  const taille = () => { W = c.clientWidth; H = c.clientHeight / (fixe ? 2.6 : 1.6); debord = fixe ? H * .8 : H * .3; tel = W < 821; dpr = devicePixelRatio || 1;
    k = fixe ? .7 : Math.min(1, (tel ? 900 : 1600) / Math.max(W, H));
    const w = Math.round(W * k), h = Math.round(c.clientHeight * k);
    // Chaque écriture efface le tampon WebGL, même si sa taille est inchangée.
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    gl.viewport(0, 0, w, h); };

  // blocs qui glissent en décalage : [sélecteur, vitesse] ; positive = plus lent que la page, négative = plus rapide
  const regles = [['main > .cat > .tx', .11], ['main > .cat > .md', -.08], ['main > .sv > .sv-tx', .1], ['main > .sv > .sv-k', -.06],
    ['main > .tarifs > .ta-t', .09], ['main > .end.cta > h2, main > .end.cta > .l, main > .end.cta > .row', .1],
    ['main > .end.cta > .fin-etapes', -.07], ['.faq-t', .09], ['.dm-t', .07], ['.qui-p', -.08], ['.qui-t', .07],
    ['main > .nuit > .hero > .in', .12]];
  const els = [];
  if (!calme && !fixe) regles.forEach(([sel, v]) => document.querySelectorAll(sel).forEach(el => { el.classList.add('flt'); els.push({ el, v, y: 0, h: 0, d: 0, cible: 0 }); }));
  // Film de la maison (15/12, Teddy : « la section reste au même endroit, la maison tourne, le fond descend mais il
  // saccade » ; choix B, « figé pendant le film ») : pendant que le film est épinglé à l'écran, le fond est figé lui aussi.
  // Le cadre passe alors en position fixe (classe flotte-gel) : c'est le navigateur qui le tient immobile, sans attendre
  // le JavaScript, même quand le décodage du film fait sauter des images. Le fond fait comme si la longueur du film
  // n'existait pas (défilement « virtuel » Yv) : il reprend exactement où il s'était arrêté.
  const filmS = document.querySelector('.fd .fd-s'), filmC = document.querySelector('.fd .fd-c');
  let filmA = 0, filmL = 0, gel = false;
  const virtuel = Y => Y - Math.min(Math.max(Y - filmA, 0), filmL), gelVoulu = Y => filmL > 0 && Y > filmA && Y < filmA + filmL;
  const mesurer = () => { if (!gel) haut0 = cadre.getBoundingClientRect().top + scrollY;
    if (para) document.documentElement.style.setProperty('--para', ((1 - KP) * Math.max(0, document.documentElement.scrollHeight - innerHeight)).toFixed(1) + 'px');
    if (filmS && filmC) { filmA = filmS.getBoundingClientRect().top + scrollY; filmL = Math.max(0, filmS.offsetHeight - filmC.clientHeight); }
    els.forEach(o => { const q = o.el.getBoundingClientRect(); o.y = q.top + scrollY - o.d; o.h = q.height; }); };

  // inertie : fond et blocs rejoignent leur place en ~0,2 s (fond ~0,35 s), sans dépendre de la cadence de l'écran
  let mouvement = false, sy = scrollY, id = 0, avant = performance.now(), t0 = avant, dernierTemps = 0;
  const K = calme ? 0 : .24;
  const bandes = new Float32Array(8);
  const image = now => {
    id = 0; mouvement = false; const dt = Math.max(0, Math.min(64, now - avant)); avant = now;
    if (redimensionner) { redimensionner = false; taille(); mesurer(); redessiner = true; }
    const Y = scrollY, Yv = virtuel(Y), g = gelVoulu(Y);
    if (g !== gel) { gel = g; document.documentElement.classList.toggle('flotte-gel', gel); redessiner = true; }
    // Poser le canevas sous l'écran, au pixel physique près, dans la même image que le dessin.
    // Tactile : on ne recentre que si l'écran s'est éloigné de plus de 0,3 écran du centre (il reste 0,5 écran de marge).
    // Film : cadre fixé en haut de l'écran, canevas remonté de sa marge.
    const G = glisse(), voulu = gel ? -debord : Math.round((Y - G - debord - haut0) * dpr) / dpr;
    const decale = !fixe || pose !== pose || Math.abs(voulu - pose) > H * .3 || redessiner ? voulu : pose, dedans = gel ? debord : Y - G - haut0 - decale;
    redessiner = false;
    if (decale !== pose) { pose = decale; c.style.transform = 'translate3d(0,' + decale + 'px,0)'; }
    sy += (Yv - sy) * (calme ? 1 : 1 - Math.exp(-dt / 350));
    let bouge = !fixe && Math.abs(Yv - sy) > .3;
    // sections sombres à l'écran -> bandes (haut, bas) en pixels du canevas, depuis le haut
    bandes.fill(-1e5); let j = 0; const marge = fixe ? H * 2 : H * .4;
    for (const z of nuits) { if (j > 6) break; const q = z.getBoundingClientRect();
      if (q.bottom < -marge || q.top > H + marge) continue;
      // Fusionner le film et le rendu photo pour éviter un flash à leur jonction.
      const haut = z === nuits[0] ? -2 * H : q.top;
      const bas = z === nuits[nuits.length - 1] ? 3 * H : q.bottom;
      if (j && haut * k <= bandes[j-1] + 1) bandes[j-1] = bas * k;
      else { bandes[j++] = haut * k; bandes[j++] = bas * k; } }
    // Finir toutes les lectures de géométrie avant les écritures CSS.
    const a = 1 - Math.exp(-dt / 200);
    for (const o of els) {
      const ctr = o.y + o.h / 2 - Y - H / 2;
      if (Math.abs(ctr) > H * 1.65 + o.h / 2) continue;
      o.cible = -Math.tanh(ctr / H) * Math.min(H, 1000) * o.v * (tel ? .44 : 1.22);
      // Arrondir uniquement la valeur CSS pour laisser converger le mouvement.
      o.d += (o.cible - o.d) * a;
      const d = o.d, r = Math.round(d * 10) / 10;
      if (Math.abs(o.cible - d) > .15) bouge = true;
      if (r !== o.affiche) { o.affiche = r; o.el.style.translate = '0 ' + r + 'px'; }
    }
    gl.uniform2f(uR, c.width, H * k);
    gl.uniform1f(uO, H * k + dedans * k - c.height);
    if (now - dernierTemps > 30 || bouge) { gl.uniform1f(uT, calme ? 30 : (now - t0) / 1000 + 30); dernierTemps = now; }
    // Tactile : soie et poussière à la vitesse de la page (s = -Y/H), donc collées à elle entre deux dessins.
    gl.uniform1f(uS, fixe ? -Yv * KP / H : -(sy / H) * K); gl.uniform1f(uDV, fixe ? 12 : 24);
    gl.uniform1f(uF, (tel ? .17 : .26) * H * k);
    gl.uniform4f(uB0, bandes[0], bandes[1], bandes[2], bandes[3]); gl.uniform4f(uB1, bandes[4], bandes[5], bandes[6], bandes[7]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // tant que quelque chose glisse : image suivante ; sinon le fond vit doucement (30 i/s), arrêté si l'onglet est caché
    if (document.hidden) return;
    if (bouge) id = requestAnimationFrame(image);
    else if (!calme) id = requestAnimationFrame(attendre);
  };
  // Tactile, pendant le geste (15/12, Teddy : « le shader derrière devient statique au scroll ») : la soie continue de
  // vivre à 30 images par seconde ; le défilement lui-même ne demande pas de dessin (tout est collé à la page), seulement
  // de vérifier à chaque trame s'il faut recentrer le canevas.
  let verif = 0, redessiner = false;
  const attendre = n2 => { id = 0; if (mouvement || n2 - dernierTemps > 32) image(n2); else id = requestAnimationFrame(attendre); };
  const lancer = () => { mouvement = true; if (!id) id = requestAnimationFrame(image); };
  const verifier = n2 => { verif = 0; const Y = scrollY, g = gelVoulu(Y);
    if (g === gel && (gel || Math.abs(Math.round((Y - debord - haut0) * dpr) / dpr - pose) <= H * .3)) return;
    if (id) { cancelAnimationFrame(id); id = 0; } image(n2); };
  // Tactile avec glissement : limites nuit / clair redessinées à chaque image du geste.
  if (fixe && !para) addEventListener('scroll', () => { if (!verif) verif = requestAnimationFrame(verifier); }, { passive: true });
  else addEventListener('scroll', lancer, { passive: true });
  // Redimensionner et redessiner dans la même image, y compris en rotation.
  let redimensionner = false;
  addEventListener('resize', () => { redimensionner = true; lancer(); });
  document.addEventListener('visibilitychange', lancer);
  if ('ResizeObserver' in window) { let tm; new ResizeObserver(() => { clearTimeout(tm); tm = setTimeout(() => { mesurer(); lancer(); }, 150); }).observe(document.body); }
  addEventListener('load', () => { mesurer(); lancer(); });
  taille(); mesurer(); image(performance.now()); requestAnimationFrame(() => c.classList.add('pret'));
})();
