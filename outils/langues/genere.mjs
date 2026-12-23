// ============================================================
// GRAVITIK — versions du site en plusieurs langues (23/12/2026)
// Les pages françaises sont la seule source. Ce script en tire /en/, /es/, /de/ et /it/ : mêmes pages, mêmes styles,
// mêmes scripts, textes pris dans outils/langues/<langue>.json (clé = phrase française, valeur = traduction).
//   node outils/langues/genere.mjs manque   → phrases françaises sans traduction (à traduire)
//   node outils/langues/genere.mjs verifie → dit si les pages traduites suivent les pages françaises, sans rien écrire (lancé par l'audit)
//   node outils/langues/genere.mjs          → réécrit toutes les pages traduites, leurs mots et sitemap-langues.xml
// Ne jamais corriger une page /en/, /es/, /de/ ou /it/ à la main : corriger le .json, puis relancer.
// Les phrases qui partent vers Teddy (type de demande, options choisies) restent en français.
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');
const ICI = path.join(RACINE, 'outils/langues');
export const LANGUES = { fr: 'Français', en: 'English', es: 'Español', de: 'Deutsch', it: 'Italiano' };
const AUTRES = Object.keys(LANGUES).filter(l => l !== 'fr');
const JOURS = { en: 'MTWTFSS', es: 'LMXJVSD', de: 'MDMDFSS', it: 'LMMGVSD' };
const LEGAL = { en: 'This translation is for information. Only the French version is binding.', es: 'Esta traducción es informativa. Solo la versión francesa tiene validez.', de: 'Diese Übersetzung dient der Information. Verbindlich ist allein die französische Fassung.', it: 'Questa traduzione è a titolo informativo. Fa fede solo la versione francese.' };
const LOCALE = { fr: 'fr_FR', en: 'en_GB', es: 'es_ES', de: 'de_DE', it: 'it_IT' };
const CHOISIR = { fr: 'Changer de langue', en: 'Change language', es: 'Cambiar de idioma', de: 'Sprache wechseln', it: 'Cambia lingua' };
const BASE = 'https://gravitik.fr';
const lire = f => fs.readFileSync(path.join(RACINE, f), 'utf8');
const VERIFIE = process.argv[2] === 'verifie', lf = s => s.replace(/\r\n/g, '\n');
const ecrire = (f, s) => { const p = path.join(RACINE, f); // les fins de ligne seules ne comptent pas comme un changement
  if (fs.existsSync(p) && lf(fs.readFileSync(p, 'utf8')) === lf(s)) return 0;
  if (!VERIFIE) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); } return 1; };

// ---- pages sources ----
const PAGES = execSync('git ls-files "*.html"', { cwd: RACINE, encoding: 'utf8' }).split('\n').filter(Boolean)
  .filter(f => !/^(demos|outils|en|es|de|it)\//.test(f) && f !== '404.html' && !/http-equiv="refresh"/i.test(lire(f)));
const ADRESSES = new Set(PAGES.map(f => '/' + f.replace(/index\.html$/, '')));

// ---- découpage du HTML ----
const VIDES = new Set('area base br col embed hr img input link meta source track wbr'.split(' '));
const DANS = new Set('a b strong em i u span small sup sub mark abbr br svg q cite time'.split(' '));
const JETON = /<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|<(script|style|svg)\b(?:"[^"]*"|'[^']*'|[^'">])*>[\s\S]*?<\/\1>|<\/?[a-zA-Z][\w-]*(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+|</gi;
function arbre(html, f) {
  const racine = { n: '#', e: [] }, pile = [racine];
  for (const m of html.matchAll(JETON)) {
    const s = m[0], haut = pile[pile.length - 1];
    if (s[0] !== '<' || s === '<') { haut.e.push({ t: s }); continue; }
    if (/^<!/.test(s) || m[1]) { haut.e.push({ n: (m[1] || '!').toLowerCase(), brut: s, seul: 1, e: [] }); continue; }
    const nom = s.match(/^<\/?([a-zA-Z][\w-]*)/)[1].toLowerCase();
    if (s[1] === '/') { if (haut.n !== nom) throw new Error(`${f} : </${nom}> ferme <${haut.n}>`); haut.fin = s; pile.pop(); continue; }
    const e = { n: nom, brut: s, e: [] }; haut.e.push(e);
    if (VIDES.has(nom) || /\/>$/.test(s)) e.seul = 1; else pile.push(e);
  }
  if (pile.length > 1) throw new Error(`${f} : <${pile.pop().n}> n'est pas fermé`);
  return racine;
}
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'", '#160': ' ', laquo: '«', raquo: '»', hellip: '…', rsquo: '’' };
const decode = s => s.replace(/&([a-z]+|#\d+);/gi, (m, e) => ENT[e] ?? m);
const net = s => decode(s).replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const aLettres = s => /[A-Za-zÀ-ÿ]{2}/.test(s);
const code = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---- prix et espaces, propres à chaque langue ----
export const prix = (s, l) => { // « 1 290 € » → « €1,290 » ou « 1.290 € »
  return s.replace(/(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+) ?€/g, (m, n) => { const c = n.replace(/\D/g, '').replace(/\B(?=(\d{3})+$)/g, l === 'en' ? ',' : '.'); return l === 'en' ? '€' + c : c + ' €'; });
};
const insecables = (s, l) => l === 'en' ? s : s.replace(/(\d) (€|%|m²|m\b|km|h\b|MB|GB)/g, '$1\u00a0$2');

// ---- traduction ----
const GARDE = new Set(['Gravitik', 'contact@gravitik.fr', 'Teddy Pouypoudat', 'FR', 'Marseille', 'Atlas Nord', 'Instagram', 'TikTok', 'YouTube', 'LinkedIn', 'Signature', 'Standard', 'Ultra']);
const vus = new Map(); // phrase française → où
let dico = null, langue = 'fr', manque = new Map(), pageEnCours = '';
function mot(fr, ou) {
  if (!vus.has(fr)) vus.set(fr, pageEnCours + ' ' + ou);
  if (!dico) return fr;
  if (dico[fr] !== undefined) return insecables(dico[fr], langue);
  if (GARDE.has(fr)) return fr;
  if (!manque.has(fr)) manque.set(fr, pageEnCours + ' ' + ou);
  return fr;
}
const texte = (brut, ou) => { // un morceau de texte seul, espaces autour gardés
  const k = net(brut); if (!k) return brut;
  const av = brut.match(/^\s*/)[0], ap = brut.match(/\s*$/)[0];
  if (!aLettres(k)) return dico && /€/.test(k) ? av + code(insecables(prix(k, langue), langue)) + ap : brut;
  const r = mot(k, ou); return dico ? av + code(r) + ap : brut;
};
const versPage = h => { const m = h.match(/^([^?#]*)([?#].*)?$/); return dico && ADRESSES.has(m[1]) ? '/' + langue + m[1] + (m[2] || '') : h; };
const ATTRS = /\s(alt|aria-label|placeholder|title|data-item|data-t|data-prefixe|href|content)="([^"]*)"/g;
function balise(e) {
  if (!e.brut || e.brut[1] === '!' ) return e.brut || '';
  if (['script', 'style', 'svg'].includes(e.n)) return e.n === 'script' ? script(e.brut) : e.brut;
  let s = e.brut;
  const cont = e.n === 'meta' && /(name="description"|property="og:(title|description)")/.test(s), url = e.n === 'meta' && /property="og:url"/.test(s);
  s = s.replace(ATTRS, (m, a, v) => {
    if (a === 'href') { if (e.n === 'a') return ` href="${versPage(v)}"`; return m; }
    if (a === 'content') { if (cont) { const r = mot(net(v), 'meta'); return dico ? ` content="${code(r).replace(/"/g, '&quot;')}"` : m; }
      if (url && dico) return ` content="${v.replace(BASE, BASE + '/' + langue)}"`; return m; }
    const k = net(v); if (!aLettres(k) || /^\//.test(k)) return m;
    const r = mot(k, a); return dico ? ` ${a}="${code(r).replace(/"/g, '&quot;')}${/\s$/.test(v) ? ' ' : ''}"` : m;
  });
  if (dico && e.n === 'link' && /rel="canonical"/.test(s)) s = s.replace(BASE, BASE + '/' + langue);
  if (dico && e.n === 'html') s = s.replace(/lang="fr"/, `lang="${langue}"`);
  if (dico && e.n === 'meta' && /og:locale"/.test(s)) s = s.replace('fr_FR', LOCALE[langue]);
  return s;
}
const LD = new Set(['name', 'description', 'text', 'jobTitle', 'knowsAbout', 'headline', 'caption']);
function script(brut) {
  const m = brut.match(/^(<script[^>]*>)([\s\S]*)(<\/script>)$/i);
  if (/application\/ld\+json/.test(m[1])) {
    const val = (k, v) => {
      if (typeof v === 'string') {
        if (LD.has(k) && aLettres(v)) return motNu(net(v));
        if ((k === 'url' || k === 'item') && dico && v.startsWith(BASE + '/')) return BASE + versPage(v.slice(BASE.length));
        return k === 'inLanguage' && dico ? langue : v;
      }
      if (Array.isArray(v)) return v.map(x => val(k, x));
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([a, b]) => [a, (v['@type'] === 'Organization' || v['@type'] === 'WebSite') && a === 'url' ? b : val(a, b)]));
      return v;
    };
    const o = val('', JSON.parse(m[2])); return dico ? m[1] + JSON.stringify(o).replace(/<\//g, '<\\/') + m[3] : brut;
  }
  if (/id="demos"/.test(m[1])) {
    const o = JSON.parse(m[2]);
    for (const d of Object.values(o.demos)) { d.t = mot(net(d.t), 'démo'); if (d.r) d.r = versPage(d.r); }
    o.onglets = o.onglets.map(([k, l]) => [k, mot(net(l), 'démo')]);
    return dico ? m[1] + JSON.stringify(o) + m[3] : brut;
  }
  return brut;
}
// une phrase des données structurées est souvent la même que dans la page, balises en moins
const nu = s => s.replace(/<\d+\/>/g, ' ').replace(/<\/?\d+>/g, '').replace(/\s+/g, ' ').trim();
let nus = null; const attente = [];
function motNu(k) {
  if (!dico) { attente.push([k, pageEnCours]); return k; }
  if (dico[k] !== undefined) return dico[k];
  if (nus.has(k)) return nus.get(k);
  return mot(k, 'données');
}
const tousDans = e => e.e.every(x => x.t !== undefined || (DANS.has(x.n) && tousDans(x)));
function phrase(e, ou) { // texte mêlé de balises : <1>…</1>, une balise seule devient <1/>
  const b = []; let brut = '';
  const va = x => { for (const c of x.e) { if (c.t !== undefined) { brut += decode(c.t); continue; }
    if (c.n === '!') continue;
    b.push(c); const n = b.length; if (c.seul) brut += `<${n}/>`; else { brut += `<${n}>`; va(c); brut += `</${n}>`; } } };
  va(e); const k = brut.replace(/[\s\u00a0\u202f]+/g, ' ').trim();
  if (!aLettres(k)) return null;
  const r = mot(k, ou); if (!dico) { b.forEach(balise); return ''; }
  const av = (e.e[0].t || '').match(/^\s*/)[0], ap = (e.e[e.e.length - 1].t || '').match(/\s*$/)[0];
  return av + r.split(/(<\/?\d+\/?>)/).map(p => { const m = p.match(/^<(\/?)(\d+)(\/?)>$/); if (!m) return code(p); const c = b[m[2] - 1]; return m[1] ? c.fin : balise(c); }).join('') + ap;
}
function rendu(e) {
  if (e.t !== undefined) return texte(e.t, 'texte');
  const ouvre = balise(e); if (e.seul) return ouvre;
  let dedans;
  const direct = e.e.some(x => x.t !== undefined && /[\wÀ-ÿ€«»]/.test(net(x.t))), enfants = e.e.some(x => x.t === undefined && x.n !== '!');
  if (/^h[1-3]$/.test(e.n) && e.e.some(x => /class="w"/.test(x.brut || ''))) { // titre animé mot à mot
    const k = e.e.map(x => x.n === 'br' ? ' <1/> ' : x.t !== undefined ? decode(x.t) : x.e.map(y => (y.e || []).map(z => decode(z.t || '')).join('')).join('')).join('').replace(/[\s\u00a0]+/g, ' ').trim();
    const r = mot(k, e.n);
    dedans = dico ? r.split(' ').filter(Boolean).map(w => w === '<1/>' ? '<br>' : `<span class="w"><span>${code(w)}</span></span>`).join(' ') : '';
  } else if (direct && enfants && tousDans(e)) dedans = phrase(e, e.n);
  else if (e.n === 'option' && dico && !/\svalue=/.test(e.brut)) { const fr = e.e.map(x => x.t || '').join(''); return ouvre.replace(/>$/, ` value="${code(net(fr)).replace(/"/g, '&quot;')}">`) + texte(fr, 'option') + (e.fin || ''); }
  if (dedans == null) dedans = e.e.map(x => x.t !== undefined ? texte(x.t, e.n) : rendu(x)).join('');
  return ouvre + dedans + (e.fin || '');
}

// ---- choix de la langue et liens entre versions, posés dans chaque page ----
const adresse = (f, l) => (l === 'fr' ? '' : '/' + l) + '/' + f.replace(/index\.html$/, '');
const indexable = h => !/<meta name="robots" content="[^"]*noindex/i.test(h);
const enTete = f => '<!--langues-->' + Object.keys(LANGUES).map(l => `<link rel="alternate" hreflang="${l}" href="${BASE}${adresse(f, l)}">`).join('') + `<link rel="alternate" hreflang="x-default" href="${BASE}${adresse(f, 'en')}"><!--/langues-->`;
const listeL = (f, la, k) => Object.entries(LANGUES).map(([l, n]) => `<a href="${adresse(f, l)}" hreflang="${l}" lang="${l}"${l === la ? ' aria-current="true"' : ''}>${n}</a>`).join('');
const menuL = (f, la) => `<!--langue--><details class="lg"><summary aria-label="${CHOISIR[la]}"><span>${la.toUpperCase()}</span></summary><div class="lg-l">${listeL(f, la)}</div></details><!--/langue-->`;
const piedL = (f, la) => `<!--langue-pied--><nav class="ft-lg" aria-label="${CHOISIR[la]}">${listeL(f, la)}</nav><!--/langue-pied-->`;
const sans = h => h.replace(/<!--langues-->[\s\S]*?<!--\/langues-->/g, '').replace(/<!--langue-->[\s\S]*?<!--\/langue-->\n?/g, '').replace(/<!--langue-pied-->[\s\S]*?<!--\/langue-pied-->/g, '');
function pose(h, f, l) {
  if (indexable(h)) h = h.replace(/(<link rel="canonical"[^>]*>)/, '$1' + enTete(f));
  h = h.replace(/(<a\b[^>]*class="btn cta"[^>]*>[^<]*<\/a>\s*)(<button\b[^>]*class="burger")/, (m, a, b) => menuL(f, l) + a + b);
  if (/id="barre"/.test(h) && !h.includes('<!--langue-->')) throw new Error(f + ' : choix de la langue non posé dans la barre');
  return h.replace(/(<div class="ft-b">)/, piedL(f, l) + '$1');
}

// ---- exécution ----
const mots = JSON.parse(fs.readFileSync(path.join(ICI, 'scripts.json'), 'utf8')); // phrases affichées par les scripts
const sources = PAGES.map(f => [f, sans(lire(f))]);
const passe = () => sources.map(([f, h]) => { pageEnCours = '/' + f.replace(/index\.html$/, ''); return [f, arbre(h, f).e.map(rendu).join('')]; });
passe(); // relevé des phrases
pageEnCours = 'scripts'; mots.forEach(m => mot(m, 'script'));
{ const n = new Set([...vus.keys()].map(nu)); for (const [k, p] of attente) if (!vus.has(k) && !n.has(k)) vus.set(k, p + ' données'); }

const lireDico = l => { const p = path.join(ICI, l + '.json'); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {}; };
if (process.argv[2] === 'liste') { console.log(JSON.stringify([...vus].filter(([k]) => !GARDE.has(k)))); process.exit(); }
let ecrits = 0, total = 0;
for (const l of AUTRES) {
  const d = lireDico(l); langue = l; dico = d; manque = new Map(); nus = new Map(Object.entries(d).map(([k, v]) => [nu(k), nu(v)]));
  const r = passe(); pageEnCours = 'scripts'; const gkt = Object.fromEntries(mots.map(m => [m, mot(m, 'script')]));
  if (manque.size) { total += manque.size; if (!VERIFIE) console.log(`${l} : ${manque.size} phrase(s) à traduire`); if (process.argv[2] === 'manque') for (const [k, o] of manque) console.log('  ' + o + ' | ' + k); }
  if (process.argv[2] === 'manque') continue;
  const js = `// Mots des scripts en ${LANGUES[l]}. Fichier écrit par outils/langues/genere.mjs, ne pas modifier à la main.\nwindow.GKT = ${JSON.stringify(gkt, null, 1)};\n`;
  ecrits += ecrire(`${l}/mots.js`, js); const v = crypto.createHash('sha256').update(js).digest('hex').slice(0, 8);
  const vc = crypto.createHash('sha256').update(lire('langue.css').replace(/\r\n/g, '\n')).digest('hex').slice(0, 8);
  const jours = [...JOURS[l]].map(x => `<span>${x}</span>`).join('');
  for (const [f, h] of r) ecrits += ecrire(`${l}/${f}`, pose(h, f, l).replace(/(<div class="vp-s"[^>]*>)[\s\S]*?(<\/div>)/, '$1' + jours + '$2').replace(/(<\/h1>)/, (m, a) => f === 'mentions-legales/index.html' ? a + `<p class="l">${LEGAL[l]}</p>` : a).replace(/>(\s*)06 22 99 23 82/g, '>$1+33 6 22 99 23 82')
    .replace(/(<script (?:defer(?:="")? )?src="\/ui\.js)/, `<script src="/${l}/mots.js?v=${v}" defer></script>$1`)
    .replace(/(<link\b[^>]*href="\/style\.css[^>]*>)/, `$1<link rel="stylesheet" href="/langue.css?v=${vc}">`));
}
if (process.argv[2] === 'manque') process.exit();
for (const [f, h] of sources) ecrits += ecrire(f, pose(h, f, 'fr'));
const urls = AUTRES.flatMap(l => sources.filter(([, h]) => indexable(h)).map(([f]) => `  <url><loc>${BASE}${adresse(f, l)}</loc></url>`));
ecrits += ecrire('sitemap-langues.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
if (VERIFIE) console.log(ecrits || total ? `Langues : ${ecrits} page(s) à régénérer, ${total} phrase(s) à traduire (node outils/langues/genere.mjs manque).` : 'Langues : à jour.');
else console.log(`${PAGES.length} pages, ${AUTRES.length} langues, ${ecrits} fichiers écrits${total ? `, ${total} phrases encore en français` : ', tout est traduit'}.`);
