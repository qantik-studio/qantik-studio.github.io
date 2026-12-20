(()=>{
const f=document.querySelector('#devis'), status=f.querySelector('.dm-ok'), submit=f.querySelector('button[type=submit]');
let prefix='';
function clearPrefix(){if(prefix && f.elements.projet.value.startsWith(prefix))f.elements.projet.value=f.elements.projet.value.slice(prefix.length);prefix=''}
f.addEventListener('change',e=>{if(e.target.name==='type')clearPrefix()})
document.querySelectorAll('[data-pack]').forEach(a=>a.addEventListener('click',()=>{
 clearPrefix();f.elements.type.value=a.dataset.pack;
 if(a.dataset.item){prefix=a.dataset.item+' : ';f.elements.projet.value=prefix+f.elements.projet.value}
 status.textContent=''
}))
const carte=document.querySelector('#carte');
if(carte){
 document.querySelector('.resume a[href="#carte"]').addEventListener('click',()=>carte.open=true)
 if(['#carte','#o-images-film','#o-visite'].includes(location.hash))carte.open=true
}
function message(t,err=false){status.textContent=t;status.classList.toggle('error',err);status.scrollIntoView({block:'nearest'})}
f.addEventListener('submit',async e=>{
 e.preventDefault();if(submit.disabled)return
 const files=[...f.elements.plans.files]
 if(files.length>3||files.reduce((n,x)=>n+x.size,0)>10000000)return message('Sélectionnez 3 fichiers maximum, 10 Mo au total.',true)
 const data=new FormData(f);submit.disabled=true;submit.textContent='Envoi…'
 try{
 const r=await fetch(f.action,{method:'POST',body:data,headers:{'X-Gravitik':'devis'}})
 const obj=await r.json()
 if(!r.ok||!obj.ref||!obj.sent)return message(obj.error||'Demande non enregistrée. Vérifiez les champs.',true)
 f.reset();prefix='';message('Demande envoyée à Gravitik. Référence '+obj.ref+'.')
 }catch{message('Envoi non confirmé. Vérifiez votre connexion ou écrivez à contact@gravitik.fr.',true)}
 finally{submit.disabled=false;submit.textContent='Envoyer ma demande'}
})
})()
