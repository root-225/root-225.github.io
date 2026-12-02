// Données métier de la démo — Lagune Motors (marque fictive)

export const BASE_PRICE = 68500000 // FCFA

export const PAINTS = [
  { id: 'lagune', name: 'Vert Lagune', hex: '#0f4a3e', accent: '#06100e', metal: 0.62, rough: 0.27, price: 1400000 },
  { id: 'sable', name: 'Sable de Bassam', hex: '#b79f78', accent: '#2a241b', metal: 0.7, rough: 0.3, price: 1400000 },
  { id: 'laterite', name: 'Rouge Latérite', hex: '#9c2a1b', accent: '#120706', metal: 0.5, rough: 0.24, price: 900000 },
  { id: 'ebrie', name: 'Bleu Ébrié', hex: '#15335c', accent: '#070d17', metal: 0.62, rough: 0.26, price: 1400000 },
  { id: 'nacre', name: 'Blanc Nacré', hex: '#e6e2d8', accent: '#1a1a1a', metal: 0.25, rough: 0.2, price: 600000 },
  { id: 'ebene', name: 'Noir Ébène', hex: '#0b0b0d', accent: '#0b0b0d', metal: 0.4, rough: 0.2, price: 0 },
]

export const RIMS = [
  { id: 'chrome', name: 'Chrome poli', face: '#e9ecef', metal: 1, rough: 0.06, inner: '#16181a', price: 0 },
  { id: 'noir', name: 'Noir satiné', face: '#18191b', metal: 0.9, rough: 0.34, inner: '#0b0b0c', price: 900000 },
  { id: 'or', name: 'Or brossé', face: '#c9a24f', metal: 1, rough: 0.26, inner: '#17120a', price: 1500000 },
]

export const SEATS = [
  { id: 'cognac', name: 'Cognac', hex: '#7a3b1a', price: 0 },
  { id: 'ivoire', name: 'Ivoire', hex: '#d8d0bf', price: 600000 },
  { id: 'anthracite', name: 'Anthracite', hex: '#202327', price: 0 },
]

export const HOTSPOTS = [
  {
    id: 'moteur',
    label: 'Moteur',
    title: 'V8 biturbo 4,0 L',
    text: 'Un huit cylindres compact, deux turbos montés au cœur du V, sonorité réglable depuis le volant.',
    specs: [
      ['Puissance', '612 ch'],
      ['Couple', '780 N·m'],
      ['Boîte', 'Double embrayage, 8 rapports'],
    ],
  },
  {
    id: 'jantes',
    label: 'Jantes',
    title: 'Forgées 21 pouces',
    text: 'Alliage forgé monobloc, 9 kg gagnés sur les masses non suspendues. Freinage carbone-céramique.',
    specs: [
      ['Disques', '410 mm carbone-céramique'],
      ['Pneus', '275/30 R21'],
      ['Finitions', '3 au choix'],
    ],
  },
  {
    id: 'interieur',
    label: 'Intérieur',
    title: 'Cabine pilote',
    text: 'Cuir pleine fleur surpiqué à la main, baquets chauffants et combiné numérique de 12,3 pouces.',
    specs: [
      ['Sellerie', 'Cuir pleine fleur'],
      ['Combiné', '12,3 pouces'],
      ['Audio', '14 haut-parleurs'],
    ],
  },
  {
    id: 'phares',
    label: 'Phares',
    title: 'Phares matriciels LED',
    text: '84 segments adaptatifs masquent les éblouissements et dessinent la signature lumineuse « Lagune ».',
    specs: [
      ['Segments', '84 LED'],
      ['Portée', '600 m'],
      ['Mode', 'Adaptatif + virage'],
    ],
  },
]

export const fcfa = (n) => new Intl.NumberFormat('fr-FR').format(Math.round(n)).replace(/[  ]/g, ' ') + ' FCFA'
