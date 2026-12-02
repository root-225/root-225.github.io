// Étiquettes dessinées en canvas (packaging fictif) -> CanvasTexture
import * as THREE from 'three'

const SERIF = '"Fraunces", "Iowan Old Style", Georgia, serif'
const SANS = '"Manrope", "Segoe UI", system-ui, sans-serif'

function tex(w, h, draw, repeat) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  draw(g, w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  t.needsUpdate = true
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

function rr(g, x, y, w, h, r) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.fill()
}

function cross(g, x, y, s, color) {
  g.fillStyle = color
  const a = s * 0.36
  rr(g, x - a / 2, y - s / 2, a, s, a * 0.22)
  rr(g, x - s / 2, y - a / 2, s, a, a * 0.22)
}

function brandMark(g, x, y, s, ink, accent) {
  g.fillStyle = accent
  g.beginPath()
  g.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2)
  g.fill()
  cross(g, x + s / 2, y + s / 2, s * 0.58, '#ffffff')
  g.fillStyle = ink
  g.font = `600 ${s * 0.62}px ${SERIF}`
  g.textBaseline = 'middle'
  g.fillText('Lumière', x + s * 1.3, y + s / 2 + 2)
}

function wrapText(g, text, x, y, lh) {
  text.split('|').forEach((line, i) => g.fillText(line, x, y + i * lh))
}

function pillOutline(g, cx, cy, len, r, rot, col, alpha) {
  g.save()
  g.translate(cx, cy)
  g.rotate(rot)
  g.globalAlpha = alpha
  g.fillStyle = col
  g.beginPath()
  g.roundRect(-len / 2, -r, len, r * 2, r)
  g.fill()
  g.globalAlpha = 1
  g.restore()
}

/** Face avant d'une boîte de médicament (512x768). */
export function boxFront(p) {
  return tex(512, 768, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h)
    bg.addColorStop(0, '#ffffff')
    bg.addColorStop(1, '#eef6f2')
    g.fillStyle = bg
    g.fillRect(0, 0, w, h)
    // grand motif décoratif
    pillOutline(g, w * 0.72, h * 0.42, 520, 120, -0.7, p.accent, 0.12)
    pillOutline(g, w * 0.78, h * 0.5, 380, 90, -0.7, p.accent2, 0.14)
    g.fillStyle = p.accent
    g.fillRect(0, 0, 34, h)
    brandMark(g, 70, 56, 52, p.ink || '#0d2b24', p.accent)
    g.fillStyle = p.ink || '#0d2b24'
    g.font = `600 78px ${SERIF}`
    g.textBaseline = 'alphabetic'
    wrapText(g, p.title, 70, 250, 84)
    g.fillStyle = '#4a6b61'
    g.font = `500 28px ${SANS}`
    wrapText(g, p.sub, 70, 250 + p.title.split('|').length * 84 + 14, 38)
    // bandeau bas
    g.fillStyle = p.accent
    g.fillRect(34, h - 190, w - 34, 190)
    g.fillStyle = '#ffffff'
    g.font = `700 30px ${SANS}`
    g.fillText(p.band, 70, h - 120)
    g.font = `500 22px ${SANS}`
    g.globalAlpha = 0.85
    g.fillText(p.bandSub || 'Lire attentivement la notice', 70, h - 78)
    g.globalAlpha = 1
    cross(g, w - 92, h - 105, 62, 'rgba(255,255,255,.92)')
    g.fillStyle = 'rgba(13,43,36,.45)'
    g.font = `500 16px ${SANS}`
    g.fillText('Produit fictif — démonstration', 70, h - 20)
  })
}

/** Tranche d'une boîte (256x768, texte vertical). */
export function boxSide(p) {
  return tex(256, 768, (g, w, h) => {
    g.fillStyle = '#f6fbf8'
    g.fillRect(0, 0, w, h)
    g.fillStyle = p.accent
    g.fillRect(0, 0, w, 120)
    g.fillRect(0, h - 120, w, 120)
    g.save()
    g.translate(w / 2, h / 2)
    g.rotate(-Math.PI / 2)
    g.fillStyle = p.ink || '#0d2b24'
    g.font = `600 64px ${SERIF}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(p.title.replace('|', ' '), 0, 0)
    g.restore()
    cross(g, w / 2, 60, 52, '#ffffff')
  })
}

/** Dessus / dessous. */
export function boxEnd(p) {
  return tex(256, 128, (g, w, h) => {
    g.fillStyle = '#f6fbf8'
    g.fillRect(0, 0, w, h)
    g.fillStyle = p.accent
    g.fillRect(0, 0, w, 14)
    g.fillStyle = '#0d2b24'
    g.font = `600 30px ${SERIF}`
    g.textBaseline = 'middle'
    g.fillText('Lumière', 22, h / 2)
  })
}

/** Étiquette enveloppante (flacon, spray…), 1280x320. */
export function wrapLabel(p) {
  return tex(1280, 320, (g, w, h) => {
    g.fillStyle = p.bg || '#ffffff'
    g.fillRect(0, 0, w, h)
    // vagues colorées
    g.fillStyle = p.accent
    g.beginPath()
    g.moveTo(0, h)
    for (let x = 0; x <= w; x += 20) g.lineTo(x, h - 46 - Math.sin(x / 90) * 14)
    g.lineTo(w, h)
    g.fill()
    g.globalAlpha = 0.5
    g.fillStyle = p.accent2
    g.beginPath()
    g.moveTo(0, h)
    for (let x = 0; x <= w; x += 20) g.lineTo(x, h - 20 - Math.cos(x / 70) * 10)
    g.lineTo(w, h)
    g.fill()
    g.globalAlpha = 1
    // contenu central (visible de face)
    const cx = w / 2
    g.textAlign = 'center'
    g.fillStyle = p.accent
    g.beginPath()
    g.arc(cx, 62, 28, 0, Math.PI * 2)
    g.fill()
    cross(g, cx, 62, 34, '#fff')
    g.fillStyle = p.ink || '#0d2b24'
    g.font = `600 ${p.size || 64}px ${SERIF}`
    g.textBaseline = 'alphabetic'
    wrapText(g, p.title, cx, 150, (p.size || 64) * 1.02)
    g.fillStyle = '#4a6b61'
    g.font = `500 26px ${SANS}`
    g.fillText(p.sub, cx, 150 + p.title.split('|').length * (p.size || 64) * 1.02 + 6)
    // côtés
    g.font = `700 22px ${SANS}`
    g.fillStyle = p.accent
    ;[w * 0.12, w * 0.88].forEach((x) => g.fillText('PHARMACIE LUMIÈRE', x, 96))
    g.fillStyle = 'rgba(13,43,36,.5)'
    g.font = `500 20px ${SANS}`
    ;[w * 0.12, w * 0.88].forEach((x) => g.fillText('Produit fictif · démo', x, 130))
  })
}

/** Texture enveloppant un tube (360°), 1024x640 ; face avant au centre (u=0.5). */
export function tubeLabel(p) {
  return tex(1024, 640, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, w, 0)
    bg.addColorStop(0, '#ffffff')
    bg.addColorStop(0.5, p.bg || '#ffffff')
    bg.addColorStop(1, '#ffffff')
    g.fillStyle = bg
    g.fillRect(0, 0, w, h)
    g.fillStyle = p.accent
    g.fillRect(0, 0, w, 120)
    g.fillStyle = p.accent2
    g.fillRect(0, 120, w, 22)
    const cx = w / 2
    g.textAlign = 'center'
    g.fillStyle = '#fff'
    g.font = `700 44px ${SANS}`
    g.textBaseline = 'middle'
    g.fillText('PHARMACIE LUMIÈRE', cx, 62)
    // soleil
    g.fillStyle = p.accent2
    g.beginPath()
    g.arc(cx, 290, 66, 0, Math.PI * 2)
    g.fill()
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      g.fillRect(cx + Math.cos(a) * 88 - 4, 290 + Math.sin(a) * 88 - 4, 8, 8)
    }
    g.fillStyle = p.ink || '#0d2b24'
    g.font = `600 80px ${SERIF}`
    g.textBaseline = 'alphabetic'
    g.fillText(p.title, cx, 470)
    g.fillStyle = '#4a6b61'
    g.font = `500 32px ${SANS}`
    g.fillText(p.sub, cx, 520)
    g.fillStyle = p.accent
    g.fillRect(0, h - 70, w, 70)
    g.fillStyle = '#fff'
    g.font = `700 34px ${SANS}`
    g.fillText(p.band, cx, h - 24)
  })
}

/** Dessus de couvercle de pot (512x512). */
export function capTop(p) {
  return tex(512, 512, (g, w, h) => {
    g.fillStyle = '#f4f8f6'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = p.accent
    g.lineWidth = 10
    g.beginPath()
    g.arc(w / 2, h / 2, 226, 0, Math.PI * 2)
    g.stroke()
    cross(g, w / 2, h / 2 - 84, 80, p.accent)
    g.fillStyle = '#0d2b24'
    g.textAlign = 'center'
    g.font = `600 64px ${SERIF}`
    g.fillText('Lumière', w / 2, h / 2 + 40)
    g.font = `500 28px ${SANS}`
    g.fillStyle = '#4a6b61'
    g.fillText(p.sub, w / 2, h / 2 + 92)
  })
}

/** Ordonnance factice pour le mock (utilisée en page). */
export const FONT_LOADS = ['600 40px Fraunces', '500 28px Manrope', '700 28px Manrope']
