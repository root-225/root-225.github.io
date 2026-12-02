// Contenu éditorial : points d'intérêt de la villa, annonces, étapes de caméra.

export const HOTSPOTS = [
  {
    id: 'salon',
    title: 'Le salon',
    kicker: 'Rez-de-chaussée · 74 m²',
    text:
      "Une pièce de vie traversante qui s'ouvre sur le jardin par de grandes baies coulissantes. Chêne huilé, plâtre minéral, éclairage indirect : la lumière d'Abidjan entre jusqu'au fond de la pièce.",
    specs: [
      ['Surface', '74 m²'],
      ['Hauteur sous plafond', '3,20 m'],
      ['Baies coulissantes', '11 m de large'],
      ['Sol', 'Chêne massif huilé'],
    ],
    pos: [-4.6, 1.55, 0.6],
  },
  {
    id: 'piscine',
    title: 'La piscine',
    kicker: 'Bassin 11 × 4 m',
    text:
      "Un long bassin à fond mosaïque turquoise, bordé de pierre claire. Éclairage LED immergé pour les soirées, plage de baignade peu profonde pour les enfants.",
    specs: [
      ['Dimensions', '11 × 4 m'],
      ['Profondeur', '1,10 à 1,60 m'],
      ['Traitement', 'Électrolyse au sel'],
      ['Margelles', 'Pierre reconstituée'],
    ],
    pos: [-3.2, 0.55, 7.6],
  },
  {
    id: 'terrasse',
    title: 'La terrasse',
    kicker: 'Teck · 140 m²',
    text:
      "Un deck en teck de 140 m² abrité sous le porte-à-faux de l'étage. Coin repas extérieur, bains de soleil et cuisine d'été : on y vit toute l'année.",
    specs: [
      ['Surface', '140 m²'],
      ['Revêtement', 'Teck certifié FSC'],
      ['Ombrage', 'Porte-à-faux de 5 m'],
      ['Extérieur', 'Cuisine d’été équipée'],
    ],
    pos: [6.2, 1.2, 4.6],
  },
  {
    id: 'suite',
    title: 'La suite parentale',
    kicker: 'Étage · 58 m²',
    text:
      "Au premier, la suite parentale est entièrement vitrée sur le jardin. Dressing, salle de bain en marbre et balcon filant de 14 m : le réveil face aux palmiers.",
    specs: [
      ['Surface', '58 m²'],
      ['Vitrage', 'Double, contrôle solaire'],
      ['Balcon', '14 m filant'],
      ['Climatisation', 'Gainable, silencieuse'],
    ],
    pos: [1.6, 5.3, 0.4],
  },
]

export const QUARTIERS = ['Riviera Golf', 'Bingerville', 'Marcory', 'Plateau']

// building : identifiant de la maquette 3D. off = position caméra relative au bâtiment, look = point visé relatif.
export const LISTINGS = [
  {
    id: 'horizon',
    name: 'Villa Horizon',
    type: 'villa',
    quartier: 'Riviera Golf',
    price: 650,
    beds: 5,
    area: 520,
    land: '1 400 m²',
    desc: 'Architecture contemporaine, piscine à débordement, jardin tropical.',
    building: 'A',
    cam: { off: [14, 3.2, 21], look: [-1, 3.2, 0], fov: 38 },
  },
  {
    id: 'palmiers',
    name: 'Villa Les Palmiers',
    type: 'villa',
    quartier: 'Bingerville',
    price: 380,
    beds: 4,
    area: 340,
    land: '900 m²',
    desc: 'Deux volumes en porte-à-faux, grande terrasse en bois, cocotiers.',
    building: 'B',
    cam: { off: [10, 5.2, 27], look: [-1, 2.2, 2], fov: 40 },
  },
  {
    id: 'baie',
    name: 'Villa de la Baie',
    type: 'villa',
    quartier: 'Marcory',
    price: 450,
    beds: 4,
    area: 410,
    land: '1 100 m²',
    desc: 'De plain-pied, pergola en bois, patio intérieur et salon ouvert.',
    building: 'C',
    cam: { off: [-11, 5, 29], look: [0, 1.8, 3], fov: 40 },
  },
  {
    id: 'penthouse',
    name: 'Penthouse Lagune',
    type: 'appartement',
    quartier: 'Plateau',
    price: 320,
    beds: 4,
    area: 230,
    land: 'Terrasse 90 m²',
    desc: "Dernier étage, terrasse panoramique, vue dégagée sur la lagune.",
    building: 'D',
    cam: { off: [20, 24, 36], look: [0, 17, 0], fov: 42 },
  },
  {
    id: 't4',
    name: 'Appartement T4 Lagune',
    type: 'appartement',
    quartier: 'Plateau',
    price: 175,
    beds: 3,
    area: 148,
    land: 'Balcon 18 m²',
    desc: 'Étage élevé, séjour double exposition, balcon filant, parking.',
    building: 'D',
    cam: { off: [-18, 10, 34], look: [0, 9, 0], fov: 42 },
  },
  {
    id: 't2',
    name: 'Appartement T2 Lagune',
    type: 'appartement',
    quartier: 'Marcory',
    price: 95,
    beds: 1,
    area: 72,
    land: 'Balcon 9 m²',
    desc: 'Lumineux et fonctionnel, résidence sécurisée avec piscine.',
    building: 'D',
    cam: { off: [0, 6, 34], look: [0, 6, 0], fov: 42 },
  },
]

// Étapes de caméra : suivent le défilement. el = sélecteur DOM de l'étape.
export const STOPS = [
  { id: 'hero', el: '#hero', pos: [19, 6.2, 28], tgt: [-1.2, 3.7, 0], fov: 36 },
  { id: 'salon', el: '#stop-salon', pos: [-3.2, 1.75, 12.8], tgt: [-4.6, 1.35, 0], fov: 44 },
  { id: 'piscine', el: '#stop-piscine', pos: [-11.8, 0.95, 13.2], tgt: [0.8, 1.2, 4.2], fov: 40 },
  { id: 'terrasse', el: '#stop-terrasse', pos: [13.2, 2.0, 12.8], tgt: [5.4, 1.5, 2.2], fov: 44 },
  { id: 'suite', el: '#stop-suite', pos: [3.2, 5.6, 13.2], tgt: [1.4, 5.0, 0], fov: 42 },
  { id: 'jour', el: '#jour-nuit', pos: [-20, 7.2, 26], tgt: [1, 3.6, 0], fov: 38 },
  { id: 'biens', el: '#biens', pos: [6, 38, 10], tgt: [2, 5, 102], fov: 52 },
  { id: 'visite', el: '#visite', pos: [-8, 12, 34], tgt: [0, 3.6, 0], fov: 40 },
  { id: 'contact', el: '#contact', pos: [24, 4.2, 22], tgt: [0, 3.4, 2], fov: 36 },
]
