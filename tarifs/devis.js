(()=>{
const f=document.querySelector('#devis'), status=f.querySelector('.dm-ok'), submit=f.querySelector('button[type=submit]');
let prefix='';
function clearPrefix(){if(prefix && f.elements.projet.value.startsWith(prefix))f.elements.projet.value=f.elements.projet.value.slice(prefix.length);prefix=''}
f.addEventListener('change',e=>{if(e.target.name==='type')clearPrefix()})
document.querySelectorAll('[data-pack]').forEach(a=>a.addEventListener('click',()=>{
 clearPrefix();f.elements.type.value=a.dataset.pack;
 if(a.dataset.item){prefix=a.dataset.item+' — ';f.elements.projet.value=prefix+f.elements.projet.value}
 status.textContent=''
}))

const carte=document.querySelector('#carte');
if(carte){
 document.querySelector('.resume a[href="#carte"]').addEventListener('click',()=>carte.open=true)
 if(['#carte','#o-images-film','#o-visite'].includes(location.hash))carte.open=true
}
})()
