// Contenu du site (fictif) — Atelier 225, Yopougon, Abidjan.
export const SERVICES = [
  {
    id: 'vidange',
    n: '01',
    name: 'Vidange & entretien',
    short: 'Vidange',
    price: 15000,
    text: "Huile moteur adaptée à votre véhicule, filtre à huile, filtre à air et contrôle des 21 points de sécurité. Vous repartez avec le carnet d'entretien à jour.",
    items: ['Huile 5W-30 / 10W-40 selon moteur', 'Filtres huile, air, habitacle', 'Niveaux & fuites contrôlés', 'Réinitialisation du témoin'],
    time: '45 min',
  },
  {
    id: 'freinage',
    n: '02',
    name: 'Freinage',
    short: 'Freinage',
    price: 25000,
    text: "Disques, plaquettes, étriers et liquide : on mesure, on remplace, on teste sur banc. Un freinage qui mord, sans bruit ni vibration.",
    items: ['Disques & plaquettes (train complet)', 'Purge du liquide de frein', 'Révision des étriers', 'Essai routier de validation'],
    time: '1 h 30',
  },
  {
    id: 'diagnostic',
    n: '03',
    name: 'Diagnostic électronique',
    short: 'Diagnostic',
    price: 10000,
    text: "Valise multimarque, lecture des codes défaut, courbes en direct. On vous montre les mesures et on explique la panne avant de toucher à quoi que ce soit.",
    items: ['Lecture & effacement des codes', 'Mesures capteurs en direct', 'Rapport imprimé', 'Devis clair avant intervention'],
    time: '30 min',
  },
  {
    id: 'clim',
    n: '04',
    name: 'Climatisation',
    short: 'Climatisation',
    price: 20000,
    text: "Recharge de gaz, recherche de fuite, remplacement du compresseur ou du filtre d'habitacle. La fraîcheur revient, même en pleine saison chaude.",
    items: ['Contrôle pression haute / basse', 'Recharge & détection de fuite', 'Désinfection de l\'habitacle', 'Compresseur, condenseur, filtre'],
    time: '1 h',
  },
  {
    id: 'carrosserie',
    n: '05',
    name: 'Carrosserie & peinture',
    short: 'Carrosserie',
    price: 50000,
    text: "Débosselage, ponçage, mastic, peinture cabine et vernis. Teinte reproduite au spectro pour un raccord invisible.",
    items: ['Débosselage sans peinture', 'Peinture cabine & vernis', 'Polish & traitement céramique', 'Devis gratuit sur photos'],
    time: 'dès 1 jour',
  },
]

// Pièces de la vue éclatée (roue + frein), prix indicatifs en FCFA.
export const PARTS = {
  tyre: {
    n: '01', label: 'Pneu', title: 'Pneumatique 225/45 R17',
    text: "Montage, équilibrage et géométrie. On contrôle l'usure, la pression et la date de fabrication (DOT) avant tout remplacement.",
    price: 8000, unit: 'par pneu monté-équilibré',
  },
  rim: {
    n: '02', label: 'Jante', title: 'Jante alliage 17"',
    text: "Redressage, soudure, rénovation et peinture poudre. Contrôle du voile et du faux-rond sur machine.",
    price: 25000, unit: 'rénovation complète',
  },
  nuts: {
    n: '03', label: 'Écrous', title: 'Écrous de roue',
    text: "Serrage au couple avec clé dynamométrique, dans l'ordre étoile. Remplacement des goujons fatigués.",
    price: 5000, unit: 'permutation 4 roues',
  },
  disc: {
    n: '04', label: 'Disque', title: 'Disque de frein ventilé',
    text: "Disque ventilé percé : mesure de l'épaisseur mini, du voile et de l'état de surface. Remplacement par paire.",
    price: 45000, unit: 'la paire, pose comprise',
  },
  caliper: {
    n: '05', label: 'Étrier', title: 'Étrier de frein',
    text: "Révision, remplacement des joints et des pistons, graissage des coulisseaux, purge du circuit.",
    price: 30000, unit: 'révision par étrier',
  },
  pads: {
    n: '06', label: 'Plaquettes', title: 'Plaquettes de frein',
    text: "Garnitures à faible poussière, plaquettes avant ou arrière. Témoin d'usure contrôlé à chaque entretien.",
    price: 25000, unit: 'le train, pose comprise',
  },
  hub: {
    n: '07', label: 'Moyeu', title: 'Moyeu & roulement',
    text: "Jeu et bruit de roulement testés sur pont. Remplacement du roulement de roue et du moyeu si besoin.",
    price: 35000, unit: 'par roue',
  },
}

export const REVIEWS = [
  { name: 'Kouadio A.', car: 'Toyota Corolla 2014', text: "Freins qui sifflaient depuis des mois. Ils m'ont montré les disques usés sur la roue démontée, prix annoncé = prix payé. Voiture rendue en 2 h.", stars: 5 },
  { name: 'Awa T.', car: 'Hyundai Tucson 2018', text: "Clim qui ne refroidissait plus. Fuite trouvée et réparée le jour même. Équipe propre, ponctuelle, et le garage est impeccable.", stars: 5 },
  { name: 'Jean-Marc B.', car: 'Peugeot 308 2016', text: "Le diagnostic électronique m'a évité de changer un faisceau à 300 000 F. Ils expliquent, ils n'imposent rien. Je recommande.", stars: 5 },
]

export const fmtPrice = (n) => new Intl.NumberFormat('fr-FR').format(n).replace(/\u202f|\u00a0/g, ' ')
