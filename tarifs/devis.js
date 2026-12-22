(()=>{
const f=document.querySelector('#devis'), status=f.querySelector('.dm-ok'), submit=f.querySelector('button[type=submit]');
let prefix='';
function clearPrefix(){if(prefix && f.elements.projet.value.startsWith(prefix))f.elements.projet.value=f.elements.projet.value.slice(prefix.length);prefix=''}
f.addEventListener('change',e=>{if(e.target.name==='type')clearPrefix()})
document.querySelectorAll('[data-pack]').forEach(a=>a.addEventListener('click',()=>{
 if(f.hidden){f.hidden=false;f.nextElementSibling.hidden=true}
 clearPrefix();f.elements.type.value=a.dataset.pack;
 if(a.dataset.item){prefix=a.dataset.item+' : ';f.elements.projet.value=prefix+f.elements.projet.value}
 status.textContent=''
}))
function message(t,err=false){status.textContent=t;status.classList.toggle('error',err);requestAnimationFrame(()=>status.scrollIntoView({block:'nearest'}))} // après la remise en place du bouton, sinon le message reste sous l'écran
// envoi réussi : une confirmation nette prend la place du formulaire (il revenait à l'étape 1, vide, et le message se perdait dessous)
function fini(ref){
 try{sessionStorage.setItem('rl-vue','1');localStorage.setItem('rl-fait','1')}catch(e){} // la fenêtre « maquette d'essai » ne s'ouvre plus après un envoi
 let b=f.nextElementSibling;
 if(!b||!b.matches('.dm-fin')){
  b=document.createElement('div');b.className='dm-fin';b.tabIndex=-1
  b.innerHTML='<h3>C’est envoyé.</h3><p>On vous répond par e-mail sous 48 heures.</p><small></small><button type="button" class="btn o">Faire une autre demande</button>'
  b.querySelector('button').addEventListener('click',()=>{b.hidden=true;f.hidden=false;f.scrollIntoView({block:'start'})})
  f.after(b)
 }
 b.querySelector('small').textContent='Référence '+ref;f.hidden=true;b.hidden=false;b.focus({preventScroll:true});b.scrollIntoView({block:'center'})
}
f.addEventListener('submit',async e=>{
 e.preventDefault();if(submit.disabled)return
 const files=[...f.elements.plans.files]
 if(files.length>3||files.reduce((n,x)=>n+x.size,0)>10000000)return message('Sélectionnez 3 fichiers maximum, 10 Mo au total.',true)
 const data=new FormData(f);submit.disabled=true;submit.textContent='Envoi…'
 try{
 const r=await fetch(f.action,{method:'POST',body:data,headers:{'X-Gravitik':'devis'}})
 const obj=await r.json()
 if(!r.ok||!obj.ref||!obj.sent)return message(obj.error||'Demande non envoyée. Vérifiez les champs.',true)
 f.reset();prefix='';fini(obj.ref)
 }catch{message('Envoi non confirmé. Vérifiez votre connexion ou écrivez à contact@gravitik.fr.',true)}
 finally{submit.disabled=false;submit.textContent='Envoyer ma demande'}
})
})()
