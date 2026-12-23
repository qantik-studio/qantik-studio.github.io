// Les lieux de la visite : tout ce qui change d'un bien à l'autre est ici, le code est dans visite.js.
// Repère three.js, en mètres, Y en haut, Z au sud. Passage depuis le plan (01-plans/plan-masse-v2) : x = plan x - 60, z = plan y - 50.
//   point        où l'étiquette est plantée
//   cible        ce que la caméra regarde une fois arrivée
//   distance, hauteur_deg, azimut_deg   [min, arrivée, max] : le visiteur bouge librement entre ces bornes. Azimut 0 = caméra au sud, 90 = à l'est.
//   portrait     ce qui change sur un téléphone tenu droit
// Les bornes restent là où des vues ont été apprises (splat_v3b2/poses.json) : au-delà, le splat deviendrait flou.
// Les cotes des fiches viennent de plan_v2.json. Ce sont des choix pour un bien fictif, pas des relevés.
export const LIEUX = [
  { id: 'piscine', nom: 'Piscine', point: [24.5, -1, 33],
    cible: [23, -1, 31], distance: [27, 36, 48], hauteur_deg: [16, 23, 34], azimut_deg: [-5, 32, 62],
    portrait: { cible: [24, -4, 32], distance: [30, 42, 52] },
    texte: 'Un bassin entouré d’une plage en pierre, avec quatre transats et un pool house sous sa pergola.',
    faits: [['Bassin', '17 × 6 m'], ['Pool house', '8 × 6 m'], ['Niveau', '1,20 m sous la terrasse']] },
  { id: 'terrasse', nom: 'Terrasse', point: [-6, 0, 18.5],
    cible: [-3, 1, 15], distance: [26, 37, 46], hauteur_deg: [15, 20, 34], azimut_deg: [-48, -8, 30],
    portrait: { cible: [0, -1.5, 14], distance: [28, 40, 50] },
    texte: 'Dallée en pierre, au sud du logis. On mange sous la treille, et la galerie à trois arcades garde l’ombre.',
    faits: [['Dallage', '54 × 7 m'], ['Treille', '12 × 3,8 m'], ['Exposition', 'plein sud']] },
  { id: 'cour', nom: 'Cour', point: [3, 1.2, -4.5],
    cible: [0, 1, -2], distance: [27, 33, 42], hauteur_deg: [33, 40, 48], azimut_deg: [-205, -168, -130],
    portrait: { cible: [1, -2, -2], distance: [28, 37, 46] },
    texte: 'Fermée par les bâtiments sur presque tous ses côtés. Sol en calade, fontaine ronde et grand mûrier.',
    faits: [['Surface au sol', '26 × 12 m'], ['Fontaine', '4 m de diamètre'], ['Accès', 'sous la tour']] },
  { id: 'entree', nom: 'Entrée', point: [11.5, 12.4, -13.5],
    cible: [9, 4.5, -14], distance: [27, 33, 46], hauteur_deg: [18, 24, 36], azimut_deg: [-190, -168, -135],
    portrait: { cible: [10, 2, -14], distance: [28, 38, 48] },
    texte: 'L’allée de cyprès mène à la tour. On passe sous son porche voûté pour entrer dans la cour.',
    faits: [['Tour', '7 × 7 m'], ['Hauteur', '12 m'], ['Allée', 'environ 80 m']] },
]

// Volumes du bâti, pour cacher une étiquette passée derrière un mur : rectangle du plan [x0, x1, y0, y1], hauteur de l'égout, du faîte,
// sens du faîte, niveau du sol. Recopiés de plan_v2.json.
export const BATI = [
  [48, 72, 52, 62, 7.4, 8.98, 'x', 0], [34, 48, 52, 62, 6.4, 7.98, 'x', 0], [72, 80, 46, 62, 6, 7.28, 'y', 0], [46, 68, 34, 40, 3.6, 4.58, 'x', 0],
  [40, 46, 34, 46, 3.2, 4.18, 'y', 0], [68, 75, 33, 40, 11.4, 12.35, 'pyr', 0], [97, 105, 78, 84, 2.9, 3.88, 'x', -1.2],
].map(([x0, x1, y0, y1, egout, faite, axe, sol]) => ({ x0: x0 - 60, x1: x1 - 60, z0: y0 - 50, z1: y1 - 50, egout, faite, axe, sol }))
