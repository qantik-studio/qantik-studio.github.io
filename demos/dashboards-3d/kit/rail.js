/* Gravitik · menu latéral du logiciel de chaque maquette.
   Chaque tableau de bord est un logiciel à part (énergie d'une tour, production d'une usine, flotte et sites d'un groupe) :
   le menu ne mène qu'à des vues de ce logiciel, jamais vers une autre maquette.
   À importer en premier dans la page : il place la page dans #app, à droite du menu.
   Les pages lisent leur taille avec VW() / VH() et la position du pointeur avec OX() / OY(). */

const PAGE = /batiment/.test(location.pathname) ? 'batiment' : /usine/.test(location.pathname) ? 'usine' : 'ville';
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
  temp: '<path d="M10 14V5a2 2 0 1 1 4 0v9a4 4 0 1 1-4 0z"/><path d="M12 10v6"/>',
  reco: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  etage: '<path d="M3 8l9-5 9 5-9 5z"/><path d="M3 13l9 5 9-5M3 17.5l9 5 9-5"/>',
  ligne: '<path d="M3 17h18M5 17V9h4v8M11 17V5h4v12M17 17v-6h3"/>',
  stock: '<path d="M4 21V4M20 21V4M4 9h16M4 15h16"/><path d="M7 6.5h3M14 12h3M8 18h4"/>',
  quai: '<path d="M2 18h20M5 18V8h9v10M14 11h4l2 3v4"/>',
  qualite: '<path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z"/><path d="m9 12 2 2 4-4"/>',
  colis: '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  plus: '<path d="m6 9 6 6 6-6"/>',
};
const ic = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;

// un logiciel par maquette : nom, carte du lieu suivi, arborescence (paramètre d'adresse, libellé, icône), profil
const LOGICIELS = {
  batiment: {
    nom: 'Gravitik Énergie', lieu: 'Tour Diagonale', detail: 'Paris 13e · 14 niveaux · 3 220 m²', profil: ['RE', 'Responsable énergie'],
    nav: [
      { titre: 'Pilotage', items: [
        { label: 'Vue d’ensemble', ic: 'vue' },
        { q: 'reco=1', label: 'Recommandations', ic: 'reco', badge: 2, cle: 'reco' },
      ] },
      { titre: 'Mesures', items: [
        { q: 'couche=energie', label: 'Énergie par m²', ic: 'energie' },
        { q: 'couche=occupation', label: 'Occupation', ic: 'occup' },
        { q: 'couche=temperature', label: 'Température', ic: 'temp' },
      ] },
      { titre: 'Étages', compte: 14, mini: 'non', items: [
        { q: 'etage=13', label: 'Direction générale', ic: 'etage', sous: 'Étage 13' },
        { q: 'etage=9', label: 'Vega Data', ic: 'etage', sous: 'Étages 9 à 11 · salle serveur', mots: '10' },
        { q: 'etage=7', label: 'Kora Santé', ic: 'etage', sous: 'Étages 7 et 8' },
        { q: 'etage=6', label: 'Plateau partagé', ic: 'etage', sous: 'Étage 6' },
        { q: 'etage=4', label: 'Atelier Nord', ic: 'etage', sous: 'Étages 4 et 5', plus: 1 },
        { q: 'etage=2', label: 'Lumen Conseil', ic: 'etage', sous: 'Étages 2 et 3', plus: 1 },
        { q: 'etage=12', label: 'Studio Orée', ic: 'etage', sous: 'Étage 12', plus: 1 },
        { q: 'etage=1', label: 'Restaurant d’entreprise', ic: 'etage', sous: 'Étage 1', plus: 1, mots: 'cantine cuisine' },
        { q: 'etage=0', label: 'Accueil', ic: 'etage', sous: 'Rez-de-chaussée', plus: 1, mots: 'étage 0 rdc hall' },
      ] },
    ],
  },
  usine: {
    nom: 'Gravitik Production', lieu: 'Usine Nord', detail: 'Jumeau numérique · 8 zones', profil: ['CP', 'Chef de production'],
    nav: [
      { titre: 'Pilotage', items: [
        { label: 'Vue d’ensemble', ic: 'vue' },
        { q: 'alertes=1', label: 'Alertes', ic: 'alerte', badge: 2, cle: 'alertes' },
      ] },
      { titre: 'Production', items: [
        { q: 'zone=l1', label: 'Ligne 1', ic: 'ligne' },
        { q: 'zone=l2', label: 'Ligne 2', ic: 'ligne', sous: 'Format 75 cl' },
        { q: 'zone=prep', label: 'Préparation', ic: 'prod' },
        { q: 'zone=qc', label: 'Contrôle qualité', ic: 'qualite' },
        { q: 'zone=emb', label: 'Emballage', ic: 'colis' },
      ] },
      { titre: 'Logistique', items: [
        { q: 'zone=recep', label: 'Réception', ic: 'quai' },
        { q: 'zone=stock', label: 'Stockage automatisé', ic: 'stock', sous: '4 allées' },
        { q: 'zone=exp', label: 'Expédition', ic: 'flotte', sous: 'Quais 15 et 16' },
      ] },
    ],
  },
  ville: {
    nom: 'Gravitik Flotte et sites', lieu: 'Groupe Horizon', detail: '7 sites · 7 véhicules suivis', profil: ['DO', 'Direction des opérations'],
    nav: [
      { titre: 'Pilotage', items: [
        { label: 'Vue d’ensemble', ic: 'vue' },
      ] },
      { titre: 'Flotte', compte: 7, items: [
        { q: 'veh=C01', label: 'Camion C01', ic: 'depot', sous: 'Entrepôt → Magasin Centre' },
        { q: 'veh=C02', label: 'Camion C02', ic: 'depot', sous: 'Usine Nord → Entrepôt' },
        { q: 'veh=B07', label: 'Navette B07', ic: 'flotte', sous: 'Ligne gare', mots: 'bus' },
        { q: 'veh=V04', label: 'Utilitaire V04', ic: 'flotte', sous: 'Maintenance Résidence' },
        { q: 'veh=C03', label: 'Camion C03', ic: 'depot', plus: 1 },
        { q: 'veh=V05', label: 'Utilitaire V05', ic: 'flotte', plus: 1 },
        { q: 'veh=B06', label: 'Navette B06', ic: 'flotte', plus: 1, mots: 'bus' },
      ] },
      { titre: 'Sites', compte: 7, items: [
        { q: 'site=siege', label: 'Siège Horizon', ic: 'siege', mots: 'bureaux tour' },
        { q: 'site=usine', label: 'Usine Nord', ic: 'usine' },
        { q: 'site=entrepot', label: 'Entrepôt logistique', ic: 'entrepot' },
        { q: 'site=magasin', label: 'Magasin Centre', ic: 'magasin', plus: 1 },
        { q: 'site=depot', label: 'Dépôt transports', ic: 'depot', plus: 1 },
        { q: 'site=commerces', label: 'Commerces de la Place', ic: 'commerces', plus: 1 },
        { q: 'site=residence', label: 'Résidence Les Tilleuls', ic: 'residence', plus: 1, mots: 'immeuble logements' },
      ] },
    ],
  },
};
const L = LOGICIELS[PAGE];

const CSS = `
:root{--rw:0px}
#app{position:fixed;top:0;bottom:0;right:0;left:var(--rw);transform:translateZ(0);overflow:hidden;container:app/size}
body.r-pret #app{transition:left .28s cubic-bezier(.3,.7,.2,1)}
#rail{position:fixed;left:0;top:0;bottom:0;z-index:40;width:var(--rw);display:flex;flex-direction:column;
  background:#fff;
  border-right:1px solid rgba(30,45,70,.09);font:13px/1.35 Geist,system-ui,sans-serif;color:#0f1729;overflow:hidden}
body.r-pret #rail{transition:width .28s cubic-bezier(.3,.7,.2,1),transform .28s cubic-bezier(.3,.7,.2,1),visibility .28s}
#rail svg{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.r-top{display:flex;align-items:center;gap:10px;padding:14px 12px 10px 16px;min-height:58px}
.r-top img{width:28px;height:28px;flex:none;border-radius:8px}
.r-top b{font:600 15px Archivo,system-ui,sans-serif;letter-spacing:-.02em;white-space:nowrap}
.r-ico{margin-left:auto;width:32px;height:32px;display:grid;place-items:center;border:0;background:none;border-radius:9px;color:#586275;cursor:pointer}
.r-ico:hover{background:rgba(30,45,70,.07);color:#18202e}
.r-ws{margin:0 12px 12px;padding:0 6px;white-space:nowrap}
.r-ws strong{display:block;font:600 18px/1.3 Archivo,system-ui,sans-serif;letter-spacing:-.02em}.r-ws span{font-size:11.5px;color:#586275}
.r-find{position:relative;margin:0 12px 6px}
.r-find svg{position:absolute;left:10px;top:9px;width:16px;height:16px;color:#586275}
.r-find input{width:100%;height:34px;border-radius:10px;border:1px solid transparent;background:rgba(30,45,70,.06);padding:0 10px 0 33px;font:inherit;color:inherit;outline:none}
.r-find input:focus{background:#fff;border-color:#060a14;box-shadow:0 0 0 3px rgba(8,18,38,.1)}
.r-nav{flex:1;overflow:auto;padding:2px 8px 10px;scrollbar-width:thin}
.r-g{margin-top:10px}
.r-h{display:flex;justify-content:space-between;padding:6px 10px 4px;font-size:12px;font-weight:500;color:#586275;white-space:nowrap}
.r-i{display:flex;align-items:center;gap:11px;width:100%;padding:7px 10px;border-radius:10px;color:#3b4454;text-decoration:none;white-space:nowrap;border:0;background:none;font:inherit;cursor:pointer;text-align:left}
.r-i:hover{background:rgba(30,45,70,.06);color:#18202e}
.r-i.on{background:#060a14;color:#fff;font-weight:550}
.r-i.on svg{color:#ff94a2}.r-i.on small{color:rgba(255,255,255,.7)}
.r-i .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
.r-i small{display:block;font-size:11px;font-weight:400;color:#586275}
.r-b{font-size:11px;font-weight:700;color:#fff;background:#c5312a;border-radius:9px;padding:1px 7px;font-variant-numeric:tabular-nums}
.r-i.more{color:#586275}.r-i.more svg{transition:transform .2s}.r-g.ouvert .r-i.more svg{transform:rotate(180deg)}
.r-i.cache{display:none}.r-g.ouvert .r-i.cache{display:flex}
.r-rien{margin:14px 18px;color:#586275}.r-nav.filtre .r-i.cache{display:flex}.r-nav.filtre .r-i.more{display:none}.r-i.non{display:none!important}
.r-foot{padding:10px 12px 12px;border-top:1px solid rgba(30,45,70,.08)}
.r-me{display:flex;align-items:center;gap:10px;padding:6px;border-radius:12px;white-space:nowrap}
.r-av{width:32px;height:32px;flex:none;border-radius:10px;display:grid;place-items:center;font-size:12px;font-weight:700;color:#060a14!important;background:#e8ebf2}
.r-me strong{display:block;font-size:12.5px}.r-me span{font-size:11px;color:#586275}
.r-demo{font-size:10.5px;color:#586275;padding:6px 6px 0;white-space:nowrap}
#retour{position:absolute;left:var(--m,14px);top:var(--m,14px);z-index:6;height:42px;display:inline-flex;align-items:center;gap:8px;padding:0 16px 0 12px;border:0;border-radius:13px;background:#fff;
  color:#060a14;font:600 14px Geist,system-ui,sans-serif;white-space:nowrap;box-shadow:0 8px 24px rgba(20,30,55,.2);cursor:pointer;transition:background .2s,color .2s}
#retour svg{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
@media (hover:hover){#retour:hover{background:#060a14;color:#fff}}#retour:focus-visible{outline:2px solid #060a14;outline-offset:2px}#retour[hidden]{display:none}
body.r-tiroir #retour{left:10px;top:10px}
#rail-open{display:none;position:fixed;right:10px;top:10px;z-index:41;width:42px;height:42px;border-radius:13px;border:1px solid rgba(255,255,255,.85);
  background:rgba(255,255,255,.82);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 8px 24px rgba(30,45,70,.14);color:#18202e;place-items:center;cursor:pointer}
#rail-open svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round}
body.r-garde #scene,body.r-garde #scene *{pointer-events:none!important}
#rail-voile{position:fixed;inset:0;z-index:39;background:rgba(20,28,40,.28);opacity:0;pointer-events:none;transition:opacity .25s}
/* replié : icônes seules */
body.r-mini #rail .r-top b,body.r-mini #rail .r-ws,body.r-mini #rail .r-find,body.r-mini #rail .r-h,body.r-mini #rail .t,body.r-mini #rail .r-b,
body.r-mini #rail .r-me div,body.r-mini #rail .r-demo,body.r-mini #rail .r-i.more{display:none}
body.r-mini #rail .r-top{flex-direction:column;padding:12px 0 6px;gap:8px}
body.r-mini #rail .r-ico{margin:0}
body.r-mini #rail .r-i{justify-content:center;padding:9px 0}
body.r-mini #rail .r-g{margin-top:6px;padding-top:6px;border-top:1px solid rgba(30,45,70,.07)}
body.r-mini #rail .r-g:first-child{border-top:0}
body.r-mini #rail .r-me{justify-content:center}
body.r-mini #rail .r-i.cache,body.r-mini #rail .r-g[data-mini="non"]{display:none}
/* téléphone : tiroir */
body.r-tiroir #rail{width:280px;transform:translateX(-100%);visibility:hidden;box-shadow:none}
body.r-tiroir.r-ouvert #rail{transform:none;visibility:visible;box-shadow:0 20px 60px rgba(20,28,40,.25)}
body.r-tiroir.r-ouvert #rail-voile{opacity:1;pointer-events:auto}
body.r-tiroir #rail-open{display:grid}
body.r-tiroir.r-ouvert #rail-open{display:none}
body.r-tiroir .r-top .r-ico{display:none}
@container app (max-width:699px){
}
@media (min-width:700px){#app header .brand{display:none}}
@media (prefers-reduced-motion:reduce){#app,#rail{transition:none}}
`;

// ---------- construction ----------
const st = document.createElement('style'); st.id = 'rail-css'; st.textContent = CSS; document.head.appendChild(st);
const app = document.createElement('div'); app.id = 'app';
while (document.body.firstChild) app.appendChild(document.body.firstChild);
document.body.appendChild(app);
// l'écran de chargement reste au-dessus de tout (hors de #app, qui crée son propre repère)
const charge = document.getElementById('gk-charge'); if (charge) document.body.appendChild(charge);

const here = new URLSearchParams(location.search);
const estActif = it => (it.q ? here.toString() === it.q : !here.toString());
const logo = document.querySelector('link[rel=icon]')?.getAttribute('href') || 'icon.svg';

const nav = L.nav.map(g => {
  const cache = g.items.some(i => i.plus);
  return `<div class="r-g" data-g="${g.titre}" data-mini="${g.mini || ''}"><div class="r-h"><span>${g.titre}</span>${g.compte ? `<span>${g.compte}</span>` : ''}</div>` +
    g.items.map(it => `<a class="r-i${it.plus ? ' cache' : ''}${estActif(it) ? ' on' : ''}" href="${location.pathname}${it.q ? '?' + it.q : ''}" data-q="${it.q || ''}"${it.mots ? ` data-mots="${it.mots}"` : ''} title="${it.label}">${ic(it.ic)}<span class="t">${it.label}${it.sous ? `<small>${it.sous}</small>` : ''}</span>${it.badge ? `<span class="r-b" data-b="${it.cle}">${it.badge}</span>` : ''}</a>`).join('') +
    (cache ? `<button class="r-i more" type="button">${ic('plus')}<span class="t">Afficher plus</span></button>` : '') + '</div>';
}).join('');

const rail = document.createElement('nav'); rail.id = 'rail'; rail.setAttribute('aria-label', 'Navigation du tableau de bord');
rail.innerHTML = `
  <div class="r-top"><img src="${logo}" alt=""><b>${L.nom}</b><button class="r-ico" id="r-plier" type="button" title="Replier le menu" aria-label="Replier le menu">${ic('replier')}</button></div>
  <div class="r-ws"><strong>${L.lieu}</strong><span>${L.detail}</span></div>
  <label class="r-find">${ic('chercher')}<input id="r-q" type="search" placeholder="Rechercher…" autocomplete="off"></label>
  <div class="r-nav">${nav}</div>
  <div class="r-foot"><div class="r-me"><span class="r-av">${L.profil[0]}</span><div><strong>Vous</strong><span>${L.profil[1]}</span></div></div>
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
mode();
const anime = v => document.body.classList.toggle('r-pret', v); let ecran = innerWidth + 'x' + innerHeight;
requestAnimationFrame(() => requestAnimationFrame(() => anime(true)));
addEventListener('resize', () => {                         // téléphone tourné, fenêtre étirée : la page prend sa place d'un coup ; seul le menu qu'on plie glisse
  const e = innerWidth + 'x' + innerHeight; if (e === ecran) return; ecran = e;
  anime(false); mode(); void app.offsetWidth; requestAnimationFrame(() => anime(true));
});
rail.querySelector('#r-plier').onclick = () => {
  force = document.body.classList.contains('r-mini') ? 'plein' : 'mini'; sessionStorage.setItem('gk-rail', force); mode();
};
// le menu ou le bouton vient de disparaître sous le doigt : pendant une demi-seconde, le deuxième appui d'un double appui ne choisit rien dans la maquette
let tg = 0; const garde = () => { document.body.classList.add('r-garde'); clearTimeout(tg); tg = setTimeout(() => document.body.classList.remove('r-garde'), 500); };
open.onclick = () => document.body.classList.add('r-ouvert');
voile.onclick = () => { document.body.classList.remove('r-ouvert'); garde(); };
addEventListener('keydown', e => { if (e.key === 'Escape') document.body.classList.remove('r-ouvert'); });

// la page se redimensionne quand #app change de taille (menu replié, fenêtre…)
let rz = 0;
new ResizeObserver(() => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => dispatchEvent(new Event('resize'))); }).observe(app);

// ---------- recherche ----------
const q = rail.querySelector('#r-q'), navEl = rail.querySelector('.r-nav');
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
navEl.insertAdjacentHTML('beforeend', '<p class="r-rien" role="status" hidden>Aucun résultat</p>');
// chaque mot tapé doit se trouver dans la ligne ; un nombre compte entier : « étage 1 » ne ramène pas l'étage 13
const trouve = (a, mots) => { const t = norm(a.textContent + ' ' + (a.dataset.mots || '')); return mots.every(m => /^\d+$/.test(m) ? new RegExp(`(^|\\D)0*${+m}(\\D|$)`).test(t) : t.includes(m)); };
q.oninput = () => {
  const mots = norm(q.value).split(/[\s'’]+/).filter(Boolean), v = mots.length > 0; let n = 0; navEl.classList.toggle('filtre', v);
  navEl.querySelectorAll('a.r-i').forEach(a => { const ok = !v || trouve(a, mots); a.classList.toggle('non', !ok); n += ok; });
  navEl.querySelector('.r-rien').hidden = n > 0;
  navEl.querySelectorAll('.r-g').forEach(g => g.style.display = v && !g.querySelector('a.r-i:not(.non)') ? 'none' : '');
};
q.onkeydown = e => { if (e.key === 'Enter') { const R = [...navEl.querySelectorAll('a.r-i:not(.non)')], m = norm(q.value).trim(); (R.find(a => norm(a.title).startsWith(m)) || R.find(a => norm(a.title).includes(m)) || R[0])?.click(); } else if (e.key === 'Escape' && q.value) { e.stopPropagation(); q.value = ''; q.oninput(); } };
const deroule = (g, v) => { g.classList.toggle('ouvert', v); g.querySelector('.more .t').textContent = v ? 'Afficher moins' : 'Afficher plus'; };
rail.querySelectorAll('.r-i.more').forEach(b => b.onclick = () => { const g = b.closest('.r-g'); deroule(g, !g.classList.contains('ouvert')); });

// ---------- le bouton Retour : un seul, en haut à gauche ----------
// Dans un lieu ou une vue en couleurs, il ramène à la vue d'ensemble ; sur la vue d'ensemble, à la page d'où l'on vient. Le retour du navigateur ou du téléphone
// suit le même chemin, sauf dans la fenêtre d'essai du site, où il ferme la fenêtre.
const ENSEMBLE = { ville: 'Toute la ville', usine: 'Toute l’usine', batiment: 'Toute la tour' }[PAGE];
const cadre = window.top !== window;                       // dans la fenêtre d'essai du site, qui a déjà son propre retour
const retour = document.createElement('button'); retour.id = 'retour'; retour.type = 'button'; app.appendChild(retour);
const seule = history.length === 1 || !!history.state?.seul;   // ouverte dans un onglet neuf : aucune page derrière, même après une actualisation
if (!cadre && seule && !history.state) history.replaceState({ seul: true }, '');
let dedans = '', attente = null, sorti = -1e9;                 // dedans : où ramène le bouton, vide sur la vue d'ensemble
function dessineRetour() {
  retour.hidden = cadre && !dedans;
  retour.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg><span>${dedans || 'Retour'}</span>`;
  retour.setAttribute('aria-label', dedans || 'Retour à la page précédente');
}
dessineRetour();
// au doigt, le navigateur avale parfois l'appui qui suit de près un glissé : le bouton répond dès que le doigt se lève, le clic qui arrive ensuite est ignoré
let doigt = null, leve = -1e9;
retour.addEventListener('pointerdown', e => { doigt = e.pointerType === 'mouse' ? null : [e.clientX, e.clientY]; });
retour.addEventListener('pointerup', e => { const d = doigt; doigt = null; if (d && Math.hypot(e.clientX - d[0], e.clientY - d[1]) < 12) { leve = e.timeStamp; revient(leve); } });
retour.onclick = e => { if (!e.detail || e.timeStamp - leve > 700) revient(e.timeStamp); };
const revient = t => {                                         // t : l'heure de l'appui lui-même, juste même si la page l'a traité en retard
  const suite = t - sorti < 600;
  if (dedans) { sorti = t; garde(); return ((dedans === ENSEMBLE && on.sortir) || on.accueil)?.(); }
  if (suite) { sorti = t; return; }                       // double-clic, touche Entrée tenue : tant que les appuis s'enchaînent, on reste sur l'ensemble
  let connu = false; try { connu = new URL(document.referrer).origin === location.origin; } catch {}
  if (!connu || seule || window.navigation?.canGoBack === false) { location.href = '/realisations/'; return; }
  if (!window.navigation) { const t = setTimeout(() => { location.href = '/realisations/'; }, 8000); addEventListener('pagehide', () => clearTimeout(t), { once: true }); }
  history.back();
};
/** quitter la vue d'ensemble ajoute une étape à l'historique, passer d'un lieu à l'autre la remplace, revenir à l'ensemble la retire */
function adresse(qs) {
  const url = location.pathname + (qs ? '?' + qs : ''), etape = history.state?.gk;
  dedans = /^(site|veh|zone|alertes|etage|reco)=/.test(qs) ? ENSEMBLE : /^couche=(?!energie)/.test(qs) ? 'Vue d’ensemble' : ''; dessineRetour();
  if (cadre) { history.replaceState(history.state, '', url); return; }
  if (attente !== null) { attente = qs; return; }
  if (dedans) history[etape ? 'replaceState' : 'pushState']({ gk: 1, seul: seule }, '', url);
  else if (etape) { attente = qs; history.back(); }
  else history.replaceState(seule ? { seul: true } : null, '', url);
}
addEventListener('popstate', () => {
  if (cadre) return; document.body.classList.remove('r-ouvert');
  if (attente !== null) { const qs = attente; attente = null; adresse(qs); return; }
  if (history.state?.gk) applique(location.search.slice(1)); else if (dedans) on.accueil?.();
});

// ---------- navigation dans la même page sans recharger ----------
export const on = {};               // la page y range ses fonctions : on.site = id => …, on.veh, on.zone, on.etage
function marque(a) {                                        // la ligne du lieu choisi se voit toujours, même rangée sous « Afficher plus »
  rail.querySelectorAll('a.r-i').forEach(x => x.classList.toggle('on', x === a));
  if (a?.classList.contains('cache')) deroule(a.closest('.r-g'), true); if (a?.offsetParent) a.scrollIntoView({ block: 'nearest' });
}
function applique(qs) {
  const p = new URLSearchParams(qs); let fait = false;
  for (const [k, v] of p) if (on[k] && on[k](v) !== false) fait = true;      // un lieu inconnu (adresse abîmée) ouvre la vue d'ensemble
  if (!fait && on.accueil) on.accueil(); return fait;
}
rail.addEventListener('click', e => {
  const a = e.target.closest('a.r-i'); if (!a || e.metaKey || e.ctrlKey) return;
  let qs = a.dataset.q; const n = q.value.match(/\d+/);
  if (n && qs.startsWith('etage=')) qs = 'etage=' + +n[0];                      // « étage 8 » mène à l'étage 8, pas au premier étage du locataire
  if (q.value) { q.value = ''; q.oninput(); }                                   // lieu trouvé : le menu entier revient
  e.preventDefault(); garde(); marque(a); applique(qs);                               // la page écrit elle-même l'adresse, avec suit()
  document.body.classList.remove('r-ouvert');
});
/** à appeler une fois les fonctions rangées dans `on` : ouvre ce que l'adresse demande */
/** la page est construite : on applique l'adresse, puis on retire l'écran de chargement après la première image dessinée */
export function pret() {
  if (here.toString()) applique(here.toString());
  if (charge) requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => { charge.className = 'fini'; setTimeout(() => charge.remove(), 600); })));
}
/** la page signale ce qui est sélectionné, le menu suit */
export function suit(cle, val) {
  const qs = cle ? `${cle}=${val}` : '';
  const lien = cle === 'alertes' ? 'alertes=1' : cle === 'etage' ? 'etage=' + Math.max(...[...rail.querySelectorAll('a.r-i[data-q^="etage="]')].map(x => +x.dataset.q.slice(6)).filter(e => e <= val)) : qs;   // une ligne pour toutes les alertes, une par locataire de la tour
  const liens = [...rail.querySelectorAll('a.r-i')].filter(x => x.dataset.q === lien);
  const a = liens[0];
  if (a) marque(a); else if (!cle) marque(rail.querySelector('a.r-i[data-q=""]'));
  else marque(null);
  adresse(qs);
}

/** la page met à jour un compteur du menu (alertes ouvertes, recommandations restantes) */
export function badge(cle, n) { rail.querySelectorAll(`[data-b="${cle}"]`).forEach(b => { b.textContent = n; b.style.display = n ? '' : 'none'; }); }

export const VW = () => app.clientWidth, VH = () => app.clientHeight;
export const OX = () => app.getBoundingClientRect().left, OY = () => app.getBoundingClientRect().top;

/* ---------- panneaux réductibles ----------
   reduire([['left', 'Énergie'], ['right', 'Étages'], ['budget', 'Budget', 'bas']]) : 'bas' garde le panneau collé en bas ; chaque panneau reçoit une flèche en haut à droite.
   Réduit, il ne garde que son titre ; un clic le rouvre. L'état est retenu pour la page.
   Sur petit écran (moins de 900 px), les panneaux gardent leur comportement habituel. */
const CSS_RED = `
.gk-red{position:absolute;top:14px;right:14px;z-index:3;width:26px;height:26px;border:0;border-radius:8px;background:none;color:#5d677a;cursor:pointer;display:grid;place-items:center;padding:0;font:inherit}
.gk-red:hover{background:rgba(8,18,38,.08);color:#0f1729}
.gk-red svg{width:14px;height:14px;transition:transform .2s}
.gk-red span{display:none}
aside.gk-reduit{height:auto!important;overflow:hidden!important;padding:0!important}
aside.gk-reduit>*:not(.gk-red){display:none!important}
aside.gk-reduit .gk-red{position:static;width:100%;height:auto;display:flex;align-items:center;gap:10px;justify-content:space-between;padding:12px 16px;background:none;border-radius:inherit;font:600 13px Archivo,system-ui,sans-serif;color:var(--ink,#0f1729);white-space:nowrap}
aside.gk-reduit .gk-red span{display:inline}
aside.gk-reduit .gk-red svg{transform:rotate(180deg)}
@container app (min-width:901px){aside.gk-reduit:not(.gk-bas){bottom:auto!important}}
@container app (max-width:900px){.gk-red{top:8px;right:8px}aside.gk-reduit{top:auto!important}aside.gk-reduit .gk-red svg{transform:none}aside:not(.gk-reduit) .gk-red svg{transform:rotate(180deg)}}
`;
const FLECHE = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10l4-4 4 4"/></svg>';
export function reduire(liste) {
  if (!document.getElementById('gk-red-css')) { const s = document.createElement('style'); s.id = 'gk-red-css'; s.textContent = CSS_RED; document.head.appendChild(s); }
  for (const [id, titre, bas] of liste) {
    const el = document.getElementById(id); if (!el) continue;
    if (bas) el.classList.add('gk-bas');
    const cle = () => `gk-reduit:${PAGE}:${id}:${app.clientWidth > 900 ? 'grand' : 'petit'}`;
    const pose = () => {
      if (el.querySelector(':scope>.gk-red')) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'gk-red';
      b.innerHTML = `<span>${titre}</span>${FLECHE}`;
      const maj = () => { const r = el.classList.contains('gk-reduit'); b.title = r ? `Afficher ${titre.toLowerCase()}` : 'Réduire'; b.setAttribute('aria-label', b.title); b.setAttribute('aria-expanded', String(!r)); };
      b.onclick = e => { e.stopPropagation(); const r = el.classList.toggle('gk-reduit'); try { localStorage.setItem(cle(), r ? '1' : ''); } catch {} maj(); };
      maj(); el.prepend(b);
    };
    try { if (localStorage.getItem(cle())) el.classList.add('gk-reduit'); } catch {}
    pose();
    new MutationObserver(pose).observe(el, { childList: true });
  }
}
/** rouvre un panneau réduit quand l'utilisateur choisit quelque chose qui s'y affiche */
export function deplie(id) { const el = document.getElementById(id); if (el && el.classList.contains('gk-reduit')) el.querySelector(':scope>.gk-red')?.click(); }

/* ---------- pas de zoom de la page sur téléphone ----------
   La page est un logiciel plein écran : seul le zoom de la maquette 3D (deux doigts sur la 3D) doit agir.
   Safari ignore user-scalable=no : on bloque ici le pincement, le double tap et l'agrandissement
   automatique quand on touche un champ (texte de moins de 16 px). */
{
  const s = document.createElement('style'); s.id = 'gk-zoom-css';
  s.textContent = `html,body{touch-action:manipulation;-webkit-text-size-adjust:100%;text-size-adjust:100%}
@media (pointer:coarse){input,select,textarea{font-size:16px!important}}`;
  document.head.appendChild(s);
  const non = e => e.preventDefault();
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, non, { passive: false }));
  // pincement hors de la 3D (panneaux, menu) : on l'arrête ; sur le canvas, OrbitControls le gère
  document.addEventListener('touchmove', e => { if (e.touches.length > 1 && !(e.target instanceof HTMLCanvasElement)) e.preventDefault(); }, { passive: false });
  // double tap : touch-action:manipulation suffit (Safari 13 et plus), les clics restent immédiats
}
