// Panneau de mesure de la prévisualisation iPhone. Aucune donnée n'est envoyée : tout reste dans la page,
// l'utilisateur copie le résultat lui-même. Ouvrir avec ?mesure=1 pour afficher le panneau.
(() => {
  const visible = new URLSearchParams(location.search).get("mesure") === "1";
  const essai = { debut: new Date().toISOString(), evenements: [] };
  const note = (type) => essai.evenements.push({ type, t: Math.round(performance.now()) });
  addEventListener("visibilitychange", () => note("visibilite-" + document.visibilityState));
  addEventListener("orientationchange", () => note("orientation"));
  addEventListener("online", () => note("en-ligne"));
  addEventListener("offline", () => note("hors-ligne"));

  function releve() {
    const nav = performance.getEntriesByType("navigation")[0] || {};
    const res = performance.getEntriesByType("resource").map((r) => ({
      fichier: new URL(r.name).pathname.split("/").slice(-2).join("/"),
      transfere: r.transferSize, corps: r.encodedBodySize, decode: r.decodedBodySize,
      debut: Math.round(r.startTime), fin: Math.round(r.responseEnd),
    }));
    const L = window.lecteur || {};
    const j = L.journal || [];
    const premier = (type) => j.find((e) => e.type === type)?.t ?? null;
    const debut3d = premier("chargement-debut"), splat3d = premier("splat-affiche");
    return {
      appareil: navigator.userAgent, ecran: [screen.width, screen.height, devicePixelRatio],
      fenetre: [innerWidth, innerHeight], connexion: navigator.connection?.effectiveType ?? "inconnue (Safari ne l'expose pas)",
      ms: {
        reponse_html: Math.round(nav.responseEnd || 0),
        panorama_affiche: window.panoPret ? Math.round(window.panoPret) : null,
        dom_complet: Math.round(nav.domContentLoadedEventEnd || 0),
        clic_vers_splat: debut3d !== null && splat3d !== null ? splat3d - debut3d : null,
      },
      octets_transferes_total: res.reduce((s, r) => s + (r.transfere || 0), 0),
      ressources: res, mode: L.mode, cause: L.cause, telechargements: L.telechargements,
      journal: j.map((e) => ({ t: e.t, type: e.type, cause: e.cause, scene: e.scene })),
      evenements: essai.evenements, debut: essai.debut,
    };
  }
  window.releveGravitik = releve;
  if (!visible) return;
  const p = document.createElement("div");
  p.style.cssText = "position:fixed;top:8px;left:8px;right:8px;max-height:40vh;overflow:auto;background:rgba(0,0,0,.75);color:#fff;font:12px ui-monospace,monospace;padding:8px;border-radius:6px;z-index:9;white-space:pre-wrap;padding-right:150px;box-sizing:border-box";
  const b = document.createElement("button");
  b.textContent = "Copier les mesures";
  b.style.cssText = "position:fixed;top:8px;right:8px;z-index:10;padding:8px 10px;border:0;border-radius:6px;background:#fff;color:#111;font:13px system-ui";
  b.onclick = async () => {
    const t = JSON.stringify(releve(), null, 1);
    try { await navigator.clipboard.writeText(t); b.textContent = "Copié"; }
    catch { p.textContent = t; b.textContent = "Sélectionner le texte du panneau"; }
  };
  document.body.append(p, b);
  setInterval(() => {
    const r = releve();
    p.textContent = `pano ${r.ms.panorama_affiche} ms · html ${r.ms.reponse_html} ms · 3D ${r.ms.clic_vers_splat ?? "—"} ms\n` +
      `mode ${r.mode}${r.cause ? " (" + r.cause + ")" : ""} · ${r.telechargements ?? 0} téléchargement(s) · ${Math.round(r.octets_transferes_total / 1024)} Ko reçus\n` +
      r.journal.slice(-6).map((e) => `${e.t} ${e.type}${e.cause ? ":" + e.cause : ""}`).join("\n");
  }, 500);
})();
