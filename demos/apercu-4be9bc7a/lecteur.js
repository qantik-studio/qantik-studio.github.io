// Lecteur hybride Gravitik · contrat de repli (prototype local, non publié).
// Contrat :
//  1. Le panorama s'affiche à l'ouverture, sans WebGL ni script (balise <img> du HTML).
//  2. Le splat ne se charge que sur action explicite ; Three et le décodeur sont importés à ce moment.
//  3. Tout échec (WebGL2 absent, téléchargement, intégrité, décodeur, délai, contexte perdu) ramène au panorama.
//  4. Quitter la scène pendant un chargement annule la requête ; une réponse tardive ne remplace jamais la scène active.
// Options de test (URL) : sansabort=1 désactive l'annulation réseau pour éprouver seul le garde-fou de génération.

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const SANS_ABORT = params.get("sansabort") === "1";
const DELAI_TEST = Number(params.get("delai")) || null; // test uniquement : délai de garde raccourci

const etat = {
  manifeste: null,
  sceneIndex: 0,
  generation: 0,          // incrémentée à chaque ouverture, retour au panorama ou changement de scène
  mode: "panorama",       // panorama | chargement | splat | repli
  cause: null,
  controleur: null,
  vue3d: null,            // { renderer, scene, camera, mesh, stop }
  journal: [],
  telechargements: 0,
};
window.lecteur = etat;

function noter(type, detail = {}) {
  etat.journal.push({ t: Math.round(performance.now()), type, generation: etat.generation, scene: scene()?.id, ...detail });
}
const scene = () => etat.manifeste?.scenes[etat.sceneIndex];

function afficher(mode, cause = null, message = "") {
  etat.mode = mode;
  etat.cause = cause;
  $("splat").style.display = mode === "splat" ? "block" : "none";
  $("pano").style.visibility = mode === "splat" ? "hidden" : "visible";
  $("b3d").hidden = mode === "splat";
  $("b3d").disabled = mode === "chargement" || !scene()?.splat;
  $("bpano").hidden = mode !== "splat";
  $("message").textContent = message;
  document.documentElement.dataset.mode = mode;
}

function libererVue3d() {
  const v = etat.vue3d;
  etat.vue3d = null;
  if (!v) return;
  v.stop();
  v.ecouteurs.abort();   // retire les écouteurs avant la perte de contexte volontaire
  try { v.mesh?.dispose?.(); } catch {}
  try { v.splatRenderer?.dispose?.(); } catch {}
  try { v.renderer.dispose(); v.renderer.forceContextLoss?.(); } catch {}
  v.renderer.domElement.remove();
}

function annulerChargement(raison) {
  etat.generation++;
  if (etat.controleur) { etat.controleur.abort(raison); etat.controleur = null; }
  libererVue3d();
}

function repli(cause, gen) {
  if (gen !== undefined && gen !== etat.generation) { noter("echec-tardif-ignore", { cause, de: gen }); return; }
  annulerChargement("repli");
  noter("repli", { cause });
  afficher("repli", cause, "Vue 3D indisponible. Le panorama reste affiché.");
}

function webgl2Disponible() {
  try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; }
}

async function sha256Hex(buf) {
  const h = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function voir3d() {
  const sc = scene();
  if (!sc?.splat || etat.mode === "chargement" || etat.mode === "splat") return;
  if (!webgl2Disponible()) return repli("webgl2-indisponible");
  const budget = etat.manifeste.regles.splat_octets_max ?? sc.splat.octets;
  if (sc.splat.octets > budget) return repli("budget");

  annulerChargement("nouveau-chargement");
  const gen = etat.generation;
  const controleur = SANS_ABORT ? null : new AbortController();
  etat.controleur = controleur;
  afficher("chargement", null, "Chargement de la vue 3D…");
  noter("chargement-debut");
  const delai = setTimeout(() => { if (gen === etat.generation) repli("delai", gen); }, DELAI_TEST ?? etat.manifeste.regles.delai_splat_ms);

  try {
    etat.telechargements++;
    let octets;
    try {
      const rep = await fetch(sc.splat.url, { signal: controleur?.signal, cache: "no-store" });
      if (!rep.ok) throw new Error("HTTP " + rep.status);
      octets = await rep.arrayBuffer();
    } catch (e) {
      if (e?.name === "AbortError") throw e;
      throw Object.assign(new Error(String(e?.message || e)), { cause: "telechargement" });
    }
    if (gen !== etat.generation) { noter("reponse-tardive-ignoree", { de: gen }); return; }
    if (octets.byteLength !== sc.splat.octets || (sc.splat.sha256 && (await sha256Hex(octets)) !== sc.splat.sha256))
      throw Object.assign(new Error("empreinte"), { cause: "integrite" });
    if (gen !== etat.generation) { noter("reponse-tardive-ignoree", { de: gen }); return; }

    const { T, GaussianSplatRenderer, SplatMesh } = await import("./rendu3d.js");
    if (gen !== etat.generation) { noter("reponse-tardive-ignoree", { de: gen }); return; }

    const hote = $("splat");
    const renderer = new T.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(hote.clientWidth || innerWidth, hote.clientHeight || innerHeight, false);
    const s3 = new T.Scene();
    const camera = new T.PerspectiveCamera(2 * Math.atan(525.5 / 1795.302491103203) * 180 / Math.PI, (hote.clientWidth || innerWidth) / (hote.clientHeight || innerHeight), 0.05, 1000);
    // Déplacement borné à la trajectoire des caméras d'entraînement (poses COLMAP du manifeste).
    // Hors de cet arc le splat se défait : aucune rotation libre (voir cote01 et lacet02).
    const retourne = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI);
    const poses = (sc.splat.trajectoire?.poses ?? []).map(([qw, qx, qy, qz, tx, ty, tz]) => {
      const qi = new T.Quaternion(qx, qy, qz, qw).invert();
      return { pos: new T.Vector3(-tx, -ty, -tz).applyQuaternion(qi), quat: qi.clone().multiply(retourne) };
    });
    if (!poses.length) throw Object.assign(new Error("trajectoire absente"), { cause: "manifeste" });
    const dernier = poses.length - 1;
    const placer = (u) => {
      const i = Math.min(Math.floor(u), dernier), f = u - i, j = Math.min(i + 1, dernier);
      camera.position.lerpVectors(poses[i].pos, poses[j].pos, f);
      camera.quaternion.slerpQuaternions(poses[i].quat, poses[j].quat, f);
    };
    placer(0);
    // Mélange sRGB explicite : voir DIAGNOSTIC_COULEUR.md.
    const splatRenderer = new GaussianSplatRenderer({ renderer, encodeLinear: false });
    s3.add(splatRenderer);
    const mesh = new SplatMesh({ fileBytes: new Uint8Array(octets), fileName: "scene." + sc.splat.format });
    s3.add(mesh);
    let actif = true;
    const ecouteurs = new AbortController();
    const sig = { signal: ecouteurs.signal };
    const vue = { renderer, scene: s3, camera, mesh, splatRenderer, ecouteurs, u: 0, uMax: dernier, stop: () => { actif = false; } };
    renderer.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); noter("contexte-perdu"); repli("contexte-perdu", gen); }, sig);
    await mesh.initialized;
    if (gen !== etat.generation) {
      noter("reponse-tardive-ignoree", { de: gen, etape: "decodage" });
      vue.stop(); ecouteurs.abort(); try { mesh.dispose?.(); renderer.dispose(); renderer.forceContextLoss?.(); } catch {}
      return;
    }
    clearTimeout(delai);
    etat.vue3d = vue;
    etat.controleur = null;
    hote.append(renderer.domElement);
    // Glisser d'une largeur et demie d'écran parcourt tout l'arc ; borné aux deux extrémités.
    let x0 = null;
    renderer.domElement.addEventListener("pointerdown", (e) => { x0 = e.clientX; }, sig);
    addEventListener("pointerup", () => { x0 = null; }, sig);
    renderer.domElement.addEventListener("pointermove", (e) => {
      if (x0 === null) return;
      const k = dernier / (1.5 * (renderer.domElement.clientWidth || innerWidth));
      vue.u = Math.min(dernier, Math.max(0, vue.u - (e.clientX - x0) * k));
      x0 = e.clientX;
    }, sig);
    const boucle = () => {
      if (!actif) return;
      placer(vue.u);
      renderer.render(s3, camera);
      requestAnimationFrame(boucle);
    };
    afficher("splat");
    noter("splat-affiche");
    boucle();
  } catch (e) {
    clearTimeout(delai);
    if (gen !== etat.generation) { noter("echec-tardif-ignore", { de: gen, message: String(e?.message || e).slice(0, 120) }); return; }
    const cause = e?.name === "AbortError" ? "annule" : e?.cause && typeof e.cause === "string" ? e.cause : "decodeur";
    noter("erreur", { message: String(e?.message || e).slice(0, 160) });
    repli(cause, gen);
  }
}

function revenirPanorama() {
  annulerChargement("retour-panorama");
  noter("retour-panorama");
  afficher("panorama");
}

function ouvrirScene(index) {
  annulerChargement("changement-scene");
  etat.sceneIndex = index;
  const sc = scene();
  const img = $("pano-img");
  if (img.getAttribute("src") !== sc.panorama.url) img.src = sc.panorama.url;
  img.alt = sc.titre;
  noter("scene-ouverte");
  afficher("panorama");
}

async function demarrer() {
  try {
    const rep = await fetch("./visite.json", { cache: "no-store" });
    if (!rep.ok) throw new Error("HTTP " + rep.status);
    etat.manifeste = await rep.json();
  } catch (e) {
    // Sans manifeste, le panorama du HTML reste visible ; la 3D est simplement désactivée.
    etat.manifeste = { regles: { delai_splat_ms: 30000 }, scenes: [{ id: "html", titre: "Vue", panorama: { url: $("pano-img").getAttribute("src") }, splat: null }] };
    noter("manifeste-indisponible", { message: String(e).slice(0, 120) });
  }
  $("b3d").addEventListener("click", voir3d);
  $("bpano").addEventListener("click", revenirPanorama);
  $("bscene").addEventListener("click", () => ouvrirScene((etat.sceneIndex + 1) % etat.manifeste.scenes.length));
  addEventListener("pagehide", () => annulerChargement("pagehide"));
  ouvrirScene(0);
  window.lecteurPret = true;
}
demarrer();
