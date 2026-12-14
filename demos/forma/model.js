import * as T from '../dashboards-3d/vendor/three/three.module.js'
export {T}
const pi=Math.PI
export function build(hub){
 const root=new T.Group(), roof=new T.Group(), parcel=new T.Group()
 root.add(roof,parcel)
 let target=root,seed=89
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const box=new T.BoxGeometry(),ball=new T.SphereGeometry(.5,10,8),cyl=new T.CylinderGeometry(.5,.5,1,20),cone=new T.ConeGeometry(.5,1,12)
 const batches=new Map(), dummy=new T.Object3D()
 function obj(g,c,x,y,z,w,h,d,r=0,rx=0,rz=0){
  let key=target.id+'-'+g.id
  if(!batches.has(key))batches.set(key,{target,g,list:[]})
  dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(rx,r,rz,'YXZ');dummy.updateMatrix()
  batches.get(key).list.push([dummy.matrix.clone(),new T.Color(c)])
 }
 const B=(...a)=>obj(box,...a),S=(...a)=>obj(ball,...a),C=(c,x,y,z,w,h,...a)=>obj(cyl,c,x,y,z,w,h,w,...a)
 const white=0xfff9e9,wood=0xb87240,oak=0xe7b980,iron=0x253339,grey=0x788987,green=0x57713b,orange=0xff591e,navy=0x263e59
 function shrub(x,y,z,w,h=w,color=green){
  S(color,x,y+h*.38,z,w,h,w)
  for(let i=0;i<8;i++){const a=i*pi/4; S(new T.Color(color).multiplyScalar(.69+rand()*.63),x+Math.sin(a)*w*.32,y+h*(.32+rand()*.32),z+Math.cos(a)*w*.32,w*.5,h*(.45+rand()*.25),w*.52)}
 }
 function tree(x,z,h,y=0){
  C(0x71442d,x,y+h*.34,z,.15,h*.69)
  for(let j=0;j<5;j++){
   let a=j*2.4, r=h*.19
   C(0x684431,x+Math.sin(a)*r*.5,y+h*.57,z+Math.cos(a)*r*.5,.087,h*.4,a,.54)
   shrub(x+Math.sin(a)*r,y+h*(.61+rand()*.15),z+Math.cos(a)*r,h*.43,h*.34,[0x658449,0x597944,0x829c50][j%3])
  }
 }
 function pot(x,y,z,s=1){
  C(0xb9653e,x,y+.31*s,z,.77*s,.62*s);C(0xe59661,x,y+.6*s,z,.82*s,.1*s)
  for(let i=0;i<11;i++)S(i%2?0x286548:0x649244,x+Math.sin(i*2.4)*.26*s,y+.92*s,z+Math.cos(i*2.4)*.26*s,.18*s,(.8+rand()*.6)*s,.15*s,i*2.4,i*.12)
 }
 function slab(color,w,d){
  B(0x8c9391,0,-.55,0,w-.45,.22,d-.45);B(0xe4ddca,0,-.3,0,w,.46,d);B(color,0,-.06,0,w,.12,d)
 }
 function textSign(str,x,y,z,w,h,bg,fg){
  let c=document.createElement('canvas');c.width=512;c.height=128
  let g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,512,128);g.fillStyle=fg;g.font='bold 84px Arial';g.textAlign='center';g.fillText(str,256,95,484)
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  let m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));m.position.set(x,y,z);root.add(m)
 }
 if(!hub){
  slab(0x9ea862,23,17)
  // Pierre claire, jardin clos et allée
  for(const x of [-11.34,11.34])B(0xead8b8,x,.38,0,.26,.78,16.96)
  B(white,0,.4,-8.34,22.9,.8,.24)
  for(let j=0;j<28;j++)shrub(-10.65+j*.79,0,-7.75,1.05,1+rand()*.4)
  for(let i=0;i<6;i++)tree(-10.1+i*3.93,-6.8,3.8+rand()*2.2)
  for(let i=0;i<10;i++){let x=i%2?10.3:-10.3,z=-5.4+Math.floor(i/2)*2.65
   shrub(x,0,z,1.5,.9);shrub(x-.5,0,z+.48,.87,.55,0x9ba543)
   if(i<6)S(0x365735,x,.8+rand(),z,1,3.8+rand(),1)
  }
  for(const [x,z] of [[-9.8,4.6],[9.65,5.6],[-9.65,-2]])tree(x,z,4.3)
  for(let i=0;i<48;i++){let x=rand()*21-10.5; if(Math.abs(x)<4.8)continue;shrub(x,0,7.3+rand()*.7,.36+rand()*.65,.35+rand()*.55,[green,0x80914a,0x776b88,0x466333][i%4])}
  B(0xe9d6b8,0,.1,.44,17.4,.28,13.6)
  for(let i=0;i<18;i++)B(0xd0bfa5,i-8.5,.242,3.75,.012,.008,6.8)
  for(let i=0;i<7;i++)B(0xd0bfa5,0,.242,.75+i,17.4,.008,.012)
  // Bassin, margelles, marches et caustiques
  B(white,-.25,.25,4.84,10.8,.12,3.98)
  B(0x159caa,-.25,.315,4.84,10.35,.04,3.55)
  for(let i=0;i<3;i++)B([0x83e2d9,0x65d4d0,0x47c5cb][i],-5.19+i*.45,.345,4.84,.44,.03,3.5)
  const water=new T.Mesh(new T.PlaneGeometry(10.32,3.54),new T.ShaderMaterial({
   uniforms:{clock:{value:0},night:{value:0}},
   vertexShader:'varying vec2 p;void main(){p=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`varying vec2 p;uniform float clock,night;
   void main(){
    vec2 q=p*vec2(37.,16.);float t=clock;
    float a=sin(q.x+sin(q.y*1.6+t)+t)+sin(q.y*2.+cos(q.x*.74-t)+t*.7);
    float b=cos(q.y*3.+a-t)+sin(q.x*1.3+a+t);
    float r=pow(1.-abs(b)*.49,10.)*.14+pow(max(0.,a*.5),14.)*.34;
    float edge=smoothstep(.0,.13,min(p.y,1.-p.y));
    vec3 col=mix(vec3(.006,.29,.36),vec3(.06,.68,.67),p.y*.65+.26*edge);
    col+=.09*floor(max(0.,.132-p.x)*24.);
    col*=1.-night*.54;
    col+=night*vec3(.01,.46,.54)*exp(-pow(3.2*(p.y-.83),2.))*pow(abs(sin(p.x*12.566)),4.);
    gl_FragColor=vec4(col+vec3(r),1.);
    #include <colorspace_fragment>
   }`
  }))
  water.rotation.x=-pi/2;water.position.set(-.25,.373,4.84);root.add(water);root.userData.water=water
  const ring=new T.Mesh(new T.TorusGeometry(.48,.135,12,48),new T.MeshStandardMaterial({color:0xff693b}));ring.rotation.x=pi/2;ring.position.set(2,.45,5.28);root.add(ring)
  root.userData.float=ring
  for(const x of [-7.8,-6.45,5.83,7.2]){
   B(wood,x,.43,4.75,.92,.16,2.1);B(white,x,.58,5.07,.88,.17,1.36);B(white,x,.77,4.07,.88,.17,.81,0,.49)
   B(0xef7543,x,.68,5.38,.9,.03,.43)
   for(let j of [-.12,.12])B(white,x,.7,5.38+j,.91,.01,.03)
  }
  for(const x of [-7.25,6.65]){
   C(wood,x,1.55,3.14,.06,2.64)
   const top=new T.Vector3(x,3,3.14)
   for(let i=0;i<16;i++){
    const pt=a=>new T.Vector3(x+Math.sin(a)*1.44,2.46,3.14+Math.cos(a)*1.44)
    const g=new T.BufferGeometry().setFromPoints([top,pt(i*pi/8),pt((i+1)*pi/8)]);g.computeVertexNormals()
    const m=new T.Mesh(g,new T.MeshStandardMaterial({color:i%2?white:0xfb7f4a,side:T.DoubleSide}));m.castShadow=true;root.add(m)
   }
  }
  // Trois suites, séjour et cuisine
  B(white,0,.38,-2.46,17.5,.32,7.9)
  B(white,0,1.97,-6.24,17.4,2.94,.28)
  for(let x of [-8.52,-4.68,-.84,4.68,8.52])B(white,x,1.99,-2.44,.24,2.96,7.5)
  for(let x of [-6.6,-2.76,6.6]){
   B(0xbf8656,x,1.45,-5.95,3.5,1.8,.16)
   B(0xe0c2a7,x,.57,-3.94,3.1,.06,3.2)
   B(wood,x,.81,-4.64,2.18,.44,2.4);B(white,x,1.13,-4.64,2.15,.29,2.38)
   B(0xc87853,x,1.29,-3.9,2.19,.07,.63)
   for(const s of [-1,1]){B(white,x+s*.51,1.41,-5.46,.92,.24,.53);C(wood,x+s*1.4,.86,-5.44,.49,.59);C(white,x+s*1.4,1.36,-5.44,.29,.4)}
   B(0xd4ae7c,x+.49,1.38,-1.45,2.52,1.72,.15)
   for(let j=0;j<13;j++)B(wood,x-.72+j*.197,1.38,-1.35,.032,1.72,.06)
   pot(x+1.24,.55,-.65,.85)
  }
  for(let x=-8.26;x<8.5;x+=1.53)B(iron,x,1.97,1.26,.058,2.92,.08)
  for(let x of [-8.17,-4.37,-1.19,5.03,8.12])for(let i=0;i<8;i++)B(wood,x+i*.102-.32,1.99,1.38,.063,2.9,.16,-.32)
  B(wood,1.93,1.04,-5.72,5.22,.96,.78);B(white,1.93,1.56,-5.72,5.3,.1,.82)
  for(let j=0;j<7;j++)B(0x9d6943,-.25+j*.728,1.03,-5.319,.02,.9,.025)
  B(iron,.9,1.627,-5.73,1.22,.04,.55)
  for(let x of [.58,1.21])for(let z of [-5.59,-5.87])C(grey,x,1.658,z,.23,.025)
  B(grey,3.05,1.626,-5.7,.88,.04,.52);C(iron,3,1.82,-5.91,.05,.42);B(iron,3,2,-5.77,.05,.05,.3)
  for(let j=0;j<4;j++)B(wood,.12+j*1.21,2.52,-6,1.18,.74,.5)
  for(let j=0;j<7;j++)S(j%2?orange:0xf8c739,1.8+Math.sin(j)*.16,1.7,-4+Math.cos(j)*.16,.19,.2,.19)
  C(white,1.8,1.65,-4,.59,.1)
  B(wood,1.86,1,-3.98,3.44,.93,.95);B(white,1.86,1.53,-3.98,3.55,.14,1.04)
  for(let x of [.7,1.85,3]){C(iron,x,1,-3.14,.065,.86);C(iron,x,.62,-3.14,.41,.07);C(wood,x,1.4,-3.14,.47,.12)}
  B(0xe4c598,1.82,.57,-.62,4.1,.05,2.88)
  B(0xfaf0d4,1.74,1.12,-1.68,3.8,1,.25)
  for(let x of [.55,1.74,2.93]){B(white,x,.83,-1.14,1.17,.52,.9);B(0xdf855f,x,1.28,-1.39,.62,.47,.22,0,-.27)}
  C(wood,1.76,.86,.12,1.14,.55);pot(1.74,1.15,.1,.34)
  for(let i=0;i<28;i++)B(0xd0a466,i*.6-8.1,.548,-2.47,.012,.009,7.37)
  // Vitrage en retrait pour laisser voir les intérieurs
  const windows=new T.Mesh(new T.PlaneGeometry(16.95,2.78),new T.MeshStandardMaterial({color:0x5698b2,roughness:.2,transparent:true,opacity:.18,depthWrite:false,side:T.DoubleSide}))
  windows.position.set(0,1.96,1.24);root.add(windows);root.userData.glass=windows
  for(let i=0;i<32;i++)B(i%2?0xc89155:0xd9a66b,-4+i*.252,.412,1.95,.244,.25,1.1)
  for(let x of [-8.26,4.7,8.29])pot(x,.28,1.94)
  target=roof
  B(wood,0,3.46,-2.32,17.92,.19,8.55);B(white,0,3.68,-2.32,18,.33,8.62)
  B(0xd6c6ab,0,3.86,-2.32,17.52,.045,8.15)
  for(let x of [-8.92,8.92])B(white,x,3.97,-2.32,.16,.29,8.6)
  for(let z of [-6.55,1.91])B(white,0,3.97,z,18,.29,.16)
  for(let x of [-6.6,-2.76,6.6]){
   B(iron,x,3.99,-3.9,2.25,.22,1.43);B(0x74989a,x,4.11,-3.9,2.12,.06,1.32)
   for(let j=-1;j<2;j++)B(iron,x+j*.54,4.16,-3.9,.035,.04,1.36)
  }
  for(let i=0;i<24;i++)B(wood,-.85+i*.23,4,-2.8,.14,.24,5.6)
  for(let j=0;j<14;j++)shrub(-7.95+j*.49,3.88,.75,.68,.5)
 }else warehouse()
 function warehouse(){
  slab(0x566879,23,17)
  const metal=0xc5d1d6
  B(metal,-.6,.09,-2.55,19.65,.27,10.6)
  B(navy,-.6,2.3,-7.72,19.65,4.6,.22)
  for(let x of [-10.32,9.12])B(metal,x,1.45,-2.55,.19,2.86,10.42)
  for(let x=-10;x<9.3;x+=.64)B(0x597086,x,2.29,-7.55,.065,4.5,.12)
  for(let i=0;i<5;i++){
   let x=-8.95+i*2.46
   for(let z of [-6.98,-5.2,-3.42,-1.64,.14]){
    for(let s of [-.65,.65])B(navy,x+s,2.15,z,.078,3.93,.085)
    B(navy,x,4.04,z,1.38,.09,.09)
   }
   for(let j=0;j<4;j++){
    let y=.36+j*.94
    B(orange,x,y,-3.42,1.42,.12,7.2)
    for(let k=0;k<8;k++){
     if(rand()<.15)continue
     const z=-6.54+k*.89,h=.45+rand()*.31
     B(0xe9b971,x,y+.105,z,1.28,.09,.78)
     B([0xce8947,0xf2bc73,0xde9753,0x91afc3][(rand()*4)|0],x,y+.15+h*.5,z,1.2,h,.75)
     B(0xffdfad,x,y+.16+h,z,.12,.02,.76);B(white,x+.31,y+.3,z+.38,.31,.16,.02)
    }
   }
   textSign('A0'+(i+1),x,3.83,.24,1.1,.38,'#123251','#fff')
  }
  for(let z of [-6,-3.8,-1.6]){B(iron,5.88,.73,z,4.95,.18,.88);for(let x=3.5;x<8.3;x+=.21)C(metal,x,.86,z,.16,.82,0,pi/2)}
  B(navy,3,.72,-2.62,1,.25,7.74)
  for(let z=-6.3;z<1.24;z+=.23)C(0x97a6ab,3,.87,z,.16,.91,0,0,pi/2)
  for(let x of [2.4,3.6])B(orange,x,.84,-2.6,.095,.34,7.86)
  for(let x of [5.4,6.6,7.8])for(let z of [-6,-3.8,-1.6])if(rand()>.36)B(wood,x,1.25,z,.76,.62,.63)
  for(let x of [-9,-5,-1,3,7]){
   B(navy,x,1.33,2.24,3.84,2.42,.55);B(0x303d49,x,1.21,2.53,2.97,2.13,.14)
   for(let j=0;j<9;j++)B(x===3?0x253642:metal,x,.26+j*.212,2.622,2.78,.19,.04)
   B(orange,x,2.54,2.25,3.97,.16,.86);textSign('0'+(x+13)/4,x,2.21,2.68,.7,.28,'#172a43','#fff')
   for(let s of [-1,1]){C(0xffbd20,x+s*1.64,.42,2.89,.12,.81);B(white,x+s*1.84,.01,5.57,.055,.022,4.6)}
  }
  function truck(x,c){
   for(let z of [3.77,5.14,6.53])for(let d of [-1,1]){C(iron,x+d*.98,.43,z,.81,.26,0,0,pi/2);C(metal,x+d*1.12,.43,z,.4,.06,0,0,pi/2)}
   B(iron,x,.76,5.16,2,.34,4.65);B(white,x,1.87,4.47,2.37,2.18,3.39)
   for(let i=0;i<16;i++)B(metal,x+1.19,1.92,2.95+i*.2,.04,1.99,.04)
   B(c,x,1.42,6.92,2.22,1.61,1.43);B(iron,x,1.91,7,2.26,.7,1.38);B(c,x,2.42,6.91,2.26,.32,1.5)
   B(iron,x,.67,7.66,2.25,.19,.12);B(iron,x,1.04,7.65,1.11,.4,.05)
   for(let d of [-1,1])B(white,x+d*.84,1.07,7.65,.4,.16,.07)
  }
  truck(-9,navy);truck(-1,orange);truck(7,navy)
  for(let z=-6.8;z<7;z+=2.45)tree(10.47,z,2.46)
  for(let i=0;i<12;i++)B(0xffc33c,-9.6+i*.97,.242,1.11,.65,.02,.08)
  target=parcel
  B(orange,0,0,0,.82,.77,.71);B(white,0,.39,0,.16,.02,.72);B(white,0,0,.36,.33,.23,.02)
  B(iron,0,-.55,0,.91,.2,.82)
  for(const x of [-.36,.36])for(const z of [-.26,.26])C(iron,x,-.69,z,.22,.11,0,0,pi/2)
  const ring=new T.Mesh(new T.TorusGeometry(.61,.034,8,48),new T.MeshBasicMaterial({color:0x00ffed,depthTest:false,transparent:true}))
  ring.rotation.x=Math.PI/2;ring.position.y=.43;ring.renderOrder=5;parcel.add(ring)
  parcel.position.set(-5.26,1.05,-3.4)
 }
 for(let {target,g,list} of batches.values()){
  const m=new T.InstancedMesh(g,new T.MeshStandardMaterial({roughness:.82}),list.length)
  list.forEach(([matrix,col],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,col)})
  m.castShadow=m.receiveShadow=true;target.add(m)
 }
 return {root,roof,parcel}
}