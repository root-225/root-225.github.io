import * as THREE from 'three'

export function canvasTex(w, h, draw, { srgb = true, anisotropy = 8, wrap = false } = {}) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  draw(g, w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.anisotropy = anisotropy
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.needsUpdate = true
  return t
}

// seedable PRNG so the look is deterministic
export function rng(seed = 1) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// concentric machining marks: planar-mapped on discs (texture centred, spans 2R)
export function ringsMap(size = 1024, base = 150, contrast = 60) {
  return canvasTex(
    size,
    size,
    (g, w, h) => {
      const r = rng(7)
      g.fillStyle = `rgb(${base},${base},${base})`
      g.fillRect(0, 0, w, h)
      for (let i = 0; i < 1400; i++) {
        const rad = r() * (w / 2)
        const v = Math.round(base + (r() - 0.5) * contrast * 2)
        g.strokeStyle = `rgba(${v},${v},${v},${0.18 + r() * 0.35})`
        g.lineWidth = 0.4 + r() * 1.3
        g.beginPath()
        g.arc(w / 2, h / 2, rad, 0, Math.PI * 2)
        g.stroke()
      }
      // faint sweep highlights
      const grad = g.createConicGradient(0.4, w / 2, h / 2)
      grad.addColorStop(0, 'rgba(255,255,255,0.0)')
      grad.addColorStop(0.12, 'rgba(255,255,255,0.10)')
      grad.addColorStop(0.25, 'rgba(0,0,0,0.0)')
      grad.addColorStop(0.62, 'rgba(255,255,255,0.08)')
      grad.addColorStop(0.75, 'rgba(0,0,0,0.0)')
      grad.addColorStop(1, 'rgba(255,255,255,0.0)')
      g.fillStyle = grad
      g.fillRect(0, 0, w, h)
    },
    { srgb: false }
  )
}

// generic grain: used as roughness / bump
export function grainMap(size = 512, base = 140, amp = 70, seed = 3, srgb = false) {
  return canvasTex(
    size,
    size,
    (g, w, h) => {
      const r = rng(seed)
      const img = g.createImageData(w, h)
      for (let i = 0; i < w * h; i++) {
        const v = Math.max(0, Math.min(255, base + (r() - 0.5) * amp * 2))
        img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v
        img.data[i * 4 + 3] = 255
      }
      g.putImageData(img, 0, 0)
    },
    { srgb, wrap: true }
  )
}

// metallic flakes normal map (tiny random normals)
export function flakeNormal(size = 512, seed = 11, strength = 0.35) {
  return canvasTex(
    size,
    size,
    (g, w, h) => {
      const r = rng(seed)
      const img = g.createImageData(w, h)
      for (let i = 0; i < w * h; i++) {
        const nx = (r() - 0.5) * strength
        const ny = (r() - 0.5) * strength
        const nz = 1
        const l = Math.hypot(nx, ny, nz)
        img.data[i * 4] = ((nx / l) * 0.5 + 0.5) * 255
        img.data[i * 4 + 1] = ((ny / l) * 0.5 + 0.5) * 255
        img.data[i * 4 + 2] = ((nz / l) * 0.5 + 0.5) * 255
        img.data[i * 4 + 3] = 255
      }
      g.putImageData(img, 0, 0)
    },
    { srgb: false, wrap: true }
  )
}

// Raised lettering on the tyre sidewall. bands: [{v0,v1}] in texture v (0 bottom .. 1 top)
export function sidewallBump(w, h, vA, vB) {
  return canvasTex(
    w,
    h,
    (g) => {
      g.fillStyle = '#000'
      g.fillRect(0, 0, w, h)
      // mirror horizontally so the lettering reads correctly from the visible side
      g.translate(w, 0)
      g.scale(-1, 1)
      g.fillStyle = '#fff'
      g.textBaseline = 'middle'
      const yMid = (1 - (vA + vB) / 2) * h
      const bandH = (vB - vA) * h
      const fs = Math.round(bandH * 0.36)
      g.font = `700 ${fs}px "Barlow Condensed", "Arial Narrow", sans-serif`
      const txt = 'ATELIER 225   ✦   PERFORMANCE  225/45 R17 94W   ✦   TUBELESS   ✦   TREADWEAR 340   ✦   '
      let x = 0
      const repeats = 2
      for (let i = 0; i < repeats; i++) {
        const tw = g.measureText(txt).width
        // scale text so that each repeat fills half of the circumference
        g.save()
        g.translate(x, yMid)
        g.scale((w / repeats) / tw, 1)
        g.fillText(txt, 0, 0)
        g.restore()
        x += w / repeats
      }
      // ribs hugging the text band
      g.fillRect(0, yMid - bandH * 0.46, w, bandH * 0.025)
      g.fillRect(0, yMid + bandH * 0.44, w, bandH * 0.025)
      g.fillRect(0, yMid - bandH * 0.40, w, bandH * 0.012)
      // moulded notch pattern near the bead
      for (let i = 0; i < 180; i++) g.fillRect((i / 180) * w, (1 - vA) * h - bandH * 0.02, w / 180 * 0.45, bandH * 0.1)
    },
    { srgb: false }
  )
}

export function dialTex(kind = 'low') {
  const col = kind === 'low' ? '#2e7bff' : '#ff3b2f'
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#f4f1ea'
    g.fillRect(0, 0, w, h)
    g.translate(w / 2, h / 2)
    g.strokeStyle = '#111'
    g.fillStyle = '#111'
    g.lineWidth = 3
    for (let i = 0; i <= 40; i++) {
      const a = (-225 + (270 * i) / 40) * (Math.PI / 180)
      const long = i % 5 === 0
      g.beginPath()
      g.moveTo(Math.cos(a) * (long ? 170 : 188), Math.sin(a) * (long ? 170 : 188))
      g.lineTo(Math.cos(a) * 205, Math.sin(a) * 205)
      g.lineWidth = long ? 4 : 2
      g.stroke()
      if (long) {
        g.font = '700 26px Barlow, Arial'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillText(String(i / 5 * (kind === 'low' ? 1 : 5)), Math.cos(a) * 140, Math.sin(a) * 140)
      }
    }
    g.fillStyle = col
    g.beginPath()
    g.arc(0, 0, 230, (-225 * Math.PI) / 180, (-225 + 270 * 0.35) * (Math.PI / 180))
    g.arc(0, 0, 214, (-225 + 270 * 0.35) * (Math.PI / 180), (-225 * Math.PI) / 180, true)
    g.fill()
    g.fillStyle = '#111'
    g.font = '700 30px "Barlow Condensed", Arial'
    g.textAlign = 'center'
    g.fillText(kind === 'low' ? 'BAR  R134a' : 'PSI  HIGH', 0, 80)
    // needle
    g.rotate(((kind === 'low' ? -225 + 270 * 0.22 : -225 + 270 * 0.55) * Math.PI) / 180)
    g.fillStyle = '#d6361f'
    g.beginPath()
    g.moveTo(-24, -5)
    g.lineTo(160, -2)
    g.lineTo(160, 2)
    g.lineTo(-24, 5)
    g.fill()
    g.fillStyle = '#222'
    g.beginPath()
    g.arc(0, 0, 14, 0, 7)
    g.fill()
  })
}

export function capTex() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#17181a'
    g.fillRect(0, 0, w, h)
    const grad = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2)
    grad.addColorStop(0, '#2a2b2e')
    grad.addColorStop(1, '#101112')
    g.fillStyle = grad
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#ff5a1f'
    g.lineWidth = 14
    g.beginPath()
    g.arc(w / 2, h / 2, 214, 0, Math.PI * 2)
    g.stroke()
    g.fillStyle = '#f1ede6'
    g.font = '800 190px "Barlow Condensed", Arial'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('225', w / 2, h / 2 + 6)
    g.font = '700 34px "Barlow Condensed", Arial'
    g.fillStyle = '#ff5a1f'
    g.fillText('ATELIER', w / 2, h / 2 - 118)
  })
}

export function decalTex() {
  const t = canvasTex(1024, 320, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    g.fillStyle = '#f6f2ea'
    g.font = '800 168px "Barlow Condensed", Arial'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('ATELIER 225', w / 2, h * 0.42)
    g.font = '600 62px "Barlow Condensed", Arial'
    g.fillStyle = '#1a1a1a'
    g.fillText('PERFORMANCE  BRAKE  SYSTEM', w / 2, h * 0.82)
  })
  return t
}

// Safety markings painted on the floor (transparent PNG-like texture)
export function floorMarkingsTex() {
  return canvasTex(
    2048,
    2048,
    (g, w, h) => {
      g.clearRect(0, 0, w, h)
      g.lineJoin = 'round'
      // bay rectangle
      g.strokeStyle = 'rgba(255,128,40,0.92)'
      g.lineWidth = 22
      g.strokeRect(w * 0.1, h * 0.14, w * 0.8, h * 0.72)
      // hazard stripes along the lower edge of the bay
      g.save()
      g.beginPath()
      g.rect(w * 0.1, h * 0.86, w * 0.8, 60)
      g.clip()
      g.fillStyle = 'rgba(20,20,20,0.92)'
      g.fillRect(w * 0.1, h * 0.86, w * 0.8, 60)
      g.fillStyle = 'rgba(255,128,40,0.92)'
      for (let x = -200; x < w; x += 90) {
        g.beginPath()
        g.moveTo(w * 0.1 + x, h * 0.86 + 60)
        g.lineTo(w * 0.1 + x + 45, h * 0.86 + 60)
        g.lineTo(w * 0.1 + x + 105, h * 0.86)
        g.lineTo(w * 0.1 + x + 60, h * 0.86)
        g.fill()
      }
      g.restore()
      // stencil text
      g.fillStyle = 'rgba(240,236,228,0.85)'
      g.font = '800 170px "Barlow Condensed", Arial'
      g.textAlign = 'center'
      g.fillText('BAIE 01', w / 2, h * 0.2 + 30)
      g.fillRect(w * 0.1 + 11, h * 0.14 + 11, 6, 6)
    },
    { anisotropy: 8 }
  )
}

export function signTex() {
  return canvasTex(2048, 512, (g, w, h) => {
    g.fillStyle = '#ff5a1f'
    g.fillRect(0, 0, w, h)
    // worn paint
    const r = rng(5)
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(0,0,0,${r() * 0.07})`
      g.fillRect(r() * w, r() * h, 2 + r() * 40, 1 + r() * 3)
    }
    g.fillStyle = '#0d0d0d'
    g.font = '800 330px "Barlow Condensed", Arial'
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.fillText('ATELIER', 80, h / 2 + 12)
    g.fillStyle = '#f1ede6'
    g.font = '800 380px "Barlow Condensed", Arial'
    g.textAlign = 'right'
    g.fillText('225', w - 90, h / 2 + 8)
    g.fillStyle = '#0d0d0d'
    g.fillRect(w * 0.605, 70, 8, h - 140)
  })
}
