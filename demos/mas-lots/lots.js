// Les logements de la démo : tout ce qui change d'un programme à l'autre est ici, le code est dans choix.js.
// Bien et prix fictifs. Repère three.js, en mètres, Y en haut, Z au sud, comme demos/mas-provencal-visite/lieux.js.
//   boite     volume du logement dans le bâti [x0, x1, y0, y1, z0, z1], tiré des volumes BATI du même fichier
//   point     où l'étiquette est plantée
//   vue       caméra une fois arrivée. Les bornes restent là où des vues ont été apprises.
//   plan      niveaux, puis pièces intérieures [x, y, largeur, profondeur, nom], sud en bas. La surface du lot en est la somme.
const SUD = { distance: [30, 46, 58], hauteur_deg: [15, 19, 34] }, NORD = { distance: [30, 42, 52], hauteur_deg: [20, 29, 42] }

const miroir = (l, p) => p.map(n => n.map(([x, y, w, h, nom]) => [+(l - x - w).toFixed(2), y, w, h, nom]))
const AILE = [[[0, 3.8, 7, 5, 'Séjour, cuisine'], [7, 3.8, 5.8, 5, 'Suite'], [0, 0, 3.8, 3, 'Chambre'], [3.8, 0, 3.8, 3, 'Chambre'], [7.6, 0, 2.8, 3, 'Bains'], [10.4, 0, 2.4, 3, 'Entrée'], [0, 3, 12.8, .8, '']]]
const LOGIS = [[[0, 3.8, 6.7, 5, 'Séjour, cuisine'], [6.7, 3.8, 4.4, 5, 'Suite'], [0, 0, 4.2, 3, 'Chambre'], [4.2, 0, 2.8, 3, 'Bains'], [7, 0, 1.7, 3, ''], [8.7, 0, 2.4, 3, 'Entrée'], [0, 3, 11.1, .8, '']]]
const MAISON = [[[0, 8.2, 6.8, 6.6, 'Séjour'], [0, 3.9, 4.2, 4.3, 'Cuisine'], [4.2, 3.9, 2.6, 4.3, 'Escalier'], [0, 0, 3.6, 3.9, 'Bureau'], [3.6, 0, 3.2, 3.9, 'Entrée']],
  [[0, 8.2, 6.8, 6.6, 'Suite'], [0, 3.9, 4.2, 4.3, 'Bains'], [4.2, 3.9, 2.6, 4.3, 'Escalier'], [0, 0, 3.4, 3.9, 'Chambre'], [3.4, 0, 3.4, 3.9, 'Chambre']]]
const COMMUNS = [[[0, 0, 8, 4.8, 'Séjour, cuisine'], [8, 0, 2.4, 4.8, 'Entrée'], [10.4, 0, 3.8, 3.8, 'Chambre'], [14.2, 0, 2.6, 3.8, 'Bains'], [16.8, 0, 4, 4.8, 'Suite'], [10.4, 3.8, 6.4, 1, '']]]
const TOUR = [[[0, 2.2, 5.8, 3.6, 'Séjour, cuisine'], [0, 0, 3.3, 2.2, 'Entrée'], [3.3, 0, 2.5, 2.2, 'Escalier']], [[0, 2.2, 5.8, 3.6, 'Chambre'], [0, 0, 3.3, 2.2, 'Bains'], [3.3, 0, 2.5, 2.2, 'Escalier']]]

export const LOTS = [
  { n: 1, lieu: 'Aile ouest', etage: 'Rez-de-jardin', cote: 'Sud', pieces: 4, prix: 590000, etat: 'Disponible', plan: AILE,
    boite: [-26, -12, 0, 3.3, 2, 12], point: [-20, 2.6, 12.2], vue: { ...SUD, cible: [-18, 2, 9], azimut_deg: [-60, -30, 12] } },
  { n: 2, lieu: 'Aile ouest', etage: '1er étage', cote: 'Sud', pieces: 4, prix: 560000, etat: 'Vendu', plan: AILE,
    boite: [-26, -12, 3.3, 6.6, 2, 12], point: [-22, 5.4, 12.2], vue: { ...SUD, cible: [-18, 4, 9], azimut_deg: [-60, -30, 12] } },
  { n: 3, lieu: 'Logis', etage: 'Rez-de-jardin', cote: 'Sud', pieces: 3, prix: 495000, etat: 'Disponible', plan: LOGIS,
    boite: [-12, 0, 0, 3.5, 2, 12], point: [-8.5, 2.4, 12.2], vue: { ...SUD, cible: [-5, 2, 10], azimut_deg: [-48, -14, 30] } },
  { n: 4, lieu: 'Logis', etage: 'Rez-de-jardin', cote: 'Sud', pieces: 3, prix: 495000, etat: 'Réservé', plan: miroir(11.1, LOGIS),
    boite: [0, 12, 0, 3.5, 2, 12], point: [6, 2.4, 12.2], vue: { ...SUD, cible: [5, 2, 10], azimut_deg: [-48, 6, 45] } },
  { n: 5, lieu: 'Logis', etage: '1er étage', cote: 'Sud', pieces: 3, prix: 470000, etat: 'Disponible', plan: LOGIS,
    boite: [-12, 0, 3.5, 7.5, 2, 12], point: [-2.5, 6, 12.2], vue: { ...SUD, cible: [-5, 4.5, 9], azimut_deg: [-48, -10, 30] } },
  { n: 6, lieu: 'Logis', etage: '1er étage', cote: 'Sud', pieces: 3, prix: 470000, etat: 'Vendu', plan: miroir(11.1, LOGIS),
    boite: [0, 12, 3.5, 7.5, 2, 12], point: [6, 6, 12.2], vue: { ...SUD, cible: [5, 4.5, 9], azimut_deg: [-48, 8, 45] } },
  { n: 7, lieu: 'Aile est', etage: 'Deux niveaux', cote: 'Sud et est', pieces: 5, prix: 890000, etat: 'Disponible', plan: MAISON,
    boite: [12, 20, 0, 6.1, -4, 12], point: [16, 6.9, 9], vue: { ...SUD, cible: [15, 3, 5], azimut_deg: [-5, 28, 62] } },
  { n: 8, lieu: 'Les communs', etage: 'Plain-pied', cote: 'Sud, sur cour', pieces: 3, prix: 440000, etat: 'Disponible', plan: COMMUNS,
    boite: [-14, 8, 0, 3.7, -16, -10], point: [-5, 4.6, -13], vue: { ...NORD, cible: [-3, 2, -11], azimut_deg: [-205, -172, -132] } },
  { n: 9, lieu: 'La tour', etage: '1er et 2e étages', cote: 'Quatre côtés', pieces: 2, prix: 365000, etat: 'Disponible', plan: TOUR,
    boite: [8, 15, 4, 11.5, -17, -10], point: [11.5, 12.4, -13.5], vue: { ...NORD, hauteur_deg: [18, 24, 36], cible: [11, 6, -13], azimut_deg: [-190, -160, -132] } },
].map(l => ({ ...l, surface: Math.round(l.plan.flat().reduce((s, r) => s + r[2] * r[3], 0)) }))
