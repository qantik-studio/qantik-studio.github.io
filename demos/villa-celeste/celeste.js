/* Villa Céleste · visite immersive Gravitik
   Parcours mer → façade → rez → étage, clips de passage, pièces à 360° (bande 360° × 64°, rendu WebGL2). */
(()=>{
'use strict'
const $=s=>document.querySelector(s)
const W0=1170,H0=1080 // repère des plans (points en coordonnées de cette grille)
const petit=matchMedia('(max-width:820px)').matches
const img=n=>'img/'+n+(petit?'-m':'')+'.webp'
const etapes=[
 {id:'mer',nom:'Mer',etat:'Touchez la villa 06'},
 {id:'facade',nom:'Façade',etat:'Choisissez un niveau'},
 {id:'rez',nom:'Rez-de-chaussée',etat:'Rez-de-chaussée · touchez un point'},
 {id:'etage',nom:'Étage',etat:'Étage · touchez un point'}]
const pieces=[
 {id:'salon',n:'01',nom:'Salon',sous:'Double hauteur · vue mer',niv:2,x:493,y:628},
 {id:'suite',n:'02',nom:'Suite parentale',sous:'Dressing · baignoire îlot',niv:3,x:611,y:641},
 {id:'piscine',n:'03',nom:'Piscine à débordement',sous:'Bassin face à la mer',niv:2,x:664,y:759},
 {id:'garage',n:'04',nom:'Garage',sous:'Deux places',niv:2,x:334,y:219}]
const points=[
 [{x:585,y:556,n:'06',l:'Villa Céleste',va:1}],
 [{x:585,y:478,mot:'Étage',va:3},{x:585,y:606,mot:'Rez-de-chaussée',va:2}],
 pieces.filter(p=>p.niv===2).map(p=>({x:p.x,y:p.y,n:p.n,l:p.nom,piece:p.id})),
 pieces.filter(p=>p.niv===3).map(p=>({x:p.x,y:p.y,n:p.n,l:p.nom,piece:p.id}))]
// clips de passage (les nôtres) : 1→2 « 02 », 2→3 « 06 », 3→2 « 10 », 2→1 « 17 » ; mer ↔ façade en fondu
const clips={'1-2':'02','2-3':'06','3-2':'10','2-1':'17'}

const app=$('#app'),scene=$('#scene'),A=$('#planA'),B=$('#planB'),clip=$('#clip'),pts=$('#points'),fond=$('#fondImg'),etat=$('#etat'),titre=$('.titre'),nav=$('.niveaux')
let etape=0,occupe=false,file=null

// précharge
const cache={}
function charge(src){if(!cache[src])cache[src]=new Promise(r=>{const i=new Image;i.decoding='async';i.onload=i.onerror=()=>r(src);i.src=src});return cache[src]}
etapes.forEach(e=>charge(img(e.id)))

// place la scène (format des plans 1912 × 1760) dans l'écran, sans passer sous le titre ni sous la barre des niveaux
function place(){
 const w=innerWidth,h=innerHeight,r=1912/1760,m=w<=720?0:Math.max(14,Math.min(28,w*.024))
 const tb=titre.getBoundingClientRect(),nb=nav.getBoundingClientRect()
 const colonne=getComputedStyle(nav).flexDirection==='column'
 let x0,x1,y0,y1
 if(colonne){ // téléphone couché : la barre des niveaux est à droite, le titre à gauche
  x0=tb.right+10;x1=nb.left-10;y0=8;y1=h-8
 }else{
  // en portrait sur téléphone, on agrandit jusqu'à 1,35 × la largeur (13 % → 87 % restent visibles, aucun point coupé)
  const maxW=w<=720?w*1.35:w-2*m
  x0=(w-maxW)/2;x1=x0+maxW;y0=m;y1=h-(nav.offsetHeight+28)
  let Wd=Math.min(x1-x0,(y1-y0)*r)
  if((w-Wd)/2<tb.right+12)y0=tb.bottom+10 // le titre mordrait sur l'image : on la descend
 }
 const Wd=Math.min(x1-x0,(y1-y0)*r),Hd=Wd/r
 const left=(x0+x1)/2-Wd/2,top=y0+Math.max(0,(y1-y0-Hd)/2)
 Object.assign(scene.style,{width:Wd+'px',height:Hd+'px',top:top+'px',left:left+'px',transform:'none'})
}
addEventListener('resize',place);new ResizeObserver(place).observe(titre)

function dessinePoints(){
 pts.innerHTML=''
 points[etape].forEach(p=>{
  const b=document.createElement('button')
  b.className='pt'+(p.mot?' mot':'')+(p.x>700?' g':'')
  b.style.left=p.x/W0*100+'%';b.style.top=p.y/H0*100+'%'
  b.title=p.l||p.mot;b.innerHTML=p.mot?`<span class="n">${p.mot}</span>`:`<span class="n">${p.n}</span><span class="l">${p.l}</span>`
  b.setAttribute('aria-label',p.mot?('Aller au niveau '+p.mot):(p.piece?('Ouvrir '+p.l+' à 360°'):p.l))
  b.onclick=()=>p.piece?ouvre(p.piece):va(p.va)
  pts.appendChild(b)
 })
}
function marque(){
 app.dataset.stage=etape
 nav.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.s===etape))
 etat.textContent=etapes[etape].etat
}
function attend(ms){return new Promise(r=>setTimeout(r,ms))}
async function fondu(n){
 const src=img(etapes[n].id);await charge(src)
 B.src=src;fond.src=src
 B.style.transition='none';B.style.opacity=0;B.offsetWidth;B.style.transition='';B.style.opacity=1
 await attend(560);A.src=src;B.style.transition='none';B.style.opacity=0
}
function joue(nom,n){
 return new Promise(fin=>{
  let fini=false,stop=()=>{if(fini)return;fini=true;fin(true)}
  const ok=()=>{clip.classList.add('on');A.src=img(etapes[n].id);fond.src=A.src}
  clip.onended=async()=>{await charge(img(etapes[n].id));clip.classList.remove('on');stop()}
  clip.onerror=()=>{fini=true;fin(false)}
  clip.src='clips/'+nom+'.mp4';clip.currentTime=0
  const p=clip.play();clip.onplaying=ok
  if(p&&p.catch)p.catch(()=>{if(!fini){fini=true;fin(false)}})
  setTimeout(()=>{if(!clip.classList.contains('on')&&!fini){clip.pause();fini=true;fin(false)}},4000)
 })
}
async function va(n){
 if(occupe){file=n;return}
 if(n===etape)return
 occupe=true;app.classList.add('bouge')
 while(etape!==n){
  const s=etape+Math.sign(n-etape),c=clips[etape+'-'+s]
  if(c){const ok=await joue(c,s);if(!ok)await fondu(s)}else await fondu(s)
  etape=s;marque()
 }
 dessinePoints();app.classList.remove('bouge');occupe=false
 if(file!==null){const f=file;file=null;va(f)}
}
nav.querySelectorAll('button').forEach(b=>b.onclick=()=>va(+b.dataset.s))

// démarrage
A.src=img('mer');fond.src=A.src;marque();dessinePoints();place()
document.fonts&&document.fonts.ready.then(place)
if(!petit)setTimeout(()=>Object.values(clips).forEach(c=>{const v=document.createElement('link');v.rel='prefetch';v.href='clips/'+c+'.mp4';document.head.appendChild(v)}),2500)

/* ---------- vue à 360° ---------- */
const pano=$('#pano'),cv=$('#gl'),aide=$('#aide'),chargeEl=$('#charge')
const gl=cv.getContext('webgl2',{antialias:false,alpha:false})
const BANDE=64*Math.PI/180 // hauteur de la bande panoramique
let prog,tex,yaw=0,pitch=0,demi=.518,vy=0,vp=0,actuel=null,ouvert=false,touche=false,auto=true,last=0
const VS=`#version 300 es
in vec2 p;out vec2 q;void main(){q=p;gl_Position=vec4(p,0.,1.);}`
const FS=`#version 300 es
precision highp float;in vec2 q;out vec4 o;uniform sampler2D t;uniform float yaw,pitch,tv,asp,bande;
void main(){
 vec3 d=normalize(vec3(q.x*tv*asp,q.y*tv,1.));
 float c=cos(pitch),s=sin(pitch);d=vec3(d.x,d.y*c+d.z*s,-d.y*s+d.z*c);
 float lon=atan(d.x,d.z)+yaw,lat=atan(d.y,length(d.xz));
 float v=.5-lat/bande;
 if(v<0.||v>1.){o=vec4(vec3(.04),1.);return;}
 // pas de fract() : la répétition de la texture fait le tour, et la cassure d'atan reste derrière la caméra (sinon ligne pointillée due aux mipmaps)
 o=texture(t,vec2(.5+lon/6.2831853,v));
}`
function prepare(){
 if(!gl)return false
 if(prog)return true
 const sh=(k,src)=>{const s=gl.createShader(k);gl.shaderSource(s,src);gl.compileShader(s);return s}
 prog=gl.createProgram();gl.attachShader(prog,sh(gl.VERTEX_SHADER,VS));gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(prog)
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS))return false
 gl.useProgram(prog)
 const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW)
 const l=gl.getAttribLocation(prog,'p');gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0)
 tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
 return true
}
const grand=gl&&gl.getParameter(gl.MAX_TEXTURE_SIZE)>=5822&&!petit
function texte(p){
 const src='img/360-'+p.id+(grand?'':'-m')+'.webp'
 chargeEl.classList.remove('fini')
 return new Promise((ok,ko)=>{const i=new Image;i.onload=()=>{
  if(actuel!==p)return ok(false)
  gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,i);gl.generateMipmap(gl.TEXTURE_2D)
  chargeEl.classList.add('fini');ok(true)};i.onerror=ko;i.src=src})
}
function limites(){
 const r=cv.clientWidth/Math.max(1,cv.clientHeight)
 demi=Math.min(Math.max(demi,.26),.518)
 // en portrait, on élargit un peu le champ pour ne pas voir l'image « à la paille »
 const pm=Math.max(0,BANDE/2-demi-.005);pitch=Math.min(pm,Math.max(-pm,pitch));return r
}
function dessine(){
 const dpr=Math.min(devicePixelRatio||1,2),w=Math.round(cv.clientWidth*dpr),h=Math.round(cv.clientHeight*dpr)
 if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
 gl.viewport(0,0,w,h);const r=limites()
 const u=n=>gl.getUniformLocation(prog,n)
 gl.uniform1f(u('yaw'),yaw);gl.uniform1f(u('pitch'),pitch);gl.uniform1f(u('tv'),Math.tan(demi));gl.uniform1f(u('asp'),r);gl.uniform1f(u('bande'),BANDE)
 gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
}
function boucle(t){
 if(!ouvert)return
 const dt=Math.min(.05,(t-(last||t))/1000);last=t
 if(!touche){
  if(auto)yaw+=dt*.05
  if(Math.abs(vy)>1e-5||Math.abs(vp)>1e-5){yaw+=vy;pitch+=vp;vy*=.9;vp*=.9}
 }
 dessine();requestAnimationFrame(boucle)
}
const liste=$('#pieces')
pieces.forEach(p=>{const b=document.createElement('button');b.className='piece';b.setAttribute('role','listitem');b.dataset.id=p.id
 b.innerHTML=`<img src="img/vignette-${p.id}.webp" alt=""><span>${p.nom}</span>`;b.setAttribute('aria-label','Voir '+p.nom+' à 360°');b.onclick=()=>montre(p.id);liste.appendChild(b)})
async function montre(id){
 const p=pieces.find(x=>x.id===id);actuel=p
 $('#panoNom').textContent=p.nom;$('#panoSous').textContent=p.sous
 $('#panoNiveau').lastChild.textContent=p.niv===3?'Étage':'Rez-de-chaussée'
 liste.querySelectorAll('.piece').forEach(b=>{const on=b.dataset.id===id;b.setAttribute('aria-current',on);if(on)b.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'})})
 yaw=0;pitch=0;demi=.518;vy=vp=0
 try{await texte(p)}catch(e){chargeEl.querySelector('span').textContent='Image indisponible'}
}
function ouvre(id){
 if(!prepare()){alert('Votre navigateur ne permet pas la vue à 360°.');return}
 pano.hidden=false;ouvert=true;auto=true;aide.classList.remove('vu');last=0
 history.pushState({pano:id},'')
 montre(id);requestAnimationFrame(boucle);$('#fermer').focus({preventScroll:true})
}
function ferme(depuisHistorique){
 if(!ouvert)return
 ouvert=false;pano.hidden=true
 if(!depuisHistorique&&history.state&&history.state.pano)history.back()
}
$('#fermer').onclick=()=>ferme(false)
addEventListener('popstate',()=>ferme(true))
$('#recentrer').onclick=()=>{yaw=0;pitch=0;demi=.518;vy=vp=0}
// glisser, pincer, molette
const doigts=new Map();let ecart=0
function vu(){auto=false;aide.classList.add('vu')}
cv.addEventListener('pointerdown',e=>{try{cv.setPointerCapture(e.pointerId)}catch(_){};doigts.set(e.pointerId,[e.clientX,e.clientY]);touche=true;vy=vp=0;vu();cv.classList.add('tient')
 if(doigts.size===2){const [a,b]=[...doigts.values()];ecart=Math.hypot(a[0]-b[0],a[1]-b[1])}})
cv.addEventListener('pointermove',e=>{
 const d=doigts.get(e.pointerId);if(!d)return
 if(doigts.size===2){const [a,b]=[...doigts.values()];doigts.set(e.pointerId,[e.clientX,e.clientY]);const [c,f]=[...doigts.values()],n=Math.hypot(c[0]-f[0],c[1]-f[1]);if(ecart)demi*=ecart/n;ecart=n;return}
 const k=2*Math.tan(demi)/cv.clientHeight,dx=(e.clientX-d[0])*k,dy=(e.clientY-d[1])*k
 yaw-=dx;pitch+=dy;vy=-dx;vp=dy;doigts.set(e.pointerId,[e.clientX,e.clientY])})
const leve=e=>{doigts.delete(e.pointerId);if(!doigts.size){touche=false;cv.classList.remove('tient')}ecart=0}
cv.addEventListener('pointerup',leve);cv.addEventListener('pointercancel',leve)
cv.addEventListener('wheel',e=>{e.preventDefault();vu();demi*=Math.exp(e.deltaY*.0012)},{passive:false})
addEventListener('keydown',e=>{
 if(!ouvert){const k='1234'.indexOf(e.key);if(k>=0)va(k);return}
 if(e.key==='Escape')ferme(false)
 else if(e.key==='ArrowLeft'){vu();vy=-.03}else if(e.key==='ArrowRight'){vu();vy=.03}
 else if(e.key==='ArrowUp'){vu();vp=-.01}else if(e.key==='ArrowDown'){vu();vp=.01}
 else if(e.key==='+'||e.key==='='){vu();demi*=.9}else if(e.key==='-'){vu();demi/=.9}
})
})()
