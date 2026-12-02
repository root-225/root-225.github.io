// Composes the final TikTok videos (1080x1920) from raw clips in promo/clips/.
// Needs the dev server (npm run dev) on :5173, which serves promo/. Output: ../videos/
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'

const DEV = 'http://localhost:5173'
const OUT = '../videos'
mkdirSync(OUT, { recursive: true })

const VIDEOS = [
  {
    slug: 'portfolio', kicker: 'root225r01 · Abidjan', title: 'Mon portfolio est une *infrastructure 3D*.', badge: 'Portfolio · root225r01',
    caps: ['Cybersécurité', 'Intelligence artificielle', 'Sites web 3D immersifs', 'Terminal caché à découvrir'],
    cta: 'Besoin d’un site *qui marque* ?', sub: 'Sites web 3D · cybersécurité · IA',
  },
  {
    slug: 'automobile', kicker: 'Concessionnaires · Abidjan', title: 'Votre showroom, *en 3D* sur le web.', badge: 'Démo · Lagune Motors',
    caps: ['Rotation 360° au doigt', 'Configurateur en direct', 'Points d’intérêt cliquables', 'Essai réservé en ligne'],
    cta: 'Un site qui *vend* vos voitures.',
  },
  {
    slug: 'restaurant', kicker: 'Restaurants · Lounges · Maquis', title: 'Donnez *faim* avant même la visite.', badge: 'Démo · Maison Attiéké',
    caps: ['Ambiance à la bougie en 3D', 'Carte interactive en FCFA', 'Plats qui tournent au doigt', 'Réservation en ligne'],
    cta: 'Un site qui *remplit* vos tables.',
  },
  {
    slug: 'pharmacie', kicker: 'Pharmacies · Parapharmacies', title: 'Une pharmacie *moderne* commence en ligne.', badge: 'Démo · Pharmacie Lumière',
    caps: ['Produits en 3D cliquables', 'Statut de garde en direct', 'Ordonnance en ligne', 'Conseils santé animés'],
    cta: 'Un site qui *rassure* vos patients.',
  },
  {
    slug: 'garage', kicker: 'Garages · Ateliers auto', title: 'Montrez votre *savoir-faire* en 3D.', badge: 'Démo · Atelier 225',
    caps: ['Vue éclatée animée', 'Diagnostic visuel', 'Prix affichés par pièce', 'Rendez-vous atelier en ligne'],
    cta: 'Un site qui *remplit* votre atelier.',
  },
  {
    slug: 'immobilier', kicker: 'Agences immobilières', title: 'Faites visiter vos biens *sans bouger*.', badge: 'Démo · Horizon Riviera',
    caps: ['Villa explorable en 3D', 'Mode jour / nuit', 'Visite pièce par pièce', 'Biens filtrables'],
    cta: 'Un site qui *vend* vos biens.',
  },
]

const only = process.argv[2]
for (const v of VIDEOS.filter((x) => !only || x.slug === only)) {
  const p = new URLSearchParams({
    record: '1', clip: `/promo/clips/${v.slug}.mp4`, kicker: v.kicker, title: v.title, badge: v.badge,
    hookbg: `/promo/clips/ai-${v.slug === 'portfolio' ? 'cyber' : v.slug}.mp4`,
    caps: v.caps.join('|'), cta: v.cta, sub: v.sub ?? 'Conception · 3D · animation · mise en ligne',
  })
  const out = `${OUT}/tiktok-${v.slug}.mp4`
  execFileSync('node', ['scripts/record.mjs', `${DEV}/promo/?${p}`, out, '1080', '1920'], { stdio: 'inherit' })
}
