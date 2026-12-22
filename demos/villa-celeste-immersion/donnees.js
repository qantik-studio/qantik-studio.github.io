// Données de la visite, écrites par tools/assemble-gravitik.cjs
window.VISITE = {
 "etapes": [
  {
   "id": "mer",
   "nom": "Mer",
   "image": "medias/mer.jpg",
   "legende": "La mer · touchez la villa 06",
   "aide": "Touchez la villa 06 pour vous en approcher. Les onglets ci-dessus mènent directement à chaque étape."
  },
  {
   "id": "villa",
   "nom": "Villa",
   "image": "medias/villa.jpg",
   "legende": "La façade · choisissez un niveau",
   "aide": "Choisissez le rez-de-chaussée ou l’étage."
  },
  {
   "id": "rez",
   "nom": "Rez",
   "image": "medias/rez.jpg",
   "legende": "Rez-de-chaussée · touchez un point",
   "aide": "Touchez un point numéroté pour entrer dans la pièce. Le curseur sous l’image fait passer la lumière du soir au midi."
  },
  {
   "id": "etage",
   "nom": "Étage",
   "image": "medias/etage.jpg",
   "legende": "Étage · touchez un point",
   "aide": "Touchez un point numéroté pour entrer dans la pièce."
  }
 ],
 "passages": {
  "0-1": "medias/mer-villa.mp4",
  "1-2": "medias/villa-rez-v2.mp4",
  "2-3": "medias/rez-etage-v2.mp4",
  "3-2": "medias/etage-rez-v2.mp4",
  "2-1": "medias/rez-villa-v2.mp4"
 },
 "lumiere": {
  "etape": 2,
  "video": "medias/lumiere-rez-v2.mp4",
  "images": 73
 },
 "reperes": [
  {
   "etape": 0,
   "x": 585,
   "y": 561,
   "texte": "06",
   "titre": "Villa 06",
   "vers": 1
  },
  {
   "etape": 1,
   "x": 585,
   "y": 600,
   "texte": "Rez",
   "titre": "Rez-de-chaussée",
   "vers": 2
  },
  {
   "etape": 1,
   "x": 585,
   "y": 462,
   "texte": "Étage",
   "titre": "Étage",
   "vers": 3
  }
 ],
 "pieces": [
  {
   "id": "salon",
   "numero": "01",
   "nom": "Salon",
   "detail": "Double hauteur, vue sur la mer",
   "etape": 2,
   "x": 493,
   "y": 628,
   "cap": 0,
   "image": "medias/pano-salon.jpg",
   "vignette": "medias/vignette-salon.jpg"
  },
  {
   "id": "suite",
   "numero": "02",
   "nom": "Suite parentale",
   "detail": "Lit face à la mer",
   "etape": 3,
   "x": 611,
   "y": 641,
   "cap": 0,
   "image": "medias/pano-suite.jpg",
   "vignette": "medias/vignette-suite.jpg"
  },
  {
   "id": "piscine",
   "numero": "03",
   "nom": "Piscine",
   "detail": "À débordement, face à la mer",
   "etape": 2,
   "x": 664,
   "y": 759,
   "cap": 0,
   "image": "medias/pano-piscine.jpg",
   "vignette": "medias/vignette-piscine.jpg"
  },
  {
   "id": "garage",
   "numero": "04",
   "nom": "Garage",
   "detail": "Deux voitures",
   "etape": 2,
   "x": 334,
   "y": 219,
   "cap": 0,
   "image": "medias/pano-garage.jpg",
   "vignette": "medias/vignette-garage.jpg"
  }
 ],
 "enchainer": false
}
