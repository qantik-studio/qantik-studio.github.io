// Vols de caméra : une suite de segments de Bézier cubiques raccordés (C1), parcourue à vitesse
// curviligne réglée par une seule courbe d'accélération (accélère jusqu'au milieu, ralentit à l'arrivée).
// Chaque segment part dans la direction où la caméra regarde déjà et arrive dans celle où elle regardera :
// le mouvement va toujours vers l'avant, sans recul ni aller-retour.
import * as THREE from 'three';

const V = (a) => new THREE.Vector3(...a);
export const lisse = t => { t = Math.min(1, Math.max(0, t)); return t * t * t * (t * (t * 6 - 15) + 10); };   // smootherstep

// points : [{ pos: Vector3, dir: Vector3 (direction de marche, normalisée) }]
export function creerRail(points, raideur = 0.38) {
  const segs = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const L = a.pos.distanceTo(b.pos);
    const ka = (a.k ?? raideur) * L, kb = (b.k ?? raideur) * L;
    segs.push(new THREE.CubicBezierCurve3(a.pos.clone(), a.pos.clone().addScaledVector(a.dir, ka), b.pos.clone().addScaledVector(b.dir, -kb), b.pos.clone()));
  }
  const chemin = new THREE.CurvePath(); segs.forEach(s => chemin.add(s));
  chemin.arcLengthDivisions = 600;
  const longueur = chemin.getLength();
  return { chemin, longueur };
}

// Contrôle : la distance au point d'arrivée ne doit jamais remonter (pas d'aller-retour).
export function verifierRail(rail, n = 200) {
  const fin = rail.chemin.getPointAt(1); let prec = Infinity, remontee = 0;
  for (let i = 0; i <= n; i++) { const d = rail.chemin.getPointAt(i / n).distanceTo(fin); if (d > prec + 1e-3) remontee = Math.max(remontee, d - prec); prec = d; }
  return remontee;
}

export class Vol {
  // depart / arrivee : { pos, cible, fov } ; passages : [{ pos, dir }] intermédiaires (portes, baies)
  constructor({ depart, arrivee, passages = [], duree, etapes = [] }) {
    const dirDep = depart.cible.clone().sub(depart.pos); dirDep.y *= 0.25; dirDep.normalize();
    const dirArr = arrivee.cible.clone().sub(arrivee.pos); dirArr.y *= 0.25; dirArr.normalize();
    const pts = [{ pos: depart.pos, dir: dirDep }, ...passages, { pos: arrivee.pos, dir: dirArr }];
    this.rail = creerRail(pts);
    this.remontee = verifierRail(this.rail);
    this.depart = depart; this.arrivee = arrivee; this.duree = duree; this.t = 0; this.sens = 1;
    this.regardDep = depart.cible.clone().sub(depart.pos).normalize();
    this.regardArr = arrivee.cible.clone().sub(arrivee.pos).normalize();
    this.etapes = etapes;   // [{ u, regard, fov }] arrêts traversés sans s'arrêter
  }

  // u dans [0, 1] -> position, direction de regard, champ
  echantillon(u) {
    const s = lisse(u);
    const pos = this.rail.chemin.getPointAt(s);
    const tan = this.rail.chemin.getTangentAt(Math.min(0.999, Math.max(0.001, s)));
    const wd = 1 - lisse(s / 0.28), wa = lisse((s - 0.72) / 0.28);
    const regard = tan.clone();
    // en route, le regard suit la marche mais garde un peu de l'inclinaison des arrêts
    regard.y = THREE.MathUtils.lerp(this.regardDep.y, this.regardArr.y, s);
    regard.normalize();
    regard.lerp(this.regardDep, wd).normalize().lerp(this.regardArr, wa).normalize();
    const fov = THREE.MathUtils.lerp(this.depart.fov, this.arrivee.fov, s);
    return { pos, regard, fov, s };
  }
}
