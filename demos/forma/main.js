import {T,build} from './model.js'
const $=id=>document.getElementById(id),canvas=$('view'),stage=$('stage')
const paths={
 villa:'M3 11 12 3l9 8v10H3z M9 21v-8h6v8',
 hub:'M2 21V7l10-4 10 4v14H2z M6 21V10h12v11M6 14h12M6 17h12',
 full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 layers:'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
 plus:'M4 12h16M12 4v16',minus:'M4 12h16',close:'M5 5l14 14M19 5 5 19',
 home:'M3 9V5h4M17 5h4v4M21 15v4h-4M7 19H3v-4 M8 12a4 4 0 1 1 8 0 4 4 0 1 1-8 0',
 spin:'M6 7C-1 10 1 18 12 18s13-8 6-11 M9 15l3 3-3 3 M12 3v8',
 pause:'M8 5v14M16 5v14',play:'M6 4v16l13-8z',
 moon:'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z',
 sun:'M7 12a5 5 0 1 1 10 0 5 5 0 1 1-10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 roof:'M2 11l10-6 10 6-10 6zM2 15l10 6 10-6M12 1v7m-3-3 3-3 3 3',
 next:'M4 12h16m-6-6 6 6-6 6',hand:'M2 12h20m-5-5 5 5-5 5M7 7l-5 5 5 5',box:'M2 7l10-5 10 5v10l-10 5-10-5zM2 7l10 5 10-5M12 12v10M7 4.5l10 5'
}
const svg=name=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[name]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(e=>e.insertAdjacentHTML('afterbegin',svg(e.dataset.icon)))
$('hint').innerHTML=svg('hand')+'Glissez pour tourner'
const data=[
 [['Suites',-6.4,3.8,-3.9,9.1,.36,.78,'Trois chambres doubles donnent sur la terrasse. Chaque suite dispose de son espace nuit et de rangements.'],
 ['Séjour',2,3.9,-1.6,10,-.39,.74,'La cuisine ouverte et le salon communiquent avec la terrasse. Faites tourner la vue pour explorer le mobilier.'],
 ['Piscine',.4,.4,5.25,13,.56,.49,'Un bassin de 10 × 3,5 m bordé de quatre bains de soleil. L’accès se fait par les marches côté ouest.']],
 [['Stockage',-5.3,4,-3,11,.48,.66,'Cinq allées de stockage sur quatre niveaux. La commande part de l’allée A02.'],
 ['Préparation',5.45,1.3,-3.4,11,.54,.69,'Les colis sont regroupés et contrôlés sur les lignes de préparation avant leur transfert au quai.'],
 ['Quai 04',3,2.1,2.7,11,-.48,.46,'Le colis arrive au quai de départ, entre les deux camions. Il est prêt à être chargé.']]
]
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false
const camera=new T.PerspectiveCamera(32,1,.05,260),scene=new T.Scene()
const sun=new T.DirectionalLight(0xffefd7,2.22),sky=new T.HemisphereLight(0xfffaff,0xe3c7b1,1.7)
sun.castShadow=true;sun.position.set(-13,19,8)
Object.assign(sun.shadow.camera,{left:-17,right:17,top:17,bottom:-17,near:.5,far:65})
sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0002;sun.shadow.normalBias=.021;sun.shadow.radius=2
scene.add(sun,sky)
const ground=new T.Mesh(new T.PlaneGeometry(90,90),new T.ShadowMaterial({opacity:.16}))
ground.rotation.x=-Math.PI/2;ground.position.y=-.67;ground.receiveShadow=true;scene.add(ground)
const lamps=[-6.6,-2.76,2,6.6].map(x=>{const l=new T.PointLight(0xffad59,0,6);l.position.set(x,2,0);scene.add(l);return l})
const cache=[],reduce=matchMedia('(prefers-reduced-motion:reduce)'),mobile=()=>innerWidth<=760&&innerHeight>580
const clamp=(v,l,h)=>Math.max(l,Math.min(v,h)),lerp=(a,b,t)=>a+(b-a)*t
let hub=false,model,points,marks,opened=false,night=false,spin=false,lift=0,light=0,focus=-1,flight=null,tracking=false,progress=0,sceneWidth=32,menu=false
const followPin=document.createElement('div')
followPin.id='followPin';followPin.textContent='Colis 042';followPin.hidden=true;stage.append(followPin)
let savedRoof=false,offset=0,suiteX=-6.6
let state=[0,1,0,.58,.49,34],frame=0,last=0
function wake(){if(!frame)frame=requestAnimationFrame(render)}
function move(end,d=1){
 end[3]=state[3]+Math.atan2(Math.sin(end[3]-state[3]),Math.cos(end[3]-state[3]))
 flight={start:performance.now(),from:[...state],end,d:reduce.matches?0:d*1000};wake()
}
function homePose(){
 const w=innerWidth,h=innerHeight,tilt=opened?.82:hub?(mobile()?.70:.55):(mobile()?.66:.48)
 const room=mobile()?h-275:h-(h<580?102:172)
 sceneWidth=Math.max(mobile()?(opened?31.8:32.6):34.2,(opened?25:hub?22.5:20.8)*w/Math.max(180,room))
 return [0,1,0,opened?.39:hub?.5:.54,tilt,sceneWidth]
}
function buttons(){
 highlightMark(-1)
 const label=(id,icon,word)=>{if($(id).textContent!==word)$(id).innerHTML=svg(icon)+word}
 $('action').setAttribute('aria-pressed',String(hub?tracking:opened))
 label('action',hub?(tracking?'pause':'box'):(opened?'villa':'roof'),hub?(tracking?'Pause':progress===1?'Rejouer':progress>0?'Reprendre':'Suivre un colis'):(opened?'Fermer le toit':'Ouvrir le toit'))
 label('light',night?'sun':'moon',night?'Jour':'Soir')
 label('spin',spin?'pause':'spin',spin?'Pause':'360°')
 for(const [id,v] of Object.entries({spin,light:night,villa:!hub,hub,list:menu}))$(id).setAttribute('aria-pressed',v)
 stage.classList.toggle('detail',focus>=0||menu||progress>0)
 $('intro').hidden=focus>=0||menu||tracking||progress>0
 $('marks').hidden=focus>=0||menu||tracking||progress>0||spin
 $('zoom').hidden=menu
 followPin.hidden=!progress
 wake()
}
function reset(){
 focus=-1;progress=0;tracking=menu=spin=false;
 model.parcel.position.set(-5.26,1.05,-3.4);model.parcel.visible=false;renderer.shadowMap.needsUpdate=true;$('panel').hidden=true
 move(homePose());buttons()
}
function focusPose(i){
 const [,x,y,z,width,angle,elev]=points[i]
 const span=Math.max(width,(mobile()?1.02:innerWidth/innerHeight*.87)*width)
 const suite=!hub&&i===0
 return [suite?suiteX:x,hub?y*.47:1,z,suite&&suiteX>0?-.36:angle,elev,span]
}
function select(i,roomX=-6.6){
 if(!hub&&i===0)suiteX=roomX
 menu=tracking=spin=false;progress=0;focus=i;model.parcel.visible=false;renderer.shadowMap.needsUpdate=true
 const [name,,,,,,,copy]=points[i]
 // Seules les pièces intérieures ont besoin d'un toit ouvert.
 if(!hub&&i<2)opened=true
 $('panel').hidden=false
 $('info').innerHTML='<h2>'+name+'</h2><p>'+copy+'</p><button id="next" class="primary">'+points[(i+1)%3][0]+svg('next')+'</button>'
 $('next').onclick=()=>select((i+1)%3)
 move(focusPose(i),1.26)
 buttons()
}
function load(id){
 if(model){
  if(!hub)savedRoof=opened
  scene.remove(model.root)
 }
 hub=!!id;model=cache[id]??=build(hub);scene.add(model.root)
 stage.classList.toggle('hub',hub)
 document.querySelector('h1').textContent=hub?'Atlas Nord':'Villa Soléa'
 $('desc').textContent=hub?'5 allées et 5 quais à Lille':'3 chambres pour 6 au Cap d’Antibes'
 points=data[id];$('marks').replaceChildren()
 marks=points.map(([name],i)=>{let b=document.createElement('button');b.className='mark';b.innerHTML=name+'<i></i>';b.onclick=()=>select(i);$('marks').append(b);return b})
 opened=!hub&&savedRoof
 lift=Number(opened);applyRoof()
 state=homePose();state[3]+=.19;state[5]*=1.12;reset();renderer.shadowMap.needsUpdate=true
}
function switchScene(id){
 if(id===Number(hub))return
 history.replaceState(null,'',id?'#hub':'#villa')
 load(id)
}
$('villa').onclick=()=>switchScene(0);$('hub').onclick=()=>switchScene(1)
$('close').onclick=reset;$('home').onclick=()=>{opened=false;reset()}
$('list').onclick=()=>{
 if(menu)return reset()
 reset();menu=true;$('panel').hidden=false
 $('info').innerHTML='<small>Explorer</small>'+points.map(([n])=>'<button>'+n+svg('next')+'</button>').join('')
 $('info').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>select(i));buttons()
}
$('light').onclick=()=>{night=!night;stage.classList.toggle('dark',night);buttons()}
$('spin').onclick=()=>{
 if(menu)reset()
 // Une orbite suspend la lecture et conserve la position du colis.
 tracking=false;spin=!spin;buttons()
}
$('full').hidden=!document.fullscreenEnabled
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():stage.requestFullscreen()
document.onfullscreenchange=()=>$('full').ariaLabel=document.fullscreenElement?'Quitter le plein écran':'Plein écran'
const track=[[0,-5.26,1.05,-3.36],[.21,-5.26,1.05,1.04],[.43,1.66,1.05,1.04],[.55,1.66,1.05,-3.8],[.59,1.66,1.7,-3.8],[.67,4.35,1.7,-3.8],[.73,4.35,1.7,-3.8],[.8,3,1.7,-3.8],[1,3,1.7,1.36]]
function follow(){
 if(tracking){tracking=false;buttons();return}
 if(progress===0||progress===1){
  reset();flight=null;progress=.00001
  $('panel').hidden=false;$('info').innerHTML='<small>Commande 042</small><h2 id="step"></h2><progress max="1"></progress><p id="status"></p>'
 }
 flight=null;spin=false;tracking=true;model.parcel.visible=true;buttons()
}
function toggleRoof(){
 if(hub)return
 opened=!opened
 if(focus===2){buttons();return}
 reset()
}
$('action').onclick=()=>hub?follow():toggleRoof()
function run(dt){
 progress=Math.min(1,progress+dt/15)
 let i=track.findIndex(a=>a[0]>=progress),a=track[i-1],b=track[i],t=(progress-a[0])/(b[0]-a[0])
 const [u,x,y,z]=b.map((v,j)=>lerp(a[j],v,t))
 model.parcel.position.set(x,y,z);renderer.shadowMap.needsUpdate=true
 const k=1-Math.exp(-dt*5)
 // Dans l'allée, regarder dans l'axe du passage pour ne pas traverser les racks.
 const phase=clamp((progress-.19)/.2,0,1)
 const angle=.025-.44*phase
 const azimuth=state[3]+Math.atan2(Math.sin(angle-state[3]),Math.cos(angle-state[3]))
 const dest=[x,y,z,azimuth,.79+.07*Math.cos(progress*Math.PI*2),mobile()?8:14]
 if(!reduce.matches)state=state.map((v,j)=>lerp(v,dest[j],k))
 let step=progress===1?3:progress<.45?0:progress<.8?1:2
 $('info').querySelector('progress').value=progress
 if($('step').dataset.step!=step){
  $('step').dataset.step=step;$('step').textContent=['Prélèvement','Contrôle','Expédition','Prêt au départ'][step]
  $('status').textContent=['Sortie de l’allée A02','Vérification sur la ligne 02','En route vers le quai 04','Colis vérifié au quai 04'][step]
 }
 if(progress===1){tracking=false;buttons()}
}
function zoom(f){
 if(tracking){tracking=false;buttons()}
 flight=null;state[5]=clamp(state[5]*f,4,sceneWidth*1.65);wake()
}
$('plus').onclick=()=>zoom(.8);$('minus').onclick=()=>zoom(1.25)
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY,-150,150)*.0015))}
// Seule la surface réellement visible sous le pointeur décide de l'action.
// Un toit, un arbre ou un camion ne doivent pas activer ce qui se trouve derrière.
const ray=new T.Raycaster(),ROOF=3
let down=null,highlight=-1,roomHitX=0
function region(e){
 if(focus>=0||progress||menu||spin||flight||lift!==+opened)return -1
 ray.setFromCamera({x:2*e.x/innerWidth-1,y:1-2*e.y/innerHeight},camera)
 const [front]=ray.intersectObjects(model.root.children.filter(o=>o.visible),true)
 if(!front)return -1
 const {object,point:{x,y,z}}=front
 roomHitX=x
 if(object.parent===model.roof)return ROOF
 if(hub){
  if(x>=1.1&&x<=4.9&&z>=1.63&&z<=2.9)return 2
  if(x>=2.1&&x<=8.7&&z>=-6.7&&z<=1.3)return 1
  if(x>=-9.8&&x<=1.6&&z>=-7.2&&z<=.35)return 0
 }else{
  if(object===model.root.userData.water||object===model.root.userData.float)return 2
  if(Math.abs(x)<8.7&&z>=-6.31&&z<=1.34&&y>=.5)return x<-.84||x>4.68?0:1
 }
 return -1
}
function highlightMark(i){
 if(highlight===i)return
 highlight=i;$('action').classList.toggle('hot',i===ROOF);canvas.style.cursor=i<0?'':'pointer'
 marks.forEach((m,k)=>m.classList.toggle('hot',k===i))
}
canvas.onpointerleave=()=>highlightMark(-1)
const pointers=new Map(),distance=()=>{let [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);down=pointers.size?null:e;pointers.set(e.pointerId,e)}
canvas.onpointermove=e=>{
 let a=pointers.get(e.pointerId)
 if(!a){if(e.pointerType==='mouse')highlightMark(region(e));return}
 if(down&&Math.hypot(e.x-down.x,e.y-down.y)<6)return
 down=null;highlightMark(-1)
 let d=pointers.size===2?distance():0;pointers.set(e.pointerId,e)
 if(d){zoom(d/Math.max(1,distance()));return}
 if(spin||tracking){tracking=spin=false;buttons()}
 flight=null;state[3]-=(e.x-a.x)*.007;state[4]=clamp(state[4]+(e.y-a.y)*.006,.22,1.02);wake()
}
canvas.onpointerup=e=>{
 const id=down&&Math.hypot(e.x-down.x,e.y-down.y)<6?region(e):-1
 down=null;pointers.delete(e.pointerId);highlightMark(-1)
 if(id===ROOF)toggleRoof()
 else if(id===0&&!hub)select(0,roomHitX>4.68?6.6:roomHitX< -4.68?-6.6:-2.76)
 else if(id>=0)select(id)
}
canvas.onlostpointercapture=canvas.onpointercancel=e=>{down=null;pointers.delete(e.pointerId)}
onkeydown=e=>{if(e.key==='Escape')reset()}
function size(){
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.setSize(innerWidth,innerHeight,false)
 homePose()
 if(focus>=0)move(focusPose(focus),.32);else if(!progress)move(homePose(),.32)
 wake()
}
addEventListener('resize',size)
const v=new T.Vector3(),day=new T.Color(0xffedd0),dusk=new T.Color(0xff9a5d)
function applyRoof(){
 const roof=model.roof
 roof.visible=lift<1
 // Translation rigide, sans écrasement du toit ni saut de son ombre en fin de course.
 roof.position.y=lift*lift*2.6
 roof.traverse(m=>{
  if(!m.material)return
  m.castShadow=lift<.48
  m.material.transparent=lift>0
  m.material.depthWrite=lift===0
  m.material.opacity=(1-lift)*(1-lift)
 })
 renderer.shadowMap.needsUpdate=true
}
function render(now){
 frame=0;const dt=Math.min(.05,(now-last)/1000);last=now
 if(flight){
  let t=flight.d?clamp((now-flight.start)/flight.d,0,1):1
  state=flight.from.map((x,j)=>lerp(x,flight.end[j],t*t*(3-2*t)))
  if(t===1)flight=null
 }
 if(tracking)run(dt)
 if(spin&&!flight)state[3]+=dt*.28
 const approach=(v,t)=>reduce.matches?t:v+clamp(t-v,-dt*1.55,dt*1.55)
 let before=lift;lift=approach(lift,+opened)
 if(before!==lift)applyRoof()
 light=approach(light,+night)
 sun.color.copy(day).lerp(dusk,light);sun.intensity=2.43-light*1.72
 sky.color.setRGB(1-.74*light,.97-.59*light,1-.22*light);sky.groundColor.setRGB(.73-.58*light,.57-.46*light,.44-.31*light)
 sky.intensity=1.64-.44*light
 lamps.forEach(l=>l.intensity=light*(hub?13:18))
 const [x,y,z,a,e,w]=state,h=w*innerHeight/innerWidth
 const detail=focus>=0||progress>0
 // w est la largeur visible au point visé. Le travelling modifie la distance
 // et non la taille des objets. La focale varie doucement vers les gros plans.
 offset=approach(offset,Number(detail))
 const dx=mobile()?0:.145*offset,dy=mobile()?lerp(.048,-.12,offset):0
 const fov=lerp(36,24,clamp((w-10)/22,0,1))*Math.PI/180
 const distance=w/(2*Math.tan(fov/2))
 camera.aspect=innerWidth/innerHeight
 camera.fov=2*Math.atan(h/(2*distance))*180/Math.PI
 camera.setViewOffset(innerWidth,innerHeight,-dx*innerWidth,-dy*innerHeight,innerWidth,innerHeight)
 camera.position.set(x+distance*Math.sin(a)*Math.cos(e),y+distance*Math.sin(e),z+distance*Math.cos(a)*Math.cos(e))
 camera.lookAt(x,y,z);camera.updateProjectionMatrix();camera.updateMatrixWorld()
 if(!hub){
  const {water,float,glass}=model.root.userData
  float.position.y=.5+(reduce.matches?0:.027*Math.sin(now*.0018))
  water.material.uniforms.clock.value=reduce.matches?0:now*.00081
  water.material.uniforms.night.value=light
  glass.material.opacity=.19*(1-lift)
 }
 if(!followPin.hidden){
  v.copy(model.parcel.position).project(camera)
  followPin.style.marginTop=-Math.min(110,Math.max(0,innerWidth/w*.72-32))+'px'
  followPin.style.left=(1+v.x)*50+'%';followPin.style.top=(1-v.y)*50+'%'
 }
 if(!$('marks').hidden){
  const used=[]
  points.forEach(([name,px,py,pz],i)=>{
   const m=marks[i],stem=innerHeight<580?(i===0?6:i===1?24:7):mobile()?(hub&&i===1?59:22):39
   v.set(px,opened&&i<2?1.2:py,pz).project(camera)
   let left=(1+v.x)*innerWidth/2,top=(1-v.y)*innerHeight/2-stem
   const mw=m.offsetWidth,mh=m.offsetHeight
   // La pastille peut remonter, son point d’ancrage reste sur la pièce.
   let extra=0
   for(const [u,j,k] of used)if(Math.abs(u-left)<(mw+k)/2+4&&Math.abs(j-top)<mh+4){
    const shift=top-j+mh+7
    if(top-shift>mh+68){top-=shift;extra+=shift}
   }
   const occluded=left<mw/2+5||left>innerWidth-mw/2-5||top<mh+(innerHeight<580?60:68)||top>innerHeight-90||used.some(([u,j,k])=>Math.abs(u-left)<(mw+k)/2+4&&Math.abs(j-top)<mh+4)
   m.toggleAttribute('data-occluded',occluded)
   if(occluded)return
   used.push([left,top,mw])
   const stemHeight=(stem+extra)+'px'
   const position='translate('+Math.round(left-mw/2)+'px, '+Math.round(top-mh)+'px)'
   if(m.style.getPropertyValue('--stem')!==stemHeight)m.style.setProperty('--stem',stemHeight)
   if(m.style.transform!==position)m.style.transform=position
  })
 }
 renderer.render(scene,camera);$('loading').hidden=true
 if(flight||spin||tracking||lift!==+opened||light!==+night||offset!==+detail||pointers.size)wake()
 else if(!hub&&!reduce.matches&&!document.hidden){clearTimeout(idle);idle=setTimeout(wake,80)}
}
let idle
document.addEventListener('visibilitychange',wake)
load(location.hash==='#hub'?1:0);size()
document.fonts.ready.then(wake)
document.addEventListener('pointermove',ev=>{
 const btn=ev.target.closest('#dock button, nav button')
 if(btn&&ev.pointerType==='mouse'){
  const r=btn.getBoundingClientRect()
  btn.style.setProperty('--mx',ev.clientX-r.left+'px')
  btn.style.setProperty('--my',ev.clientY-r.top+'px')
 }
})