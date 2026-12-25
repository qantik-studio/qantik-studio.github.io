/* Moteur de visite Gravitik, 23/12/2026. Aucune bibliothèque extérieure.
   À l'arrêt : la vraie image, posée telle quelle. En mouvement : les deux images voisines, déformées selon leur profondeur, puis fondues.
   Repère : celui de l'atelier (mètres, z en haut, lacet autour de z, tangage positif vers le haut).
   Mode d'emploi et format des données : LISEZMOI.md */
(function (monde) {
'use strict'
const RAD = Math.PI / 180, VUES_MAX = 24, PENTE = 8.5      // PENTE : regard un peu baissé en entrant, en degrés
const borne = (v, a, b) => Math.max(a, Math.min(b, v)), mele = (a, b, t) => a + (b - a) * t, lisse = (a, b, x) => { const t = borne((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const tour360 = d => ((d + 180) % 360 + 360) % 360 - 180

/* ------------------------------------------------------------------ données : des fichiers .js, lisibles sans serveur */
let manifeste = null
const arrivees = new Map()                                   // clé -> fonction qui attend le texte
const enOctets = t => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(t); const s = atob(t), o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o }
const recevoir = (cle, texte) => { const f = arrivees.get(cle); if (f) { arrivees.delete(cle); f(texte) } }
/* une heure peut avoir son propre dossier : le soir est rangé à part */
const ranger = (dossier, cle) => { const h = manifeste && manifeste.heures.find(h => h.dossier && ('.' + cle + '.').includes('.' + h.cle + '.')); const v = !h && manifeste && (manifeste.films && manifeste.films[cle] || manifeste.vues && !cle.endsWith('.prof') && manifeste.vues[cle.split('.')[0]]); return h ? h.dossier : v && v.d || dossier }      // d : film ou vue refaits, rangés ailleurs ; le relief ne change pas
function chercher(dossier, cle) {
  dossier = ranger(dossier, cle)
  if (manifeste && manifeste.direct) return fetch(dossier + '/' + cle + (cle.endsWith('.prof') ? '.bin' : cle.endsWith('.net') && manifeste.net || '.webp')).then(r => { if (!r.ok) throw new Error('fichier absent : ' + cle); return r.arrayBuffer() }).then(b => new Uint8Array(b))      // sur le site : fichiers directs, un quart plus légers (outils/en_direct.py)
  return new Promise((ok, ko) => {
    const s = document.createElement('script'), fin = () => { s.remove(); arrivees.delete(cle) }
    arrivees.set(cle, t => ok(enOctets(t))); s.async = true; s.src = dossier + '/' + cle + '.js'
    s.onload = () => { if (arrivees.has(cle)) { fin(); ko(new Error('fichier sans contenu : ' + cle)) } else s.remove() }
    s.onerror = () => { fin(); ko(new Error('fichier absent : ' + cle)) }
    document.head.appendChild(s)
  })
}
async function imageDe(octets, type) {
  const b = new Blob([octets], { type })
  try { return await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) } catch (e) { return createImageBitmap(b) }
}
/* profondeur : octets bas puis hauts, chaque point est l'écart à la prévision gauche + haut - coin */
async function profondeurDe(octets, l, h) {
  if (typeof DecompressionStream === 'undefined') return null           // vieux navigateur : fondu sans relief
  const o = new Uint8Array(await new Response(new Blob([octets]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), n = l * h, q = new Uint16Array(n)
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < l; x++, i++) { const r = o[i] | o[i + n] << 8; q[i] = (r >>> 1 ^ -(r & 1)) + (x ? q[i - 1] : 0) + (y ? q[i - l] : 0) - (x && y ? q[i - l - 1] : 0) }
  return q
}

/* ------------------------------------------------------------------ caméra */
const axes = (l, t) => { const cl = Math.cos(l * RAD), sl = Math.sin(l * RAD), ct = Math.cos(t * RAD), st = Math.sin(t * RAD); return [ct * cl, ct * sl, st, -sl, cl, 0, -st * cl, -st * sl, ct] }   // avant, droite, haut
const vers = (T, d) => [T[0] * d[0] + T[1] * d[1] + T[2] * d[2], T[3] * d[0] + T[4] * d[1] + T[5] * d[2], T[6] * d[0] + T[7] * d[1] + T[8] * d[2]]
const depuis = (T, v) => [T[0] * v[0] + T[3] * v[1] + T[6] * v[2], T[1] * v[0] + T[4] * v[1] + T[7] * v[2], T[2] * v[0] + T[5] * v[1] + T[8] * v[2]]
const PLEIN = [1, 1, 0, 0]                                   // cadre : échelle et décalage de l'image dans l'écran

/* ------------------------------------------------------------------ peintre WebGL2 */
const TETE = `#version 300 es
precision highp float; precision highp int; precision highp usampler2D;
`
const POIDS = `uniform int uNb, uRang; uniform mat3 uVT[${VUES_MAX}]; uniform vec2 uVD[${VUES_MAX}];
float marge(int j, vec3 d) { vec3 v = d * uVT[j]; if (v.x <= 1e-4) return -1.; vec2 a = uVD[j] - abs(v.yz / v.x); return min(a.x, a.y); }
`
const ECHANTILLON = `uniform sampler2D uI0, uI1; uniform float uM; uniform vec2 uTaille;
vec3 couleur(vec2 uv, float n) { vec3 c = textureLod(uI0, uv, n).rgb; return uM > 0. ? mix(c, textureLod(uI1, uv, n).rgb, uM) : c; }
`
const S_DIRECT = [TETE + `uniform mat3 uT, uTc; uniform vec2 uDemi, uDemiC; uniform vec4 uCadre; out vec2 vUv; out vec3 vD;
void main() { vec2 uv = vec2(gl_VertexID & 1, gl_VertexID >> 1); vec3 v = vec3(1., (uv.x * 2. - 1.) * uDemi.x, (1. - uv.y * 2.) * uDemi.y); vD = uT * v; vec3 q = vD * uTc; vUv = uv; gl_Position = vec4(q.yz / uDemiC * uCadre.xy + uCadre.zw * q.x, 0., q.x); }`,
TETE + ECHANTILLON + POIDS + `uniform vec2 uBord; uniform vec3 uFond; in vec2 vUv; in vec3 vD; out vec4 o;
void main() {
  vec2 dx = dFdx(vUv) * uTaille, dy = dFdy(vUv) * uTaille; float n = max(0., log2(max(length(dx), length(dy))) - .5), a = 1.;
  if (uNb > 1) {                                             // vues d'une même place : chacune garde le cœur de son image, fondu étroit sur la couture
    float m[${VUES_MAX}]; float haut = -1.; for (int j = 0; j < uNb; j++) { m[j] = marge(j, vD); haut = max(haut, m[j]); }
    float s = 0., w = 0.; for (int j = 0; j <= uRang; j++) { w = max(0., m[j] - haut + .05); s += w; } a = s > 0. ? w / s : 0.; if (a <= 0.) discard;
  }
  vec3 c = couleur(vUv, n); vec2 b = smoothstep(vec2(0.), vec2(.16), min(vUv, 1. - vUv)); o = vec4(mix(uFond, c, mix(1., b.x, uBord.x) * mix(1., b.y, uBord.y)), a);
}`]
const S_RELIEF = [TETE + `uniform usampler2D uProf; uniform ivec2 uGrille; uniform float uEch, uPres; uniform mat3 uT, uTc; uniform vec3 uDC; uniform vec2 uDemi, uDemiC; uniform vec4 uCadre; out vec2 vUv; out vec3 vD; out float vW;
void main() {
  ivec2 g = ivec2(gl_VertexID % uGrille.x, gl_VertexID / uGrille.x); float w = float(texelFetch(uProf, g, 0).r) * uEch; vec2 uv = vec2(g) / vec2(uGrille - 1);
  vec2 e = uGrille.x > 2 ? 1. + .14 * (step(uv, vec2(0.)) + step(vec2(1.), uv)) : vec2(1.);      // le bord de l'image déborde un peu : pas de coin vide en tournant. Sans profondeur (2 x 2 points), l'image garde sa taille
  vec3 v = vec3(1., (uv.x * 2. - 1.) * uDemi.x * e.x, (1. - uv.y * 2.) * uDemi.y * e.y); vD = uT * v; vec3 q = (vD + w * uDC) * uTc; vUv = uv; vW = w;
  gl_Position = vec4(q.yz / uDemiC * uCadre.xy + uCadre.zw * q.x, q.x - 2. * uPres * w, q.x);
}`,
TETE + ECHANTILLON + POIDS + `uniform usampler2D uProf; uniform ivec2 uGrille; uniform float uEch, uPres, uProche; uniform vec2 uRepos, uDemi; uniform mat3 uT, uTc; uniform vec3 uDC; in vec2 vUv; in vec3 vD; in float vW; layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oP;
float lire(ivec2 p) { return float(texelFetch(uProf, clamp(p, ivec2(0), uGrille - 1), 0).r) * uEch; }
/* étirement de la maille p, d'après sa pente moyenne : le même pour ses deux triangles, sinon une surface vue par la tranche se couvre de rayures */
vec2 tenue(ivec2 p) {
  float a = lire(p), b = lire(p + ivec2(1, 0)), c = lire(p + ivec2(0, 1)), e = lire(p + ivec2(1, 1)); vec2 g = .5 * vec2(b + e - a - c, c + e - a - b) * vec2(uGrille - 1) / (2. * uDemi);
  vec2 m = ((vec2(p) + .5) / vec2(uGrille - 1) * 2. - 1.) * uDemi; vec3 q = (uT * vec3(1., m.x, -m.y) + .25 * (a + b + c + e) * uDC) * uTc, x = (uT[1] + g.x * uDC) * uTc, y = (g.y * uDC - uT[2]) * uTc; vec2 s = q.yz / q.x, i = (x.yz - s * x.x) / q.x, j = (y.yz - s * y.x) / q.x; float f = dot(i, i) + dot(j, j), t = i.x * j.y - i.y * j.x; return vec2(1. / sqrt(max(1e-9, .5 * (f + sqrt(max(0., f * f - 4. * t * t))))), 1. / max(1e-6, abs(t)));
}
/* vrai si la pente entre deux points voisins ne ressemble ni à celle d'avant ni à celle d'après : bord d'un objet */
float saut(ivec2 p, ivec2 u) { float b = lire(p), c = lire(p + u), s = c - b, g = sign(s); return step(2.5 * max(0., max((b - lire(p - u)) * g, (lire(p + u + u) - c) * g)) + .04 * max(b, c) + 1e-7, abs(s)); }      // 1e-7 : un ciel uni n'est pas un bord
void main() {
  vec2 dx = dFdx(vUv) * uTaille, dy = dFdy(vUv) * uTaille;
  if (uNb > 1) { float moi = marge(uRang, vD); for (int j = 0; j < uNb; j++) if (j != uRang && marge(j, vD) > moi + (j < uRang ? 0. : 1e-5)) discard; }
  vec2 jx = dFdx(vUv) * uTaille / uRepos, jy = dFdy(vUv) * uTaille / uRepos; float d2 = abs(jx.x * jy.y - jx.y * jy.x), f = dot(jx, jx) + dot(jy, jy), etire = d2 / sqrt(max(1e-9, .5 * (f + sqrt(max(0., f * f - 4. * d2 * d2)))));
  float sur = smoothstep(.28, .72, etire), vide = 0., inv = (1. - gl_FragCoord.z) / uPres, n = max(0., log2(max(length(dx), length(dy))) - .5); vec2 uv = vUv;
  if (sur < 1.) {                                            // très étiré : surface vue de biais, ou vide entre deux objets ?
    ivec2 c = ivec2(clamp(floor(vUv * vec2(uGrille - 1)), vec2(0.), vec2(uGrille - 2))), k = c, h = c; float bas = 1e9, haut = -1.; for (int i = 0; i < 4; i++) { ivec2 e = c + ivec2(i & 1, i >> 1); float w = lire(e); if (w < bas) { bas = w; k = e; } if (w > haut) { haut = w; h = e; } }
    vec2 tn = tenue(c); float pire = min(min(tenue(c + ivec2(0, 1)).x, tenue(c - ivec2(0, 1)).x), min(tenue(c + ivec2(0, 2)).x, tenue(c - ivec2(0, 2)).x)); pire = min(pire, min(tenue(c + ivec2(1, 0)).x, tenue(c - ivec2(1, 0)).x));
    if (max(max(saut(c, ivec2(1, 0)), saut(c + ivec2(0, 1), ivec2(1, 0))), max(saut(c, ivec2(0, 1)), saut(c + ivec2(1, 0), ivec2(0, 1)))) < .5) sur = max(smoothstep(.28, .72, min(tn.x, pire)), .12);
    else { float glisse = smoothstep(.3, .6, tn.y), q = max(glisse, smoothstep(.05, .22, tn.x)); sur = max(smoothstep(.28, .72, min(tn.x, pire)), .5 * glisse); uv = mix(clamp((vec2(k) + .7 * vec2(k - h)) / vec2(uGrille - 1), 0., 1.), vUv, q); n = 0.; inv *= mix(bas, vW, q) / max(vW, 1e-7); vide = 1. - q; if (vide <= .5) sur = max(sur, .12); }      // vide : on prolonge l'objet du fond. « glisse » : les deux objets coulissent sans s'écarter, il n'y a pas de vide
  }
  vec2 maille = 1. / vec2(uGrille - 1), hors = max(step(vUv, maille), step(1. - maille, vUv)); if (uGrille.x > 2 && max(hors.x, hors.y) > .5 && etire < .5) { sur = min(sur, .015); vide = max(vide, .6); }      // bord débordant : image tirée hors de la photo, utile seulement si l'autre photo ne montre rien là
  float fond = clamp(1. - uPres * inv, 0., 1.); gl_FragDepth = vide > .5 ? .9995 + .0005 * fond : .999 * fond;      // une surface tendue dans le vide ne cache jamais une vraie surface de la même photo
  float p = clamp(inv * uProche, 0., 1.) * 255.; oC = vec4(couleur(uv, n), 1.); oP = vec4(floor(p) / 255., fract(p), sur, vide > .5 ? .5 : 1.);      // dernier nombre : 1 vraie surface, 0,5 vide comblé, 0 rien
}`]
const S_POSER = [TETE + `out vec2 vE; void main() { vE = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(vE * 2. - 1., 0., 1.); }`,
TETE + `uniform sampler2D uA, uB, uPA, uPB; uniform float uMode, uPas, uTrous; uniform vec4 uCadre; uniform vec2 uBord; uniform vec3 uFond; in vec2 vE; out vec4 o;
void main() {
  vec4 a = texture(uA, vE), b = texture(uB, vE); vec3 c;
  if (uMode > 1.5) { float fa = (1. - uPas) * a.a, fb = uPas * b.a; c = fa + fb > 0. ? (a.rgb * fa + b.rgb * fb) / (fa + fb) : uFond; }
  else if (uMode > .5) c = mix(mix(uFond, a.rgb, a.a), mix(uFond, b.rgb, b.a), uPas);
  else {
    vec4 p = texture(uPA, vE), q = texture(uPB, vE); float ra = step(.75, p.w), rb = step(.75, q.w); p.w = step(.25, p.w); q.w = step(.25, q.w);
    float za = p.x + p.y / 255., zb = q.x + q.y / 255., t = smoothstep(.2, .8, uPas), A = (1. - t) * p.z * p.w, B = t * q.z * q.w, e = (za - zb) / max(max(za, zb), 1e-5), k = smoothstep(.05, .14, abs(e)) * p.w * q.w, net = smoothstep(.2, .5, abs(e));      // net : nettement devant. Un poteau vu presque par la tranche cache alors le fond ; à profondeur voisine, seule compte la qualité
    if (e > 0.) B *= mix(1., .02, k * max(p.z, ra * net) * (1. - smoothstep(.7, 1., uPas))); else A *= mix(1., .02, k * max(q.z, rb * net) * smoothstep(0., .3, uPas));      // le plus proche cache l'autre, sauf tout près d'une vraie image
    float fa = (1. - uPas) * p.w * (e > .05 ? .05 : 1.) + 1e-4 * p.w, fb = uPas * q.w * (e < -.05 ? .05 : 1.) + 1e-4 * q.w, s = A + B, m = A * p.z + B * q.z; if (m > 0.) { A = s * A * p.z / m; B = s - A; } vec3 repli = fa + fb > 0. ? (a.rgb * fa + b.rgb * fb) / (fa + fb) : uFond;
    c = (a.rgb * A + b.rgb * B + repli * .02) / (s + .02); if (uTrous > .5) c = s < .03 ? vec3(1., 0., 1.) : c;
  }
  vec2 u = (vE * 2. - 1. - uCadre.zw) / uCadre.xy * .5 + .5, f = smoothstep(vec2(0.), vec2(.16), min(u, 1. - u)); o = vec4(mix(uFond, c, mix(1., f.x, uBord.x) * mix(1., f.y, uBord.y)), 1.);
}`]
/* bateaux : une image par angle, dressée face au regard sur la vraie mer. Le relief de la vue dit ce qui passe devant (arbres, garde-corps, île) */
const S_BATEAU = [TETE + `uniform vec3 uP, uC; uniform vec4 uBoite; uniform mat3 uTc; uniform vec2 uDemiC; uniform vec4 uCadre; out vec2 vM; out vec3 vR; out float vX;
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1), m = mix(uBoite.xy, uBoite.zw, k), d = normalize(uP.xy - uC.xy); vR = uP + vec3(-d.y * m.x, d.x * m.x, m.y) - uC; vec3 q = vR * uTc; vM = m; vX = q.x;
  gl_Position = vec4(q.yz / uDemiC * uCadre.xy + uCadre.zw * q.x, 0., q.x);
}`,
TETE + `uniform sampler2D uJ, uS, uPA, uPB; uniform float uNuit, uPas, uProche, uSol, uOp, uTemps, uMeler; uniform vec2 uEcran, uM2, uBord; uniform vec4 uCaseA, uCaseB, uCadre; in vec2 vM; in vec3 vR; in float vX; out vec4 o;
vec4 lire(vec2 m, float n) {
  vec2 k = vec2(m.x / uM2.x + .5, m.y); if (k.x <= 0. || k.x >= 1. || k.y <= 0. || k.y >= 1.) return vec4(0.); vec2 a = uCaseA.xy + k * uCaseA.zw, b = uCaseB.xy + k * uCaseB.zw;
  vec4 c = textureLod(uJ, a, n); if (uNuit > 0.) c = mix(c, textureLod(uS, a, n), uNuit); if (uMeler > 0.) { vec4 e = textureLod(uJ, b, n); if (uNuit > 0.) e = mix(e, textureLod(uS, b, n), uNuit); float w = mix(c.a, e.a, uMeler); c = vec4(w > 0. ? mix(c.rgb * c.a, e.rgb * e.a, uMeler) / w : c.rgb, w); } return c;
}
vec2 cache(sampler2D t, vec2 e, float attendu) { vec4 p = texture(t, e); float w = (p.x + p.y / 255.) / uProche, r = max(.08 * attendu, .00004 / uProche); return vec2(smoothstep(r, 2. * r, w - attendu), step(.25, p.w)); }
void main() {
  vec2 e = gl_FragCoord.xy / uEcran; float mer = vR.z < 0. ? uSol / (vR.z * vX) * 1. : 0., attendu = max(1. / vX, mer > 0. ? vR.z / (uSol * vX) : 0.);      // profondeur de l'eau ou du bateau dans cette direction : tout ce qui est plus proche le cache
  vec2 a = cache(uPA, e, attendu), b = uPas > 0. ? cache(uPB, e, attendu) : vec2(0.); a.y *= 1. - uPas; b.y *= uPas; float s = a.y + b.y; if (s <= 0.) discard; float vu = 1. - (a.x * a.y + b.x * b.y) / s; if (vu <= 0.) discard;
  vec2 px = fwidth(vM); float haut = uM2.y, eau = uEau, n = max(0., log2(px.x / uM2.x * uCaseA.z * uTaille.x) - .35); vec4 c = lire(vec2(vM.x, 1. - eau - vM.y / haut), n);
  if (vM.y < 0.) { float z = -vM.y, f = z / haut; vec4 q = lire(vec2(vM.x + sin(z * 5. / haut * 9. + uTemps * 1.7) * .012 * uM2.x * f * 3., 1. - eau - z / haut * .85), n + 1.); q.a *= .34 * exp(-f * 4.); c = vec4(mix(q.rgb * .86, c.rgb, c.a), c.a + q.a * (1. - c.a)); }
  vec2 u = (e * 2. - 1. - uCadre.zw) / uCadre.xy * .5 + .5, g = smoothstep(vec2(0.), vec2(.16), min(u, 1. - u)); o = vec4(c.rgb, c.a * vu * uOp * mix(1., g.x, uBord.x) * mix(1., g.y, uBord.y));
}`.replace('uniform float uNuit,', 'uniform vec2 uTaille; uniform float uEau, uNuit,').replace('float mer = vR.z < 0. ? uSol / (vR.z * vX) * 1. : 0., attendu = max(1. / vX, mer > 0. ? vR.z / (uSol * vX) : 0.);', 'float attendu = max(1. / vX, vR.z / (uSol * vX));')]
class PeintreGL {
  constructor(toile) {
    const gl = this.gl = toile.getContext('webgl2', { antialias: false, alpha: false, depth: true, stencil: false }); if (!gl) throw new Error('WebGL2 absent')
    this.relief = true; this.fixe = 0; this.grilles = new Map(); this.cibles = null; this.v = gl.createVertexArray(); gl.bindVertexArray(this.v)
    const faire = ([v, f]) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o) } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[a] = gl.getUniformLocation(p, a) } return { p, u } }
    this.faire = faire; this.direct = faire(S_DIRECT); this.reliefs = faire(S_RELIEF); this.poser = faire(S_POSER)
    this.plat = this.profondeur(new Uint16Array(4).fill(1), 2, 2); this.fond = [6 / 255, 10 / 255, 20 / 255]
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.disable(gl.DITHER)
  }
  reglerTexture(min, mag) { const gl = this.gl; for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, mag], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v) }
  image(im, reduite) {
    const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im)
    if (reduite) gl.generateMipmap(gl.TEXTURE_2D); this.reglerTexture(reduite ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, gl.LINEAR); const r = { t, l: im.width, h: im.height, octets: im.width * im.height * 4 * (reduite ? 4 / 3 : 1) }; if (im.close) im.close(); return r
  }
  profondeur(q, l, h) { const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16UI, l, h, 0, gl.RED_INTEGER, gl.UNSIGNED_SHORT, q); this.reglerTexture(gl.NEAREST, gl.NEAREST); return { t, l, h, octets: l * h * 2 } }
  /* grande planche de distances remplie bande par bande, pour ne jamais retenir une image */
  planche(l, h) { const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R16UI, l, h); this.reglerTexture(gl.NEAREST, gl.NEAREST); return { t, l, h, octets: l * h * 2 } }
  bande(x, y, h, q) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, x.t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, x.l, h, gl.RED_INTEGER, gl.UNSIGNED_SHORT, q) }
  liberer(x) { this.gl.deleteTexture(x.t) }
  /* image de film rangée comme dans la vidéo : clarté entière, couleur au quart. 1,5 octet par point au lieu de 4, et les mêmes paliers que la vidéo : la clarté ressort intacte */
  serrer(x, source, l, h) {
    const gl = this.gl, P = this.serreur ||= this.faire(S_SERRER), V = this.vracs ||= new Map(), k = l + 'x' + h, neuve = (f, a, b) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); if (f) gl.texStorage2D(gl.TEXTURE_2D, 1, f, a, b); this.reglerTexture(gl.LINEAR, gl.LINEAR); return t }
    gl.activeTexture(gl.TEXTURE0); if (!V.has(k)) V.set(k, neuve()); gl.bindTexture(gl.TEXTURE_2D, V.get(k)); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); x ||= { y: neuve(gl.R8, l, h), c: neuve(gl.RG8, l / 2, h / 2) }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.serre ||= gl.createFramebuffer()); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(P.p); this.lier(P.u.uA, 0, V.get(k))
    for (const [m, t] of [[0, x.y], [1, x.c]]) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, l >> m, h >> m); gl.uniform1f(P.u.uMode, m); gl.drawArrays(gl.TRIANGLES, 0, 3) }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); return x
  }
  /* compare deux images déjà sur la carte : le programme ne dessine que là où elles diffèrent vraiment, et la carte dit si quelque chose a été dessiné. Relire l'image elle-même faisait attendre la page 10 à 39 ms */
  comparer(a, b, fin) {
    const gl = this.gl, P = this.temoin ||= this.faire(S_TEMOIN); if (!this.cible4) { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 4, 4); this.reglerTexture(gl.NEAREST, gl.NEAREST); this.cible4 = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.cible4); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0) }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.cible4); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.viewport(0, 0, 4, 4); gl.useProgram(P.p); this.lier(P.u.uA, 0, a); this.lier(P.u.uB, 1, b); const q = gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED, q); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.endQuery(gl.ANY_SAMPLES_PASSED); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.flush(); let n = 0
    const lire = () => { if (gl.isContextLost()) return; if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { if (++n < 200) return setTimeout(lire, 16); gl.deleteQuery(q); return } const mal = !!gl.getQueryParameter(q, gl.QUERY_RESULT); gl.deleteQuery(q); fin(mal) }; setTimeout(lire, 8)
  }
  /* images de film rendues par un parcours, reprises par le suivant : rien à créer ni à effacer sur la carte pendant un passage */
  rendre(l, h, T) { const k = l + 'x' + h, B = this.bassin ||= new Map(); if (!B.has(k)) B.set(k, []); B.get(k).push(...T) }
  reprendre(l, h) { const b = this.bassin && this.bassin.get(l + 'x' + h); return b && b.pop() }
  grille(l, h, s = 1) {
    const k = l + 'x' + h + '/' + s; if (this.grilles.has(k)) return this.grilles.get(k)
    const gl = this.gl, I = new Uint32Array(Math.ceil((l - 1) / s) * Math.ceil((h - 1) / s) * 6); let i = 0; for (let y = 0; y < h - 1; y += s) for (let x = 0; x < l - 1; x += s) { const x1 = Math.min(l - 1, x + s), y1 = Math.min(h - 1, y + s) * l, a = y * l + x, b = y * l + x1, c = y1 + x, e = y1 + x1; I[i++] = a; I[i++] = b; I[i++] = c; I[i++] = b; I[i++] = e; I[i++] = c }
    const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW); const g = { b, n: I.length }; this.grilles.set(k, g); this.fixe += I.byteLength; return g
  }
  preparerCibles(l, h) {
    const gl = this.gl; if (this.cibles && this.cibles.l === l && this.cibles.h === h) return
    if (this.cibles) for (const c of this.cibles.c) { gl.deleteTexture(c.c); gl.deleteTexture(c.p); gl.deleteRenderbuffer(c.z); gl.deleteFramebuffer(c.f) }
    const une = () => { const f = gl.createFramebuffer(), tex = m => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, l, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); this.reglerTexture(m, m); return t }, c = tex(gl.LINEAR), p = tex(gl.NEAREST), z = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, z); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, l, h); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, p, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); return { f, c, p, z } }
    this.cibles = { l, h, c: [une(), une()], octets: 2 * l * h * 12 }      // deux images : couleur, profondeur rangée, tampon
  }
  /* premier dessin d'un programme, sur une image de 4 points : c'est là que la carte le prépare vraiment (120 ms relevées), autant que ce soit avant qu'on en ait besoin */
  amorcer(P, images, distances) {
    const gl = this.gl, g = this.cibles; this.cibles = null; this.preparerCibles(4, 4); const q = this.cibles; this.cibles = g; gl.bindFramebuffer(gl.FRAMEBUFFER, q.c[0].f); gl.viewport(0, 0, 4, 4); gl.useProgram(P.p); images.forEach((n, i) => this.lier(P.u[n], i, q.c[1].c)); distances.forEach((n, i) => this.lier(P.u[n], images.length + i, this.plat.t))
    if (distances.length) { gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.uniform2i(P.u.uGrille, 2, 2); gl.uniform1i(P.u.uNb, 1); const r = this.grille(2, 2); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, r.b); gl.drawElements(gl.TRIANGLES, r.n, gl.UNSIGNED_INT, 0) } else { gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND) }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); for (const c of q.c) { gl.deleteTexture(c.c); gl.deleteTexture(c.p); gl.deleteRenderbuffer(c.z); gl.deleteFramebuffer(c.f) }
  }
  /* même chose pour un programme de film : une seule image de sortie, comme l'écran */
  amorcerFilm(P, images) {
    const gl = this.gl, neuve = () => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 4, 4); this.reglerTexture(gl.LINEAR, gl.LINEAR); return t }, t = neuve(), s = neuve(), z = gl.createRenderbuffer(), f = gl.createFramebuffer(), g = this.grille(2, 2)
    gl.bindRenderbuffer(gl.RENDERBUFFER, z); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, 4, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z)
    gl.viewport(0, 0, 4, 4); gl.useProgram(P.p); images.forEach((n, i) => this.lier(P.u[n], i, s)); this.lier(P.u.uProf, images.length, this.plat.t); gl.uniform2i(P.u.uGrille, 2, 2); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.b); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteTexture(t); gl.deleteTexture(s); gl.deleteRenderbuffer(z); gl.deleteFramebuffer(f)
  }
  lier(u, k, t) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, k) }
  /* une vue : sa caméra, ses images, son rang parmi les vues de la place */
  vue(P, v, im, cam, V, rang) {
    const gl = this.gl, u = P.u; gl.uniformMatrix3fv(u.uT, false, v.T); gl.uniform2f(u.uDemi, v.tx, v.ty); gl.uniform1i(u.uRang, rang)
    this.lier(u.uI0, 0, im.a.t); this.lier(u.uI1, 1, (im.b || im.a).t); gl.uniform1f(u.uM, im.b ? im.m : 0); gl.uniform2f(u.uTaille, im.a.l, im.a.h)
  }
  commun(P, cam, V) {
    const gl = this.gl, u = P.u; gl.useProgram(P.p); gl.uniformMatrix3fv(u.uTc, false, cam.T); gl.uniform2f(u.uDemiC, cam.tx, cam.ty); gl.uniform4fv(u.uCadre, cam.cadre); gl.uniform1i(u.uNb, V.length)
    if (V.length > 1) { const T = new Float32Array(V.length * 9), D = new Float32Array(V.length * 2); V.forEach((v, i) => { T.set(v.v.T, i * 9); D.set([v.v.tx, v.v.ty], i * 2) }); gl.uniformMatrix3fv(u.uVT, false, T); gl.uniform2fv(u.uVD, D) }
  }
  poserDirect(V, cam, cible, l, h) {
    const gl = this.gl, P = this.direct; gl.bindFramebuffer(gl.FRAMEBUFFER, cible); gl.viewport(0, 0, l, h); gl.disable(gl.DEPTH_TEST); if (cible) gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]); gl.clearColor(...this.fond, 1); gl.clear(gl.COLOR_BUFFER_BIT)
    this.commun(P, cam, V); gl.uniform2fv(P.u.uBord, cam.bord || [0, 0]); gl.uniform3fv(P.u.uFond, this.fond)
    if (V.length > 1) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE) }
    V.forEach((x, i) => { this.vue(P, x.v, x.im, cam, V, i); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) }); gl.disable(gl.BLEND); if (cible) gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
  }
  poserSur(V, cam, l, h, op) {
    const gl = this.gl, P = this.direct; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, l, h); gl.disable(gl.DEPTH_TEST); this.commun(P, cam, V); gl.uniform2fv(P.u.uBord, cam.bord || [0, 0]); gl.uniform3fv(P.u.uFond, this.fond)
    gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, op); gl.blendFuncSeparate(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA, gl.ONE, gl.ONE); V.forEach((x, i) => { this.vue(P, x.v, x.im, cam, V, i); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) }); gl.disable(gl.BLEND)
  }
  poserRelief(V, cam, cible, l, h, proche) {
    const gl = this.gl, P = this.reliefs, u = P.u; gl.bindFramebuffer(gl.FRAMEBUFFER, cible); gl.viewport(0, 0, l, h); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); if (!V.length) return
    this.commun(P, cam, V); gl.uniform1f(u.uPres, proche * .4); gl.uniform1f(u.uProche, proche)
    V.forEach((x, i) => {
      const v = x.v, p = x.prof || this.plat; this.vue(P, v, x.im, cam, V, i); this.lier(u.uProf, 2, p.t); gl.uniform2i(u.uGrille, p.l, p.h); gl.uniform1f(u.uEch, x.prof ? v.ech : 1 / (x.loin || 25)); gl.uniform3f(u.uDC, v.p[0] - cam.p[0], v.p[1] - cam.p[1], v.p[2] - cam.p[2])
      gl.uniform2f(u.uRepos, x.im.a.l * cam.tx / (v.tx * cam.cadre[0] * l), x.im.a.h * cam.ty / (v.ty * cam.cadre[1] * h)); const g = this.grille(p.l, p.h, p.l > 2 && V.length > 1 ? this.finesse || 1 : 1); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.b); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0)
    }); gl.disable(gl.DEPTH_TEST)
  }
  composer(mode, t, cam, l, h, trous) {
    const gl = this.gl, P = this.poser, [a, b] = this.cibles.c; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, l, h); gl.useProgram(P.p); this.lier(P.u.uA, 0, a.c); this.lier(P.u.uB, 1, b.c); this.lier(P.u.uPA, 2, a.p); this.lier(P.u.uPB, 3, b.p)
    gl.uniform1f(P.u.uMode, mode); gl.uniform1f(P.u.uPas, t); gl.uniform1f(P.u.uTrous, trous ? 1 : 0); gl.uniform4fv(P.u.uCadre, cam ? cam.cadre : PLEIN); gl.uniform2fv(P.u.uBord, cam && cam.bord || [0, 0]); gl.uniform3fv(P.u.uFond, this.fond); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  dessiner(s, l, h, echelle) {
    const el = Math.max(16, Math.round(l * echelle)), eh = Math.max(16, Math.round(h * echelle))
    if (s.genre === 'un') return this.poserDirect(s.a, s.cam, null, l, h)
    this.preparerCibles(el, eh); const [a, b] = this.cibles.c
    if (s.genre === 'fondu') { this.poserDirect(s.a, s.camA, a.f, el, eh); this.poserDirect(s.b, s.camB, b.f, el, eh); this.composer(1, s.t, null, l, h) }
    else { this.vuProf = ''; this.poserRelief(s.a, s.cam, a.f, el, eh, s.proche); this.poserRelief(s.b, s.cam, b.f, el, eh, s.proche); this.composer(s.genre === 'plan' ? 2 : 0, s.t, s.cam, l, h, s.trous) }
  }
  /* relief de la vue à l'arrêt, calculé une seule fois : il sert à cacher les bateaux derrière ce qui est devant */
  reliefFixe(V, cam, l, h, proche, cle) { if (this.vuProf === cle) return; this.preparerCibles(l, h); this.poserRelief(V, cam, this.cibles.c[0].f, l, h, proche); this.vuProf = cle }
  bateaux(B, cam, l, h, t, proche, planches, nuit, temps) {
    const gl = this.gl, P = this.bateau || (this.bateau = this.faire(S_BATEAU)), u = P.u, [a, b] = this.cibles.c; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, l, h); gl.useProgram(P.p); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
    this.lier(u.uJ, 0, planches[0].t); this.lier(u.uS, 1, (planches[1] || planches[0]).t); this.lier(u.uPA, 2, a.p); this.lier(u.uPB, 3, b.p); gl.uniform1f(u.uNuit, planches[1] ? nuit : 0); gl.uniform1f(u.uPas, t); gl.uniform1f(u.uProche, proche); gl.uniform1f(u.uTemps, temps); gl.uniform2f(u.uEcran, l, h); gl.uniform2f(u.uTaille, planches[0].l, planches[0].h)
    gl.uniform3fv(u.uC, cam.p); gl.uniformMatrix3fv(u.uTc, false, cam.T); gl.uniform2f(u.uDemiC, cam.tx, cam.ty); gl.uniform4fv(u.uCadre, cam.cadre); gl.uniform2fv(u.uBord, cam.bord || [0, 0])
    for (const x of B) { gl.uniform3fv(u.uP, x.p); gl.uniform1f(u.uSol, x.p[2] - cam.p[2]); gl.uniform2fv(u.uM2, x.m); gl.uniform1f(u.uEau, x.eau); gl.uniform4f(u.uBoite, -x.m[0] / 2, -x.m[1] * .62, x.m[0] / 2, x.m[1] * (1 - x.eau)); gl.uniform4fv(u.uCaseA, x.A); gl.uniform4fv(u.uCaseB, x.B); gl.uniform1f(u.uMeler, x.meler); gl.uniform1f(u.uOp, x.o); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) }
    gl.disable(gl.BLEND)
  }
  lire(l, h) { const gl = this.gl, o = new Uint8Array(l * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, l, h, gl.RGBA, gl.UNSIGNED_BYTE, o); return o }
}
/* ------------------------------------------------------------------ film : de vraies images à angles serrés, lues une à une dans une vidéo
   Le visiteur n'a presque rien à calculer : la puce vidéo décode, la carte pose une image, ou deux images voisines à peine déplacées.
   Deux qualités : « bas » (légère, chargée en entier d'abord, toujours là) puis « haut » (nette, autour de l'endroit regardé). Fabrication : outils/faire_film.py */
const S_FILM = [TETE + `uniform usampler2D uProf; uniform ivec2 uGrille, uCase; uniform float uEch, uTrous; uniform mat3 uT, uTc; uniform vec3 uDC; uniform vec2 uDemi, uDemiC, uAire; uniform vec4 uCadre; out vec2 vUv; out float vVu;
float w; vec2 uv;
vec3 ou(ivec2 g) { w = float(texelFetch(uProf, uCase + g, 0).r) * uEch; uv = vec2(g) / vec2(uGrille - 1); vec2 e = 1. + .06 * (step(uv, vec2(0.)) + step(vec2(1.), uv)); return (uT * vec3(1., (uv.x * 2. - 1.) * uDemi.x * e.x, (1. - uv.y * 2.) * uDemi.y * e.y) + w * uDC) * uTc; }
void main() {
  ivec2 g = ivec2(gl_VertexID % uGrille.x, gl_VertexID / uGrille.x); vVu = 1.;
  if (uTrous > 0.) {                                             // surface étirée autour de ce point : l'image n'avait pas vu ce qui se découvre là. Mesure douce, nulle quand la caméra est sur la vraie vue
    vec3 c = ou(g); vec2 m = c.yz / c.x; float s = 0.; ivec2 d[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
    for (int k = 0; k < 4; k++) { ivec2 v = g + d[k]; if (any(lessThan(v, ivec2(1))) || any(greaterThanEqual(v, uGrille - 1))) continue; vec3 n = ou(v); s = max(s, length((n.yz / n.x - m) / uAire - vec2(d[k]) * vec2(1., -1.))); }
    vVu = 1. - smoothstep(.45, 1.1, s); if (uTrous > 1.5 && (any(equal(g, ivec2(0))) || any(equal(g, uGrille - 1)))) vVu = 0.;      // image clé un peu lointaine : son bord étiré s'efface devant l'autre
  }
  vec3 q = ou(g); vUv = uv; gl_Position = vec4(q.yz / uDemiC * uCadre.xy + uCadre.zw * q.x, q.x - .95 * min(w, 2. * q.x), q.x);
}`,
TETE + `uniform highp sampler2D uI, uC; uniform float uVif; uniform vec2 uPx; uniform float uOp; uniform vec2 uBord; uniform vec3 uFond; in vec2 vUv; in float vVu; out vec4 o;
void main() { vec2 b = smoothstep(vec2(0.), vec2(.16), min(vUv, 1. - vUv)); float l = texture(uI, vUv).r; if (uVif > .01) l = clamp(l + uVif * (l - .25 * (texture(uI, vUv + vec2(uPx.x, 0.)).r + texture(uI, vUv - vec2(uPx.x, 0.)).r + texture(uI, vUv + vec2(0., uPx.y)).r + texture(uI, vUv - vec2(0., uPx.y)).r)), 0., 1.); float y = (l * 255. - 16.) / 219.; vec2 k = (texture(uC, vUv).rg * 255. - 128.) / 224.; vec3 c = vec3(y + 1.5748 * k.y, 0., y + 1.8556 * k.x); c.g = (y - .2126 * c.r - .0722 * c.b) / .7152; o = vec4(mix(uFond, clamp(c, 0., 1.), mix(1., b.x, uBord.x) * mix(1., b.y, uBord.y)), uOp * vVu); }`]
/* changement d'heure : la seconde heure ne vient pas partout à la fois. Ce qui s'assombrit suit une ombre qui traverse le terrain ; les lampes s'éclairent à la fin, chacune à son moment. uHeure : avancement, part de l'image voisine, rang de cette image, lampes ou non */
const S_FILM_H = [S_FILM[0].replace('out vec2 vUv;', 'out vec2 vUv; out vec3 vM; uniform vec3 uOu;').replace('vUv = uv;', 'vUv = uv; vM = uOu + uT * vec3(1., (uv.x * 2. - 1.) * uDemi.x, (1. - uv.y * 2.) * uDemi.y) / max(w, .004);'),
S_FILM[1].replace('in vec2 vUv;', `uniform highp sampler2D uDe, uVers; uniform vec4 uHeure; uniform vec3 uFront; in vec3 vM; in vec2 vUv;
float doux5(highp sampler2D s) { vec2 p = 1.5 / vec2(textureSize(s, 0)); return .2 * (texture(s, vUv).r + texture(s, vUv + p).r + texture(s, vUv - p).r + texture(s, vUv + vec2(p.x, -p.y)).r + texture(s, vUv - vec2(p.x, -p.y)).r); }
float venue() {
  float t = uHeure.x, tt = smoothstep(0., 1., t), clair = smoothstep(.015, .09, doux5(uVers) - doux5(uDe)), f = clamp(.5 + dot(vM.xy, uFront.xy) - uFront.z, 0., 1.);
  float ombre = mix(smoothstep(0., 1., (t * 1.42 - f) / .42), tt, .45), lampe = uHeure.w > .5 ? smoothstep(0., .28, t - .62 - .06 * sin(vM.x * .9 + 1.) * cos(vM.y * .8 + vM.z * 1.3)) : tt, o = mix(ombre, lampe, clair);
  return uHeure.z < .5 ? o : uHeure.z < 1.5 ? o * (1. - uHeure.y) / max(1. - o * uHeure.y, 1e-4) : o * uHeure.y;
}`).replace('uOp * vVu', 'min(uOp, venue()) * vVu')]
/* le même film, en profondeur : petite image qui sert à cacher les bateaux derrière les arbres et la maison pendant qu'on tourne */
const S_FILM_P = [S_FILM[0].replace('out vec2 vUv;', 'out vec2 vUv; out float vW;').replace('vUv = uv;', 'vUv = uv; vW = w;'),
TETE + `uniform float uProche; in float vW; layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oP; void main() { float p = clamp(vW * uProche, 0., 1.) * 255.; oC = vec4(0.); oP = vec4(floor(p) / 255., fract(p), 1., 1.); }`]
/* rangement et relecture d'une image de film : paliers de la vidéo (BT.709, 16 à 235) */
/* une image nette abîmée au décodage (bas de l'image noir, vu une fois le 25/12) : écart de clarté moyen avec l'image légère du même endroit, sur 16 cases */
const S_TEMOIN = [`#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`, `#version 300 es
precision highp float; uniform sampler2D uA, uB; out vec4 o;
void main(){ vec2 c = floor(gl_FragCoord.xy); float a = 0., b = 0.; for (int i = 0; i < 144; i++) { vec2 u = (c + (vec2(float(i % 12), float(i / 12)) + .5) / 12.) / 4.; a += textureLod(uA, u, 0.).r; b += textureLod(uB, u, 0.).r; } if (abs(a - b) / 144. < 15.5 / 255.) discard; o = vec4(1.); }`]
const S_SERRER = [S_POSER[0], TETE + `uniform highp sampler2D uA; uniform float uMode; in vec2 vE; out vec4 o;
void main() { vec3 c = uMode > .5 ? texture(uA, vE).rgb : texelFetch(uA, ivec2(gl_FragCoord.xy), 0).rgb; float y = dot(c, vec3(.2126, .7152, .0722)); o = uMode > .5 ? vec4((128. + 224. * vec2((c.b - y) / 1.8556, (c.r - y) / 1.5748)) / 255., 0., 1.) : vec4((16. + 219. * y) / 255., 0., 0., 1.); }`]
class Film {
  static possible() { return typeof VideoDecoder === 'function' && typeof EncodedVideoChunk === 'function' && typeof DecompressionStream === 'function' }
  constructor(G, dossier, cle, F, o) {
    Object.assign(this, { G, dossier, cle, F, n: F.n, ferme: F.ferme, g: F.groupe, o }); this.a = 0; this.v = 0; this.erreurs = 0; this.bons = 0; this.recu = 0; this.enRoute = 0; this.fonte = 0; this.mort = false; this.reveil = () => {}; this.vite0 = o.vite; this.leger0 = o.leger; this.cran = this.refus = 0; this.patience = 2
    this.cam = i => ({ p: [F.p[i * 3], F.p[i * 3 + 1], F.p[i * 3 + 2]], l: F.l[i], t: F.t[i], c: F.c ? F.c[i] : F.champ })
    this.couches = Object.entries(F.couches).map(([nom, c]) => { const D = []; let k = 0; for (let i = 0; i < c.images.length; i++) { if (i % c.par === 0) k = 0; D.push(k); k += c.images[i] } return { nom, ...c, pas: c.pas || 1, debut: D, blocs: new Map(), demandes: new Set(), tex: new Map(), max: 0, d: null, tache: null, file: [], cles: 0, tetes: new Map(), octets: c.l * c.h * 1.5 } })
    this.bas = this.couches.find(c => c.nom === 'bas'); this.haut = this.couches.find(c => c.nom === 'haut'); this.parts = F.prof.parts || 1; this.profs = []
  }
  /* mémoire de la carte partagée entre les deux qualités. Si elle tient, toute la qualité légère reste sur la carte : tourner, même très vite, ne demande alors plus aucun décodage */
  doter(octets) { const g = this.g, nb = Math.ceil(this.n / this.bas.pas), b = nb * this.bas.octets <= .62 * octets ? nb : Math.min(nb, g / this.bas.pas * 6); this.bas.max = b; const H = this.haut; if (!H) return
    const r = Math.floor((octets - b * this.bas.octets) / H.octets), K = Math.ceil(this.n / g); H.cles = this.ferme && H.pas === 1 && r >= K + 2 * g ? K : 0; H.max = Math.min(K * g, H.cles + Math.max(H.cles ? 2 : 3, Math.floor((r - H.cles) / g)) * g) }      // cles : les images clés de tout le tour ont leur place réservée
  index(i) { return this.ferme ? ((i % this.n) + this.n) % this.n : borne(i, 0, this.n - 1) }
  ecart(i, a) { let d = i - a; if (this.ferme) d = ((d + this.n / 2) % this.n + this.n) % this.n - this.n / 2; return d }
  /* ---- réseau */
  charger() {
    if (this.mort) return; const cede = this.laisse = this.cede()      // pendant un vol, ses images nettes passent avant celles des autres films
    if (this.jumeau && (!this.prof || this.profs.length < this.parts)) { const J = this.jumeau(); if (!J) { this.erreurs = 9; return this.tomber(new Error('relief du jour absent : ' + this.cle)) } J.presse = true; if (J.profs.length < J.parts && !J.profEnRoute) { J.profEnRoute = true; J.lireRelief().then(() => { this.manques = 0 }, e => { this.manques = (this.manques || 0) + 1; setTimeout(() => { J.profEnRoute = false; if (this.manques > (/absent/.test(e.message) || !Film.vu ? 3 : 12)) { this.erreurs = 9; this.tomber(e) } else this.vivre() }, Math.min(8000, 700 * this.manques)) }) } this.profs = J.profs; this.prof = J.prof }
    else if (this.profs.length < this.parts && !this.profEnRoute) { this.profEnRoute = true; this.lireRelief().then(() => { this.manques = 0 }, e => { this.manques = (this.manques || 0) + 1; setTimeout(() => { this.profEnRoute = false; if (this.manques > (/absent/.test(e.message) ? 3 : 12)) this.tomber(e); else this.vivre() }, Math.min(8000, 700 * this.manques)) }) }
    const L = [], file = !!this.haut && !!this.haut.cles && !this.sansPlage && Math.abs(this.v) > this.o.vite; for (const c of this.couches) c.fichiers.forEach((o, k) => { if (c.demandes.has(k) || c.blocs.has(k) || (cede || this.profs.length < this.parts) && c !== this.bas) return; const m = (k + .5) * c.par * c.pas, d = Math.max(0, Math.abs(this.ecart(m, this.a)) - c.par * c.pas / 2) * (this.ecart(m, this.a) * this.v < 0 ? 1.6 : 1), pres = d < (c === this.bas ? 48 : 16); if (c !== this.bas && (!pres || file) && this.economie) return; L.push([d / this.n + (c === this.bas ? (pres ? 0 : 1) : (pres && !file ? .5 : 2)), c, k, o]) })
    const H = this.haut; if (H && H.cles && !cede && !this.sansPlage && this.profs.length >= this.parts && (!this.economie || this.o.telephone && !this.enVue)) for (let x = 0; x < H.cles; x++) { const q = x * this.g, k = Math.floor(q / H.par); if (!H.tetes.has(x) && !H.blocs.has(k) && !H.demandes.has(k)) L.push([Math.abs(this.ecart(q, this.a + this.v * .3)) / this.n + (Math.abs(this.v) > this.o.vite ? .4 : 1.5), H, k, 0, x]) }
    L.sort((x, y) => x[0] - y[0]); for (const [, c, k, , x] of L) { if (this.enRoute >= (this.o.telephone ? 3 : 4)) break; this.enRoute++; if (c.demandes.has(k)) { this.enRoute--; continue } c.demandes.add(k); const q = x * this.g, T = x === undefined && c.par === this.g && !this.sansPlage && c.tetes.get(k), plage = x !== undefined ? c.debut[q] + '-' + (c.debut[q] + c.images[q] - 1) : T ? T.length + '-' : ''
      fetch(`${this.dossier}/${this.cle}.${c.nom}.${String(k).padStart(2, '0')}.h264`, plage ? { headers: { Range: 'bytes=' + plage } } : undefined).then(r => { if (!r.ok) throw new Error('film absent : ' + this.cle + ' ' + r.status); return r.arrayBuffer().then(b => this.classer(c, k, x, T, new Uint8Array(b), r.status === 206)) }).then(() => { this.pannes = 0; Film.vu = true }, e => { if (plage && ++this.refus > 2) this.sansPlage = true; this.pannes = (this.pannes || 0) + 1; if (this.jumeau && !this.recu && this.pannes > (/absent/.test(e.message) || !Film.vu ? 5 : 20)) { this.erreurs = 9; return this.tomber(e) } return new Promise(f => setTimeout(f, Math.min(8000, 700 * this.pannes))).then(() => { if (this.pannes > (/absent/.test(e.message) || !Film.vu ? 12 : 60)) this.tomber(e) }) }).then(() => { this.enRoute--; c.demandes.delete(k); this.vivre(); if (!this.enRoute && !this.mort) this.reveil() }) }
  }
  /* octets reçus : fichier entier, image clé seule (x), ou suite d'un fichier dont on avait déjà la clé (T). Une plage mal servie : on revient aux fichiers entiers */
  classer(c, k, x, T, b, partiel) {
    this.recu += b.length; if (partiel && x !== undefined) { if (b.length === c.images[x * this.g]) c.tetes.set(x, b); else this.sansPlage = true; return }
    if (partiel) { if (!T || T.length + b.length !== c.fichiers[k]) { this.sansPlage = true; return } const B = new Uint8Array(c.fichiers[k]); B.set(T); B.set(b, T.length); b = B }
    c.blocs.set(k, b); const m = c.par * c.pas / this.g; for (let i = Math.floor(k * m); i < (k + 1) * m; i++) c.tetes.delete(i)
  }
  flou() { const c = this.haut; return !!c && !c.blocs.has(Math.floor(this.index(Math.round(this.a)) / c.pas / c.par)) }
  cede() { const V = this.o.vol && this.o.vol(); return !!(V && V !== this && !V.mort && !V.complet() || this.dort && this.o.attendu(this)) }
  complet() { return this.profs.length >= this.parts && this.couches.every(c => c.blocs.size === c.fichiers.length) }
  async lireRelief() {
    for (let m = this.profs.length; m < this.parts; m++) { while (m && !this.mort && !this.presse && this.bas.blocs.size < this.bas.fichiers.length) await new Promise(f => setTimeout(f, 150)); if (this.mort) return; const Z = await this.lireMorceau(m); this.profs[m] = Z; if (!m) this.prof = Z; this.reveil() }
    this.profEnRoute = false
  }
  async lireMorceau(m) {
    const P = this.F.prof, r = await fetch(`${this.dossier}/${this.cle}.prof${m ? '.' + m : ''}.bin`); if (!r.ok) throw new Error('relief absent : ' + this.cle); const o = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), { l, h } = P, n = Math.ceil((this.n - m) / this.parts), t = l * h * n, C = Math.floor(Math.min(4096, this.G.gl.getParameter(this.G.gl.MAX_TEXTURE_SIZE)) / l), R = Math.ceil(n / C), W = C * l, q = new Uint16Array(W * h), T = this.G.planche(W, R * h)
    for (let k = 0, i = 0; k < n; k++) {
      const x0 = (k % C) * l; for (let y = 0; y < h; y++) { let j = y * W + x0; for (let x = 0; x < l; x++, i++, j++) { const u = o[i] | o[i + t] << 8; q[j] = (u >>> 1 ^ -(u & 1)) + (x ? q[j - 1] : 0) + (y ? q[j - W] : 0) - (x && y ? q[j - W - 1] : 0) } }
      if (k % C === C - 1 || k === n - 1) { if (this.mort || this.G.gl.isContextLost()) break; this.G.bande(T, Math.floor(k / C) * h, h, q) }
      if (k % 4 === 3) await new Promise(f => setTimeout(f))
    }
    return { ...T, C, gl: l, gh: h, ech: P.ech }
  }
  /* ---- décodage : un groupe à la fois par qualité */
  decodeur(c) {
    if (c.d && c.d.state === 'configured') return c.d; const d = c.d = new VideoDecoder({ output: f => { c.vu = performance.now(); c.file.push(f); if (!this.versement) this.versement = requestAnimationFrame(() => this.verser()) }, error: e => { if (c.d === d) c.d = null; this.tomber(e) } })
    d.configure({ codec: c.codec, codedWidth: c.l, codedHeight: c.h, optimizeForLatency: true }); return d
  }
  /* les images décodées partent vers la carte une à une, une par rafraîchissement d'écran : jamais huit d'un coup, donc pas d'à-coup */
  verser() {
    this.versement = 0; let reste = 0
    for (const c of this.couches) { const n = c === this.bas ? 3 : Math.max(1, Math.ceil(c.file.length / 4)); for (let k = 0; k < n && c.file.length; k++) { const f = c.file.shift(); c.vu = performance.now(); try { this.poser(c, f) } catch (e) { this.tomber(e) } finally { f.close() } } reste += c.file.length }
    if (reste && !this.mort) this.versement = requestAnimationFrame(() => this.verser())
  }
  /* un incident isolé s'oublie après trente groupes bien décodés : seuls des incidents rapprochés font renoncer au film */
  tomber(e) { this.erreurs++; this.bons = 0; for (const c of this.couches) c.tache = null; if (this.erreurs > 3 && !this.mort) { this.mort = true; this.fin && this.fin(e) } else setTimeout(() => this.vivre(), 60) }
  poser(c, f) {
    if (this.mort || this.G.gl.isContextLost()) return; const i = Math.round(f.timestamp / 1000); if (c.tex.has(i)) return
    let t = c.tex.size < c.max && this.G.reprendre(c.l, c.h); if (!t && c.tex.size >= c.max) { let pire = -1, d0 = -1; const utiles = new Set(this.voulus(c)); for (const k of c.tex.keys()) { const d = Math.abs(this.ecart(k, this.a)) * (this.ecart(k, this.a) * this.v < 0 ? 1.5 : 1) + (utiles.has(Math.floor(k / this.g)) ? 0 : 1e4); if (d > d0 && !(c.cles && k % this.g === 0)) { d0 = d; pire = k } } t = c.tex.get(pire); c.tex.delete(pire) }
    let ok = false; if (!this.G.parToile) try { t = this.G.serrer(t, f, c.l, c.h); ok = true } catch (e) { this.G.parToile = true }
    if (!ok) { const o = c.toile ||= Object.assign(document.createElement('canvas'), { width: c.l, height: c.h }); (c.x ||= o.getContext('2d', { alpha: false })).drawImage(f, 0, 0, c.l, c.h); t = this.G.serrer(t, o, c.l, c.h) }      // navigateur qui n'envoie pas une image vidéo directement à la carte
    c.tex.set(i, t); this.pretes = (this.pretes || 0) + 1; this.reveil(); if (c === this.haut) this.verifier(c, i, t)
  }
  /* image nette qui ne ressemble pas à sa version légère : on jette le paquet et on le décode de nouveau, avec un décodeur neuf. Deux fois au plus par image */
  verifier(c, i, t) {
    const L = this.bas, l = L && L !== c && L.tex.get(i); if (!l) return; this.vus = (this.vus || 0) + 1
    this.G.comparer(t.y, l.y, mal => {
      if (!mal || this.mort || c.tex.get(i) !== t || L.tex.get(i) !== l) return; const E = this.essais ||= new Map(), n = E.get(i) || 0; if (n > 1) return; E.set(i, n + 1); this.abimees = (this.abimees || 0) + 1
      const k = Math.floor(i / this.g) * this.g, jeter = (C, s) => { for (let q = k; q < k + this.g; q += s) { const x = C.tex.get(q); if (x) { C.tex.delete(q); this.G.rendre(C.l, C.h, [x]) } } const d = C.d; C.d = null; C.tache = null; for (const f of C.file.splice(0)) f.close(); if (d) d.jete = true; try { d && d.state !== 'closed' && d.close() } catch (x) {} }
      jeter(c, 1); if (n) jeter(L, L.pas); this.vivre(); this.reveil()
    })
  }
  /* groupes voulus, du plus pressé au moins pressé : ici, puis devant selon la vitesse, puis juste derrière */
  voulus(c) {
    if (c === this.bas && c.max * c.pas >= this.n) { if (c.tex.size * c.pas >= this.n) return []; const s = this.v < 0 ? -1 : 1; return Array.from({ length: Math.ceil(this.n / this.g) }, (_, k) => { const d = this.ecart((k + .5) * this.g, this.a); return [Math.abs(d) * (d * s < 0 ? 1.5 : 1), k] }).sort((x, y) => x[0] - y[0]).map(x => x[1]) }
    const g = this.g, N = Math.ceil(this.n / g), k0 = Math.floor(this.index(Math.floor(this.a)) / g), r = (this.index(Math.floor(this.a)) % g + this.a % 1) / g, s = this.v ? Math.sign(this.v) : r > .5 ? 1 : -1, place = Math.floor((c.max - c.cles) * (this.leger(c) ? 2 : c.pas) / g), devant = Math.min(place - 1, Math.ceil(Math.abs(this.v) * .3 / g) + 1), L = [k0]; for (let e = 1; e <= devant; e++) L.push(k0 + s * e); if (L.length < place) L.push(k0 - s)
    const vus = new Set(), R = []; for (let k of L) { if (this.ferme) k = ((k % N) + N) % N; else if (k < 0 || k >= N) continue; if (!vus.has(k)) { vus.add(k); R.push(k) } } return R
  }
  /* en tournant plus vite, la couche nette saute ses images d'appoint : moitié moins à décoder, même vitesse à l'écran */
  leger(c) { return !!c.ordre && Math.abs(this.v) > this.o.leger }
  decoder(c) {
    if (c.tache || this.mort) return; const g = this.g, leger = this.leger(c), saut = leger ? 2 : c.pas; if (c === this.haut && Math.abs(this.v) > this.o.vite) return this.cercler(c)
    for (const k of this.voulus(c)) {
      const a = k * g, b = Math.min(this.n, a + g); let manque = false; for (let i = a; i < b; i += saut) if (!c.tex.has(i)) manque = true; if (!manque || c.file.some(f => { const i = Math.round(f.timestamp / 1000); return i >= a && i < b })) continue; const q = a / c.pas, B = c.blocs.get(Math.floor(q / c.par)); if (!B) continue
      if (this.o.doux && this.o.doux(this, c)) { const m = performance.now(); if (m < (this.G.porte || 0)) return; this.G.porte = m + (c === this.haut ? 40 : 24) }      // pendant un vol, deux films se préparent : un paquet d'images à la fois, sinon l'écran saute
      const M = []; for (let x = 0; x < Math.ceil((b - a) / c.pas); x++) { const o = c.ordre ? c.ordre[x] : x; if (leger && o % 2) continue; M.push({ type: x ? 'delta' : 'key', timestamp: (a + o * c.pas) * 1000, data: B.subarray(c.debut[q + x], c.debut[q + x] + c.images[q + x]) }) } return this.lancer(c, M)
    }
    this.cercler(c)
  }
  lancer(c, M) {
    let d; try { d = this.decodeur(c); for (const m of M) d.decode(new EncodedVideoChunk(m)) } catch (e) { c.d = null; this.tomber(e); return }
    const t = c.tache = d.flush().then(() => { if (c.tache === t) { c.tache = null; if (++this.bons > 30) { this.bons = 0; this.erreurs = 0 } this.vivre() } }, e => { if (d.jete) return; if (c.tache === t) c.tache = null; if (c.d === d) c.d = null; if (!this.mort) this.tomber(e) }); this.veiller(c, t)      // jete : décodeur fermé exprès par la vérification, ce n'est pas une panne
  }
  /* images clés du tour entier, décodées une seule fois puis gardées : même très vite, une vraie image nette est toujours à 3 degrés au plus. D'abord celles qui arrivent devant */
  cercler(c) {
    if (!c.cles || this.o.doux && this.o.doux(this, c)) return; const n = this.n, s = this.v < 0 ? -1 : 1, d = this.a + this.v * .06, L = []
    for (let k = 0; k < c.cles; k++) { const i = k * this.g; if (c.tex.has(i) || c.file.some(f => Math.round(f.timestamp / 1000) === i)) continue; const B = c.blocs.get(Math.floor(i / c.par)), data = B ? B.subarray(c.debut[i], c.debut[i] + c.images[i]) : c.tetes.get(k); if (data) L.push([(((i - d) * s) % n + n) % n, { type: 'key', timestamp: i * 1000, data }]) }
    if (L.length) this.lancer(c, L.sort((x, y) => x[0] - y[0]).slice(0, Math.abs(this.v) > this.o.vite ? 8 : 4).map(x => x[1]))
  }
  /* décodeur muet : on le remplace, puis on renonce au film */
  veiller(c, t) { const m = c.vu = performance.now(); setTimeout(() => { if (c.tache !== t || this.mort) return; if (document.hidden || c.vu > m) return this.veiller(c, t); const d = c.d; c.d = null; try { d && d.close() } catch (e) {} this.tomber(new Error('décodeur muet')) }, 4000) }
  vivre() { if (this.mort) return; this.charger(); if (this.dort) return; if (this.haut) this.decoder(this.haut); this.decoder(this.bas) }
  suivre(a, v) { const m = performance.now(); if (Math.abs(v) > this.o.leger) this.hate = m; if (v) this.rapide = m - (this.hate || -1e9) < 900; this.dort = false; this.a = a; this.v = v; this.vivre() }      // rapide : on tourne vite, ou on vient de ralentir. À l'arrêt, l'image clé reste jusqu'à l'arrivée de la vraie image
  /* ---- images disponibles pour l'endroit a */
  bornes(a) { const i = Math.floor(a + 1e-4), f = a - i; return f < .004 ? [this.index(i), this.index(i), 0] : [this.index(i), this.index(i + 1), f] }
  relu(i) { return !!this.profs[i % this.parts] }
  /* les deux images prêtes qui encadrent l'endroit a dans une couche : au plus serré, sinon une sur deux */
  appui(c, a) {
    for (const p of [...(c.ordre ? [1, 2] : [c.pas]), ...(c.cles && this.rapide ? [this.g] : [])]) { const k = Math.floor((a + 1e-4) / p) * p, f = (a - k) / p, i = this.index(k); if (!c.tex.has(i) || !this.relu(i)) continue; if (f * p < .004) return [i, i, 0]; const j = this.index(k + p); if (c.tex.has(j) && this.relu(j)) return [i, j, f, p > c.pas && p === this.g] }
    return null
  }
  a2(c, a) { return !!this.appui(c, a) }
  /* appareil qui peine : les images serrées ne se décodent plus qu'en mouvement lent. Elles reviennent après « patience » secondes de mouvement fluide ; si cela fait de nouveau ralentir, on attend deux fois plus longtemps.
     base : cadence normale de l'écran (un téléphone en économie d'énergie dessine 30 fois par seconde sans peiner) */
  menager(ms) {
    if (ms > 200) return; this.base = Math.min(ms, (this.base || 16.7) * 1.003); const lent = ms > Math.max(21, 1.35 * this.base); this.lents = (this.lents || 0) * .93 + (lent ? .07 : 0); this.aise = lent ? Math.max(0, (this.aise || 0) - .1) : (this.aise || 0) + ms / 1000
    if (this.lents > .3 && this.cran < 4) { if (this.montee) this.patience = Math.min(60, this.patience * 2); this.montee = false; this.cran++; this.lents = this.aise = 0 }
    else if (this.cran && this.aise > this.patience) { this.cran--; this.montee = true; this.lents = this.aise = 0 }
    else if (this.montee && this.aise > 8) { this.montee = false; this.patience = 2 }
    this.o.vite = this.vite0 * .6 ** this.cran; this.o.leger = this.leger0 * .6 ** this.cran
  }
  /* assez d'images nettes devant soi pour ne pas retomber aussitôt : les prochaines images serrées, ou les clés d'un demi-tour */
  suite(a) {
    const v = Math.abs(this.v), s = Math.sign(this.v), H = this.haut; if (v < 2) return true
    const la = (p, n) => { for (let e = 1; e <= n; e++) { const i = Math.floor(a) + s * e; if (!this.ferme && (i < 0 || i >= this.n)) break; if (i % p === 0 && !H.tex.has(this.index(i))) return false } return true }
    return la(this.leger(H) ? 2 : 1, Math.min(this.g, Math.ceil(v * .12))) || !!H.cles && this.rapide && la(this.g, this.n / 2)
  }
  peut(a) { return !!this.prof && this.couches.some(c => this.a2(c, a)) }
  prete(a, b) { if (!this.prof) return false; for (let i = Math.floor(a); i <= Math.ceil(b); i++) if (!this.couches.some(c => this.appui(c, i))) return false; return true }
  chargee(a, b) { const c = this.bas; if (!this.prof) return false; for (let i = Math.floor(a); i <= Math.ceil(b); i++) if (!c.blocs.has(Math.floor(this.index(i) / c.pas / c.par))) return false; return true }
  proche(a) { let m = null, d0 = 1e9; for (const c of this.couches) for (const k of c.tex.keys()) { if (!this.relu(k)) continue; const d = Math.abs(this.ecart(k, a)); if (d < d0) { d0 = d; m = [c, k] } } return m && this.prof ? [...m, d0] : null }
  /* la caméra suit une courbe douce qui passe par les vraies vues (Catmull-Rom) : en ligne droite, elle changerait de direction à chaque vue */
  regard(a) {
    const [i, j, f] = this.bornes(a), A = this.cam(i), B = this.cam(j); if (i === j) return A; const Z = this.cam(this.index(i - 1)), D = this.cam(this.index(j + 1)), f2 = f * f, f3 = f2 * f, w = [(-f3 + 2 * f2 - f) / 2, (3 * f3 - 5 * f2 + 2) / 2, (-3 * f3 + 4 * f2 + f) / 2, (f3 - f2) / 2], c = (z, x, y, d) => w[0] * z + w[1] * x + w[2] * y + w[3] * d
    return { p: A.p.map((x, k) => c(Z.p[k], x, B.p[k], D.p[k])), l: A.l + c(tour360(Z.l - A.l), 0, tour360(B.l - A.l), tour360(D.l - A.l)), t: c(Z.t, A.t, B.t, D.t), c: c(Z.c, A.c, B.c, D.c) }
  }
  /* ---- dessin, droit sur l'écran */
  /* relief de l'image la plus proche, vu de la caméra du moment, dans une petite image à part */
  relief(a, cam, l, h, proche) {
    const G = this.G, gl = G.gl, P = G.filmP || (G.filmP = G.faire(S_FILM_P)); G.preparerCibles(l, h); G.vuProf = ''; const f = G.cibles.c[0].f; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, l, h); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(P.p); gl.uniform1f(P.u.uProche, proche); this.une(this.bas, this.index(Math.round(a / this.bas.pas) * this.bas.pas), cam, 1, P); gl.disable(gl.DEPTH_TEST)
  }
  /* trous : vrai = laisse transparent ce que cette image ne voyait pas (surface étirée derrière un arbre, un mur) */
  une(c, i, cam, op, Q, trous) {
    const G = this.G, gl = G.gl, V = !Q && this.venue, i0 = V && this.index(Math.round(i / this.bas.pas) * this.bas.pas), de = V && V.de.bas.tex.get(i0), vers = V && this.bas.tex.get(i0), P = Q || (de && vers ? G.filmH ||= G.faire(S_FILM_H) : G.film || (G.film = G.faire(S_FILM))), u = P.u, K = this.cam(i), Z = this.profs[i % this.parts], q = Math.floor(i / this.parts), tx = Math.tan(K.c / 2 * RAD); gl.useProgram(P.p); if (!Q) { const x = c.tex.get(i); G.lier(u.uI, 0, x.y); G.lier(u.uC, 2, x.c) } G.lier(u.uProf, 1, Z.t)
    gl.uniform2i(u.uGrille, Z.gl, Z.gh); gl.uniform2i(u.uCase, (q % Z.C) * Z.gl, Math.floor(q / Z.C) * Z.gh); gl.uniform1f(u.uEch, Z.ech); gl.uniformMatrix3fv(u.uT, false, axes(K.l, K.t)); gl.uniformMatrix3fv(u.uTc, false, cam.T); gl.uniform3f(u.uDC, K.p[0] - cam.p[0], K.p[1] - cam.p[1], K.p[2] - cam.p[2])
    gl.uniform2f(u.uDemi, tx, tx * c.h / c.l); gl.uniform2f(u.uDemiC, cam.tx, cam.ty); gl.uniform4fv(u.uCadre, cam.cadre); if (!Q) { gl.uniform1f(u.uTrous, +trous || 0); gl.uniform2f(u.uAire, 2 * tx / (Z.gl - 1), 2 * tx * c.h / c.l / (Z.gh - 1)); gl.uniform1f(u.uOp, op); if (P === G.filmH) { G.lier(u.uDe, 3, de.y); G.lier(u.uVers, 4, vers.y); gl.uniform3f(u.uOu, ...K.p); gl.uniform4f(u.uHeure, V.t, V.part || 0, V.rang || 0, +V.lampes); gl.uniform3fv(u.uFront, V.front); if (op < 1) gl.uniform1f(u.uOp, 1) } gl.uniform1f(u.uVif, this.vif || 0); gl.uniform2f(u.uPx, 1 / c.l, 1 / c.h); gl.uniform2fv(u.uBord, cam.bord || [0, 0]); gl.uniform3fv(u.uFond, G.fond) }
    const g = G.grille(Z.gl, Z.gh); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.b); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0)
  }
  /* deux images voisines : chacune comble ce que l'autre ne voyait pas, et ce qui est devant cache ce qui est derrière */
  paire(c, a, cam, op) {
    const gl = this.G.gl, R = this.appui(c, a), f = R[2], cle = R[3], [i, j] = cle && f < .5 ? [R[1], R[0]] : R, t = cle ? 1 : lisse(.12, .88, f), neuf = () => { gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT) }; gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); neuf(); this.vif = c === this.haut ? .4 * t * (1 - t) : 0      // deux photos fondues s'adoucissent : on rend juste ce qui se perd, pour que la netteté ne batte pas à chaque photo
    const calque = (k, o, trous) => { if (o <= 0) return; if (o < 1) { gl.colorMask(false, false, false, false); this.une(c, k, cam, 1); gl.colorMask(true, true, true, true) } this.une(c, k, cam, o, null, trous) }      // le relief d'abord : une seule couche de couleur par point
    const V = this.venue; if (V) { V.part = t; V.rang = 0 }
    if (i === j) calque(i, op); else if (op < 1) { if (V) V.rang = 1; calque(i, op * (1 - t) / (1 - op * t)); neuf(); if (V) V.rang = 2; calque(j, op * t) } else { const b = cle && this.appui(this.bas, a); if (b) this.une(this.bas, b[b[2] < .5 ? 0 : 1], cam, 1); else calque(j, 1); neuf(); calque(i, 1, cle ? 2 : 1); if (t > 0) { neuf(); calque(j, cle ? 1 : Math.min(t, .9999), cle ? 2 : 1) } } this.vif = 0; this.vu = cle ? this.g : c === this.haut ? 1 : 0      // clé : la plus proche tient l'image, l'autre bouche ses trous, l'image légère reste dessous. Aucun fondu, donc aucun flou, et jamais de noir
    gl.disable(gl.DEPTH_TEST)
  }
  dessiner(a, cam, L, H, dt) {
    const gl = this.G.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, L, H); gl.disable(gl.DEPTH_TEST); gl.clearColor(...this.G.fond, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE)
    const b = this.a2(this.bas, a), la = !!this.haut && this.a2(this.haut, a); if (!la) this.manque = true; else if (this.manque && (!b || this.suite(a))) this.manque = false; const h = la && !(this.manque && b); this.fonte = h ? (b && this.fonte < 1 ? Math.min(1, this.fonte + dt / .14) : 1) : 0; this.nette = h && this.fonte >= 1
    if (b && this.fonte < 1) this.paire(this.bas, a, cam, 1); if (h) this.paire(this.haut, a, cam, this.fonte); if (!b && !h) { const m = this.proche(a); if (m) this.une(m[0], m[1], cam, 1) } gl.disable(gl.BLEND); return h && this.fonte < 1
  }
  fermer() { this.mort = true; for (const c of this.couches) { for (const f of c.file.splice(0)) f.close(); try { if (c.d && c.d.state !== 'closed') c.d.close() } catch (e) {} c.d = null } }
  oublier() { for (const c of this.couches) c.tex.clear(); this.prof = null; this.profs = []; this.profEnRoute = false }      // carte graphique perdue : les textures n'existent plus
  bilan() { return { recuMo: +(this.recu / 1e6).toFixed(1), enRoute: this.enRoute, textures: this.couches.map(c => c.nom + ' ' + c.tex.size + '/' + c.max + ', fichiers ' + c.blocs.size + '/' + c.fichiers.length), erreurs: this.erreurs, nette: this.nette, vite: +(this.o.vite / this.n).toFixed(2), cran: this.cran, vu: this.vu, vus: this.vus || 0, abimees: this.abimees || 0, cles: this.haut ? [...this.haut.tex.keys()].filter(i => i % this.g === 0).length + '/' + this.haut.cles : '', plages: !this.sansPlage, carteMo: +(this.couches.reduce((s, c) => s + c.tex.size * c.octets, 0) / 1e6).toFixed(0) } }
}
/* repli sans WebGL2 : les mêmes images, simplement fondues */
class Peintre2D {
  constructor(toile) { this.x = toile.getContext('2d', { alpha: false }); this.relief = false }
  image(im) { return { t: im, l: im.width, h: im.height, octets: im.width * im.height * 4 } }
  profondeur() { return { octets: 0 } }
  liberer(x) { if (x.t && x.t.close) x.t.close() }
  une(V, cam, l, h, op) {
    if (!V.length || op <= 0) return
    const f = cam.T, x = this.x; let m = V[0], c0 = -2; for (const k of V) { const c = k.v.T[0] * f[0] + k.v.T[1] * f[1] + k.v.T[2] * f[2]; if (c > c0) { c0 = c; m = k } }      // l'image la plus en face
    const d = vers(cam.T, [m.v.T[0], m.v.T[1], m.v.T[2]]), k = l * cam.cadre[0] / (2 * cam.tx), kv = h * cam.cadre[1] / (2 * cam.ty), g = m.v.point.rond ? Math.max(1, l / (2 * m.v.tx * k), h / (2 * m.v.ty * kv)) : 1, L = 2 * m.v.tx * k * g, H = 2 * m.v.ty * kv * g; let cx = l / 2 * (1 + cam.cadre[2]) + d[1] / Math.max(.2, d[0]) * k, cy = h / 2 * (1 - cam.cadre[3]) - d[2] / Math.max(.2, d[0]) * kv
    if (m.v.point.rond) { cx = borne(cx, l - L / 2, L / 2); cy = borne(cy, h - H / 2, H / 2) }      // dans une place, une seule image couvre l'écran : cadrage approché
    const pose = (im, o) => { x.globalAlpha = o; x.drawImage(im.t, cx - L / 2, cy - H / 2, L, H) }; pose(m.im.a, op); if (m.im.b && m.im.m > 0) pose(m.im.b, op * m.im.m); x.globalAlpha = 1
  }
  dessiner(s, l, h) {
    const x = this.x; x.fillStyle = '#060a14'; x.fillRect(0, 0, l, h)
    if (s.genre === 'un') return this.une(s.a, s.cam, l, h, 1)
    const t = lisse(.2, .8, s.t), A = s.a.length ? 1 : 0
    const propre = V => s.genre === 'fondu' ? null : V.length === 1 ? { ...s.cam, T: V[0].v.T } : s.cam
    this.une(s.a, propre(s.a) || s.camA, l, h, 1); this.une(s.b, propre(s.b) || s.camB, l, h, A ? t : 1)
  }
}

/* ------------------------------------------------------------------ la visite */
const OFFRE = 1.5, AMORCE = 14, MARGE = 8, ALLURE = 36      // descente au doigt : secondes où elle part doucement, le temps que le visiteur prenne la main s'il veut ; images parcourues toutes seules quand la main passe au visiteur, pour montrer le mouvement ; images avant le jardin où l'on y va tout seul ; allure la plus vive, en images par seconde
class Visite {
  constructor(toile, options = {}) {
    const M = manifeste; if (!M) throw new Error('Charger visite.js avant de démarrer')
    const o = this.o = { dossier: '.', gestes: toile, telephone: matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 820, echelle: 0, avantPremiere: 2.4e6, repli: false, ouverture: true, ...options }
    Object.assign(o, { memoire: o.memoire || (o.telephone ? 130e6 : 380e6), reserve: o.reserve || (o.telephone ? 40e6 : 160e6), plafond: o.plafond || (o.telephone ? 25e6 : Infinity), travail: o.travail || (o.telephone ? 1.25e6 : 2.8e6) })      // travail : pixels des images intermédiaires, comptées dans la mémoire
    this.M = M; this.toile = toile; this.ecoute = {}; this.calme = matchMedia('(prefers-reduced-motion:reduce)').matches; this.fini = new AbortController(); this.bute = null; this.roueT = 0; this.force = this.egal = this.egalT = 0; this.traine = false; this.sourd = 0; this.muet = 0; this.finSourd = 0
    this.vues = {}; this.points = {}
    for (const [n, p] of Object.entries(M.points)) { const P = this.points[n] = { nom: n, zone: p.z, piece: p.piece, p: p.p, vues: [], liens: [] }; for (const k of p.v.slice(0, VUES_MAX)) { const v = M.vues[k], t = v.n || v.b, tx = Math.tan(v.c / 2 * RAD); P.vues.push(this.vues[k] = { nom: k, zone: p.z, p: p.p, l: v.l, t: v.t, T: axes(v.l, v.t), tx, ty: tx * t[1] / t[0], o: v.o, ech: v.p ? v.p[2] : 0, gl: v.p ? v.p[0] : 0, gh: v.p ? v.p[1] : 0, point: P, tailles: v.s || {}, grande: t, base: v.b }) } P.rond = P.vues.length > 1 }
    for (const [a, b, fondu, trous, sol] of M.chemins) { const A = this.points[a], B = this.points[b], s = sol || []; A.liens.push({ vers: B, porte: !!fondu, trous, sol: s[0] }); B.liens.push({ vers: A, porte: !!fondu, trous, sol: s[1] }) }      // trous : en % de l'image, tous les 45 degrés de regard ; sol : jusqu'où l'on voit le sol dans cette direction, en mètres
    if (M.entree && !this.points[M.entree.point]) M.entree = null
    /* parcours : « tour » (fermé) et, s'il existe, « balade » (un chemin, avec un début et une fin). coupes : passages i -> i + 1 à faire en fondu */
    /* deux cadres possibles : images couchées, et, si elles existent (M.haut), images debout pour un téléphone tenu droit */
    const faire = D => { const R = {}; for (const [nom, c] of Object.entries(D)) { if (!c) continue; const C = R[nom] = { nom, points: c.points.map(n => this.points[n]), n: c.points.length, ferme: !!c.ferme, coupes: new Set(c.fondus || []), boite: c.boite || [0, 0, 1, 1], marge: c.marge, large: c.large, proche: c.proche || 4, a: 0, film: c.film, rangs: c.rangs }, m = c.milieu || [10, -3.5, 4.5]; C.points.forEach((P, i) => { P.C = C; P.vues[0].uc = (c.centres || [])[i] ?? .5; P.loin = Math.hypot(P.p[0] - m[0], P.p[1] - m[1], P.p[2] - m[2]) }) } return R }
    const large = faire({ tour: M.tour, balade: M.balade }); this.cadres = { large, haut: M.haut ? { ...large, ...faire({ tour: M.haut.tour, balade: M.haut.balade }) } : large }; this.debout = toile.clientHeight > toile.clientWidth * 1.02; this.circuits = this.cadres[this.debout ? 'haut' : 'large']; this.tousCircuits = [...new Set([...Object.values(this.cadres.large), ...Object.values(this.cadres.haut)])]
    this.prendre(this.circuits.tour); this.vus = new Set()
    this.pieces = new Map(); this.garde = new Set(); this.rang = new Map(); this.memoire = 0; this.reserve = 0; this.recu = {}; this.comptes = new Set(); this.enCours = 0; this.decodes = 0; this.aPoser = []; this.erreurs = []; this.premiere = null; this.debut = performance.now(); this.octetsAvant = 0
    const h0 = Math.max(0, M.heures.findIndex(h => h.cle === (o.heure || M.heures[0].cle)))
    this.E = { a: 0, but: 0, _a: 0, ressort: 7, place: null, l: 0, t: 0, vl: 0, vt: 0, z: 1, zb: 1, ancre: null, px: 0, py: 0, h: h0, hb: h0, hTire: null, marche: null, fondu: null, attente: null, repos: 0 }
    const d = this.points[o.point || M.depart], i = d && d.C && this.tour !== d.C.points ? (d.C.nom === 'tour' ? borne(d.C.points.indexOf(d), 0, this.n - 1) : 0) : this.tour.indexOf(d); if (i >= 0) this.E.a = this.E.but = i; else this.E.place = d
    this.ech = o.echelle || 1; this.lents = 0; this.aise = 0; this.patience = 2.5; this.images = 0
    try { if (o.repli) throw new Error('repli demandé'); this.G = new PeintreGL(toile) } catch (e) { this.sansRelief = e.message; if (e.message !== 'repli demandé' && toile.getContext('webgl2')) { const t = toile.cloneNode(false); toile.replaceWith(t); if (o.gestes === toile) o.gestes = t; this.toile = toile = t } this.G = new Peintre2D(toile) }
    /* sens de l'ombre du soir sur le terrain (vers la colline boisée, éclairée en dernier), étalée sur 110 m autour de la maison */
    const Fm = M.films && Object.entries(M.films).find(([k]) => k.startsWith('tour.')), moy = d => { const q = Fm[1].p, n = q.length / 3; let s = 0; for (let k = 0; k < n; k++) s += q[k * 3 + d]; return s / n }, sens = [.81 / 110, -.59 / 110]; this.front = Fm ? [...sens, moy(0) * sens[0] + moy(1) * sens[1]] : [0, 0, 0]
    this.sansHeure = new Set(); this.films = new Map(); this.avecFilm = !!M.films && this.G.relief && o.film !== false && Film.possible(); if (!this.avecFilm) this.sansDebout()
    if (o.ouverture && !this.calme && i >= 0 && this.n > 12) { this.E.elan = Math.min(8, this.n / 12); this.E.a = this.E.but = this.index(i - this.E.elan) }
    this.G.finesse = o.finesse || (o.telephone ? 2 : 1); this.budgeter(); this.gestes(); this.mesurer(); const s = { signal: this.fini.signal }; addEventListener('resize', () => this.mesurer(), s)
    toile.addEventListener('webglcontextlost', e => { e.preventDefault(); this.perdu = true }, s); toile.addEventListener('webglcontextrestored', () => { this.perdu = false; { const f = this.G.finesse; this.G = new PeintreGL(this.toile); this.G.finesse = f; for (const F of this.films.values()) { F.G = this.G; F.oublier() } } for (const p of this.pieces.values()) { p.tex = null; if (p.etat === 'decode' || p.etat === 'pret') p.etat = p.octets ? 'octets' : 'vide' } this.memoire = 0; this.aPoser = []; this.planifier(); this.animer() }, s)
    this.planifier(); this.animer()
  }
  fermer() { this.fini.abort(); this.clos = true; for (const F of this.films.values()) F.fermer() }
  /* sans film, un téléphone tenu droit prend les images couchées : les images debout n'ont pas toutes leur version de secours */
  sansDebout() {
    const D = this.cadres.haut, k = this.M.heures[0].cle + '.base'; if (D === this.cadres.large || D.tour.points.every(P => k in P.vues[0].o)) return
    this.cadres.haut = this.cadres.large; const V = this.C, C = this.cadres.large[V.nom]; if (!this.debout) return; this.circuits = this.cadres.large; if (C === V) return
    const q = (C.n - (C.ferme ? 0 : 1)) / (V.n - (V.ferme ? 0 : 1)), E = this.E; for (const n of ['a', 'but', '_a']) E[n] *= q; if (E.elan) E.elan *= q; this.prendre(C)
  }
  /* ---------------- films : de vraies images serrées pour le mouvement. Sans décodeur vidéo, ou s'il tombe en panne, le calcul d'avant reprend */
  film(nom, k = Math.round(this.E.h)) {
    if (!this.avecFilm || !nom) return null; const q = borne(k, 0, this.M.heures.length - 1), cle = nom + '.' + this.M.heures[q].cle, D = this.M.films[cle]; if (!D) return null; let F = this.films.get(cle)
    if (!F) { F = new Film(this.G, ranger(this.o.dossier, cle), cle, D, { telephone: this.o.telephone, vite: nom.includes('-') || nom.includes('descente') ? 1e9 : D.n * (this.o.telephone ? .5 : .6), leger: D.n * .12, doux: (F, c) => !!this.E.vol || Math.abs(this.vf || 0) < D.n * .12 && this.sansHate(F, c), vol: () => this.E.vol && this.E.vol.film, attendu: X => { const E = this.E, F = !E.vol && !E.place && this.films.get(this.C.film + '.' + this.M.heures[Math.round(E.h)].cle); return !!F && F !== X && !F.mort && (!F.prof || F.flou()) } }); F.economie = this.o.telephone; F.reveil = () => this.animer(); if (q && nom + '.' + this.M.heures[0].cle in this.M.films) F.jumeau = () => this.film(nom, 0); F.fin = e => { this.erreurs.push('film : ' + (e && e.message || e)); if (q) return this.perdreHeure(q); const W = this.E.vol; this.avecFilm = false; this.E.vol = null; if (this.E.marche && this.E.marche.film) this.E.marche = null; this.E.passe = null; this.sansDebout(); this.budgeter(); this.planifier(); this.animer(); this.dire('erreur', 'film'); if (W) { const but = W.auto < 0 ? 'tour' : 'balade'; this.rendre(); if (this.C.nom !== but) this.changer(but) } }; F.doter((this.o.telephone ? 240e6 : 480e6) * (D.ferme ? 1 : nom.includes('-') ? .25 : .5)); this.films.set(cle, F) }
    return F
  }
  /* une heure qui ne se charge pas : on revient au jour, la visite continue */
  perdreHeure(q) {
    const E = this.E, c = '.' + this.M.heures[q].cle; this.sansHeure.add(q); for (const n of Object.keys(this.M.films)) if (n.endsWith(c)) delete this.M.films[n]
    for (const [n, F] of this.films) if (n.endsWith(c)) { F.fermer(); for (const x of F.couches) { this.G.rendre(x.l, x.h, x.tex.values()); x.tex.clear() } this.films.delete(n) }
    const W = E.vol && E.vol.film.cle.endsWith(c) ? E.vol : null; if (W) E.vol = null; E.passe = null; E.h = E.hb = 0; E.tireHeure = false; this.replanifier(); if (W) this.dire('vol', false); this.dire('lieu', this.etat()); this.dire('heure', this.etat()); this.animer(); if (W && this.C.nom !== (W.auto < 0 ? 'tour' : 'balade')) this.changer(W.auto < 0 ? 'tour' : 'balade', true)
  }
  /* dehors, pendant un changement d'heure : les films des deux heures, et la part de la seconde. Mêmes caméras : l'une fond dans l'autre image pour image, même en tournant */
  heures2() {
    const E = this.E; if (E.place || E.fondu || E.vol || !this.avecFilm || (E.h === E.hb && Math.abs(E.h - Math.round(E.h)) < 1e-4)) return null
    let g = Math.floor(E.h + 1e-4), t = E.h - g; if (t < 1e-4) { t = 0; if (E.hb < E.h) { g--; t = 1 } } if (g < 0 || g + 1 >= this.M.heures.length) return null
    const A = this.film(this.C.film, g), B = this.film(this.C.film, g + 1); return A && B ? { A, B, t, k: g } : null
  }
  /* passage d'heure : le paquet d'images de l'endroit regardé se décode tout de suite, les autres un par un, sans hâte. Tout d'un coup, la carte sautait des images au départ */
  sansHate(F, c) { if (!this.heures2()) return false; const a = this.rangFilm(this.E.a); return F.a2(c, a) || !c.blocs.has(Math.floor(F.index(Math.round(a)) / c.pas / c.par)) }
  /* mémoire de la carte pour un film ; moitié pendant qu'une autre heure se prépare */
  part(F, q = 1) { if (F.dote === q) return; F.dote = q; F.doter((this.o.telephone ? 240e6 : 480e6) * (F.ferme ? 1 : F.cle.includes('-') ? .25 : .5) * q) }
  /* trajet filmé entre deux places voisines, s'il existe : de vraies images, dans le sens de la marche */
  filmPas(s) { return this.film(s.de.nom + '-' + s.vers.nom) }
  filme(a, b) { return this.avecFilm && a.nom + '-' + b.nom + '.' + this.M.heures[borne(Math.round(this.E.h), 0, this.M.heures.length - 1)].cle in this.M.films }
  /* un seul film garde ses images sur la carte (deux pendant un vol) ; les autres ne gardent que leurs fichiers */
  alleger(...garde) { const S = this.promesse && this.promesse.film; for (const F of this.films.values()) if (F !== S && !garde.includes(F)) { F.dort = true; if (F.laisse && !F.cede()) F.charger(); for (const c of F.couches) if (c.tex.size) { this.G.rendre(c.l, c.h, c.tex.values()); c.tex.clear() } } }
  rangFilm(a, C = this.C) { const R = C.rangs, F = this.film(C.film); if (!F) return 0; if (C.ferme) return a * F.n / C.n; const i = borne(Math.floor(a), 0, C.n - 2); return mele(R[i], R[i + 1], borne(a - i, 0, 1)) }
  /* regard d'un film, dans le cadrage d'une vue du parcours */
  camFilm(F, a, v = this.vueProche(), z = this.E.z, px = this.E.px, py = this.E.py) { const r = F.regard(a); return this.camPlat(v, z, px, py, axes(r.l, r.t), r.p) }
  vueProche(a = this.E.a, C = this.C) { return C.points[C.ferme ? ((Math.round(a) % C.n) + C.n) % C.n : borne(Math.round(a), 0, C.n - 1)].vues[0] }
  repos(C, a) { const v = this.vueProche(a, C); return this.camPlat(v, 1, 0, 0) }
  /* le film de la descente, pour l'écran et l'heure du moment */
  filmVol(k = Math.round(this.E.h)) { const D = this.M.descente, haut = this.debout && this.M.haut, H = haut && haut.descente; return D && this.circuits.balade && !this.calme && (!haut || H) && this.film(this.circuits.tour.film) ? this.film((H || D).film, k) : null }
  /* vol : du tour au jardin, et retour, dans de vraies images. La maison tourne seule jusqu'au bon côté, puis la descente part d'elle-même, doucement, le temps de dire au visiteur qu'il peut la conduire : au doigt, à la molette, au clavier. S'il ne touche à rien, elle va jusqu'au jardin.
     r : image où l'on est ; but : image visée ; auto : sens de la lecture, 0 quand le visiteur conduit. À chaque bout, on se pose tout seul : dans le jardin en bas, sur le tour en haut */
  voler(vers) {
    const E = this.E, V = this.filmVol(); if (!V) return false
    const T = this.circuits.tour, B = this.circuits.balade, n = T.n, fin = V.n - 1, W = { film: V, T, B, etape: 'tourner', de: E.a, d: 0, t: 0, duree: .05, auto: 0, r: 0, but: AMORCE, prise: 0, v: 0, _r: 0, w: 2 }; E.h = Math.round(E.h); E.hb = Math.round(E.hb); E.tireHeure = false; this.arreter(); E.zb = 1; this.promesse = null; V.economie = false
    if (vers === 'balade') { if (W.seule = this.o.seule !== false) this.assourdir(); W.d = ((this.M.descente.point - E.a + n / 2) % n + n) % n - n / 2; W.duree = borne(.35 + Math.abs(W.d) / n * 4.2, .35, 2.3) }
    else { const F = this.film(this.C.film); W.auto = -1; this.assourdir(); W.r = this.reprise(V); if (W.r < fin && F) W.voile = { film: F, a: this.rangFilm(E.a), cam: this.camera(), o: 1 } }
    E.vol = W; this.dire('vol', true); V.suivre(W.r, W.auto ? -20 : 60); this.planifier(); this.animer(); return true
  }
  /* image du film où commence le retour : la dernière, ou plus haut si l'on est loin dans le jardin */
  reprise(V) { const p = this.vueProche().p, q = this.circuits.balade.points[0].p; return Math.hypot(...[0, 1, 2].map(k => p[k] - q[k])) > .6 ? Math.round((V.n - 1) * .7) : V.n - 1 }
  /* un pas du vol : rend 2 si l'image bouge, 1 si quelque chose se prépare encore, 0 au repos */
  enPanne() { for (const F of this.films.values()) if (F.pannes && F.enRoute && !F.mort) return true; return false } avancerVol(dt) {
    const E = this.E, W = E.vol, doux = x => x * x * x * (x * (6 * x - 15) + 10); if (E.h !== E.hb && !E.tireHeure && W.etape === 'film') { const Y = this.filmVol(E.hb) || this.film(W.film.cle.split('.')[0], E.hb); if (Y) { Y.economie = false; Y.suivre(W.r, 0); if (E.vol !== W) return 1; if (Y.prete(W.r, W.r) || !this.enPanne()) { W.h0 = E.h; E.h = E.hb } } } else if (W.h0 !== undefined && this.filmVol() !== W.film && this.enPanne()) { E.h = W.h0; W.h0 = undefined }      // autre heure demandée en chemin : la descente de cette heure prend le relais, à la même image
    const X = this.filmVol()
    if (X && X !== W.film) {                                   // téléphone tourné, ou autre heure : on change de film dès que la même image y est prête
      X.economie = false; X.suivre(W.r, 0); if (E.vol !== W) return 1
      if (W.etape === 'tourner' || X.prete(W.r, W.r)) { W.voile = W.etape === 'film' && W.T === this.circuits.tour ? { film: W.film, a: W.r, cam: this.camVol().cam, o: 1 } : null; W.film = X; W.h0 = undefined; W.T = this.circuits.tour; W.B = this.circuits.balade; X.manque = false; X.fonte = 1 }
    }
    const V = W.film, fin = V.n - 1, net = i => !V.haut || V.a2(V.haut, i)
    if (W.etape === 'tourner') {                               // départ net : les premières images attendent leur belle version, une demi-seconde au plus
      const s = W.auto || 1, b = borne(W.r + s * (V.g * 2 - 1), 0, fin), prete = V.prete(Math.min(W.r, b), Math.max(W.r, b)); this.alleger(V, this.film(this.C.film), W.voile && W.voile.film); W.t = Math.min(1, W.t + dt / W.duree); E.a = E.but = W.de + W.d * doux(W.t); E._a = 0
      if (W.t >= 1 && prete && (net(W.r) && net(borne(W.r + s * (V.g - 1), 0, fin)) || (W.guet = (W.guet || 0) + dt) > .5)) { W.etape = 'film'; E.a = E.but = this.index(E.a); V.manque = !net(W.r); V.fonte = V.manque ? 0 : 1; const la = W.la; W.la = false; W.attente = 0; if (W.seule && !this.doigts.size) { W.auto = 1; W.lent = OFFRE; this.rendre() } else if (la) this.rendre(); else W.discret = !W.auto } else if (W.t >= 1) { if (!W.auto) this.patienter(true, dt); else if (!prete && (W.attente = (W.attente || 0) + dt) > 1.5) return this.renoncer() }
      V.suivre(W.r, s * 20); return 2
    }
    const de = W.r, tenu = this.doigts.size > 0; W.loin = Math.max(W.loin || 0, de)
    if (W.auto) { if (W.lent > 0 && (W.lent -= dt) <= 0) this.dire('vol', true); const max = W.lent > 0 ? 8 : 21; W.v = borne(W.v + W.auto * 40 * dt, -max, max); W.r = borne(de + W.v * dt, 0, fin) }
    else {                                                     // la caméra suit le doigt comme un objet lourd, sans dépasser une allure ; tout près d'un bout, elle finit d'un pas égal
      if (W.but > fin - .3) W.but = fin
      this.rebond('r', W.but, W.w, dt, .01, W); let d = W.r - de; const s = Math.sign(W.but - de), reste = Math.abs(W.but - de), lent = 7 * dt
      if (Math.abs(d) > ALLURE * dt) { d = Math.sign(d) * ALLURE * dt; W._r = Math.sign(d) * ALLURE } else if ((W.but === 0 || W.but === fin) && reste < 6 && d * s < lent) { d = s * Math.min(reste, lent); W._r = s * 7 }
      W.r = Math.abs(W.but - de - d) < 1e-6 ? W.but : de + d
    }
    if (W.r !== de && !V.peut(W.r)) { W.r = de; W._r = 0; W.v = 0; W.fige = (W.fige || 0) + dt } else { W.fige = 0; if (!W.auto) W.v = (W.r - de) / Math.max(dt, .001) }      // jamais d'image sautée : si la suite n'est pas arrivée, on attend
    if (W.auto && W.fige > 1.5) { W.suite = W.auto; W.fige = W.auto = 0; W.but = W.prise = W.ici = Math.round(de); this.rendre() }      // réseau coupé en chemin : la main et les boutons reviennent, au lieu d'une image figée sans rien
    else if (W.suite && !tenu) { const b = borne(W.r + W.suite * V.g, 0, fin); if (W.auto || W.but !== W.ici) W.suite = 0; else if (W.r === W.but && V.prete(Math.min(W.r, b), Math.max(W.r, b))) this.filer(W.suite) }      // la suite arrive : le trajet demandé finit de lui-même, sauf si l'on a touché à quelque chose entre-temps
    const vise = W.auto ? W.auto * 21 : borne((W.but - W.r) * 4, -ALLURE, ALLURE); V.suivre(W.r, Math.abs(vise) < 10 ? 0 : vise); if (E.vol !== W) return 1
    if (W.voile && (W.voile.o -= dt / .5) <= 0) W.voile = null
    if (W.discret && (W.auto || tenu || W.but !== AMORCE || W.r > AMORCE * .7 || (W.sec = (W.sec || 0) + dt) > 1.5)) { W.discret = false; if (!W.auto) this.rendre() }      // les textes reviennent quand on a vu la descente commencer, ou dès qu'on y touche
    // l'endroit où l'on va se poser se prépare quand on s'en approche
    const va = W.auto || W.suite, bas = va ? va > 0 : W.r > fin / 2, C = this.circuits[bas ? 'balade' : 'tour'], i = bas ? 0 : this.M.descente.point, F = this.film(C.film), q = F ? this.rangFilm(i, C) : 0, reste = bas ? fin - W.r : W.r, pres = W.auto ? reste < .75 * fin : bas ? reste < .45 * fin : W.but === 0
    this.alleger(V, X, W.voile && W.voile.film, pres && F); if (F && pres) F.suivre(q, 0); else if (F) { F.a = q; F.v = 0; F.charger() } if (E.vol !== W) return 1
    if (!W.auto && !bas && W.but > 0 && V.complet()) { const J = this.film(this.circuits.balade.film); if (J) { J.a = 0; J.v = 0; J.charger() } }      // il regarde d'en haut : le jardin se charge pendant ce temps
    const la = W.r === (bas ? fin : 0) && (W.auto || W.but === W.r && (bas || !tenu)), bout = la && (!X || X === V); if (bout && (F ? F.prete(q, q) : this.pret(C.points[i]))) { this.poserVol(C, i); return 2 }      // on ne se pose que sur un endroit prêt
    if (la && !bas && (W.tard = (W.tard || 0) + dt) > 1.5) { if (this.photoHaut(C)) { this.poserVol(C, i); return 2 } if (W.auto) { W.auto = 0; W.but = W.prise = W.r; W._r = 0; this.rendre() } }      // en haut, le film du tour tarde (téléphone tourné, connexion lente) : on se pose sur sa photo, au même endroit, au lieu de laisser une image figée sans bouton. Pas de photo non plus (réseau coupé) : la main et les boutons reviennent, on se posera dès que l'une des deux arrive
    this.patienter(la && bas, dt)
    return W.auto || W.r !== W.but ? 2 : bout || W.suite || W.voile || X && X !== V || !net(W.r) || E.repos < .5 ? 1 : 0
  }
  /* arrivée : même caméra, au même endroit. L'herbe, un peu différente d'un film à l'autre, passe en fondu */
  poserVol(C, i) { const E = this.E, seul = E.vol.auto; E.pose = { film: E.vol.film, a: E.vol.r, o: 1 }; if (this.C !== C) { this.C.a = this.index(E.a); this.prendre(C) } E.vol = null; E.a = E.but = i; E._a = 0; E.z = E.zb = 1; E.ancre = null; const c = this.cadrePlat(this.vueProche(), 1, 0, 0); E.px = c.x0; E.py = c.y0; this.vf = 0; this.bute = 0; this.sourd = !C.ferme ? 0 : seul ? this.sourd : 900; this.finSourd = performance.now() + 1500; this.traine = true; this.rendre(); this.planifier() }
  camVol() {
    const W = this.E.vol, V = W.film, a = W.r, u = lisse(0, 1, a / (V.n - 1)), A = this.repos(W.T, this.M.descente.point), B = this.repos(W.B, 0), r = V.regard(a), tx = Math.tan(r.c / 2 * RAD), c = V.haut || V.bas
    return { a, cam: { p: r.p, T: axes(r.l, r.t), tx, ty: tx * c.h / c.l, cadre: A.cadre.map((x, k) => mele(x, B.cadre[k], u)), bord: A.bord.map((x, k) => mele(x, B.bord[k], u)) } }
  }
  /* la page montre de nouveau ses textes et ses boutons, ceux de l'endroit où l'on est */
  rendre() { this.dire('vol', false); this.dire('lieu', this.etat()) }
  /* connexion lente : la maison est en place, ou l'on est arrivé en bas, et la suite se charge encore. On le dit au bout d'un instant */
  patienter(oui, dt) {
    const W = this.E.vol; W.attente = oui ? (W.attente || 0) + dt : 0; const la = W.attente > (W.auto || W.etape === 'tourner' ? .6 : .3); if (la === !!W.la) return
    W.la = la; if (la && W.auto) { W.auto = 0; W.but = W.prise = W.r; W._r = 0 } if (la || !W.auto) this.rendre()
  }
  /* le film du retour se fait trop attendre (téléphone tourné au jardin, connexion lente) : les boutons reviennent, et l'on rentre dès que la photo d'en haut est là, par un simple fondu, ou dès que le film l'est.
     Un geste annule cette demande : elle ne partira pas plus tard, au milieu d'autre chose */
  renoncer() { this.E.vol = null; this.rendre(); this.rentrer(); return 1 }
  rentrer() {
    const E = this.E, C = this.circuits.tour; this.promesse = null; clearTimeout(this.essai); if (this.clos || E.vol || E.fondu || E.place || this.C.nom !== 'balade') return; C.a = this.M.descente.point; if (this.photoHaut(C)) return this.changer('tour', true); const V = this.filmVol(), r = V ? this.reprise(V) : 0; if (V && V.chargee(Math.max(0, r - V.g * 2 + 1), r)) return this.voler('tour')
    this.promesse = Object.assign(() => this.rentrer(), { vers: 'tour', retour: true }); this.replanifier(); this.essai = setTimeout(() => { if (this.promesse) this.promesse() }, 120)
  }
  oublier() { if (this.promesse && this.promesse.retour) this.promesse = null }
  /* photo de l'endroit d'où part la descente : vrai si elle est sur la carte. Abandonnée pendant une coupure de réseau, elle a droit à de nouveaux essais */
  photoHaut(C) { const T = C.points[this.M.descente.point]; return this.photoLa(T, this.heureDe(T)) }
  photoLa(T, k) { let la = false; for (const net of [false, true]) { const p = this.pieces.get(this.cle(T.vues[0], k, net)); if (p && p.tex) la = true; else if (p && p.etat === 'absent' && !p.octets) { p.etat = 'vide'; p.essais = 0; this.replanifier() } } return la }
  /* d'un bouton : le film va seul jusqu'au bout. Toucher l'image le rend au visiteur */
  filer(sens) { const W = this.E.vol; if (!W || W.etape !== 'film') return false; W.auto = sens; W.fige = W.suite = W.lent = 0; this.assourdir(); this.dire('vol', true); this.animer(); return true }
  descendre() { return this.filer(1) }
  /* juste après un bouton : le deuxième appui d'un double clic, ou la fin d'un élan de molette, ne reprend pas la main. La molette répond de nouveau après une pause, ou au bout d'une seconde et demie ; la traîne d'un élan de pavé tactile (petits crans qui diminuent ; ceux d'une souris, ou d'un doigt lent et régulier, restent égaux), elle, reste ignorée jusqu'au bout */
  assourdir() { this.traine = true; this.sourd = 400; this.muet = performance.now() + 600; this.finSourd = this.muet + 900 }
  saisir() { const W = this.E.vol; clearTimeout(this.roue); if (!W) return; const seul = W.auto; W.auto = W.suite = W.lent = 0; W.but = W.prise = W.r; W._r = 0; W.w = 16; if (seul || W.discret) { W.discret = false; this.rendre() } }
  /* doigt levé, ou molette arrêtée : l'élan finit sur une vraie image, et tout près du jardin il y va.
     Tout en haut, remonter rend le tour, mais seulement si l'on est déjà descendu (ou d'une touche du clavier) : un doigt qui part dans le mauvais sens après « Jardin » ne renvoie pas dehors */
  lacher(v = 0, net = false) {
    const W = this.E.vol; if (!W || W.auto) return; const fin = W.film.n - 1, vers = W.but + v / 3, vif = Math.abs(v) > 1.2, monte = vers < W.prise - .5 || W.prise <= 0 && vers <= 0
    W.but = vers > fin - (monte ? 5 : vif ? 14 : MARGE) ? fin : monte && vers < AMORCE && (net || W.loin > AMORCE + .5 && (W.prise <= 0 || W.prise - vers > 1.5)) ? 0 : Math.max(AMORCE, Math.round(vers)); W.w = vif ? 3 : W.etape === 'tourner' ? 2 : W.seule && vers === W.prise && W.but - vers > 3 ? 3 : 7.5; this.animer()
  }
  /* au tout début du jardin, reculer encore fait remonter : c'est le même chemin */
  remonter() {
    const E = this.E, V = !E.vol && !E.fondu && !E.place && this.C === this.circuits.balade && E.a <= .01 && this.filmVol(), fin = V && V.n - 1; if (!V || !V.prete(fin - 1, fin)) return false
    this.arreter(); E.zb = 1; E.vol = { film: V, T: this.circuits.tour, B: this.C, etape: 'film', auto: 0, r: fin, loin: fin, but: fin - 1, prise: fin, v: 0, _r: 0, w: 16 }; V.manque = !!V.haut && !V.a2(V.haut, fin); V.fonte = V.manque ? 0 : 1; this.rendre(); return true
  }
  /* autre bouton pendant le vol : on fait demi-tour dans le même film. Tant que la maison tourne encore, on reste dehors */
  detourner(nom) { const E = this.E, W = E.vol; if (W.etape === 'film') return this.filer(nom === 'tour' ? -1 : 1); if (nom !== 'tour' || this.C.nom !== 'tour') return false; E.vol = null; this.rendre(); this.caler(); return true }
  prendre(C) { this.C = C; this.tour = C.points; this.n = C.n; this.ferme = C.ferme; this.coupes = C.coupes }
  sur(nom, f) { (this.ecoute[nom] = this.ecoute[nom] || []).push(f); return this }
  dire(nom, x) { for (const f of this.ecoute[nom] || []) f(x) }
  index(a) { return this.ferme ? ((a % this.n) + this.n) % this.n : borne(a, 0, this.n - 1) }
  mesurer() { const c = this.toile, q = this.d = Math.min(devicePixelRatio || 1, this.avecFilm ? 3 : 2), l = Math.round(c.clientWidth * q), h = Math.round(c.clientHeight * q); if (!l || !h) return; if (c.width !== l || c.height !== h) { c.width = l; c.height = h; this.efface = true } this.L = l; this.H = h; this.basculer(); this.animer() }
  /* téléphone tourné : on passe aux images de l'autre cadre, au même endroit du parcours */
  /* téléphone tourné : le même endroit dans l'autre cadre, dès que son image est prête. De film à film, sans fondu : en hauteur, toutes les photos n'existent pas.
     Rend le film attendu, vrai si l'on vient de changer, rien sinon */
  recadrer() {
    const E = this.E, V = this.C, C = this.circuits[V.nom]; if (!C || C === V || E.vol || E.fondu) return null
    const la = this.index(E.a), a = V.ferme ? la / V.n * C.n : la / Math.max(1, V.n - 1) * (C.n - 1), F = !E.place && this.film(C.film), q = F ? this.rangFilm(a, C) : 0; if (F) { F.suivre(q, 0); if (F.mort) return null; if (!F.prete(q, q)) return F }
    const reste = E.but - (V.ferme ? E.a : la); V.a = la; if (!V.ferme && E.a !== la) E._a = 0; this.prendre(C); E.a = a; E.but = Math.round(a + reste); if (!this.ferme) E.but = borne(E.but, 0, this.n - 1)
    if (!E.place) { E.ancre = null; E.z = E.zb = 1; const c = this.cadrePlat(this.vueProche(), 1, 0, 0); E.px = c.x0; E.py = c.y0 } this.planifier(); return true
  }
  /* téléphone tourné, doigt posé : ses coordonnées changent d'un coup. On repart de sa nouvelle place, sans bond */
  lacherMains() { const E = this.E, D = this.doigts; if (!D || !D.size) return; for (const k of D.keys()) this.libres.set(k, null); D.clear(); E.tire = false; if (E.vol) this.lacher(); else if (!E.place) this.caler(0) }
  basculer() {
    const E = this.E, debout = this.H > this.L * 1.02, V = this.C; if (debout === this.debout) return; this.debout = debout; this.circuits = this.cadres[debout ? 'haut' : 'large']; const C = this.circuits[V.nom]; if (!C || C === V) { this.lacherMains(); if (this.promesse && this.promesse.cadre) this.promesse = null; return }
    this.lacherMains(); C.a = V.ferme ? this.index(E.a) / V.n * C.n : this.index(E.a) / Math.max(1, V.n - 1) * (C.n - 1); if (E.vol) return; if (E.place || E.fondu) { this.prendre(C); E.a = E.but = Math.round(C.a) % C.n; E._a = 0 } else { this.E.allure = 0; this.dire('allure', false); if (this.film(C.film)) this.animer(); else this.changer(V.nom, true) }
  }

  /* ---------------- chargement : le plus proche d'abord, la mémoire et le poids bornés */
  /* poids : UN plafond par zone, toutes heures confondues. Le plan est fait au départ, avec les poids écrits dans le manifeste :
     tour : les vues sont prises à toutes les heures ou pas du tout, dans un ordre qui les garde également espacées ;
     places : de proche en proche depuis l'entrée, entières et à toutes les heures ou pas du tout. Le reste du plafond va aux images très nettes */
  budgeter() {
    const H = this.M.heures.map((h, k) => k), reste = {}, total = {}, nets = {}; this.permis = new Set(); this.plan = {}
    for (const P of Object.values(this.points)) { reste[P.zone] ??= this.o.plafond; nets[P.zone] ||= P.vues.some(v => Object.keys(v.o).some(c => c.endsWith('.net'))); for (const k of H) for (const [c, o] of this.lot(P, k)) (total[P.zone] ||= new Map()).set(c, o) }
    for (const z in reste) { const t = [...total[z].values()].reduce((a, b) => a + b, 0); if (nets[z] && t > .85 * reste[z]) reste[z] *= .85; this.plan[z] = { total: t, prises: 0, sur: 0 } }
    const prendre = P => { const F = new Map(); for (const k of H) for (const [c, o] of this.lot(P, k)) if (!this.permis.has(c)) F.set(c, o); let s = 0; for (const o of F.values()) s += o; this.plan[P.zone].sur++; if (s > reste[P.zone]) return false; reste[P.zone] -= s; for (const c of F.keys()) this.permis.add(c); this.plan[P.zone].prises++; return true }
    for (const { points: tour, n } of this.tousCircuits) {
    const d = Math.max(0, tour.findIndex(P => P.nom === this.M.depart)), inverse = i => { let r = 0, b = 1; for (let m = 1; m < n; m *= 2) { r = r * 2 + (i & b ? 1 : 0); b *= 2 } return r }, heures = P => H.filter(k => P.vues.some(v => this.nomHeure(k) in v.o)).length
    let ouvert = true; for (const i of [...tour.keys()].sort((a, b) => heures(tour[b]) - heures(tour[a]) || inverse((a - d + n) % n) - inverse((b - d + n) % n))) if (ouvert) ouvert = prendre(tour[i]); else this.plan[tour[i].zone].sur++
    }
    const dehors = new Set(this.tousCircuits.flatMap(c => c.points)), D = new Map(), faits = new Set(), F = [], e = this.M.entree && this.points[this.M.entree.point], P0 = this.points[this.o.point || this.M.depart]
    for (const P of [e, P0, ...Object.values(this.points)]) {
      if (!P || dehors.has(P) || faits.has(P)) continue; D.set(P, 0); F.push(P)
      while (F.length) { F.sort((a, b) => D.get(b) - D.get(a)); const P = F.pop(); if (faits.has(P)) continue; faits.add(P); if (!prendre(P)) continue; for (const l of P.liens) if (!faits.has(l.vers)) { const m = D.get(P) + Math.hypot(l.vers.p[0] - P.p[0], l.vers.p[1] - P.p[1]); if (m < (D.get(l.vers) ?? 1e9)) { D.set(l.vers, m); F.push(l.vers) } } }
    }
    this.libre = {}; for (const z in reste) { let t = 0; if (this.avecFilm && z in { tour: 1, balade: 1 }) { this.plan[z].permis = 0; this.libre[z] = this.o.plafond; continue } for (const [c, o] of total[z]) if (this.permis.has(c)) t += o; this.plan[z].permis = t; this.libre[z] = this.o.plafond - t }
  }
  nomHeure(k) { return this.M.heures[borne(k, 0, this.M.heures.length - 1)].cle + '.base' }
  /* l'heure voulue si l'endroit l'a, sinon la première qu'il a */
  heureDe(P) { const k = Math.round(this.E.hb); if (this.aHeure(P, k)) return k; for (let q = 0; q < this.M.heures.length; q++) if (this.aHeure(P, q)) return q; return k }
  heuresIci() { const P = this.E.place || this.tour[this.index(Math.round(this.E.a))]; return this.M.heures.filter((h, k) => this.aHeure(P, k)).length }
  /* la photo existe à cette heure, et le plan de poids la prend ; dans un parcours filmé, toutes les vues sont là : on s'arrête où le doigt se lève */
  aHeure(P, k) { if (this.sansHeure.has(k)) return false; if (this.avecFilm && P.C && P.C.film && P.C.film + '.' + this.M.heures[borne(k, 0, this.M.heures.length - 1)].cle in this.M.films) return true; const c = this.nomHeure(k); return P.vues.some(v => c in v.o && this.permis.has(v.nom + '.' + c)) }
  lot(P, k) { const c = this.nomHeure(k), L = []; for (const v of P.vues) { if (c in v.o) L.push([v.nom + '.' + c, v.o[c]]); if (this.G.relief && 'prof' in v.o) L.push([v.nom + '.prof', v.o.prof]) } return L }
  /* dernier garde-fou avant chaque demande : le poids est compté avant, et ne dépasse jamais le plafond de la zone */
  admettre(b) {
    if (this.comptes.has(b.cle)) return true; const r = this.recu[b.zone] || 0; if (b.net ? b.poids > this.libre[b.zone] : !this.permis.has(b.cle)) return false; if (r + b.poids > this.o.plafond) return false
    if (b.net) this.libre[b.zone] -= b.poids; this.comptes.add(b.cle); this.recu[b.zone] = r + b.poids; return true
  }
  /* largeur en pixels de la photo la plus nette à cette heure */
  largeur(v) { const k = Math.round(this.E.h), h = this.M.heures[k].cle, n = h + '.net', permise = n in v.o && (this.comptes.has(v.nom + '.' + n) || v.o[n] <= this.libre[v.zone]); return ((permise && v.tailles[n]) || v.tailles[h + '.base'] || v.base || v.grande)[0] }
  cle(v, k, net) { return v.nom + '.' + this.M.heures[borne(k, 0, this.M.heures.length - 1)].cle + (net ? '.net' : '.base') }
  tex(v, k, net) { const p = this.pieces.get(this.cle(v, k, net)); return p && p.tex ? p : null }
  prof(v) { const p = this.pieces.get(v.nom + '.prof'); return p && p.tex && p.tex.t ? p.tex : null }
  /* images à poser pour une vue : heure par heure, ou base vers très nette */
  imagesDe(v, h = this.E.h) {
    const k0 = borne(Math.floor(h + 1e-6), 0, this.M.heures.length - 1), m = h - k0, un = k => { const n = this.tex(v, k, true), b = this.tex(v, k, false); return n && (!b || n.fonte >= 1) ? n : b }
    let a = un(k0), b = m > .001 ? un(k0 + 1) : null
    if (b && !a) { a = b; b = null } if (b) return { a: a.tex, b: b.tex, m }
    if (!a) { for (let e = 1; e < this.M.heures.length && !a; e++) a = (k0 - e >= 0 && un(k0 - e)) || (k0 + e < this.M.heures.length && un(k0 + e)); if (!a) return null }
    const n = this.tex(v, k0, true); return n && n !== a && m <= .001 ? { a: a.tex, b: n.tex, m: lisse(0, 1, n.fonte) } : { a: a.tex, b: null, m: 0 }
  }
  peintes(P, cam, h) {
    const V = []; for (const v of P.vues) { if (P.rond && cam && !this.visible(v, cam)) continue; const im = this.imagesDe(v, h); if (im) V.push({ v, im, prof: this.prof(v), loin: P.rond ? 4 : 28 }) }
    return V
  }
  visible(v, cam) { const c = v.T[0] * cam.T[0] + v.T[1] * cam.T[1] + v.T[2] * cam.T[2], r = Math.atan(Math.hypot(cam.tx, cam.ty)) + Math.atan(Math.hypot(v.tx, v.ty)); return Math.acos(borne(c, -1, 1)) < r }
  /* une place est prête quand tout ce que l'on verra en y arrivant est chargé. Une photo qui ne tient pas dans la mémoire n'est pas attendue : sinon la visite resterait bloquée */
  pret(P, k = Math.round(this.E.h), cam) { const V = P.rond ? P.vues.filter(v => !cam || this.visible(v, cam)) : P.vues; const la = v => this.tex(v, k, false) || this.tex(v, k, true), trop = c => this.plein && this.rang.has(c) && !this.garde.has(c); return V.length > 0 && V.every(v => la(v) || !(this.nomHeure(k) in v.o) || this.echec(v, k) || trop(this.cle(v, k))) && (V.some(la) || !V.some(v => trop(this.cle(v, k)))) }
  echec(v, k) { const p = this.pieces.get(this.cle(v, k)); return p && (p.etat === 'absent' || p.essais > 1 && !p.octets && !p.tex) }
  besoins() {
    const E = this.E, k = Math.round(E.hb), L = [], vouloir = (cle, v, sorte, cout, k_ = k) => { if (sorte in v.o) L.push({ cle, v, sorte, cout, k: k_, poids: v.o[sorte], net: sorte.endsWith('.net'), zone: v.zone }) }, h = k => this.M.heures[k].cle
    const vue = (v, cout, k_ = k) => { vouloir(this.cle(v, k_), v, h(k_) + '.base', cout, k_); if (this.G.relief) vouloir(v.nom + '.prof', v, 'prof', cout + .3) }
    const autres = (v, cout) => { for (const q of [k - 1, k + 1]) if (q >= 0 && q < this.M.heures.length) vouloir(this.cle(v, q), v, h(q) + '.base', cout, q) }
    const P = E.place
    const place = (P, cam, cout, k_ = this.heureDe(P)) => { for (const v of P.vues) { const c = v.T[0] * cam.T[0] + v.T[1] * cam.T[1] + v.T[2] * cam.T[2], a = Math.acos(borne(c, -1, 1)) / RAD, vu = this.visible(v, cam); vue(v, cout + (vu ? a / 90 : 2 + a / 45), k_) } }
    const film = !P && this.film(this.C.film, k); if (film) {
      const T = this.tour[this.index(Math.round(E.a))], v = T.vues[0]; if (!film.peut(this.rangFilm(E.a)) || !this.premiere) vouloir(this.cle(v, k), v, h(k) + '.base', 0); if ((E.repos > .05 || E.fondu && !this.permis.has(this.cle(v, k))) && !E.vol) vouloir(this.cle(v, k, true), v, h(k) + '.net', .5); if (this.planches && E.repos > .3 && !E.vol) vouloir(v.nom + '.prof', v, 'prof', .6)
      const va = this.promesse && this.promesse.vers, entre = this.promesse && va === undefined
      for (const C of Object.values(this.circuits)) if (C !== this.C && (E.vol || va === C.nom || this.oisif())) { const i = C.nom === 'tour' && this.M.descente ? this.M.descente.point : Math.round(borne(C.a, 0, C.n - 1)), V = C.points[i].vues[0], F = E.vol && C.nom === 'tour' && C.film && this.film(C.film, k), seule = va === C.nom || !!F && !F.chargee(this.rangFilm(i, C), this.rangFilm(i, C)); if (!C.film || seule) vue(V, E.vol || seule ? .2 : 8); vouloir(this.cle(V, k, true), V, h(k) + '.net', E.vol ? .3 : 8.5) }
      const autre = this.circuits[this.C.nom]; if (autre !== this.C && !E.vol) vue(autre.points[Math.round(autre.a) % autre.n].vues[0], .1)      // téléphone tourné : la même vue, dans l'autre cadre
      const e = this.M.entree; if (e && (entre || this.oisif())) place(this.points[e.point], this.camRond(this.points[e.point], e.lacet, 0), entre ? .1 : 10)
    } else if (!P) {
      const i0 = Math.round(E.a), sens = Math.sign(E._a) || 0
      this.tour.forEach((T, i) => { let d = i - i0; if (this.ferme) d = ((d + this.n / 2) % this.n + this.n) % this.n - this.n / 2; let s = 1; while (s < 8 && i % (s * 2) === 0) s *= 2; const c = E.elan && d >= 0 && d <= E.elan ? d / 100 : Math.abs(d) / s * (d * sens < 0 ? 1.5 : 1); if (this.aHeure(T, k)) vue(T.vues[0], c); if (!d) autres(T.vues[0], 6) })
      const e = this.M.entree; if (e) place(this.points[e.point], this.camRond(this.points[e.point], e.lacet, 0), this.promesse ? .1 : 10)      // on a demandé à entrer : cette place passe devant
      for (const C of Object.values(this.circuits)) if (C !== this.C) { const T = C.points[Math.round(borne(C.a, 0, C.n - 1))], q = this.heureDe(T); if (T) vue(T.vues[0], this.promesse ? .1 : 8, q) }
      const T = this.tour[this.index(i0)]; if (T && E.repos > .12) vouloir(this.cle(T.vues[0], k, true), T.vues[0], h(k) + '.net', .5)
    } else {
      const cam = E.lb === undefined ? this.camera() : this.camRond(P, E.lb, E.t, E.z), suite = E.marche ? E.marche.route : E.attente || []; place(P, cam, 0); suite.forEach((s, i) => place(s.vers, cam, .2 + i * .4)); for (const l of P.liens) if (!suite.some(s => s.vers === l.vers)) { const d = [l.vers.p[0] - P.p[0], l.vers.p[1] - P.p[1], 0], n = Math.hypot(d[0], d[1]) || 1, devant = (d[0] * cam.T[0] + d[1] * cam.T[1]) / n; place(l.vers, cam, 3 - devant) }
      for (const v of P.vues) if (this.visible(v, cam)) autres(v, 7)
      if (E.repos > .12 && !E.marche && !E.attente) for (const v of P.vues) if (this.visible(v, cam)) vouloir(this.cle(v, k, true), v, h(k) + '.net', .6 + (1 - (v.T[0] * cam.T[0] + v.T[1] * cam.T[1] + v.T[2] * cam.T[2])))
      const T = this.promesse && this.promesse.point || this.tour[Math.round(this.index(E.a))]; if (T) { const s = E.dehors !== undefined && this.aHeure(T, E.dehors) ? E.dehors : k; const c = this.promesse && this.promesse.dehors ? -1 : 9; vue(T.vues[0], c, s); if (!this.permis.has(this.cle(T.vues[0], s))) vouloir(this.cle(T.vues[0], s, true), T.vues[0], h(s) + '.net', c, s) }
    }
    const vus = new Set(); return L.sort((a, b) => a.cout - b.cout).filter(x => !vus.has(x.cle) && vus.add(x.cle))
  }
  taille(b) { const v = b.v; if (b.sorte === 'prof') return v.gl * v.gh * 2; const [l, h] = v.tailles[b.sorte] || (b.net ? v.grande : v.base); return l * h * 4 * (b.net ? 4 / 3 : 1) }
  /* le moment de préparer la suite : au repos, ou pendant le lent mouvement d'ouverture une fois la page affichée */
  oisif() { const E = this.E; return E.repos > 1 || !!this.premiere && !E.repos && !E.vol && !E.elan && !this.doigts.size && Math.abs(E._a || 0) < 3 && performance.now() - this.premiere > 1500 }
  planifier() {
    if (this.clos || this.perdu) return
    const E = this.E; if (!E.place && !E.fondu && !this.doigts.size && !E.elan && !this.aHeure(this.tour[this.index(Math.round(E.but))], Math.round(E.hb))) this.caler()      // plus de poids permis pour cette vue : on s'arrête sur une voisine
    const B = this.besoins(), lim = this.limite() * .92; let cumul = 0; this.demande = B.length; this.garde = new Set(); this.rang = new Map(B.map((b, i) => [b.cle, i])); this.plein = false
    for (const b of B) { cumul += this.taille(b); if (cumul > lim && this.garde.size) { this.plein = true; break } this.garde.add(b.cle) }
    this.degager(0, lim); const garder = this.garde
    if (this.reserve > this.o.reserve) { const voulu = new Set(B.slice(0, 60).map(b => b.cle)); for (const p of this.pieces.values()) { if (this.reserve <= this.o.reserve * .9) break; if (p.octets && !voulu.has(p.cle)) { this.reserve -= p.octets.length; p.octets = null; p.etat = p.tex ? 'pret' : 'vide' } } }
    let nets = 0
    for (const b of B) {
      let p = this.pieces.get(b.cle); if (!p) this.pieces.set(b.cle, p = { cle: b.cle, etat: 'vide', octets: null, tex: null, fonte: 0, sorte: b.sorte, v: b.v }); if (p.tex || p.etat === 'absent' || p.etat === 'attend' || p.etat === 'charge' || p.etat === 'decode') continue
      if (p.octets) { if (garder.has(b.cle) && this.decodes < 3) this.decoder(p); continue }
      if (this.enCours >= (this.o.telephone ? 4 : 6) && b.cout >= 0) continue
      if (b.net && nets++ > 6) continue
      if (b.cout > 5 && this.avecFilm && !E.place && !E.vol && !this.promesse) { const F = this.film(this.C.film, Math.round(E.h)); if (F && !F.mort && !F.peut(this.rangFilm(E.a))) continue }      // première visite : le film du tour d'abord, les photos de l'intérieur ensuite
      if (this.reserve > this.o.reserve && !garder.has(b.cle)) continue
      if (!this.admettre(b)) continue
      if (!this.premiere && this.octetsAvant + b.poids > this.o.avantPremiere && (this.enCours || this.decodes || this.aPoser.length)) break      // rien d'inutile avant la première image ; jamais bloqué : si plus rien n'est en route, on demande la suite
      p.etat = 'charge'; this.enCours++; if (!this.premiere) this.octetsAvant += b.poids
      chercher(this.o.dossier, b.cle).then(o => { p.octets = o; this.reserve += o.length; p.etat = 'octets' }, e => {
        p.essais = (p.essais || 0) + 1; if ((p.essais < 4 || !/^fichier absent/.test(e.message)) && !this.clos) { p.etat = 'attend'; setTimeout(() => { if (p.etat === 'attend') { p.etat = 'vide'; this.replanifier() } }, this.promesse && this.promesse.dehors && this.promesse.point.vues[0] === b.v ? 900 : [900, 3000, 8000][Math.min(p.essais, 3) - 1]) }      // petite coupure de réseau : on redemande, de plus en plus tard
        else { p.etat = 'absent'; this.erreurs.push(e.message); this.dire('erreur', e.message) }
      }).then(() => { this.enCours--; this.replanifier() })
    }
  }
  /* programmes de la carte graphique préparés juste après la première image, un par un : sinon le premier regard vers la mer retenait une image */
  prechauffer() {
    const G = this.G, L = G.gl && G.relief ? [() => G.film ||= G.faire(S_FILM), () => { if (this.M.heures.length > 1) G.filmH ||= G.faire(S_FILM_H) }, () => { if (G.filmH && G.plat) G.amorcerFilm(G.filmH, ['uI', 'uC', 'uDe', 'uVers']) }, () => G.filmP ||= G.faire(S_FILM_P), () => G.bateau ||= G.faire(S_BATEAU), () => G.amorcer(G.reliefs, ['uI0', 'uI1'], ['uProf']), () => G.amorcer(G.bateau, ['uJ', 'uS', 'uPA', 'uPB'], [])] : []
    const suite = () => { const f = L.shift(); if (!f || this.clos || G.gl.isContextLost()) return; try { f() } catch (e) { return } setTimeout(suite, 60) }; setTimeout(suite, 60)
  }
  replanifier() { if (!this.prevu && !this.clos) { this.prevu = true; queueMicrotask(() => { this.prevu = false; this.planifier() }) } }
  decoder(p) {
    p.etat = 'decode'; this.decodes++
    const f = p.sorte === 'prof' ? profondeurDe(p.octets, p.v.gl, p.v.gh) : imageDe(p.octets, p.sorte.endsWith('.net') && this.M.net === '.avif' ? 'image/avif' : this.M.type)
    f.then(x => { this.aPoser.push([p, x]); this.animer() }, e => { p.etat = 'absent'; this.erreurs.push(p.cle + ' : ' + e.message) }).then(() => { this.decodes--; this.replanifier() })
  }
  /* mémoire de la carte laissée aux photos : la limite, moins les images de travail du mouvement et les grilles */
  limite() { return Math.max(.25 * this.o.memoire, this.o.memoire - this.toileOctets() - (this.G.relief ? this.G.fixe + this.tailleTravail().octets : 0)) }
  toileOctets() { return (this.L || 0) * (this.H || 0) * 8 }      // la toile elle-même : une image montrée, une en préparation
  tailleTravail(ech = 1) { const l = this.L || 1, h = this.H || 1, k = Math.min(1, Math.sqrt(this.o.travail / (l * h))) * ech; return { k, octets: 24 * Math.max(16, Math.round(l * k)) * Math.max(16, Math.round(h * k)) } }
  /* retire de la carte les photos les moins utiles, jusqu'à pouvoir ajouter « plus » octets sous la limite */
  degager(plus, lim) {
    if (this.memoire + plus <= lim) return true
    for (const p of [...this.pieces.values()].filter(p => p.tex && !this.garde.has(p.cle)).sort((a, b) => (this.rang.get(b.cle) ?? 1e9) - (this.rang.get(a.cle) ?? 1e9))) { this.memoire -= p.tex.octets; this.G.liberer(p.tex); p.tex = null; p.fonte = 0; p.etat = p.octets ? 'octets' : 'vide'; if (this.memoire + plus <= lim) return true }
    return false
  }
  /* une image envoyée à la carte par image affichée : pas d'à-coup pendant le mouvement */
  televerser(nombre) {
    while (nombre-- > 0 && this.aPoser.length) {
      const [p, x] = this.aPoser.shift(); if (p.tex) { if (x && x.close) x.close(); continue }
      if (!this.degager(p.sorte === 'prof' ? p.v.gl * p.v.gh * 2 : x.width * x.height * 4 * (p.sorte.endsWith('.net') ? 4 / 3 : 1), this.limite())) { if (x && x.close) x.close(); p.etat = p.octets ? 'octets' : 'vide'; continue }      // plus de place : elle attendra son tour
      p.tex = p.sorte === 'prof' ? (x ? this.G.profondeur(x, p.v.gl, p.v.gh) : { octets: 0 }) : this.G.image(x, p.sorte.endsWith('.net')); p.etat = 'pret'; p.fonte = 0; this.memoire += p.tex.octets; this.noter()
    }
  }
  noter() { this.pic = Math.max(this.pic || 0, this.memoire + this.toileOctets() + (this.G.relief ? this.G.fixe + (this.G.cibles ? this.G.cibles.octets : 0) : 0)) }

  /* ---------------- cadrages */
  /* image à plat (tour) : elle couvre l'écran, et la maison reste entière. Écran debout : l'image suit le milieu de la maison */
  milieu(v) { const E = this.E; if (E.place || E.fondu || E.vol && E.vol.etape === 'film') return v.uc ?? .5; const i = Math.floor(E.a + 1e-9), c = j => this.tour[this.index(this.ferme ? j : borne(j, 0, this.n - 1))].vues[0].uc; return mele(c(i), c(i + 1), E.a - i) }
  cadrePlat(v, z = this.E.z, px = this.E.px, py = this.E.py) {
    const L = this.L, H = this.H, r = v.tx / v.ty, C = v.point.C || this.C, b = C.boite, u = [Math.max(0, b[0]), Math.max(0, b[1]), Math.min(1, b[2]), Math.min(1, b[3])], debout = H > L * 1.02
    let s0 = Math.max(L, H * r); s0 = debout ? L / (Math.min(1, C.large || u[2] - u[0]) * 1.06) : Math.min(s0, Math.max(L, H / ((u[3] - u[1]) * 1.02) * r)); if (debout) s0 = Math.max(s0, Math.min(H * r, s0 * 1.1)); s0 *= C.marge || 1; const vc = (u[1] + u[3]) / 2, uc = debout ? this.milieu(v) : (u[0] + u[2]) / 2
    const s = s0 * z, h0 = s0 / r, h = s / r, k = borne((z - 1) / .25, 0, 1), borner = (x, long, ecran, centre) => long >= ecran ? borne(x, ecran - long, 0) : borne(centre, 0, ecran - long)
    const x0 = borner(L / 2 - uc * s0, s0, L, (L - s0) / 2), haut = debout ? .43 : .5, y0 = borner(H * haut - vc * h0, h0, H, H * haut - vc * h0)
    const xm = s > L ? [mele(x0, L - s, k), mele(x0, 0, k)] : [(L - s) / 2, (L - s) / 2], yc = borne(H * haut - vc * h, 0, Math.max(0, H - h)), ym = h > H ? [mele(Math.min(y0, 0), H - h, k), mele(Math.min(y0, 0), 0, k)] : [yc, yc]
    const x = borne(px, Math.min(...xm), Math.max(...xm)), y = borne(py, Math.min(...ym), Math.max(...ym))
    return { s, h, s0, x, y, x0, y0, xm, ym, max: Math.max(1, this.largeur(v) / s0) }
  }
  camPlat(v, z, px, py, T = v.T, p = v.p) {
    const L = this.L, H = this.H, c = this.cadrePlat(v, z, px, py); let { x, y, s, h } = c; if (this.E.repos > 0) { x = Math.round(x); y = Math.round(y) }
    return { p, T, tx: v.tx, ty: v.ty, cadre: [s / L, h / H, (2 * x + s) / L - 1, 1 - (2 * y + h) / H], bord: [s < L - 1 ? 1 : 0, lisse(0, .06, (H - h) / H)], plat: c }
  }
  demiBase(P) {                                              // ouverture du regard dans une place
    const r = this.L / this.H, c = this.couverture(P), ty = Math.min(Math.tan((r < 1 ? 35 : 29.5) * RAD), Math.tan(43 * RAD) / r, Math.tan((c[1] - c[0]) / 2 * RAD * .985)); return [ty * r, ty]
  }
  zoomMaxRond(P) { const v = P.vues[0]; return Math.max(1, this.demiBase(P)[0] / (this.L / this.largeur(v) * v.tx)) }
  camRond(P, l, t, z = 1, p = P.p) { const [tx, ty] = this.demiBase(P); return { p, T: axes(l, t), tx: tx / z, ty: ty / z, cadre: PLEIN } }
  /* bas et haut réellement photographiés tout autour de la place, en degrés */
  couverture(P) {
    if (P.couv) return P.couv; if (!P.rond) return P.couv = [-90, 90]
    const vu = (l, t) => { const d = axes(l, t); return P.vues.some(v => { const q = vers(v.T, d); return q[0] > 0 && Math.abs(q[1] / q[0]) <= v.tx && Math.abs(q[2] / q[0]) <= v.ty }) }; let bas = -90, haut = 90
    for (let l = 0; l < 360; l += 4.5) { let t = 0; while (t < haut && vu(l, t)) t += .5; if (t < haut) haut = t - .5; t = 0; while (t > bas && vu(l, t)) t -= .5; if (t > bas) bas = t + .5 }
    return P.couv = haut - bas > 10 ? [bas, haut] : [-24, 24]
  }
  hauteurPermise(t, P = this.E.place) { const [b, h] = this.couverture(P), d = Math.atan(this.demiBase(P)[1] / this.E.z) / RAD, lo = b + d, hi = h - d; return lo > hi ? (lo + hi) / 2 : borne(t, lo, hi) }      // un écran haut baisse et lève moins le regard
  borneRegard() { const E = this.E, P = E.place; if (!P || !P.rond) return; const t = this.hauteurPermise(E.t); if (t !== E.t) { E.t = t; E.vt = 0 } }
  /* place à une seule image : cadrage fixe, même traitement que le tour */
  camera() {
    const E = this.E, P = E.place
    if (P) { const m = E.marche, s = m && m.route[0], p = s ? P.p.map((x, i) => mele(x, s.vers.p[i], m.u)) : P.p; return P.rond ? this.camRond(P, E.l, E.t, E.z, p) : this.camPlat(P.vues[0], E.z, E.px, E.py, P.vues[0].T, p) }
    return this.camTour(E.a)
  }
  /* chemin lissé qui passe exactement par chaque caméra réelle */
  camTour(a) {
    const i = Math.floor(a + 1e-9), f = a - i, V = j => this.tour[this.ferme ? ((j % this.n) + this.n) % this.n : borne(j, 0, this.n - 1)].vues[0]; if (Math.abs(f) < 1e-4) return this.camPlat(V(i), this.E.z, this.E.px, this.E.py)
    const q = [-1, 0, 1, 2].map(j => V(i + j)), l0 = q[1].l, L = q.map(v => l0 + tour360(v.l - l0)); L[3] = L[2] + tour360(q[3].l - q[2].l)
    const D = [0, 1, 2].map(j => Math.hypot(...q[j + 1].p.map((x, k) => x - q[j].p[k])))      // pas inégaux admis
    const cr = (a, b, c, d) => { const m = D[0] > 1e-6 ? ((b - a) / D[0] * D[1] + (c - b) / D[1] * D[0]) / (D[0] + D[1]) * D[1] : c - b, n = D[2] > 1e-6 ? ((c - b) / D[1] * D[2] + (d - c) / D[2] * D[1]) / (D[1] + D[2]) * D[1] : c - b, g = f * f, h = g * f; return (2 * h - 3 * g + 1) * b + (h - 2 * g + f) * m + (3 * g - 2 * h) * c + (h - g) * n }
    return this.camPlat(q[1], this.E.z, this.E.px, this.E.py, axes(cr(...L), cr(...q.map(v => v.t))), [0, 1, 2].map(k => cr(...q.map(v => v.p[k]))))
  }
  /* image chargée la plus proche, d'un côté ou de l'autre */
  autour(a) {
    const bon = i => { if (!this.ferme && (i < 0 || i >= this.n)) return false; const v = this.tour[((i % this.n) + this.n) % this.n].vues[0], k = Math.round(this.E.h); return !!(this.tex(v, k) || this.tex(v, k, true)) }, g0 = Math.floor(a + 1e-6), pas = Math.floor(this.n / 2); let g = null, d = null
    for (let e = 0; e <= pas && g === null; e++) if (bon(g0 - e)) g = g0 - e; if (g !== null && Math.abs(a - g) < 1e-3) return [g, null]
    for (let e = 1; e <= pas && d === null; e++) if (bon(g0 + e)) d = g0 + e; return [g, d]
  }
  /* vrai si un passage marqué « fondu » se trouve entre ces deux vues du tour */
  coupe(g, d) { if (this.coupes.size) for (let i = g; i < d; i++) if (this.coupes.has(this.index(i))) return true; return false }
  scene() {
    const E = this.E, vueTour = i => this.tour[this.index(i)]
    if (E.fondu) { const f = E.fondu; const etat = x => { const P = x.point; if (P.rond) { const c = this.camRond(P, x === f.vers ? E.l : x.l, x === f.vers ? E.t : x.t, x.z); return { cam: c, V: this.peintes(P, c, x.h) } } const c = this.camPlat(P.vues[0], x.z, x.px, x.py); return { cam: c, V: this.peintes(P, null, x.h) } }; const a = etat(f.de), b = etat(f.vers), x = !a.V.length ? f.de : !b.V.length ? f.vers : null, va = x === f.vers, C = x && x.point.C, F = C && C.film && this.film(C.film, Math.round(x.h === undefined ? E.h : x.h)), q = F ? this.rangFilm(C.points.indexOf(x.point), C) : 0, du = !!F && F.peut(q), u = lisse(0, 1, f.t); return { genre: 'fondu', a: a.V, camA: a.cam, b: b.V, camB: b.cam, t: !a.V.length ? 1 : va && du ? 0 : u, voile: du ? { film: F, a: q, cam: va ? b.cam : a.cam, o: va ? u : 1 - u } : null } }
    if (E.place) {
      const P = E.place, cam = this.camera(), m = E.marche
      if (!m || m.u <= 0) { const V = this.peintes(P, cam); return V.length ? { genre: 'un', a: V, cam } : null }
      const s = m.route[0], B = s.vers
      if (m.film) { const F = m.film, a = m.u * (F.n - 1), r = F.regard(a), c = this.camRond(P, E.l, E.t, E.z, r.p); if (m.depart < 1) return { genre: 'un', a: this.peintes(P, c), cam: c, voile: { film: F, a, cam: c, o: m.depart } }; return { genre: 'film', film: F, a, cam: c } }
      if (m.fondu ??= !this.G.relief || this.enFondu(s, E.lb ?? E.l)) {      // porte, ou trop de trous de ce côté : on avance dans l'image, puis fondu
        const d = [B.p[0] - P.p[0], B.p[1] - P.p[1]], n = Math.hypot(...d) || 1, f = P.rond ? (d[0] * cam.T[0] + d[1] * cam.T[1]) / n : 1, u = m.u, za = 1 + .26 * f * u, zb = 1 - .2 * f * (1 - u), A = P.rond ? this.camRond(P, E.l, E.t, E.z * za) : this.camPlat(P.vues[0], za), C = B.rond ? this.camRond(B, E.l, E.t, E.z * zb) : this.camPlat(B.vues[0], 1)
        return { genre: 'fondu', a: this.peintes(P, A), camA: A, b: this.peintes(B, C), camB: C, t: lisse(.22, .78, u) }
      }
      return { genre: 'relief', a: this.peintes(P, cam), b: this.peintes(B, cam), cam, t: m.u, proche: .25, trous: this.trous }
    }
    if (E.vol && E.vol.etape === 'film') { const { a, cam } = this.camVol(); return { genre: 'film', film: E.vol.film, a, cam, voile: E.vol.voile } }
    const D2 = this.heures2(); if (D2) { const a = this.rangFilm(E.a), { A, B, t } = D2, pa = A.peut(a), pb = B.peut(a); if (pa && pb || pa && t < .5 || pb && t >= .5) { const X = pa && (pb || t < .5) ? A : B, cam = this.camFilm(X, a); return { genre: 'film', film: X, a, cam, net: null, voile: X === A && pb && t > 0 ? { film: B, a, cam, o: t, de: A, k: D2.k } : null } } }
    const F = this.film(this.C.film); if (F && Math.abs(E.h - Math.round(E.h)) < 1e-4) {
      const a = this.rangFilm(E.a), pose = Math.abs(E.a - Math.round(E.a)) < 1e-3, v = this.vueProche(), nette = pose && this.tex(v, Math.round(E.h), true), base = pose && this.tex(v, Math.round(E.h), false)
      if (F.peut(a) || (!base && !nette && F.proche(a))) return { genre: 'film', film: F, a, cam: this.camFilm(F, a), net: nette ? { v, im: { a: nette.tex, b: null, m: 0 } } : null, voile: E.pose && { ...E.pose, cam: this.camFilm(F, a) } }
      if (!base && !nette) return null
    }
    const [g, d] = this.autour(E.a); if (g === null && d === null) return null
    const cam = this.camera(), V = i => i === null ? [] : this.peintes(vueTour(i)), exact = x => x !== null && Math.abs(E.a - x) < 1e-3
    if (exact(g)) return { genre: 'un', a: V(g), cam }
    if (g === null || d === null) { const s = g === null ? d : g; return { genre: 'relief', a: V(s), b: [], cam, t: 0, proche: this.C.proche } }
    const t = (E.a - g) / (d - g), angle = Math.abs(tour360(vueTour(g).vues[0].l - vueTour(d).vues[0].l))
    if (this.coupe(g, d)) { const plan = i => V(i).map(x => ({ ...x, prof: null, loin: vueTour(i).loin })); return { genre: 'plan', a: plan(g), b: plan(d), cam, t: lisse(.25, .75, t), proche: this.C.proche } }
    if (angle > 26) { const c = i => this.camPlat(vueTour(i).vues[0]); return { genre: 'fondu', a: V(g), camA: c(g), b: V(d), camB: c(d), t: lisse(.3, .7, t) } }      // trop loin l'une de l'autre : simple fondu
    return { genre: 'relief', a: V(g), b: V(d), cam, t, proche: this.C.proche, trous: this.trous }
  }

  /* ---------------- animation : une seule boucle, arrêtée quand plus rien ne bouge */
  animer() { if (!this.boucle && !this.clos) this.boucle = requestAnimationFrame(t => this.tenir(t)) }
  /* une erreur ne doit jamais figer la visite : on la note, on revient à un état sûr, et la boucle continue */
  tenir(t) {
    this.boucle = 0; try { this.pas(t); this.chutes = 0 } catch (e) {
      this.chutes = (this.chutes || 0) + 1; const m = 'boucle : ' + (e && e.message || e); if (!this.erreurs.includes(m)) { this.erreurs.push(m); this.dire('erreur', m) }
      try { this.rassurer() } catch (x) {} if (this.chutes < 4) this.animer(); else { clearTimeout(this.relance); this.relance = setTimeout(() => this.animer(), 400) }
    }
  }
  rassurer() {
    const E = this.E, n = this.M.heures.length - 1, nombre = (x, d) => Number.isFinite(x) ? x : d; E.hb = borne(Math.round(nombre(E.hb, 0)), 0, n); E.h = borne(Math.round(nombre(E.h, E.hb)), 0, n); E.tireHeure = false
    E.a = nombre(E.a, 0); E.but = Math.round(nombre(E.but, E.a)); E._a = E._z = E._l = 0; E.l = nombre(E.l, 0); E.t = nombre(E.t, 0); E.z = E.zb = borne(nombre(E.z, 1), 1, 8); E.vl = E.vt = 0; E.marche = E.attente = E.fondu = E.ancre = null; if (E.vol) { E.vol = null; this.rendre() } E.elan = 0; E.px = nombre(E.px, 0); E.py = nombre(E.py, 0)
  }
  rebond(k, but, w, dt, eps, E = this.E) { const n = '_' + k, x = E[k] - but, v = E[n] || 0; if (Math.abs(x) < eps && Math.abs(v) < eps * 5) { E[k] = but; E[n] = 0; return false } const b = v + w * x, e = Math.exp(-w * dt); E[k] = but + (x + b * dt) * e; E[n] = (v - w * b * dt) * e; return true }
  pas(maintenant) {
    if (this.clos || this.perdu) return
    const E = this.E, vrai = this.avant ? maintenant - this.avant : 16, dt = Math.min(.1, vrai / 1000); this.avant = maintenant; let vit = false, bouge = false
    const Fi = !E.place && !E.fondu && this.film(this.C.film); if (Fi && E.elan && this.premiere && !this.doigts.size) { const x = this.rangFilm(E.a), y = this.rangFilm(E.a + E.elan); if (Fi.chargee(x, y) && Fi.prete(x, x + 2 * Fi.g) && maintenant - this.premiere > 350) { E.but = E.a + E.elan; E.ressort = 1.5; E.elan = 0 } else vit = true } else if (E.elan && this.premiere && !this.doigts.size) { const but = this.index(E.a + E.elan); let la = this.pret(this.tour[Math.round(but)]); if (maintenant - this.premiere < 5000) for (let e = 0; la && e <= E.elan; e++) { const T = this.tour[this.index(Math.round(E.a + e))], v = T.vues[0]; la = this.pret(T) && (!this.G.relief || !('prof' in v.o) || !!this.prof(v)) } if (la && maintenant - this.premiere > 350) { E.but = E.a + E.elan; E.ressort = 1.5; E.elan = 0 } else vit = true }
    // tour
    if (E.allure && !E.fondu && !this.doigts.size) { const g = Math.min(this.n - 1, Math.floor(E.a + 1e-6) + 1), T = this.tour[g]; if (E.a >= this.n - 1 - 1e-3) { E.a = E.but = this.n - 1; E.allure = 0; this.dire('allure', false) } else if (Fi ? Fi.peut(this.rangFilm(Math.min(this.n - 1, E.a + Math.max(E.v || 0, .5) * dt))) : this.pret(T) || !this.aHeure(T, Math.round(E.h))) { const max = this.n / 26, fin = Math.min(1, .12 + (this.n - 1 - E.a) / (this.n * .06)); E.v = Math.min(max * fin, (E.v || 0) + max * dt / .7); E.a = Math.min(this.n - 1, E.a + E.v * dt); E.but = E.a; E._a = 0; bouge = true } else { E.v = 0; vit = true } }
    else if (!E.place && !this.doigts.size) { E.v = 0; if (this.rebond('a', E.but, this.calme ? 40 : E.ressort, dt, .004)) bouge = true; else if (this.ferme && (E.a < 0 || E.a >= this.n)) E.a = E.but = Math.round(this.index(E.a)) % this.n } else if (E.tire) bouge = true
    if (E.vol) { const m = this.avancerVol(dt); if (m > 1) bouge = true; else if (m) vit = true }
    if (E.tb !== undefined) { if (this.rebond('t', E.tb, 4, dt, .02)) bouge = true; else E.tb = undefined }
    // regard dans une place
    if (E.place && !this.doigts.size && (E.vl || E.vt)) { E.l += E.vl * dt; E.t += E.vt * dt; const f = Math.exp(-dt * (this.calme ? 40 : 3.6)); E.vl *= f; E.vt *= f; if (Math.hypot(E.vl, E.vt) < .35) E.vl = E.vt = 0; bouge = true }
    if (E.lb !== undefined) { if (this.rebond('l', E.lb, E.guide ? (E.attente && this.filmPas(E.attente[0]) ? 6 : 3.2) : 6, dt, .02)) bouge = true; else E.lb = undefined }
    if (this.rebond('z', E.zb, 11, dt, .0006)) bouge = true
    if (E.place) this.borneRegard()
    if (!E.place || !E.place.rond) { const v = E.place ? E.place.vues[0] : this.tour[this.index(Math.round(E.a))].vues[0], c = this.cadrePlat(v); if (E.ancre) { E.px = E.ancre.x - E.ancre.u * c.s; E.py = E.ancre.y - E.ancre.v * c.h } const n = this.cadrePlat(v); E.px = n.x; E.py = n.y }
    // marche de place en place
    const Fp = E.attente && this.filmPas(E.attente[0]); if (Fp) {
      const dl = tour360(E.l - Fp.F.l[0]), dp = E.t - Fp.F.t[0], fait = E.tb === undefined || Math.abs(E.t - this.hauteurPermise(E.tb)) < 1.2; this.alleger(Fp, E.passe && E.passe.film, !this.o.telephone && this.film(this.C.film)); Fp.suivre(0, 20); vit = true
      if (E.lb === undefined && Math.abs(dl) > 2) E.attente = null      // le visiteur a repris la main
      else if (Math.abs(dl) < 1.2 && fait && Fp.prete(0, Math.min(Fp.n - 1, Fp.g * 2 - 1)) && (Fp.a2(Fp.haut, 0) && Fp.a2(Fp.haut, Math.min(Fp.n, Fp.g) - 1) || (E.guet = (E.guet || 0) + dt) > .6)) { E.guet = 0; Fp.manque = false; Fp.fonte = 1; let L = 0; for (let i = 1; i < Fp.n; i++) L += Math.hypot(...[0, 1, 2].map(k => Fp.F.p[i * 3 + k] - Fp.F.p[i * 3 - 3 + k])); E.marche = { route: E.attente, u: 0, v: 0, depart: 0, film: Fp, ecart: [dl, dp], metres: Math.max(.3, L) }; E.attente = null; E.lb = E.tb = undefined }
    } else if (E.attente && this.pret(E.attente[0].vers, undefined, this.camRond(E.attente[0].vers, E.lb ?? E.l, E.t, E.z)) && (E.lb === undefined || this.pret(E.place, undefined, this.camRond(E.place, E.lb, E.t, E.z)))) { E.marche = { route: E.attente, u: 0, v: 0 }; E.attente = null } else if (E.attente) vit = true
    if (E.passe) { E.passe.o -= dt / .22; if (E.passe.o <= 0) E.passe = null; vit = true }
    if (E.pose) { E.pose.o -= dt / .3; if (E.pose.o <= 0 || E.vol || E.place || E.fondu) E.pose = null; vit = true }
    if (E.marche) bouge = (E.marche.film ? this.avancerFilm(dt) : this.avancer(dt)) || bouge
    else if (E.place && !E.attente && !E.fondu && E.repos > .4 && this.avecFilm) this.preparerPas()
    if (E.fondu) { E.fondu.t += dt / (this.calme ? .2 : E.fondu.duree); const f = E.fondu, u = lisse(0, 1, f.t); f.de.z = mele(f.de.z0, f.de.z1, u); f.vers.z = mele(f.vers.z0, f.vers.z1, u); if (f.de.ancre) { const c = this.cadrePlat(f.de.point.vues[0], f.de.z), a = f.de.ancre; f.de.px = a.x - a.u * c.s; f.de.py = a.y - a.v * c.h } if (f.vers.ancre) { const c = this.cadrePlat(f.vers.point.vues[0], f.vers.z), a = f.vers.ancre; f.vers.px = a.x - a.u * c.s; f.vers.py = a.y - a.v * c.h } if (f.t >= 1) { E.fondu = null; this.dire('lieu', this.etat()) } bouge = true }
    // heure : l'image n'avance que si la suivante est prête
    const D2 = this.heures2(); if (D2 && D2.A.peut(this.rangFilm(E.a)) && D2.B.peut(this.rangFilm(E.a))) {
      const ecart = E.hb - E.h, pas = E.tireHeure ? Math.abs(ecart) * (1 - Math.exp(-dt * 16)) : dt / (this.calme ? .2 : 1.9); E.h = Math.abs(ecart) <= Math.max(pas, .002) ? E.hb : E.h + Math.sign(ecart) * pas; vit = true
    } else if (D2) vit = true
    else if (E.h !== E.hb && !E.vol) {
      const n = this.M.heures.length - 1, entier = Math.round(E.h); if (Math.abs(E.h - entier) < 1e-4) E.h = borne(entier, 0, n)      // 0,9999999 vaut 1 : sinon on cherchait une heure de trop
      const sens = Math.sign(E.hb - E.h), k = borne(sens > 0 ? Math.floor(E.h) + 1 : Math.ceil(E.h) - 1, 0, n), P = E.place || this.tour[this.index(Math.round(E.a))]
      if (sens && !E.marche && !E.fondu && this.aHeure(P, k) && this.pret(P, k, E.place && E.place.rond ? this.camera() : null) && (E.place || Math.abs(E.a - Math.round(E.a)) < .01)) {
        const but = sens > 0 ? Math.min(E.hb, k) : Math.max(E.hb, k), ecart = Math.abs(but - E.h), pas = E.tireHeure ? ecart * (1 - Math.exp(-dt * 16)) : dt / (this.calme ? .2 : .9); E.h = ecart <= Math.max(pas, .002) ? but : E.h + sens * pas; vit = true
      } else if (!this.aHeure(P, k) && E.place) { E.hb = borne(Math.round(E.h), 0, n); E.h = E.hb }
    }
    const autre = this.recadrer(); if (autre === true) bouge = true; else if (autre) vit = true
    // film : vitesse vue par l'écran, doigt compris
    const Fa = !E.place && !E.fondu && this.film(this.C.film); if (Fa && !(E.vol && E.vol.etape === 'film')) {
      let d = this.aVu && this.aVu[0] === this.C ? E.a - this.aVu[1] : 0; this.aVu = [this.C, E.a]; if (this.C.ferme) d = ((d + this.n / 2) % this.n + this.n) % this.n - this.n / 2; const x = d * Fa.n / this.n / Math.max(dt, .004); this.vf = Math.abs(x) > 1 || bouge || this.doigts.size ? mele(this.vf || 0, x, Math.min(1, dt / .06)) : 0; if (this.derniere && this.derniere.genre === 'film' && this.vf) Fa.menager(vrai); const N2 = !E.vol && this.heures2(), Fb = N2 && (N2.A === Fa ? N2.B : N2.A); this.part(Fa, Fb ? .6 : 1); if (Fb) { this.part(Fb, .6); if (Fb.enVue !== Fa) { Fb.enVue = Fa; Fb.economie = true } Fb.suivre(this.rangFilm(this.index(E.a)), Math.abs(this.vf) < 1 ? 0 : this.vf); vit = true } else if (Fa.enVue) { Fa.enVue = null; Fa.economie = this.o.telephone } const Vd = !E.vol && this.C === this.circuits.balade && E.a < 3 && this.filmVol(); if (!E.vol) this.alleger(Fa, Fb, Vd, E.pose && E.pose.film, autre); if (Vd && this.vf <= 0) Vd.suivre(Vd.n - 1, 0); Fa.suivre(this.rangFilm(this.index(E.a)), Math.abs(this.vf) < 1 ? 0 : this.vf); if (this.oisif() && (!this.o.telephone || !Fa.enRoute) && this.M.descente && this.C === this.circuits.tour && Fa.bas.blocs.size === Fa.bas.fichiers.length) { const D = this.film((this.debout && this.M.haut && this.M.haut.descente || this.M.descente).film); if (D) { D.economie = this.o.telephone || Fa.haut && Fa.haut.blocs.size < Fa.haut.fichiers.length; D.a = 0; D.v = 0; D.charger(); if (!this.o.telephone && E.h === E.hb && D.complet() && this.M.heures.length > 1) { const S = this.film(this.C.film, E.h ? E.h - 1 : 1); if (S) { S.economie = true; S.a = this.rangFilm(this.index(E.a)); S.v = 0; S.charger() } } } }
    }
    this.televerser(bouge ? 1 : 3); if (this.aPoser.length) vit = true
    for (const p of this.pieces.values()) if (p.tex && p.sorte.endsWith('.net') && p.fonte < 1) { p.fonte = Math.min(1, p.fonte + dt / .28); vit = true }
    { const v = !bouge && !this.doigts.size && Fa && !E.vol && this.tex(this.vueProche(), Math.round(E.h), true); const o = this.netFonte || 0; this.netFonte = v ? Math.min(1, o + dt / .3) : 0; if (v && this.netFonte < 1) vit = true }
    const avant = E.repos; E.repos = bouge || this.doigts.size ? 0 : E.repos + dt; if (E.repos > 0 && E.repos < (this.C.ferme && !E.place && !E.vol && this.M.descente ? 1.1 : .3)) vit = true
    if (bouge || (avant <= .12 && E.repos > .12) || E.h !== E.hb) { if (!this.prochain || maintenant > this.prochain) { this.prochain = maintenant + 90; this.planifier() } else vit = true }
    this.peindre(); if (!this.premiere && this.derniere) { this.premiere = maintenant; this.dire('premiere', { ms: Math.round(performance.now() - this.debut), octets: this.octetsAvant }); this.replanifier(); this.prechauffer() }
    this.doser(vrai)
    if (this.premiere && this.M.bateaux && !this.armee && E.repos > .3) this.armer()
    if (bouge || vit || (this.planches && this.voile < 1 && this.mer)) this.animer(); else { this.avant = 0; if (this.mer && !this.calme && !document.hidden && (this.vie || 0) < 150) { clearTimeout(this.houle); this.houle = setTimeout(() => this.animer(), 42) } }      // à l'arrêt, la mer vit doucement (24 images par seconde), et s'arrête d'elle-même
  }
  /* carte trop lente : on allège l'image de mouvement, jamais l'image à l'arrêt. Elle remonte après « patience » secondes de mouvement fluide.
     Si la remontée fait de nouveau ralentir, on attend deux fois plus longtemps avant de réessayer : pas de va-et-vient */
  doser(vrai) {
    if (!this.derniere || this.derniere.genre !== 'relief' || vrai >= 200) return
    this.duree = this.duree ? this.duree * .95 + vrai * .05 : vrai; if (this.o.echelle) return
    const lent = vrai > 24; this.lents = this.lents * .9 + (lent ? .1 : 0); this.aise = lent ? Math.max(0, this.aise - .1) : this.aise + vrai / 1000
    if (this.lents > .6 && this.ech > .55) { if (this.montee) this.patience = Math.min(60, this.patience * 2); this.montee = false; this.ech = Math.max(.55, +(this.ech - .15).toFixed(2)); this.lents = this.aise = 0 }
    else if (this.aise > this.patience && this.ech < 1) { this.ech = Math.min(1, +(this.ech + .15).toFixed(2)); this.montee = true; this.lents = this.aise = 0 }
    else if (this.montee && this.aise > 8) { this.montee = false; this.patience = 2.5 }
  }
  /* bateaux : leur place suit l'heure (le soleil tiré vers le soir les fait avancer, vers le matin reculer), plus une lente avancée tant qu'on regarde la mer */
  async armer() {
    const B = this.M.bateaux; if (!B || !this.G.relief || this.armee) return; this.armee = true
    for (const h of this.M.heures) if (B.planches[h.cle] && !this.clos) try { let o = null; for (let k = 0; !o; k++) try { o = await chercher(this.o.dossier, 'bateaux.' + h.cle) } catch (e) { if (k > 2 || this.clos) throw e; await new Promise(f => setTimeout(f, [900, 3000, 8000][k])) }
      const im = await imageDe(o, 'image/webp'); (this.planches ||= {})[h.cle] = this.G.image(im, true); this.G.fixe += B.taille[0] * B.taille[1] * 16 / 3; this.animer() } catch (e) { this.erreurs.push(e.message) }
  }
  bateaux(s, dt) {
    const B = this.M.bateaux, G = this.G, Q = this.planches; this.mer = false; if (!B || !G.relief || !Q) return
    const E = this.E, montre = s.genre === 'un' || s.genre === 'relief' || s.genre === 'film' && !!s.film.prof; this.voile = borne((this.voile || 0) + (montre ? dt / .35 : -dt / .16), 0, 1); if (!montre && (this.voile <= 0 || !this.dernierRelief)) return
    const P = E.place || this.tour[this.index(Math.round(E.a))], H = this.M.heures, h = this.aHeure(P, Math.round(E.h)) ? E.h : this.heureDe(P), k = borne(Math.floor(h + 1e-6), 0, H.length - 1), jour = Q[H[k].cle] || Object.values(Q)[0], soir = Q[(H[k + 1] || H[k]).cle], cam = montre ? s.cam : s.camA
    const rang = H.length > 1 ? h / (H.length - 1) : 0, L = []
    for (const x of B.flotte) {
      const S = B.sortes[x.s], dx = x.a[0] - x.de[0], dy = x.a[1] - x.de[1], n = Math.hypot(dx, dy), u = mele(x.u[0], x.u[1], rang) + .25 * (1 - Math.exp(-(this.vie || 0) * x.v / n / .25)), p = [x.de[0] + dx * u, x.de[1] + dy * u, B.mer], v = vers(cam.T, [p[0] - cam.p[0], p[1] - cam.p[1], p[2] - cam.p[2]]); if (v[0] < 40) continue
      const cx = v[1] / v[0] / cam.tx * cam.cadre[0] + cam.cadre[2], cy = v[2] / v[0] / cam.ty * cam.cadre[1] + cam.cadre[3], r = S.m[0] / 2 / v[0] / cam.tx * cam.cadre[0]; if (Math.abs(cx) > 1 + r || Math.abs(cy) > 1 + r * 2) continue
      const N = S.cases.length, a = borne(tour360(Math.atan2(cam.p[1] - p[1], p[0] - cam.p[0]) / RAD - x.cap - (S.de + S.a) / 2) / (S.a - S.de) + .5, 0, 1) * (N - 1), i = Math.min(N - 2, Math.floor(a)), c = j => { const q = S.cases[j], [l, g] = B.taille; return [q[0] / l, q[1] / g, q[2] / l, q[3] / g] }
      L.push({ p, m: S.m, eau: S.eau, A: c(i), B: c(i + 1), meler: lisse(.35, .65, a - i), o: x.o * this.voile * (P.C && P.C.nom === 'tour' ? .72 : 1), d: v[0] })
    }
    if (!L.length) return; L.sort((a, b) => b.d - a.d); let proche, t = 0
    if (s.genre === 'relief') { proche = s.proche; t = s.b.length ? (s.a.length ? s.t : 1) : 0; this.dernierRelief = proche }
    else if (s.genre === 'film') {
      proche = E.place ? .25 : this.C.proche; const v = this.vueProche(), p = !E.place && s.net && this.netFonte > 0 && this.prof(v); this.dernierRelief = proche
      if (p) { const q = this.tailleTravail(this.o.telephone ? .7 : 1).k; G.reliefFixe([{ v, prof: p, im: { a: s.net.im.a, b: null, m: 0 }, loin: 28 }], cam, Math.max(16, Math.round(this.L * q)), Math.max(16, Math.round(this.H * q)), proche, [this.L, this.H, ...cam.p, ...cam.T, cam.tx, cam.ty, ...cam.cadre, v.nom].join()) }
      else { const q = Math.sqrt(1.6e5 / (this.L * this.H)); s.film.relief(s.a, cam, Math.max(16, Math.round(this.L * q)), Math.max(16, Math.round(this.H * q)), proche) }
    } else if (s.genre === 'un') { proche = s.a[0].v.point.rond ? .25 : (s.a[0].v.point.C || this.C).proche; const R = s.a.filter(x => x.prof); if (!R.length) return; const q = this.tailleTravail(this.o.telephone ? .7 : 1).k; G.reliefFixe(R, cam, Math.max(16, Math.round(this.L * q)), Math.max(16, Math.round(this.H * q)), proche, [this.L, this.H, ...cam.p, ...cam.T, cam.tx, cam.ty, ...cam.cadre, ...R.map(x => x.v.nom)].join()); this.dernierRelief = proche }
    else proche = this.dernierRelief
    G.bateaux(L, cam, this.L, this.H, t, proche, soir && soir !== jour ? [jour, soir] : [jour], h - k, this.vie || 0); this.mer = montre
  }
  /* une image de film posée en transparence : départ et arrivée se fondent dans la photo fixe */
  voiler(W) { const gl = this.G.gl, c = W.film.haut && W.film.a2(W.film.haut, W.a) ? W.film.haut : W.film.a2(W.film.bas, W.a) ? W.film.bas : null; if (c) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE); const H = this.M.heures; W.film.venue = W.de ? { de: W.de, t: W.o, lampes: H[W.k + 1].h >= 20, front: this.front } : null; W.film.paire(c, W.a, W.cam, W.de ? borne(lisse(0, 1, W.o), .0001, .9999) : lisse(0, 1, W.o)); W.film.venue = null; gl.disable(gl.BLEND) } }
  /* toile effacée et image demandée pas encore arrivée : la photo la plus proche déjà sur la carte */
  secours() {
    const E = this.E; if (E.place) return null; const [g, d] = this.autour(E.a), i = g === null ? d : d === null || E.a - g <= d - E.a ? g : d; if (i === null) return null
    const P = this.tour[this.index(i)], a = this.peintes(P); return a.length ? { genre: 'un', a, cam: this.camPlat(P.vues[0]) } : null
  }
  peindre() {
    if (!this.premiere && this.E.elan && performance.now() - this.debut < 6000 && !this.pret(this.tour[this.index(Math.round(this.E.a))])) { clearTimeout(this.patience); this.patience = setTimeout(() => this.animer(), 200); return }      // ouverture : on attend l'image de départ, une voisine se verrait de travers
    const s = this.scene() || (this.efface && this.premiere ? this.secours() : null); if (!s || !this.L) return; this.efface = false
    if (s.genre === 'film') { const m = performance.now(), dt = Math.min(.1, (m - (this.tic || m)) / 1000); this.tic = m; if (s.film.dessiner(s.a, s.cam, this.L, this.H, dt)) this.animer(); if (s.voile) this.voiler(s.voile); if (s.net && this.netFonte > 0) this.G.poserSur([s.net], s.cam, this.L, this.H, lisse(0, 1, this.netFonte)); if (this.mer && !this.calme) this.vie = (this.vie || 0) + dt; this.bateaux(s, dt); this.derniere = s; this.images++; return this.dire('dessin', this) }
    this.G.dessiner(s, this.L, this.H, this.tailleTravail(this.ech).k); const q = this.E.passe || !this.E.place && this.E.pose; if (q && s.genre === 'un') s.voile = { ...q, cam: s.cam }; if (s.voile) this.voiler(s.voile); const m = performance.now(), dt = Math.min(.1, (m - (this.tic || m)) / 1000); this.tic = m; if (this.mer && !this.calme) this.vie = (this.vie || 0) + dt; this.bateaux(s, dt); this.noter(); this.derniere = s; this.images++; this.dire('dessin', this) }
  /* marche filmée : vitesse douce au départ et à l'arrivée ; si la suite n'est pas prête, on attend, jamais d'image sautée */
  avancerFilm(dt) {
    const E = this.E, m = E.marche, s = m.route[0], F = m.film, fin = F.n - 1, max = this.calme ? 20 : 1.5, but = Math.min(max, Math.sqrt(4.4 * (1 - m.u) * m.metres) + .06), k = Math.exp(-5 * dt)
    m.v = m.v < but ? Math.min(but, m.v + 3 * dt) : but; const u = Math.min(1, m.u + m.v * dt / m.metres); F.suivre(m.u * fin, m.v / m.metres * fin); if (F.peut(u * fin)) m.u = u; else m.v = 0
    m.depart = Math.min(1, m.depart + dt / .16); m.ecart = m.ecart.map(x => x * k); const r = F.regard(m.u * fin); E.l = r.l + m.ecart[0]; E.t = this.hauteurPermise(r.t + m.ecart[1]); E.vl = E.vt = 0
    if (m.u >= 1 - 1e-3 && this.pret(s.vers, undefined, this.camRond(s.vers, E.l, E.t, E.z))) { E.place = s.vers; E.passe = { film: F, a: fin, o: 1 }; this.vus.add(s.vers.nom); m.route.shift(); E.marche = null; if (m.route.length) { this.viserPas(m.route[0]); E.attente = m.route } else this.versLaPiece(); this.dire('lieu', this.etat()) }
    return true
  }
  /* arrivé dans un endroit étroit, ou le nez contre un mur : le regard tourne de lui-même vers la belle direction, ou la partie dégagée, la plus proche */
  versLaPiece() {
    const E = this.E, Q = E.place && this.M.points[E.place.nom], D = Q && Q.libre; if (!D) return
    if (Q.beaux) { const d = Q.beaux.map(b => ((b - E.l + 180) % 360 + 360) % 360 - 180).sort((a, b) => Math.abs(a) - Math.abs(b))[0]; if (Math.abs(d) > 22) { E.lb = E.l + d; E._l = 0; E.guide = true } return }
    const n = D.length, v = l => D[((Math.round(l / 360 * n) % n) + n) % n]; if (v(E.l) >= 1.2) return
    for (let d = 360 / n; d <= 180; d += 360 / n) for (const s of v(E.l + d) > v(E.l - d) ? [1, -1] : [-1, 1]) if (v(E.l + s * d) >= 2.4) { E.lb = E.l + s * d; E._l = 0; E.guide = true; return }
  }
  /* à l'arrêt : les trajets devant soi se chargent d'avance */
  preparerPas() {
    const E = this.E, P = E.place, L = P.liens.map(l => ({ l, d: Math.abs(tour360(Math.atan2(l.vers.p[1] - P.p[1], l.vers.p[0] - P.p[0]) / RAD - E.l)) })).sort((a, b) => a.d - b.d).slice(0, this.o.telephone ? 2 : 3).map(x => this.filmPas({ de: P, vers: x.l.vers })).filter(Boolean)
    if (!L.length) return; this.alleger(L[0], !this.o.telephone && this.film(this.C.film)); for (const F of L) if (F !== L[0]) { F.a = F.v = 0; F.charger() } if (L[0].a || !L[0].prete(0, 1)) L[0].suivre(0, 0)
  }
  avancer(dt) {
    const E = this.E, m = E.marche, s = m.route[0], L = Math.max(.2, Math.hypot(s.vers.p[0] - E.place.p[0], s.vers.p[1] - E.place.p[1])), suite = m.route[1], libre = suite && this.pret(suite.vers, undefined, this.camRond(suite.vers, E.l, E.t, E.z))
    let reste = (1 - m.u) * L; if (libre) for (const x of m.route.slice(1)) reste += Math.max(.4, x.metres)
    const max = this.calme ? 20 : 1.75, but = Math.min(max, Math.sqrt(2 * 2.6 * reste) + .06); m.v = m.v < but ? Math.min(but, m.v + 3.6 * dt) : but; m.u += m.v * dt / L
    if (m.u >= 1 - 1e-3) { const v = m.v; E.place = s.vers; this.vus.add(s.vers.nom); m.route.shift(); if (E.guide && m.route.length) this.viserPas(m.route[0]); m.u = 0; m.fondu = null; m.v = libre ? v : 0; this.dire('lieu', this.etat()); if (!m.route.length) E.marche = null; else if (!libre) { E.attente = m.route; E.marche = null } }
    return true
  }

  /* ---------------- commandes */
  etat() { const E = this.E; return { dedans: !!E.place, descente: !!E.vol && E.vol.etape === 'film' && (!E.vol.auto || E.vol.lent > 0), seule: !!E.vol && !!E.vol.auto && E.vol.lent > 0, attend: !!(E.vol && E.vol.la || E.place && this.promesse && this.promesse.long), parcours: this.C.nom, place: E.place && E.place.nom, piece: E.place && E.place.piece, vue: E.place ? null : this.tour[this.index(Math.round(E.a))].nom, heure: this.M.heures[Math.round(E.hb)], zoom: E.z } }
  arreter() { const E = this.E; this.oublier(); E.elan = 0; E.tb = undefined; E.guide = false; if (E.allure) { E.allure = 0; this.dire('allure', false) } E.vl = E.vt = 0; E.lb = undefined; if (!E.place) { E._a = 0 } }
  caler(vitesse = 0) {                                       // l'élan s'arrête toujours sur une vraie image de l'heure voulue
    const E = this.E, k = Math.round(E.hb), w = Math.abs(vitesse) > 1.2 ? 3 : 7.5; let but = Math.round(E.a + (this.calme ? 0 : vitesse / w)); if (Math.abs(vitesse) > 1.2 && but === Math.round(E.a) && Math.abs(E.a - but) < .3) but += Math.sign(vitesse)
    if (!this.ferme) but = borne(but, 0, this.n - 1); const bon = i => (this.ferme || (i >= 0 && i < this.n)) && this.aHeure(this.tour[this.index(i)], k); for (let e = 0; e < this.n; e++) { if (bon(but + e)) { but += e; break } if (bon(but - e)) { but -= e; break } }
    E.but = but; E._a = vitesse; E.ressort = w; this.animer()
  }
  tourner(n) { const E = this.E; if (E.place) { this.arreter(); E.lb = (E.lb === undefined ? E.l : E.lb) + n * 15 } else { E.elan = 0; E.a = E.a; E.but = Math.round(E.but + n); E.ressort = 7; const k = Math.round(E.hb); for (let e = 0; e < this.n && !this.aHeure(this.tour[this.index(E.but)], k); e++) E.but += Math.sign(n) || 1; if (!this.ferme) E.but = borne(E.but, 0, this.n - 1) } this.animer() }
  zoomMax() { const P = this.E.place; if (P && P.rond) return this.zoomMaxRond(P); return this.cadrePlat(P ? P.vues[0] : this.tour[this.index(Math.round(this.E.a))].vues[0]).max }
  zoomer(z, x = this.L / 2, y = this.H / 2) { const E = this.E; E.zb = borne(z, 1, this.zoomMax()); if (!E.place || !E.place.rond) { const c = this.cadrePlat(E.place ? E.place.vues[0] : this.tour[this.index(Math.round(E.a))].vues[0]); E.ancre = { x, y, u: (x - c.x) / c.s, v: (y - c.y) / c.h } } this.animer() }
  heure(k) { const E = this.E; E.tireHeure = false; E.hb = borne(Math.round(k), 0, this.M.heures.length - 1); E.elan = 0; if (!E.place) this.caler(); this.replanifier(); this.dire('heure', this.etat()); this.animer() }
  tirerHeure(x) { const E = this.E; E.tireHeure = true; E.elan = 0; const k = borne(x, 0, this.M.heures.length - 1); E.hb = k; if (!E.place && !this.aHeure(this.tour[this.index(Math.round(E.but))], Math.round(k))) this.caler(); this.animer() }
  lacherHeure() { this.heure(this.E.hb) }
  /* du dehors au dedans, et retour : on s'approche, puis fondu */
  entrer(nom, lacet) {
    const E = this.E, e = this.M.entree || {}, P = this.points[nom || e.point]; if (!P || E.fondu || E.vol || E.place === P) return false
    const k = this.heureDe(P); if (!this.aHeure(P, k)) return false
    const l = lacet ?? e.lacet ?? 0, cam = P.rond ? this.camRond(P, l, 0) : null; if (!this.pret(P, k, cam)) { this.promesse = () => this.entrer(nom, lacet); this.points[P.nom] === P && (this.M.entree = { point: P.nom, lacet: l }); this.replanifier(); clearTimeout(this.essai); this.essai = setTimeout(() => { if (this.promesse) this.promesse() }, 120); return true }
    this.promesse = null; this.arreter(); const T = this.tour[this.index(Math.round(E.a))], v = T.vues[0]; E.a = E.but = Math.round(this.index(E.a)); const q = this.projeter(P.p, this.camPlat(v)), c = this.cadrePlat(v), x = q ? q[0] * this.d : this.L / 2, y = q ? q[1] * this.d : this.H / 2
    E.retour = { z: 1, px: c.x0, py: c.y0 }; E.fondu = { t: 0, duree: 1.15, de: { point: T, h: E.h, z: E.z, z0: E.z, z1: E.z * 1.9, px: E.px, py: E.py, ancre: { x, y, u: (x - c.x) / c.s, v: (y - c.y) / c.h } }, vers: { point: P, z0: .86, z1: 1, z: .86, px: 0, py: 0 } }
    E.dehors = Math.round(E.hb); E.h = E.hb = k; E.place = P; this.vus.add(P.nom); E.l = l; E.t = -PENTE; E.z = E.zb = 1; E._z = 0; E.ancre = null; this.borneRegard(); this.planifier(); this.dire('lieu', this.etat()); this.animer(); return true
  }
  sortir() {
    const E = this.E, avant = this.promesse, dehors = avant && avant.dehors; if (dehors) this.promesse = null; if (!E.place || !this.n || E.fondu) return; const P = E.place, k = Math.round(E.hb); let i = Math.round(this.index(E.a)) % this.n; for (let e = 0; e < this.n; e++) { const j = [i + e, i - e].find(j => this.aHeure(this.tour[this.index(j)], k)); if (j !== undefined) { i = this.index(j); break } }
    const T = this.tour[i], v = T.vues[0], s = E.dehors !== undefined && this.aHeure(T, E.dehors) ? E.dehors : k, F = this.film(this.C.film, s), r = F ? this.rangFilm(i) : 0, depuis = dehors || performance.now(); if (!dehors) for (const net of [false, true]) { const p = this.pieces.get(this.cle(v, s, net)); if (p && p.etat === 'attend') { p.etat = 'vide'; p.essais = 0 } } let la = this.photoLa(T, s) || [false, true].some(net => { const p = this.pieces.get(this.cle(v, s, net)); return this.erreurs.includes('fichier absent : ' + this.cle(v, s, net)) || !!p && p.etat === 'absent' && !!p.octets }), bientot = false
    if (!la && F && F.chargee(r, r)) { F.suivre(r, 0); la = F.peut(r); bientot = true }      // la photo n'est pas là mais le film du tour, si : on sort sur son image, quelques instants plus tard, le temps de la décoder
    if (!la) { const t = performance.now() - depuis, fini = t >= 30000 && !(t < 60000 && [false, true].some(net => ['charge', 'octets', 'decode'].includes((this.pieces.get(this.cle(v, s, net)) || {}).etat))), long = t > 600 && !fini; if (!fini) this.promesse = Object.assign(() => this.sortir(), { dehors: depuis, film: F, long, point: T }); if (long !== !!(dehors && avant.long)) this.dire('lieu', this.etat()); if (fini) return; this.replanifier(); clearTimeout(this.essai); this.essai = setTimeout(() => { if (this.promesse) this.promesse() }, bientot ? 40 : 120); return }      // ni l'une ni l'autre : on attend dedans. On sort quand même si la photo n'existe pas sur le site. Au bout de six dixièmes, la page le dit. Rien ne vient pendant trente secondes, ou une minute si la photo est en route : la demande s'oublie, on reste dedans
    this.arreter(); E.marche = E.attente = null; E.place = null; E.a = E.but = i; E._a = 0; const de = { point: P, h: E.h, l: E.l, t: E.t, z: E.z, z0: E.z, z1: E.z * .86, px: 0, py: 0 }; E.z = E.zb = 1; E._z = 0; const c = this.cadrePlat(v, 1, 0, 0), q = this.projeter(P.p, this.camPlat(v, 1, c.x0, c.y0)) || [this.L / 2 / this.d, this.H / 2 / this.d]; E.px = c.x0; E.py = c.y0; E.ancre = null
    E.fondu = { t: 0, duree: 1.05, de, vers: { point: T, z0: 1.5, z1: 1, z: 1.5, px: c.x0, py: c.y0, ancre: { x: q[0] * this.d, y: q[1] * this.d, u: (q[0] * this.d - c.x0) / c.s0, v: (q[1] * this.d - c.y0) / (c.s0 * v.ty / v.tx) } } }
    if (E.dehors !== undefined && E.dehors !== k && this.aHeure(T, E.dehors)) { E.hb = E.dehors; if (this.tex(v, E.hb, false) || this.tex(v, E.hb, true) || F && F.peut(r)) E.h = E.hb } E.dehors = undefined; this.planifier(); this.dire('lieu', this.etat()); this.animer()
  }
  /* du tour à la balade, et retour */
  changer(nom, surPlace) {
    const E = this.E, C = this.circuits[nom]; if (E.vol) return this.detourner(nom); if (!C || C === this.C || E.fondu || E.place) return false; if (!surPlace && this.voler(nom)) return true; if (!surPlace && nom === 'tour' && this.M.descente && this.film(C.film)) C.a = this.M.descente.point; const T = C.points[Math.round(C.ferme ? ((C.a % C.n) + C.n) % C.n : borne(C.a, 0, C.n - 1))], k = this.heureDe(T)
    if (!this.pret(T, k)) { const cadre = nom === this.C.nom; this.promesse = Object.assign(() => this.changer(nom, surPlace), { cadre, vers: cadre ? null : nom, retour: !cadre && nom === 'tour' }); this.replanifier(); clearTimeout(this.essai); this.essai = setTimeout(() => { if (this.promesse) this.promesse() }, 120); return true }
    this.promesse = null; this.arreter(); const S = this.tour[this.index(Math.round(E.a))], de = { point: S, h: E.h, z: E.z, z0: E.z, z1: E.z * 1.25, px: E.px, py: E.py, ancre: { x: this.L / 2, y: this.H / 2, u: 0, v: 0 } }, c0 = this.cadrePlat(S.vues[0]); de.ancre.u = (this.L / 2 - c0.x) / c0.s; de.ancre.v = (this.H / 2 - c0.y) / c0.h
    this.C.a = Math.round(this.index(E.a)); this.prendre(C); E.a = E.but = this.tour.indexOf(T); E._a = 0; E.h = E.hb = k; E.z = E.zb = 1; E._z = 0; E.ancre = null; const v = T.vues[0], c = this.cadrePlat(v, 1, 0, 0); E.px = c.x0; E.py = c.y0
    E.fondu = { t: 0, duree: 1.1, de, vers: { point: T, z0: 1.12, z1: 1, z: 1.12, px: c.x0, py: c.y0, ancre: { x: this.L / 2, y: this.H / 2, u: (this.L / 2 - c.x0) / c.s0, v: (this.H / 2 - c.y0) / c.h } } }; this.planifier(); this.dire('lieu', this.etat()); this.animer(); return true
  }
  /* avance tout seul sur le chemin, jusqu'au bout ou jusqu'à ce qu'on touche l'image */
  marcher(oui = true) { const E = this.E; this.oublier(); if (this.ferme || E.place || E.vol) return; if (oui && E.a > this.n - 1.5) { E.a = E.but = 0; E._a = 0 } E.allure = oui ? this.n / 26 : 0; if (!oui) this.caler(0); this.dire('allure', !!oui); this.animer() }
  /* où aller ensuite : la place voisine pas encore vue, la pièce d'abord, plutôt devant soi ; sinon la plus proche pas encore vue ; sinon devant soi */
  proposer() {
    const E = this.E, P = E.place; if (!P || !P.rond || E.fondu) return null; const la = Q => this.aHeure(Q, Math.round(E.hb)), sens = Q => Math.abs(tour360(Math.atan2(Q.p[1] - P.p[1], Q.p[0] - P.p[0]) / RAD - E.l)) / 90, L = P.liens.filter(l => la(l.vers)); if (!L.length) return null
    const note = l => sens(l.vers) + (l.vers.piece === P.piece ? 0 : 1.6) + .2 * Math.hypot(l.vers.p[0] - P.p[0], l.vers.p[1] - P.p[1]), mieux = A => A.sort((a, b) => note(a) - note(b))[0].vers, neuves = L.filter(l => !this.vus.has(l.vers.nom)); let B = null
    if (neuves.length) B = mieux(neuves); else { const D = new Map([[P, 0]]), F = [P]; while (F.length && !B) { F.sort((a, b) => D.get(b) - D.get(a)); const x = F.pop(); if (x !== P && !this.vus.has(x.nom)) { B = x; break } for (const l of x.liens) if (la(l.vers)) { const d = D.get(x) + Math.hypot(l.vers.p[0] - x.p[0], l.vers.p[1] - x.p[1]); if (d < (D.get(l.vers) ?? 1e9)) { D.set(l.vers, d); F.push(l.vers) } } } }
    if (!B) { B = mieux(L) } return { nom: B.nom, piece: B.piece, autre: B.piece !== P.piece }
  }
  /* un clic au sol, loin de toute place, fait quand même avancer : la voisine de ce côté, sinon celle que la visite propose */
  versClic(x, y) { const P = this.E.place, s = P && P.rond ? this.auSol(x, y) : null; if (!s || s[2] > 14) return null; const a = Math.atan2(s[1] - P.p[1], s[0] - P.p[0]) / RAD, L = P.liens.filter(l => this.aHeure(l.vers, Math.round(this.E.hb))).map(l => [Math.abs(tour360(Math.atan2(l.vers.p[1] - P.p[1], l.vers.p[0] - P.p[0]) / RAD - a)), l.vers.nom]).sort((p, q) => p[0] - q[0]); if (L.length && L[0][0] < 40) return L[0][1]; const Q = this.proposer(); return Q && Q.nom }
  /* part d'image abîmée (%, vides et surfaces étirées) à mi-chemin, dans la direction regardée : le pire des deux secteurs voisins. Au-delà du seuil, fondu */
  trousVers(l, lacet) { if (!l.trous) return 0; const n = l.trous.length, x = ((lacet / 360 * n) % n + n) % n, i = Math.floor(x); return Math.max(l.trous[i], l.trous[(i + 1) % n]) }
  enFondu(l, lacet) { return l.porte || this.trousVers(l, lacet) > (this.M.seuil ?? 2) }
  /* chemin le plus court entre deux places ; à longueur voisine, celui qui évite les fondus */
  route(a, b) { const D = new Map([[a, 0]]), av = new Map(), F = new Set([a]); while (F.size) { let m = null; for (const x of F) if (!m || D.get(x) < D.get(m)) m = x; F.delete(m); if (m === b) break; for (const l of m.liens) { if (!this.aHeure(l.vers, Math.round(this.E.hb))) continue; const w = Math.hypot(l.vers.p[0] - m.p[0], l.vers.p[1] - m.p[1]), d = D.get(m) + w + (!this.filme(m, l.vers) && this.enFondu(l, this.E.l) ? .6 : 0); if (d < (D.get(l.vers) ?? 1e9)) { D.set(l.vers, d); av.set(l.vers, { de: m, vers: l.vers, porte: l.porte, trous: l.trous, metres: w }); F.add(l.vers) } } } const R = []; let x = b; while (av.has(x) && x !== a) { const s = av.get(x); R.unshift(s); x = s.de } return x === a ? R : [] }
  viserPas(s) { const E = this.E, F = this.filmPas(s), a = F ? F.F.l[0] : Math.atan2(s.vers.p[1] - s.de.p[1], s.vers.p[0] - s.de.p[0]) / RAD; E.lb = E.l + tour360(a - E.l); E._l = E._l || 0; if (F) { E.tb = this.hauteurPermise(F.F.t[0], s.de); E.guide = true } }
  aller(nom, guide) { const E = this.E, P = this.points[nom]; if (!E.place || !P || E.marche || E.fondu || P === E.place) return false; if (this.promesse && this.promesse.dehors) { const long = this.promesse.long; this.promesse = null; if (long) this.dire('lieu', this.etat()) } const r = this.route(E.place, P); if (!r.length) return false; E.vl = E.vt = 0; E.guide = !!guide; if (this.filmPas(r[0])) this.viserPas(r[0]); else if (guide) { this.viserPas(r[0]); E.tb = -PENTE } E.attente = r; E.zb = 1; this.planifier(); this.animer(); return true }
  /* écran (pixels CSS) <-> espace */
  projeter(p, cam = this.camera()) { const v = vers(cam.T, [p[0] - cam.p[0], p[1] - cam.p[1], p[2] - cam.p[2]]); if (v[0] <= .05) return null; const x = v[1] / v[0] / cam.tx * cam.cadre[0] + cam.cadre[2], y = v[2] / v[0] / cam.ty * cam.cadre[1] + cam.cadre[3]; return [(x + 1) / 2 * this.L / this.d, (1 - y) / 2 * this.H / this.d, v[0]] }
  auSol(x, y) { const cam = this.camera(), nx = x * this.d / this.L * 2 - 1, ny = 1 - y * this.d / this.H * 2, d = depuis(cam.T, [1, (nx - cam.cadre[2]) / cam.cadre[0] * cam.tx, (ny - cam.cadre[3]) / cam.cadre[1] * cam.ty]); if (d[2] > -.02) return null; const k = (this.M.sol - cam.p[2]) / d[2]; return [cam.p[0] + d[0] * k, cam.p[1] + d[1] * k, k * Math.hypot(d[0], d[1])] }
  /* où poser l'anneau d'une place voisine : sur elle, ou plus loin dans la même direction si elle est trop près des pieds, pour le voir au-dessus des boutons quand on regarde droit devant ; jamais au-delà du sol visible */
  repere(P) { const a = this.E.place.p, d = [P.p[0] - a[0], P.p[1] - a[1]], n = Math.hypot(...d) || 1, mini = (a[2] - this.M.sol) / Math.tan((PENTE + Math.atan(.6 * this.demiBase(this.E.place)[1]) / RAD) * RAD), l = this.E.place.liens.find(l => l.vers === P), k = Math.max(n, Math.min(mini, (l && l.sol) ?? mini)) / n; return [a[0] + d[0] * k, a[1] + d[1] * k] }
  /* place visée quand on touche le sol : l'anneau sous le doigt, sinon la place la plus proche, à 1,8 m au plus */
  viser(x, y) { const E = this.E; if (!E.place) return null; const s = this.auSol(x, y); if (!s || s[2] > 14) return null; let m = null, d0 = .7; for (const l of E.place.liens) { const r = this.repere(l.vers), d = Math.hypot(r[0] - s[0], r[1] - s[1]); if (d < d0 && this.aHeure(l.vers, Math.round(E.hb))) { d0 = d; m = l.vers } } if (m) return m; d0 = 1.8; for (const P of Object.values(this.points)) { if (P.C) continue; const d = Math.hypot(P.p[0] - s[0], P.p[1] - s[1]); if (d < d0 && this.aHeure(P, Math.round(E.hb))) { d0 = d; m = P } } return m === E.place ? null : m }
  /* anneaux au sol des places voisines, pour la page : contours en pixels CSS */
  voisins() { const E = this.E; if (!E.place || E.fondu) return []; const cam = this.camera(); return E.place.liens.filter(l => this.aHeure(l.vers, Math.round(E.hb))).map(l => { const r = this.repere(l.vers), q = []; for (let i = 0; i < 28; i++) { const a = i / 28 * 2 * Math.PI, p = this.projeter([r[0] + .2 * Math.cos(a), r[1] + .2 * Math.sin(a), this.M.sol], cam); if (!p) return null; q.push(p) } return { nom: l.vers.nom, porte: l.porte, piece: l.vers.piece, autre: l.vers.piece !== E.place.piece, contour: q, centre: this.projeter([r[0], r[1], this.M.sol], cam), pres: r[2] } }).filter(Boolean) }
  /* rond qui suit le curseur sur le sol, là où l'on peut aller */
  curseur(x, y) { const E = this.E; if (!E.place || E.fondu || E.marche || E.attente) return null; const s = this.auSol(x, y); if (!s || !this.viser(x, y)) return null; const q = [], cam = this.camera(); for (let i = 0; i < 28; i++) { const a = i / 28 * 2 * Math.PI, p = this.projeter([s[0] + .13 * Math.cos(a), s[1] + .13 * Math.sin(a), this.M.sol], cam); if (!p) return null; q.push(p) } return q }

  /* ---------------- gestes */
  gestes() {
    const z = this.o.gestes, s = { signal: this.fini.signal }, E = this.E, D = this.doigts = new Map(); let ecart = 0, zoom0 = 1, tap = null, dernier = null, vx = 0, vy = 0, quand = 0, mode = null; const libres = this.libres = new Map()
    const ici = e => { const r = this.toile.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }, deux = () => { const [a, b] = [...D.values()]; return [Math.hypot(a[0] - b[0], a[1] - b[1]), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }
    /* sens du geste, choisi une fois : un pouce décrit un arc, la fin de l'arc ne doit pas faire demi-tour. Il ne change que si le geste part franchement ailleurs */
    const vertical = (dx, dy) => tap ? !!tap.v : Math.abs(dy) >= Math.abs(dx), orienter = p => { const x = Math.abs(p[0] - tap.x), y = Math.abs(p[1] - tap.y); if (tap.v === undefined) tap.v = y * 1.4 >= x; else if (x + y > 40 && (tap.v ? x > 2.2 * y : y > 2.2 * x)) tap.v = !tap.v }
    /* descente au doigt : vers le haut on descend, vers le bas on remonte. Même sens que dans le jardin, dont elle est le début */
    const tirer = (dx, dy) => {
      const W = E.vol, v = vertical(dx, dy), k = 70 / borne((v ? this.H : this.L) / this.d, 560, 1000); W.seule = false; W.but = borne(W.but - (v ? dy : dx) * k, 0, W.film.n - 1); return v ? [0, -k] : [-k, 0]
    }
    const glisser = (dx, dy) => {
      const d = this.d; if (E.vol) return tirer(dx, dy)
      if (E.place && E.place.rond) { const k = 2 * Math.atan(this.demiBase(E.place)[0] / E.z) / RAD / (this.L / d); E.l -= dx * k; E.t += dy * k; this.borneRegard(); return [-k, k] }
      const v = E.place ? E.place.vues[0] : this.tour[this.index(Math.round(E.a))].vues[0], x = E.px + dx * d, y = E.py + dy * d; E.ancre = null; const c = this.cadrePlat(v, E.z, x, y); E.px = c.x; E.py = c.y; if (E.place) return [0, 0]
      if (!this.ferme && E.z < 1.05) { const k = this.n * .5 / Math.min(Math.max(this.L, this.H) / d, 1000), v = vertical(dx, dy); if (this.bute !== null && D.size === 1) { if (dy < 0) this.bute = 0; else if (v && E.a <= .01 && (this.bute += dy) > 18 && this.remonter()) return tirer(0, dy) } E.a = borne(E.a - (v ? dy : dx) * k, 0, this.n - 1); return v ? [0, -k] : [-k, 0] }
      const trop = (x - c.x) / d, k = this.n * (this.ferme ? 1 / 3 : .9) / Math.min(this.L / d, 1000); E.a -= trop * k; if (!this.ferme) E.a = borne(E.a, 0, this.n - 1); return [Math.abs(trop) > Math.abs(dx) * .5 ? -k : 0, 0]
    }
    /* un doigt posé trop tôt (fondu, trajet automatique qui commence, autre doigt qui conduit) prend la main dès qu'elle est libre et qu'il bouge */
    const occupe = e => D.size > 1 || E.fondu || E.vol && (E.vol.etape !== 'film' && E.vol.auto || D.size || E.vol.auto && e.timeStamp < this.muet)
    const prendre = e => {
      const p = ici(e); libres.delete(e.pointerId); D.set(e.pointerId, p); try { z.setPointerCapture(e.pointerId) } catch (x) {} this.arreter(); this.saisir(); this.bute = E.vol || !E.place && !this.ferme && E.a < .5 ? 0 : null; mode = E.vol; E.repos = 0; vx = vy = 0; quand = e.timeStamp
      if (D.size === 2) { [ecart] = deux(); zoom0 = E.z; tap = null } else tap = { x: p[0], y: p[1], t: e.timeStamp, bouge: false }; this.dire('touche'); this.animer()
    }
    z.addEventListener('pointerdown', e => { if (e.button) return; if (occupe(e)) libres.set(e.pointerId, ici(e)); else prendre(e) }, s)
    z.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault() }, { ...s, passive: false })      // toucher l'image arrête la caméra et les boutons reviennent : celui qui se trouve sous le doigt ne doit pas recevoir ce toucher
    z.addEventListener('pointermove', e => {
      const av = D.get(e.pointerId), p = ici(e); if (!av) { if (e.pointerType !== 'touch' && !e.buttons) libres.delete(e.pointerId); const q = libres.get(e.pointerId); if (q === null) libres.set(e.pointerId, p); else if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) > 12 && !D.size && !E.fondu && !(E.vol && E.vol.auto && E.vol.etape !== 'film')) { prendre(e); tap.x = q[0]; tap.y = q[1]; tap.bouge = E.tire = true } return }
      const dx = p[0] - av[0], dy = p[1] - av[1]
      if (D.size === 2) { const [, cx0, cy0] = deux(); D.set(e.pointerId, p); const [r, cx, cy] = deux(); if (ecart > 10) { this.zoomer(zoom0 * r / ecart, cx * this.d, cy * this.d); E.z = E.zb; E._z = 0; if (E.ancre) { const c = this.cadrePlat(E.place ? E.place.vues[0] : this.tour[this.index(Math.round(E.a))].vues[0]); E.px = E.ancre.x - E.ancre.u * c.s + (cx - cx0) * this.d; E.py = E.ancre.y - E.ancre.v * c.h + (cy - cy0) * this.d; E.ancre = null } else glisser(cx - cx0, cy - cy0) } return }
      if (tap && !tap.bouge) { if (Math.hypot(p[0] - tap.x, p[1] - tap.y) < 6) return; tap.bouge = true; E.tire = true } if (tap) orienter(p)
      D.set(e.pointerId, p); const [kx, ky] = glisser(dx, dy), dt = Math.max(1, e.timeStamp - quand) / 1000; if (mode !== E.vol) { mode = E.vol; vx = vy = 0 } quand = e.timeStamp; const f = Math.min(1, dt / .05); vx = mele(vx, dx / dt * kx, f); vy = mele(vy, dy / dt * ky, f); this.animer()
    }, s)
    const lever = e => {
      libres.delete(e.pointerId); if (!D.has(e.pointerId)) return; D.delete(e.pointerId); if (D.size) { tap = null; return } E.tire = false; if (e.timeStamp - quand > 90) vx = vy = 0
      if (E.vol) this.lacher(tap && tap.bouge ? vx + vy : 0); else if (!E.place) this.caler(tap && tap.bouge ? borne(this.ferme ? vx : vx + vy, -this.n * .9, this.n * .9) : 0); else if (tap && tap.bouge && E.place.rond) { E.vl = borne(vx, -220, 220); E.vt = borne(vy, -120, 120) }
      if (!E.vol && tap && !tap.bouge && e.type === 'pointerup' && e.timeStamp - tap.t < 500) {
        const x = tap.x, y = tap.y, but = this.viser(x, y), sinon = but ? null : this.versClic(x, y)
        if (but && this.aller(but.nom) || sinon && this.aller(sinon, true)) dernier = null
        else if (dernier && e.timeStamp - dernier.t < 330 && Math.hypot(x - dernier.x, y - dernier.y) < 34) { this.zoomer(E.zb > 1.05 ? 1 : this.zoomMax(), x * this.d, y * this.d); dernier = null } else dernier = { x, y, t: e.timeStamp }
      }
      tap = null; this.animer()
    }
    z.addEventListener('pointerup', lever, s); z.addEventListener('pointercancel', lever, s)
    z.addEventListener('wheel', e => { e.preventDefault(); const pause = e.timeStamp - this.roueT, neuf = pause > 250, force = Math.hypot(e.deltaX, e.deltaY) * (e.deltaMode ? 30 : 1), egal = this.egal = force === this.force ? this.egal + 1 : 0, meme = e.timeStamp - (this.egalT = egal ? this.egalT : e.timeStamp), traine = this.traine = this.traine && !neuf, meurt = traine && (force < 12 ? force <= this.force && meme < 450 : force < 60 && (force < this.force || egal === 1 || egal === 2)); this.roueT = e.timeStamp; this.force = force; if (pause > (this.sourd || 250) ? !(E.vol && E.vol.auto && e.timeStamp < this.muet) : e.timeStamp > this.finSourd && !meurt && !(E.vol && E.vol.auto)) this.sourd = 0; if (this.sourd || E.fondu || E.vol && (E.vol.etape !== 'film' || e.ctrlKey)) return; const [x, y] = ici(e); if (neuf) this.bute = E.vol || !E.place && !this.ferme && E.a <= .01 ? 0 : null
      const pas = borne((Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 30 : 1), -160, 160); if (pas > 0 && this.bute !== null) this.bute = 0
      if (E.vol || pas < 0 && !e.ctrlKey && this.bute !== null && !D.size && E.z < 1.05 && (this.bute -= pas) > 24 && this.remonter()) { const W = E.vol, fin = W.film.n - 1; if (W.auto) this.saisir(); else if (neuf) W.prise = W.but; W.w = 9; W.but = borne(W.but + pas * fin / 900, 0, fin); this.dire('touche'); clearTimeout(this.roue); this.roue = setTimeout(() => this.lacher(), 160); return this.animer() }      // au jardin, il faut un vrai cran : effleurer un pavé tactile ne fait pas décoller
      this.arreter(); if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !e.ctrlKey) { glisser(-e.deltaX * .6, 0); clearTimeout(this.roue); this.roue = setTimeout(() => { if (!E.place) this.caler() }, 120); E.but = E.a; return this.animer() } if (!E.place && !this.ferme && !e.ctrlKey) { E.a = borne(E.a + borne(e.deltaY * (e.deltaMode ? 30 : 1), -160, 160) * this.n / 2600, 0, this.n - 1); E.but = E.a; clearTimeout(this.roue); this.roue = setTimeout(() => this.caler(), 160); return this.animer() } this.zoomer(E.zb * Math.exp(-borne(e.deltaY * (e.deltaMode ? 30 : 1), -160, 160) * (e.ctrlKey ? .01 : .0022)), x * this.d, y * this.d); if (!E.place) this.caler() }, { ...s, passive: false })
    z.addEventListener('keydown', e => {
      if (!e.repeat) this.tenue = false; if (E.vol) this.tenue = true; else if (e.repeat && this.tenue && this.ferme && /^(Arrow|Page)/.test(e.key)) return e.preventDefault()      // touche encore tenue en arrivant sur le tour : elle ne le fait pas tourner
      const W = E.vol, saut = W && W.etape === 'film' && { ArrowDown: 8, ArrowRight: 8, PageDown: 24, ArrowUp: -8, ArrowLeft: -8, PageUp: -24 }[e.key]; if (saut) { e.preventDefault(); this.dire('touche'); if (W.auto) this.saisir(); W.prise = W.but; W.but = borne(W.but + saut, 0, W.film.n - 1); return this.lacher(0, true) }
      const c = { ArrowLeft: () => this.tourner(-1), ArrowRight: () => this.tourner(1), '+': () => this.zoomer(E.zb * 1.3), '=': () => this.zoomer(E.zb * 1.3), '-': () => this.zoomer(E.zb / 1.3), ArrowUp: () => { if (!E.place) return this.ferme ? this.zoomer(E.zb * 1.3) : this.tourner(2); const f = axes(E.l, 0); let m = null, k = .5; for (const l of E.place.liens) { const d = [l.vers.p[0] - E.place.p[0], l.vers.p[1] - E.place.p[1]], c = (d[0] * f[0] + d[1] * f[1]) / Math.hypot(...d); if (c > k) { k = c; m = l.vers } } if (m) this.aller(m.nom) }, ArrowDown: () => { if (!E.place) return this.ferme ? this.zoomer(E.zb / 1.3) : this.tourner(-2); this.tourner(12) } }[e.key]
      if (c && !E.vol) { e.preventDefault(); this.dire('touche'); this.oublier(); c() }
    }, s)
  }
  /* pour les contrôles */
  bilan() { const T = [...this.pieces.values()]; return { relief: this.G.relief, repli: this.sansRelief || null, images: this.images, textures: T.filter(p => p.tex).length, memoireMo: +(this.memoire / 1e6).toFixed(1), picMo: +((this.pic || 0) / 1e6).toFixed(1), limiteMo: this.o.memoire / 1e6, travailMo: +((this.G.relief ? this.G.fixe + (this.G.cibles ? this.G.cibles.octets : 0) : 0) / 1e6).toFixed(1), toileMo: +(this.toileOctets() / 1e6).toFixed(1), recuMo: Object.fromEntries(Object.entries(this.recu).map(([k, v]) => [k, +(v / 1e6).toFixed(2)])), plafondMo: this.o.plafond / 1e6, plan: Object.fromEntries(Object.entries(this.plan).map(([z, p]) => [z, `${p.prises}/${p.sur}, ${(p.permis / 1e6).toFixed(1)} sur ${(p.total / 1e6).toFixed(1)} Mo`])), echelle: this.ech, msParImage: +(this.duree || 0).toFixed(1), enCours: this.enCours + this.decodes + this.aPoser.length, avantPremiere: this.octetsAvant, erreurs: this.erreurs, films: Object.fromEntries([...this.films].map(([k, F]) => [k, F.bilan()])), genre: this.derniere && this.derniere.genre, a: this.E.a, zoom: this.E.z, zoomMax: this.zoomMax() } }
  pixels() { this.peindre(); return this.G.lire(this.L, this.H) }
}
monde.Visite = { r: recevoir, manifeste: m => { manifeste = m }, lireManifeste: () => manifeste, ouvrir: (toile, o) => new Visite(toile, o) }
})(window)
