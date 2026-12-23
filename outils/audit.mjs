// ============================================================
// GRAVITIK — audit SEO, GEO et sécurité du site (sur le modèle de l'audit Serenimal)
// Usage : node outils/audit.mjs        (sans dépendance ; lancé aussi par GitHub à chaque push)
// Contrôle, pour chaque page du site (hors démos) :
//  - title 30-65 caractères et unique, meta description 70-160 et unique, un seul H1,
//    canonical = adresse de la page, Open Graph, JSON-LD lisible, texte alternatif des images,
//    liens internes qui mènent à un fichier, marqueurs ?v= à jour (8 premiers caractères du sha256) ;
//  - sécurité : politique CSP présente, aucun script/police/style chargé depuis un autre site
//    (démos comprises), aucun secret dans les fichiers du dépôt, security.txt non expiré ;
//  - sitemap : chaque page indexable y figure, chaque URL a son fichier ; llms.txt : liens valides.
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const BASE = 'https://gravitik.fr';
// démo gérée dans une autre session : on la contrôle pour les secrets, pas pour le reste
const DEMOS_A_PART = ['demos/visite-ultra/'];
const empreintes = new Map(), empreinteDe = f => { if (!empreintes.has(f)) empreintes.set(f, crypto.createHash('sha256').update(execSync(`git show :"${f}"`, { cwd: RACINE })).digest('hex').slice(0, 8)); return empreintes.get(f); };
const fichiers = execSync('git ls-files', { cwd: RACINE, encoding: 'utf8' }).split('\n').filter(Boolean);
const lire = f => fs.readFileSync(path.join(RACINE, f), 'utf8');
const problemes = [];
const signaler = (page, msg) => problemes.push(`${page} : ${msg}`);
const attr = (html, re) => (html.match(re) || [])[1];
const decode = s => String(s || '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ');
const existe = chemin => {
  let c = decodeURIComponent(chemin).replace(/^\//, '');
  if (c === '' || c.endsWith('/')) c += 'index.html';
  return fs.existsSync(path.join(RACINE, c));
};

const sitemap = lire('sitemap.xml');
// pages traduites (/en/, /es/, /de/, /it/) : écrites par outils/langues/genere.mjs, annoncées dans sitemap-langues.xml
const urlsSitemap = new Set([...(sitemap + (fichiers.includes('sitemap-langues.xml') ? lire('sitemap-langues.xml') : '')).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]));
const pagesSite = fichiers.filter(f => f.endsWith('.html') && !f.startsWith('demos/'));
const titres = {}, descriptions = {};

for (const f of pagesSite) {
  const h = lire(f);
  const url = BASE + '/' + f.replace(/index\.html$/, '');
  const noindex = /<meta name="robots" content="[^"]*noindex/i.test(h);
  const page404 = f === '404.html';

  if (!/<meta http-equiv="Content-Security-Policy"/i.test(h)) signaler(f, 'politique CSP absente');

  // liens internes
  for (const [, v] of h.matchAll(/<a\b[^>]*\bhref="([^"]+)"/gi)) {
    if (/^(mailto:|tel:|#|javascript:)/.test(v)) continue;
    let u; try { u = new URL(decode(v), url); } catch { signaler(f, 'lien invalide : ' + v); continue; }
    if (u.origin === BASE && !existe(u.pathname)) signaler(f, 'lien interne cassé : ' + v);
  }
  // ressources : sur le site uniquement, et marqueurs de version à jour
  for (const [, v] of h.matchAll(/<(?:script|link|img|source|video|iframe)\b[^>]*\b(?:src|href|poster)="([^"]+)"/gi)) {
    if (/^(data:|#)/.test(v) || /^https:\/\/gravitik\.fr\//.test(v)) continue;
    if (/^(https?:)?\/\//.test(v)) { signaler(f, 'ressource chargée depuis un autre site : ' + v); continue; }
    const [chemin, version] = decode(v).split('?v=');
    const abs = new URL(chemin, url).pathname;
    if (!existe(abs)) { signaler(f, 'ressource introuvable : ' + v); continue; }
    if (version && /^[0-9a-f]{8}$/.test(version)) {
      const empreinte = empreinteDe(abs.replace(/^\//, ''));
      if (empreinte !== version) signaler(f, `marqueur ?v= en retard pour ${chemin} (${version} au lieu de ${empreinte})`);
    }
  }
  for (const [img] of h.matchAll(/<img\b[^>]*>/gi)) if (!/\balt="/.test(img)) signaler(f, 'image sans texte alternatif : ' + img.slice(0, 80));
  for (const [, j] of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) {
    try { JSON.parse(j); } catch (e) { signaler(f, 'JSON-LD illisible : ' + e.message); }
  }
  if (noindex || page404) continue;

  const titre = decode(attr(h, /<title>([^<]*)<\/title>/i));
  const desc = decode(attr(h, /<meta name="description" content="([^"]*)"/i));
  if (!titre) signaler(f, 'title absent'); else {
    if (titre.length < 30 || titre.length > 65) signaler(f, `title de ${titre.length} caractères (30-65) : « ${titre} »`);
    (titres[titre] ||= []).push(f);
  }
  if (!desc) signaler(f, 'meta description absente'); else {
    if (desc.length < 70 || desc.length > 160) signaler(f, `description de ${desc.length} caractères (70-160)`);
    (descriptions[desc] ||= []).push(f);
  }
  const h1 = (h.match(/<h1[\s>]/gi) || []).length;
  if (h1 !== 1) signaler(f, `${h1} titre(s) H1 (il en faut un)`);
  const canon = attr(h, /<link rel="canonical" href="([^"]+)"/i);
  for (const [, v] of h.matchAll(/<link rel="alternate" hreflang="[^"]+" href="https:\/\/gravitik\.fr([^"]*)"/g)) if (!existe(v)) signaler(f, 'version dans une autre langue introuvable : ' + v);
  if (canon !== url) signaler(f, `canonical « ${canon} » au lieu de ${url}`);
  for (const p of ['og:title', 'og:description', 'og:image', 'og:url']) if (!h.includes(`property="${p}"`)) signaler(f, p + ' absent');
  if (!urlsSitemap.has(url)) signaler(f, 'page indexable absente du sitemap');
}
for (const [t, ps] of Object.entries(titres)) if (ps.length > 1) problemes.push(`TITLE EN DOUBLE « ${t} » : ${ps.join(', ')}`);
for (const [, ps] of Object.entries(descriptions)) if (ps.length > 1) problemes.push(`DESCRIPTION EN DOUBLE : ${ps.join(', ')}`);
for (const u of urlsSitemap) if (!existe(new URL(u).pathname)) problemes.push('sitemap : URL sans fichier : ' + u);

// démos : rien de chargé depuis un autre site (polices Google comprises)
for (const f of fichiers.filter(f => f.startsWith('demos/') && /index\.html$/.test(f) && !DEMOS_A_PART.some(d => f.startsWith(d)))) {
  for (const [, v] of lire(f).matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="((?:https?:)?\/\/[^"]+)"/gi)) signaler(f, 'démo : ressource chargée depuis un autre site : ' + v);
}

// llms.txt : chaque lien mène à une page
for (const [, u] of lire('llms.txt').matchAll(/\]\((https:\/\/gravitik\.fr[^)]*)\)/g)) if (!existe(new URL(u).pathname)) problemes.push('llms.txt : lien cassé : ' + u);

// security.txt : date d'expiration
const expire = new Date(attr(lire('.well-known/security.txt'), /^Expires: (.+)$/m));
const jours = Math.round((expire - Date.now()) / 864e5);
if (!(jours > 30)) problemes.push(`security.txt expire dans ${jours} jour(s) : repousser la ligne Expires d'un an`);

// secrets : aucun fichier sensible ni clé dans le dépôt (il est public et servi tel quel)
for (const f of fichiers) {
  if (f === 'outils/audit.mjs') continue; // contient les motifs recherchés
  if (/(^|\/)(\.env(\..*)?|.*\.(pem|key|p12|pfx)|id_rsa.*|\.npmrc|\.dev\.vars.*|wrangler.*\.toml|CLAUDE\.md|AGENTS\.md)$/.test(f)) problemes.push('fichier sensible dans le dépôt : ' + f);
  if (!/\.(html|js|mjs|css|txt|json|xml|md|webmanifest|svg)$/.test(f) || fs.statSync(path.join(RACINE, f)).size > 3e6) continue;
  const t = lire(f);
  const m = t.match(/(sk_live_[0-9A-Za-z]{16,}|rk_live_[0-9A-Za-z]{16,}|xkeysib-[0-9a-f]{32,}|xsmtpsib-[0-9a-f]{32,}|ghp_[0-9A-Za-z]{30,}|github_pat_[0-9A-Za-z_]{30,}|sk-ant-[A-Za-z0-9_-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|"service_role"|SUPABASE_SERVICE_ROLE)/);
  if (m) problemes.push(`secret possible dans ${f} : ${m[0].slice(0, 12)}…`);
}

console.log(`Audit Gravitik : ${pagesSite.length} pages, ${urlsSitemap.size} URL dans le sitemap.`);
// langues : simple information, une page française peut être publiée avant sa traduction
try { if (fichiers.includes('outils/langues/genere.mjs')) console.log(execSync('node outils/langues/genere.mjs verifie', { cwd: RACINE, encoding: 'utf8' }).trim()); } catch (e) { signaler('langues', String(e.message).split('\n')[0]); }
console.log(problemes.length ? `\n${problemes.length} point(s) à corriger :\n- ` + problemes.join('\n- ') : '\n✅ Aucun problème détecté.');
if (problemes.length) process.exitCode = 1;
