/* Gravitik · menu latéral commun des tableaux de bord (vue d'ensemble, sites, thèmes, récents).
   À importer en premier dans la page : il place la page dans #app, à droite du menu.
   Les pages lisent leur taille avec VW() / VH() et la position du pointeur avec OX() / OY(). */

const PAGE = /batiment/.test(location.pathname) ? 'batiment' : /usine/.test(location.pathname) ? 'usine' : 'ville';
const url = p => /\.html$/.test(location.pathname) ? `${p}.html` : `../${p}/`;   // maquettes locales ou site

const I = {
  vue: '<path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-4H4zM14 4v4h6V4z"/>',
  alerte: '<path d="M12 3 2.5 20h19z"/><path d="M12 10v4M12 17.2v.1"/>',
  rapport: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  siege: '<path d="M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3"/>',
  usine: '<path d="M3 21V10l5 3V10l5 3V6h4l1 4h3v11z"/><path d="M7 17h2M12 17h2M17 17h2"/>',
  tour: '<path d="M7 21V3h10v18M4 21h16M10 7h4M10 11h4M10 15h4"/>',
  entrepot: '<path d="M3 21V9l9-5 9 5v12"/><path d="M7 21v-7h10v7M7 17h10"/>',
  magasin: '<path d="M4 9h16l-1-5H5zM5 9v12h14V9"/><path d="M10 21v-6h4v6"/>',
  depot: '<path d="M3 16V7h11v9M14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  commerces: '<path d="M4 10v11h16V10M3 10l2-6h14l2 6z"/><path d="M9 21v-5h6v5"/>',
  residence: '<path d="M4 21V11l8-6 8 6v10"/><path d="M9 21v-6h6v6"/>',
  energie: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  flotte: '<path d="M4 17h1m4 0h6m4 0h1V12l-3-5H4v10"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
  prod: '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  occup: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 11a3 3 0 1 0 0-6M21 20c0-2.6-1.6-4.8-4-5.6"/>',
  recent: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  replier: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
  chercher: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  plus: '<path d="m6 9 6 6 6-6"/>',
};
const ic = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;

// arborescence : page, paramètre, libellé, icône
const NAV = [
  { titre: 'Pilotage', items: [
    { p: 'ville', label: 'Vue d’ensemble', ic: 'vue' },
    { p: 'usine', label: 'Alertes', ic: 'alerte', badge: 2 },
  ] },
  { titre: 'Sites', compte: 7, items: [
    { p: 'ville', q: 'site=siege', label: 'Siège Horizon', ic: 'siege' },
    { p: 'usine', label: 'Usine Nord', ic: 'usine', sous: 'Jumeau numérique' },
    { p: 'batiment', label: 'Tour Diagonale', ic: 'tour', sous: '14 étages' },
    { p: 'ville', q: 'site=entrepot', label: 'Entrepôt logistique', ic: 'entrepot' },
    { p: 'ville', q: 'site=magasin', label: 'Magasin Centre', ic: 'magasin' },
    { p: 'ville', q: 'site=depot', label: 'Dépôt transports', ic: 'depot', plus: 1 },
    { p: 'ville', q: 'site=commerces', label: 'Commerces de la Place', ic: 'commerces', plus: 1 },
    { p: 'ville', q: 'site=residence', label: 'Résidence Les Tilleuls', ic: 'residence', plus: 1 },
  ] },
  { titre: 'Thèmes', items: [
    { p: 'batiment', label: 'Énergie', ic: 'energie' },
    { p: 'ville', q: 'veh=C01', label: 'Flotte et livraisons', ic: 'flotte' },
    { p: 'usine', q: 'zone=l2', label: 'Production', ic: 'prod' },
    { p: 'batiment', q: 'etage=7', label: 'Occupation', ic: 'occup' },
  ] },
  { titre: 'Récents', items: [
    { p: 'usine', q: 'zone=stock', label: 'Transstockeur 4, allée 4', ic: 'recent' },
    { p: 'batiment', q: 'etage=9', label: 'Salle serveur, étage 9', ic: 'recent' },
    { p: 'ville', q: 'veh=B07', label: 'Navette B07, ligne gare', ic: 'recent' },
    { p: 'usine', q: 'zone=exp', label: 'Quai 15, départ 13 h 20', ic: 'recent' },
  ] },
];

const CSS = `
:root{--rw:0px}
#app{position:fixed;top:0;bottom:0;right:0;left:var(--rw);transform:translateZ(0);overflow:hidden;container:app/size}
body.r-pret #app{transition:left .28s cubic-bezier(.3,.7,.2,1)}
#rail{position:fixed;left:0;top:0;bottom:0;z-index:40;width:var(--rw);display:flex;flex-direction:column;
  background:rgba(250,251,253,.9);backdrop-filter:blur(22px) saturate(1.4);-webkit-backdrop-filter:blur(22px) saturate(1.4);
  border-right:1px solid rgba(30,45,70,.09);font:13px/1.35 Inter,system-ui,sans-serif;color:#18202e;overflow:hidden}
body.r-pret #rail{transition:width .28s cubic-bezier(.3,.7,.2,1),transform .28s cubic-bezier(.3,.7,.2,1)}
#rail svg{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.r-top{display:flex;align-items:center;gap:10px;padding:14px 12px 10px 16px;min-height:58px}
.r-top img{width:28px;height:28px;flex:none;border-radius:8px}
.r-top b{font-size:15px;font-weight:700;letter-spacing:-.01em;white-space:nowrap}
.r-ico{margin-left:auto;width:32px;height:32px;display:grid;place-items:center;border:0;background:none;border-radius:9px;color:#6b7383;cursor:pointer}
.r-ico:hover{background:rgba(30,45,70,.07);color:#18202e}
.r-ws{margin:0 12px 10px;padding:9px 11px;border-radius:12px;background:#fff;border:1px solid rgba(30,45,70,.09);box-shadow:0 1px 2px rgba(30,45,70,.05);white-space:nowrap}
.r-ws strong{display:block;font-size:13px}.r-ws span{font-size:11.5px;color:#6b7383}
.r-find{position:relative;margin:0 12px 6px}
.r-find svg{position:absolute;left:10px;top:9px;width:16px;height:16px;color:#8a92a1}
.r-find input{width:100%;height:34px;border-radius:10px;border:1px solid transparent;background:rgba(30,45,70,.06);padding:0 10px 0 33px;font:inherit;color:inherit;outline:none}
.r-find input:focus{background:#fff;border-color:rgba(63,123,255,.45);box-shadow:0 0 0 3px rgba(63,123,255,.12)}
.r-nav{flex:1;overflow:auto;padding:2px 8px 10px;scrollbar-width:thin}
.r-g{margin-top:10px}
.r-h{display:flex;justify-content:space-between;padding:6px 10px 4px;font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#8a92a1;white-space:nowrap}
.r-i{display:flex;align-items:center;gap:11px;width:100%;padding:7px 10px;border-radius:10px;color:#3b4454;text-decoration:none;white-space:nowrap;border:0;background:none;font:inherit;cursor:pointer;text-align:left}
.r-i:hover{background:rgba(30,45,70,.06);color:#18202e}
.r-i.on{background:#fff;color:#18202e;font-weight:600;box-shadow:0 1px 3px rgba(30,45,70,.1),0 0 0 1px rgba(30,45,70,.06)}
.r-i.on svg{color:#3f7bff}
.r-i .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
.r-i small{display:block;font-size:11px;font-weight:400;color:#8a92a1}
.r-b{font-size:11px;font-weight:700;color:#fff;background:#d9392e;border-radius:9px;padding:1px 7px;font-variant-numeric:tabular-nums}
.r-i.more{color:#6b7383}.r-i.more svg{transition:transform .2s}.r-g.ouvert .r-i.more svg{transform:rotate(180deg)}
.r-i.cache{display:none}.r-g.ouvert .r-i.cache{display:flex}
.r-nav.filtre .r-i.cache{display:flex}.r-nav.filtre .r-i.more{display:none}.r-i.non{display:none!important}
.r-foot{padding:10px 12px 12px;border-top:1px solid rgba(30,45,70,.08)}
.r-me{display:flex;align-items:center;gap:10px;padding:6px;border-radius:12px;white-space:nowrap}
.r-av{width:32px;height:32px;flex:none;border-radius:10px;display:grid;place-items:center;font-size:12px;font-weight:700;color:#fff;background:linear-gradient(135deg,#3f7bff,#7aa2ff)}
.r-me strong{display:block;font-size:12.5px}.r-me span{font-size:11px;color:#8a92a1}
.r-demo{font-size:10.5px;color:#8a92a1;padding:6px 6px 0;white-space:nowrap}
#rail-open{display:none;position:fixed;left:10px;top:10px;z-index:41;width:40px;height:40px;border-radius:12px;border:1px solid rgba(255,255,255,.85);
  background:rgba(255,255,255,.82);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 8px 24px rgba(30,45,70,.14);color:#18202e;place-items:center;cursor:pointer}
#rail-open svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round}
#rail-voile{position:fixed;inset:0;z-index:39;background:rgba(20,28,40,.28);opacity:0;pointer-events:none;transition:opacity .25s}
/* replié : icônes seules */
body.r-mini #rail .r-top b,body.r-mini #rail .r-ws,body.r-mini #rail .r-find,body.r-mini #rail .r-h,body.r-mini #rail .t,body.r-mini #rail .r-b,
body.r-mini #rail .r-me div,body.r-mini #rail .r-demo,body.r-mini #rail .r-i.more,body.r-mini #rail .r-g[data-g="Récents"]{display:none}
body.r-mini #rail .r-top{flex-direction:column;padding:12px 0 6px;gap:8px}
body.r-mini #rail .r-ico{margin:0}
body.r-mini #rail .r-i{justify-content:center;padding:9px 0}
body.r-mini #rail .r-g{margin-top:6px;padding-top:6px;border-top:1px solid rgba(30,45,70,.07)}
body.r-mini #rail .r-g:first-child{border-top:0}
body.r-mini #rail .r-me{justify-content:center}
body.r-mini #rail .r-i.cache{display:none}
/* téléphone : tiroir */
body.r-tiroir #rail{width:280px;transform:translateX(-100%);box-shadow:none}
body.r-tiroir.r-ouvert #rail{transform:none;box-shadow:0 20px 60px rgba(20,28,40,.25)}
body.r-tiroir.r-ouvert #rail-voile{opacity:1;pointer-events:auto}
body.r-tiroir #rail-open{display:grid}
body.r-tiroir.r-ouvert #rail-open{display:none}
body.r-tiroir .r-top .r-ico{display:none}
@container app (max-width:699px){
  header{left:58px!important}
  .vie.v-bat,.vie.v-usine{left:58px!important}
}
@media (min-width:700px){#app header .brand{display:none}}
@media (prefers-reduced-motion:reduce){#app,#rail{transition:none}}
`;

// ---------- construction ----------
const st = document.createElement('style'); st.id = 'rail-css'; st.textContent = CSS; document.head.appendChild(st);
const app = document.createElement('div'); app.id = 'app';
while (document.body.firstChild) app.appendChild(document.body.firstChild);
document.body.appendChild(app);

const here = new URLSearchParams(location.search);
const estActif = it => it.p === PAGE && (it.q ? here.toString() === it.q : !here.toString()) && !it.badge;
const logo = document.querySelector('link[rel=icon]')?.getAttribute('href') || 'icon.svg';

const nav = NAV.map(g => {
  const cache = g.items.some(i => i.plus);
  return `<div class="r-g" data-g="${g.titre}"><div class="r-h"><span>${g.titre}</span>${g.compte ? `<span>${g.compte}</span>` : ''}</div>` +
    g.items.map(it => `<a class="r-i${it.plus ? ' cache' : ''}${estActif(it) ? ' on' : ''}" href="${url(it.p)}${it.q ? '?' + it.q : ''}" data-p="${it.p}" data-q="${it.q || ''}" title="${it.label}">${ic(it.ic)}<span class="t">${it.label}${it.sous ? `<small>${it.sous}</small>` : ''}</span>${it.badge ? `<span class="r-b">${it.badge}</span>` : ''}</a>`).join('') +
    (cache ? `<button class="r-i more" type="button">${ic('plus')}<span class="t">Afficher plus</span></button>` : '') + '</div>';
}).join('');

const rail = document.createElement('nav'); rail.id = 'rail'; rail.setAttribute('aria-label', 'Navigation du tableau de bord');
rail.innerHTML = `
  <div class="r-top"><img src="${logo}" alt=""><b>Gravitik</b><button class="r-ico" id="r-plier" type="button" title="Replier le menu" aria-label="Replier le menu">${ic('replier')}</button></div>
  <div class="r-ws"><strong>Groupe Horizon</strong><span>7 sites · 7 véhicules suivis</span></div>
  <label class="r-find">${ic('chercher')}<input id="r-q" type="search" placeholder="Rechercher…" autocomplete="off"></label>
  <div class="r-nav">${nav}</div>
  <div class="r-foot"><div class="r-me"><span class="r-av">DO</span><div><strong>Vous</strong><span>Direction des opérations</span></div></div>
  <div class="r-demo">Données de démonstration</div></div>`;
document.body.appendChild(rail);
{ const ons = [...rail.querySelectorAll('a.r-i.on')]; ons.slice(1).forEach(x => x.classList.remove('on')); }
const voile = document.createElement('div'); voile.id = 'rail-voile'; document.body.appendChild(voile);
const open = document.createElement('button'); open.id = 'rail-open'; open.type = 'button'; open.setAttribute('aria-label', 'Ouvrir le menu'); open.innerHTML = ic('menu'); document.body.appendChild(open);

// ---------- largeur : plein, replié, tiroir ----------
let force = sessionStorage.getItem('gk-rail');             // choix de la personne : 'mini', 'plein' ou rien
function mode() {
  const w = innerWidth, tiroir = w < 700, mini = !tiroir && (force ? force === 'mini' : w < 1200);
  document.body.classList.toggle('r-tiroir', tiroir);
  document.body.classList.toggle('r-mini', mini);
  if (!tiroir) document.body.classList.remove('r-ouvert');
  document.documentElement.style.setProperty('--rw', tiroir ? '0px' : mini ? '64px' : '248px');
  rail.querySelector('#r-plier').title = mini ? 'Déplier le menu' : 'Replier le menu';
}
mode(); addEventListener('resize', mode);
requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('r-pret')));
rail.querySelector('#r-plier').onclick = () => {
  force = document.body.classList.contains('r-mini') ? 'plein' : 'mini'; sessionStorage.setItem('gk-rail', force); mode();
};
open.onclick = () => document.body.classList.add('r-ouvert');
voile.onclick = () => document.body.classList.remove('r-ouvert');
addEventListener('keydown', e => { if (e.key === 'Escape') document.body.classList.remove('r-ouvert'); });

// la page se redimensionne quand #app change de taille (menu replié, fenêtre…)
let rz = 0;
new ResizeObserver(() => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => dispatchEvent(new Event('resize'))); }).observe(app);

// ---------- recherche ----------
const q = rail.querySelector('#r-q'), navEl = rail.querySelector('.r-nav');
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
q.oninput = () => {
  const v = norm(q.value.trim()); navEl.classList.toggle('filtre', !!v);
  navEl.querySelectorAll('a.r-i').forEach(a => a.classList.toggle('non', !!v && !norm(a.textContent).includes(v)));
  navEl.querySelectorAll('.r-g').forEach(g => g.style.display = v && !g.querySelector('a.r-i:not(.non)') ? 'none' : '');
};
q.onkeydown = e => { if (e.key === 'Enter') navEl.querySelector('a.r-i:not(.non)')?.click(); };
rail.querySelectorAll('.r-i.more').forEach(b => b.onclick = () => { const g = b.closest('.r-g'); g.classList.toggle('ouvert'); b.querySelector('.t').textContent = g.classList.contains('ouvert') ? 'Afficher moins' : 'Afficher plus'; });

// ---------- navigation dans la même page sans recharger ----------
export const on = {};               // la page y range ses fonctions : on.site = id => …, on.veh, on.zone, on.etage
function marque(a) { rail.querySelectorAll('a.r-i').forEach(x => x.classList.toggle('on', x === a)); }
function applique(qs) {
  const p = new URLSearchParams(qs); let fait = false;
  for (const [k, v] of p) if (on[k]) { on[k](v); fait = true; }
  if (!fait && on.accueil) on.accueil();
}
rail.addEventListener('click', e => {
  const a = e.target.closest('a.r-i'); if (!a || a.dataset.p !== PAGE || e.metaKey || e.ctrlKey) return;
  e.preventDefault(); marque(a); history.replaceState(null, '', a.getAttribute('href')); applique(a.dataset.q);
  document.body.classList.remove('r-ouvert');
});
/** à appeler une fois les fonctions rangées dans `on` : ouvre ce que l'adresse demande */
export function pret() { if (here.toString()) applique(here.toString()); }
/** la page signale ce qui est sélectionné, le menu suit */
export function suit(cle, val) {
  const qs = cle ? `${cle}=${val}` : '';
  const liens = [...rail.querySelectorAll('a.r-i')].filter(x => x.dataset.p === PAGE && x.dataset.q === qs && !x.querySelector('.r-b'));
  const a = liens.find(x => !x.closest('[data-g="Récents"]')) || liens[0];
  if (a) marque(a); else if (!cle) marque(rail.querySelector(`a.r-i[data-p="${PAGE}"][data-q=""]`));
  else marque(null);
  history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
}

export const VW = () => app.clientWidth, VH = () => app.clientHeight;
export const OX = () => app.getBoundingClientRect().left, OY = () => app.getBoundingClientRect().top;
