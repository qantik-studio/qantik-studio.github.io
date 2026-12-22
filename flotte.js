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
  // Sur téléphone, les dégradés suivent le document. Seuls les motifs défilent en parallaxe.
  const tactile = matchMedia('(pointer: coarse)').matches;
  const nuits = [...document.querySelectorAll('[data-nuit]')];
  const c = document.createElement('canvas'); c.id = 'flotte-fond'; c.setAttribute('aria-hidden', 'true');
  const gl = c.getContext('webgl', { alpha: tactile, antialias: false, depth: false, preserveDrawingBuffer: false });
  if (!gl) { document.documentElement.classList.add('flotte-sans'); return; }
  const der = !!gl.getExtension('OES_standard_derivatives');
  const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const fs = (der ? '#extension GL_OES_standard_derivatives : enable\n' : '#define fwidth(x) (.04)\n') + (tactile ? '#define TACTILE\n' : '') + `#ifdef GL_FRAGMENT_PRECISION_HIGH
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
 vec3 bleu=vec3(0.071,0.149,0.310),ciel=vec3(.50,.60,.86);
#ifdef TACTILE
 // Couleurs prémultipliées sur le fond CSS. La texture ne contient aucune limite de section.
 float a=clamp(.27*pow(soie,1.9)*(.42+.58*onde)+.49*fil+.09*fin,0.,.68);
 vec4 encre=vec4(mix(vec3(0.059,0.118,0.247),bleu,fil)*a,a);
 vec2 dp=P/r.y*12.+vec2(0.,s*18.),di=floor(dp),df=fract(dp)-.5;
 float hz=h(di+11.3),w=fwidth(dp.x);
 vec2 centre=(vec2(h(di+1.7),h(di+5.9))-.5)*.6;
 float pt=hz<.3?(1.-smoothstep(.03,.03+w*1.5,length(df-centre)))*(hz<.1?.72:.46):0.;
 gl_FragColor=mix(encre,vec4(.54,.67,.91,1.),pt);
#else
 // nuit : la soie bleue de l'en-tête
 vec3 dk=vec3(.012,.012,.03)+vec3(.05,.10,.22)*soie*1.6+bleu*pow(soie,1.9)*(.42+.58*onde);
 dk+=mix(bleu,ciel,onde)*fil*1.1+ciel*fin*.10;
 vec2 v=P/r;dk*=mix(.55,1.,smoothstep(0.,.75,v.x*.75+v.y*.55));
 // clair : bleu très pâle, la même soie en reflets, filaments bleus
 vec3 lt=vec3(.955,.965,.985);
 lt=mix(lt,vec3(.83,.88,.97),soie*.6);
 lt=mix(lt,vec3(.52,.60,.80),pow(soie,2.2)*onde*.55);
 lt=mix(lt,bleu,fil*.68);
 lt=mix(lt,vec3(.45,.55,.78),fin*.10);
 float bord=4.*N*(1.-N);
 // Attenuer les reflets sous les petits textes, surtout en portrait.
 float portrait=1.-smoothstep(.72,1.15,r.x/r.y);
 dk=mix(dk,min(dk,vec3(0.059,0.118,0.247)),.55+.45*portrait);
 vec3 col=mix(lt,dk,N);
 col=mix(col,vec3(0.059,0.118,0.247),bord*bord*(.30+.24*onde));
 col+=vec3(.02,.07,.14)*fil*bord;
 // poussière : petits points nets, plus proches, qui défilent plus vite que la soie
 vec2 dp=P/r.y*12.+vec2(0.,s*dv),di=floor(dp),df=fract(dp)-.5;
 float hz=h(di+11.3);
 if(hz<.3){vec2 o=(vec2(h(di+1.7),h(di+5.9))-.5)*.6;float d=length(df-o),w=fwidth(dp.x);
  float pt=1.-smoothstep(.03,.03+w*1.5,d);col=mix(col,mix(vec3(.35,.45,.7),vec3(.8,.88,1.),N),pt*(hz<.1?.7:.4));}
 col+=(h(gl_FragCoord.xy+fract(t)*97.)-.5)*.012;
 gl_FragColor=vec4(col,1.);
#endif
}`;
  const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { document.documentElement.classList.add('flotte-sans'); return; }
  // Sur mobile, le cadre contient les aplats de couleur et le canevas est son voisin.
  const cadre = document.createElement('div'); cadre.id = 'flotte-cadre'; cadre.setAttribute('aria-hidden', 'true');
  const main = document.querySelector('main') || document.body;
  main.append(cadre);
  if (tactile) {
    cadre.className = 'fond-mobile';
    main.append(c);
  } else cadre.append(c);
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = k => gl.getUniformLocation(pr, k), uR = U('r'), uT = U('t'), uS = U('s'), uF = U('F'), uB0 = U('b0'), uB1 = U('b1'), uO = U('o'), uDV = U('dv');

  if (tactile) {
    // Mesurer uniquement après une modification de la mise en page. Les bandes adjacentes
    // partagent une seule couleur, sans trait clair entre le film et la section suivante.
    const film = main.querySelector('.fd-s'), cadreFilm = main.querySelector('.fd-c');
    let debut = 0, course = 0, H = 1, position = 0, dernierY, reste = 0, demande = 0, precedent = 0;
    const mesurer = () => {
      const origine = main.getBoundingClientRect().top, bandes = [];
      for (const section of nuits) {
        const r = section.getBoundingClientRect(), haut = r.top - origine, bas = r.bottom - origine;
        const derniere = bandes[bandes.length - 1];
        if (derniere && haut <= derniere.bas + 1) derniere.bas = Math.max(derniere.bas, bas);
        else bandes.push({haut, bas});
      }
      if (film && cadreFilm) {
        debut = film.getBoundingClientRect().top + scrollY;
        course = Math.max(0, film.offsetHeight - cadreFilm.offsetHeight);
      }
      H = Math.max(1, c.clientHeight);
      const k = Math.min(.9, 1000 / Math.max(c.clientWidth, H));
      const w = Math.round(c.clientWidth * k), h = Math.round(H * k);
      bandes.forEach(({haut, bas}, i) => {
        const z = cadre.children[i] || cadre.appendChild(document.createElement('i'));
        z.style.top = haut + 'px';
        z.style.height = (bas - haut) + 'px';
      });
      while (cadre.childElementCount > bandes.length) cadre.lastChild.remove();
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uR, w, h);
      gl.uniform1f(uO, 0);
    };
    // Moins de déplacement pendant le travelling, sans changer de calque ni arrêter le motif.
    // Un échantillon de scroll tardif ne doit pas provoquer un rattrapage brutal.
    let aMesurer = true;
    const progression = v => .32 * v - .22 * Math.min(course, Math.max(0, v - debut));
    const dessiner = maintenant => {
      demande = 0;
      if (document.hidden) return;
      if (aMesurer) { mesurer(); aMesurer = false; }
      const y = Math.max(0, scrollY);
      if (!calme && dernierY !== undefined && y !== dernierY) {
        const delta = (progression(y) - progression(dernierY)) / H;
        // Pas de longue poursuite après un saut par ancre ou un changement de sens.
        if (reste * delta < 0) reste = 0;
        reste = Math.max(-.14, Math.min(.14, reste + delta));
      }
      dernierY = y;
      const dt = Math.max(0, Math.min(34, maintenant - precedent));
      const actif = Math.abs(reste) > .0002;
      if ((actif && dt >= 14) || dt >= 32 || calme || !precedent) {
        const pas = actif ? reste * (1 - Math.exp(-dt / 90)) : reste;
        position += pas;
        reste -= pas;
        precedent = maintenant;
        gl.uniform1f(uS, -position);
        gl.uniform1f(uT, calme ? 30 : maintenant / 1000 + 30);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (!calme) demande = requestAnimationFrame(dessiner);
    };
    const actualiser = () => {
      aMesurer = true; precedent = 0;
      if (!demande) demande = requestAnimationFrame(dessiner);
    };
    const ro = new ResizeObserver(actualiser);
    for (const el of main.children) if (el !== cadre) ro.observe(el);
    document.addEventListener('visibilitychange', actualiser);
    addEventListener('pageshow', actualiser);
    dessiner(performance.now());
    requestAnimationFrame(() => c.classList.add('pret'));
    return;
  }

  // Ordinateur : le shader dessine également les dégradés.
  let W, H, k, tel, debord, haut0 = 0, dpr = 1, pose = NaN;
  const taille = () => { W = c.clientWidth; H = c.clientHeight / 1.6; debord = H * .3; tel = W < 821; dpr = devicePixelRatio || 1;
    k = Math.min(1, (tel ? 900 : 1600) / Math.max(W, H));
    const w = Math.round(W * k), h = Math.round(c.clientHeight * k);
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    gl.viewport(0, 0, w, h); };

  // blocs qui glissent en décalage : [sélecteur, vitesse] ; positive = plus lent que la page, négative = plus rapide
  const regles = [['main > .cat > .tx', .11], ['main > .cat > .md', -.08], ['main > .sv > .sv-tx', .1], ['main > .sv > .sv-k', -.06],
    ['main > .tarifs > .ta-t', .09], ['main > .end.cta > h2, main > .end.cta > .l, main > .end.cta > .row', .1],
    ['main > .end.cta > .fin-etapes', -.07], ['.faq-t', .09], ['.dm-t', .07], ['.qui-p', -.08], ['.qui-t', .07],
    ['main > .nuit > .hero > .in', .12]];
  const els = [];
  if (!calme) regles.forEach(([sel, v]) => document.querySelectorAll(sel).forEach(el => { el.classList.add('flt'); els.push({ el, v, y: 0, h: 0, d: 0, cible: 0 }); }));
  // Film de la maison (15/12, Teddy : « la section reste au même endroit, la maison tourne, le fond descend mais il
  // saccade » ; choix B, « figé pendant le film ») : pendant que le film est épinglé à l'écran, le fond est figé lui aussi.
  // Le cadre passe alors en position fixe (classe flotte-gel) : c'est le navigateur qui le tient immobile, sans attendre
  // le JavaScript, même quand le décodage du film fait sauter des images. Le fond fait comme si la longueur du film
  // n'existait pas (défilement « virtuel » Yv) : il reprend exactement où il s'était arrêté.
  const filmS = document.querySelector('.fd .fd-s'), filmC = document.querySelector('.fd .fd-c');
  let filmA = 0, filmL = 0, gel = false;
  const virtuel = Y => Y - Math.min(Math.max(Y - filmA, 0), filmL), gelVoulu = Y => filmL > 0 && Y > filmA && Y < filmA + filmL;
  const mesurer = () => { if (!gel) haut0 = cadre.getBoundingClientRect().top + scrollY;
    if (filmS && filmC) { filmA = filmS.getBoundingClientRect().top + scrollY; filmL = Math.max(0, filmS.offsetHeight - filmC.clientHeight); }
    els.forEach(o => { const q = o.el.getBoundingClientRect(); o.y = q.top + scrollY - o.d; o.h = q.height; }); };

  // inertie : fond et blocs rejoignent leur place en ~0,2 s (fond ~0,35 s), sans dépendre de la cadence de l'écran
  let mouvement = false, sy = scrollY, id = 0, avant = performance.now(), t0 = avant, dernierTemps = 0;
  const K = calme ? 0 : .24;
  const bandes = new Float32Array(8);
  const image = now => {
    id = 0; mouvement = false; const dt = Math.max(0, Math.min(64, now - avant)); avant = now;
    if (redimensionner) { redimensionner = false; taille(); mesurer(); }
    const Y = scrollY, Yv = virtuel(Y), g = gelVoulu(Y);
    if (g !== gel) { gel = g; document.documentElement.classList.toggle('flotte-gel', gel); }
    // Poser le canevas sous l'écran, au pixel physique près, dans la même image que le dessin.
    const decale = gel ? -debord : Math.round((Y - debord - haut0) * dpr) / dpr;
    const dedans = gel ? debord : Y - haut0 - decale;
    if (decale !== pose) { pose = decale; c.style.transform = 'translate3d(0,' + decale + 'px,0)'; }
    sy += (Yv - sy) * (calme ? 1 : 1 - Math.exp(-dt / 350));
    let bouge = Math.abs(Yv - sy) > .3;
    // sections sombres à l'écran -> bandes (haut, bas) en pixels du canevas, depuis le haut
    bandes.fill(-1e5); let j = 0; const marge = H * .4;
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
    gl.uniform1f(uS, -(sy / H) * K); gl.uniform1f(uDV, 24);
    gl.uniform1f(uF, (tel ? .17 : .26) * H * k);
    gl.uniform4f(uB0, bandes[0], bandes[1], bandes[2], bandes[3]); gl.uniform4f(uB1, bandes[4], bandes[5], bandes[6], bandes[7]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // tant que quelque chose glisse : image suivante ; sinon le fond vit doucement (30 i/s), arrêté si l'onglet est caché
    if (document.hidden) return;
    if (bouge) id = requestAnimationFrame(image);
    else if (!calme) id = requestAnimationFrame(attendre);
  };
  const attendre = n2 => { id = 0; if (mouvement || n2 - dernierTemps > 32) image(n2); else id = requestAnimationFrame(attendre); };
  const lancer = () => { mouvement = true; if (!id) id = requestAnimationFrame(image); };
  addEventListener('scroll', lancer, { passive: true });
  // Redimensionner et redessiner dans la même image, y compris en rotation.
  let redimensionner = false;
  addEventListener('resize', () => { redimensionner = true; lancer(); });
  document.addEventListener('visibilitychange', lancer);
  if ('ResizeObserver' in window) { let tm; new ResizeObserver(() => { clearTimeout(tm); tm = setTimeout(() => { mesurer(); lancer(); }, 150); }).observe(document.body); }
  addEventListener('load', () => { mesurer(); lancer(); });
  taille(); mesurer(); image(performance.now()); requestAnimationFrame(() => c.classList.add('pret'));
})();
