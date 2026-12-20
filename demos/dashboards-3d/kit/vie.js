// Gravitik · « de la vie » commune aux tableaux de bord 3D (ville, bâtiment, usine).
// Fil « En direct » : le dernier événement est toujours visible, les précédents se déplient au survol ou au toucher.
// Chaque événement est cliquable et amène la caméra sur ce qu'il concerne. Le compteur de gains s'anime.
// Toutes les données sont fictives (démo).

const CSS = `
.vie{position:fixed;z-index:5;display:flex;flex-direction:column;font:13px/1.35 Inter,system-ui,sans-serif;color:var(--txt,#18202e);pointer-events:auto}
.vie-bar{display:flex;align-items:stretch;gap:0;border-radius:14px;overflow:hidden}
.vie-ev{flex:1;min-width:0;display:flex;align-items:center;gap:10px;padding:9px 12px;background:none;border:0;color:inherit;font:inherit;text-align:left;cursor:pointer}
.vie-ev:hover{background:rgba(63,123,255,.06)}
.vie-ev time,.vie-l time{font-variant-numeric:tabular-nums;font-weight:700;font-size:12px;color:var(--blue,#3f7bff);flex:none}
.vie-ev span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vie-ev.anim span{animation:vie-in .55s cubic-bezier(.22,1,.36,1)}
.vie-g{flex:none;display:flex;flex-direction:column;justify-content:center;align-items:flex-end;padding:6px 14px;border:0;border-left:1px solid var(--line,rgba(30,45,70,.11));background:rgba(29,154,98,.07);color:inherit;font:inherit;cursor:pointer}
.vie-g b{font-size:16px;font-weight:750;font-variant-numeric:tabular-nums;color:var(--ok,#1d9a62);letter-spacing:-.01em}
.vie-g small{font-size:10.5px;color:var(--mute,#6b7383);white-space:nowrap}
.vie-g.bump b{animation:vie-bump .7s ease}
.vie-l{list-style:none;margin:6px 0 0;padding:6px;border-radius:14px;display:none;max-height:min(46vh,330px);overflow:auto}
.vie:hover .vie-l,.vie.open .vie-l{display:block}
.vie-l li{display:flex;gap:10px;align-items:baseline;padding:7px 8px;border-radius:9px;cursor:pointer}
.vie-l li:hover{background:rgba(63,123,255,.07)}
.vie-l li span{flex:1}
.vie-l li em{font-style:normal;font-weight:650;color:var(--ok,#1d9a62);white-space:nowrap;font-variant-numeric:tabular-nums}
.vie-l li.warn time{color:var(--amber,#c97a06)}.vie-l li.alert time,.vie-ev.alert time{color:var(--bad,var(--red,#d9392e))}
.vie-ev.warn time{color:var(--amber,#c97a06)}
.vie-l .vie-t{font-size:10.5px;font-weight:650;text-transform:uppercase;letter-spacing:.08em;color:var(--mute,#6b7383);padding:4px 8px 6px;cursor:default}
@keyframes vie-in{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@keyframes vie-bump{0%{transform:scale(1)}35%{transform:scale(1.14)}100%{transform:scale(1)}}
@media (hover:none){.vie:hover .vie-l{display:none}.vie.open .vie-l{display:block}}
@media (prefers-reduced-motion:reduce){.vie-ev.anim span,.vie-g.bump b{animation:none}}
`;

const fmtEur = v => Math.round(v).toLocaleString('fr-FR') + ' €';

/**
 * Fil en direct.
 * @param {object} o
 *   o.cls      classe de placement ajoutée à .vie (chaque page la positionne)
 *   o.label    texte sous le compteur, ex. « évités aujourd’hui »
 *   o.gain0    valeur de départ du compteur
 *   o.titre    titre de l’historique
 */
export function fil(o = {}) {
  if (!document.getElementById('vie-css')) { const s = document.createElement('style'); s.id = 'vie-css'; s.textContent = CSS; document.head.append(s); }
  const root = document.createElement('div'); root.className = 'vie ' + (o.cls || '');
  root.innerHTML = `<div class="vie-bar glass"><button class="vie-ev" type="button" aria-live="polite"><time></time><span>Connexion aux capteurs…</span></button>
    <button class="vie-g" type="button" aria-label="Voir l’historique"><b>0 €</b><small>${o.label || 'évités aujourd’hui'}</small></button></div>
    <ol class="vie-l glass"><li class="vie-t">${o.titre || 'Dernières minutes'}</li></ol>`;
  (document.getElementById('app') || document.body).append(root);
  const ev = root.querySelector('.vie-ev'), list = root.querySelector('.vie-l'), g = root.querySelector('.vie-g'), gb = g.querySelector('b');
  let last = null, gain = o.gain0 || 0, shown = gain, raf = 0;
  const items = [];
  const draw = () => { gb.textContent = fmtEur(shown); };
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
    gain(n) { gain += n; tweenTo(gain); g.classList.remove('bump'); void g.offsetWidth; g.classList.add('bump'); },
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
  const geo = new THREE.RingGeometry(0.86, 1, 64); geo.rotateX(-Math.PI / 2);
  const live = [];
  return {
    at(x, y, z, size = 8, color = 0x3f7bff) {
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
        w.m.scale.setScalar(w.size * (0.25 + k * 0.9)); w.m.material.opacity = w.t < 0 ? 0 : 0.85 * (1 - k) ** 1.4;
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
