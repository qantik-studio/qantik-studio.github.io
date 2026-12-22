// Gravitik · « de la vie » commune aux tableaux de bord 3D (ville, bâtiment, usine).
// Fil « En direct » : le dernier événement est toujours visible, les précédents se déplient au survol ou au toucher.
// Chaque événement est cliquable et amène la caméra sur ce qu'il concerne. Le compteur de gains s'anime.
// Toutes les données sont fictives (démo).

const CSS = `
.vie{position:fixed;z-index:5;left:calc(var(--m) * 2 + var(--fw));right:calc(var(--pw) + var(--m) * 2);bottom:var(--m);font:13px/1.35 Geist,system-ui,sans-serif;color:var(--ink);pointer-events:auto}
.vie-bar{display:flex;align-items:center;height:52px;overflow:hidden}
.vie-ev{flex:1;min-width:0;height:100%;display:flex;align-items:center;gap:10px;padding:0 4px 0 16px;background:none;border:0;color:inherit;font:inherit;text-align:left;cursor:pointer}
.vie-ev time,.vie-l time{font-variant-numeric:tabular-nums;color:var(--mute);flex:none}
.vie-ev span{flex:1;min-width:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.vie-ev:hover span{text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(8,18,38,.3)}
.vie-ev.anim span{animation:vie-in .45s cubic-bezier(.22,1,.36,1)}
.vie-g{flex:none;width:34px;height:34px;margin-right:9px;display:grid;place-items:center;border:0;border-radius:10px;background:none;color:var(--mute);cursor:pointer}
.vie-g:hover{background:var(--nuit-10);color:var(--ink)}
.vie-g svg{width:16px;height:16px;transition:transform .2s}.vie.open .vie-g svg{transform:rotate(180deg)}
.vie-l{position:absolute;left:0;right:0;bottom:60px;list-style:none;margin:0;padding:8px;display:none;max-height:min(46vh,330px);overflow:auto}
.vie.open .vie-l{display:block}
.vie-l li{display:flex;gap:10px;align-items:baseline;padding:7px 8px;border-radius:8px;cursor:pointer}
.vie-l li:hover{background:var(--nuit-05)}
.vie-l li span{flex:1}
.vie-l li em{font-style:normal;font-weight:550;color:var(--ok);white-space:nowrap;font-variant-numeric:tabular-nums}
.vie-l li.warn time,.vie-ev.warn time{color:var(--amber)}.vie-l li.alert time,.vie-ev.alert time{color:var(--bad)}
.vie-l .vie-t{font:600 13px Archivo,system-ui,sans-serif;cursor:default}.vie-l .vie-t:hover{background:none}
.vie-bump{animation:vie-bump .7s ease}
@keyframes vie-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes vie-bump{35%{color:var(--ok)}}
@media (prefers-reduced-motion:reduce){.vie-ev.anim span,.vie-bump{animation:none}}
`;

const fmtEur = v => Math.round(v).toLocaleString('fr-FR') + ' €';

/**
 * Fil en direct.
 * @param {object} o
 *   o.cls      classe de placement ajoutée à .vie (chaque page la positionne)
 *   o.cible    identifiant du chiffre qui porte le compteur de gains (k-gain par défaut)
 *   o.gain0    valeur de départ du compteur
 *   o.titre    titre de l’historique
 */
export function fil(o = {}) {
  if (!document.getElementById('vie-css')) { const s = document.createElement('style'); s.id = 'vie-css'; s.textContent = CSS; document.head.append(s); }
  const root = document.createElement('div'); root.className = 'vie ' + (o.cls || '');
  root.innerHTML = `<div class="vie-bar carte"><button class="vie-ev" type="button" aria-live="polite"><time></time><span>Connexion aux capteurs…</span></button>
    <button class="vie-g" type="button" title="Historique" aria-label="Voir l’historique"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10l4-4 4 4"/></svg></button></div>
    <ol class="vie-l carte"><li class="vie-t">${o.titre || 'Dernières minutes'}</li></ol>`;
  (document.getElementById('app') || document.body).append(root);
  const ev = root.querySelector('.vie-ev'), list = root.querySelector('.vie-l'), g = root.querySelector('.vie-g'), gb = document.getElementById(o.cible || 'k-gain');   // le compteur de gains vit dans la bande de chiffres
  let last = null, gain = o.gain0 || 0, shown = gain, raf = 0;
  const items = [];
  const draw = () => { if (gb) gb.textContent = fmtEur(shown); };
  const tweenTo = v => {
    cancelAnimationFrame(raf); const a = shown, t0 = performance.now();
    const st = t => { const k = Math.max(0, Math.min(1, (t - t0) / 900)); shown = a + (v - a) * (1 - (1 - k) ** 3); draw(); if (k < 1) raf = requestAnimationFrame(st); };
    raf = requestAnimationFrame(st);
  };
  draw();
  ev.onclick = () => last?.go?.();
  g.onclick = () => root.classList.toggle('open');
  document.addEventListener('pointerdown', e => { if (!root.contains(e.target)) root.classList.remove('open'); });
  return {
    el: root,
    push(e) {
      last = e;
      ev.className = 'vie-ev anim ' + (e.lvl || '');
      ev.querySelector('time').textContent = e.h; ev.querySelector('span').textContent = e.txt; ev.title = e.txt;
      void ev.offsetWidth; // relance l’animation
      const li = document.createElement('li'); li.className = e.lvl || '';
      li.innerHTML = `<time>${e.h}</time><span></span>${e.gain ? `<em>+${fmtEur(e.gain)}</em>` : ''}`;
      li.querySelector('span').textContent = e.txt;
      li.onclick = () => { root.classList.remove('open'); e.go?.(); };
      list.insertBefore(li, list.children[1] || null); items.unshift(li);
      while (items.length > 12) items.pop().remove();
      if (e.gain) this.gain(e.gain);
    },
    gain(n) { gain += n; tweenTo(gain); if (gb) { gb.classList.remove('vie-bump'); void gb.offsetWidth; gb.classList.add('vie-bump'); } },
    set(v) { gain = v; shown = v; draw(); },
    get value() { return gain; },
  };
}

/** Lance fn() à intervalle irrégulier, en pause quand l’onglet est caché. */
export function rythme(fn, min = 5000, max = 9000) {
  let id;
  const next = () => { id = setTimeout(() => { if (!document.hidden) fn(); next(); }, min + Math.random() * (max - min)); };
  next();
  return () => clearTimeout(id);
}

/** Ondes au sol, pour montrer où se passe un événement. */
export function ondes(THREE, scene) {
  const geo = new THREE.RingGeometry(0.93, 1, 72); geo.rotateX(-Math.PI / 2);
  const live = [];
  return {
    nuit: 0,                                                               // la nuit, l'onde se fait discrète
    at(x, y, z, size = 8, color = 0x2a4a9a) {
      for (let k = 0; k < 2; k++) {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false }));
        m.position.set(x, y, z); m.renderOrder = 3; scene.add(m);
        live.push({ m, t: -k * 0.45, size });
      }
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const w = live[i]; w.t += dt / 1.8;
        if (w.t >= 1) { scene.remove(w.m); w.m.material.dispose(); live.splice(i, 1); continue; }
        const k = Math.max(0, w.t);
        w.m.scale.setScalar(w.size * (0.25 + k * 0.9)); w.m.material.opacity = w.t < 0 ? 0 : 0.85 * (1 - k) ** 1.4 * (1 - 0.72 * this.nuit);
      }
    },
  };
}

/** Heure de simulation « hh:mm » à partir d’heures décimales. */
export const hhmm = h => { h = ((h % 24) + 24) % 24; const H = Math.floor(h), M = Math.floor((h - H) * 60); return String(H).padStart(2, '0') + ':' + String(M).padStart(2, '0'); };

/** Tire au sort un élément du tableau dont la condition (o.si) est vraie. */
export function tirer(pool, ...args) {
  const ok = pool.filter(p => !p.si || p.si(...args));
  return ok.length ? ok[Math.floor(Math.random() * ok.length)] : null;
}
