// Géométries et matériaux procéduraux (PBR) : capsules, flacons, boîtes, tubes…
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as L from './labels.js'

const V2 = THREE.Vector2
export const PAL = {
  white: 0xf5f8f6,
  cream: 0xfff6e0,
  mint: 0x7fd6b1,
  leaf: 0x25a06d,
  deep: 0x0f6b4a,
  teal: 0x3aa6a0,
  amber: 0xf0a030,
}

/* ---------- Matériaux partagés (adaptés au niveau de qualité) ---------- */
export const M = {}
export function initMaterials(level) {
  const glass = level >= 2 // transmission réelle (réfraction) seulement sur GPU capables
  const std = (o) => new THREE.MeshStandardMaterial(o)
  const phys = (o) => new THREE.MeshPhysicalMaterial(o)
  const mkGlass = (tint, att, thick, tintOpacity, extra = {}) =>
    glass
      ? phys({ color: 0xffffff, transmission: 1, thickness: thick, ior: 1.5, roughness: 0.04, attenuationColor: new THREE.Color(tint), attenuationDistance: att, envMapIntensity: 1.3, ...extra })
      : std({ color: tint, transparent: true, opacity: tintOpacity, roughness: 0.06, metalness: 0, envMapIntensity: 1.6, depthWrite: false, ...extra })
  M.glass = glass
  M.amberGlass = mkGlass(0xc4600c, 0.55, 0.55, 0.62)
  M.clearGlass = mkGlass(0xa6e8d2, 1.4, 0.35, 0.34)
  M.frostedMint = mkGlass(0x6fd2a8, 0.9, 0.5, 0.55, glass ? { transmission: 0.92, roughness: 0.22 } : { roughness: 0.2 })
  M.liquidMint = mkGlass(0x4fcf9a, 0.35, 0.4, 0.6, glass ? { transmission: 0.95, ior: 1.33 } : {})
  M.plasticWhite = std({ color: 0xf6f8f7, roughness: 0.3, metalness: 0, envMapIntensity: 1.1 })
  M.plasticMint = std({ color: 0x6fd2a8, roughness: 0.28, metalness: 0, envMapIntensity: 1.1 })
  M.rubber = std({ color: 0x1d3a31, roughness: 0.55 })
  M.cream = std({ color: 0xfffaf0, roughness: 0.5 })
  M.pearl = std({ color: 0xffffff, roughness: 0.2, metalness: 0.0, envMapIntensity: 1.3 })
  M.capsuleGloss = std({ color: 0xffffff, roughness: 0.17, metalness: 0, envMapIntensity: 1.25 })
  M.heroCapMint = glass
    ? phys({ color: 0xc8f3df, transmission: 1, thickness: 0.7, ior: 1.45, roughness: 0.06, attenuationColor: new THREE.Color(0x2fbf86), attenuationDistance: 0.85, side: THREE.DoubleSide, envMapIntensity: 1.2 })
    : std({ color: 0x7fe0b4, transparent: true, opacity: 0.6, roughness: 0.08, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 1.5, depthWrite: false })
  M.heroBody = std({ color: 0xf7faf8, roughness: 0.15, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 1.25 })
  M.tablet = std({ color: 0xffffff, roughness: 0.4, metalness: 0, envMapIntensity: 1.0 })
}

/* ---------- Helpers ---------- */
const lathe = (pts, seg = 64) => new THREE.LatheGeometry(pts.map((p) => new V2(p[0], p[1])), seg)
function arc(cx, cy, r, a0, a1, n = 8) {
  const out = []
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)])
  }
  return out
}
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat)
  m.castShadow = opts.cast !== false
  m.receiveShadow = opts.receive !== false
  return m
}

/** Demi-capsule creuse, axe Y, extrémité ouverte en y=0, pointe en y=h+r. */
export function halfCapsuleGeo(r, h, t, segR = 56, segC = 16) {
  const ri = r - t
  const pts = [[ri, 0], [r, 0], [r, h * 0.5]]
  pts.push([r, h])
  for (let k = 1; k <= segC; k++) {
    const a = (k / segC) * (Math.PI / 2)
    pts.push([r * Math.cos(a), h + r * Math.sin(a)])
  }
  for (let k = segC; k >= 0; k--) {
    const a = (k / segC) * (Math.PI / 2)
    pts.push([Math.max(0.0001, ri * Math.cos(a)), h + ri * Math.sin(a)])
  }
  pts.push([ri, h * 0.5])
  pts.push([ri, 0])
  return lathe(pts, segR)
}

/** Deux moitiés horizontales (pointe vers ±X), ouverture en x=0. */
export function capsulePair(r, h, t, capScale = 1.035, segR = 56, segC = 16) {
  const capGeo = halfCapsuleGeo(r * capScale, h, t, segR, segC)
  capGeo.rotateZ(-Math.PI / 2) // pointe vers +X
  const bodyGeo = halfCapsuleGeo(r, h, t, segR, segC)
  bodyGeo.rotateZ(Math.PI / 2) // pointe vers -X
  return { capGeo, bodyGeo }
}

/* ---------- Boîtes ---------- */
function boxProduct(label, w = 0.88, h = 1.3, d = 0.36) {
  const g = new THREE.Group()
  const geo = new RoundedBoxGeometry(w, h, d, 4, 0.035)
  const front = new THREE.MeshStandardMaterial({ map: L.boxFront(label), roughness: 0.34, envMapIntensity: 1.0 })
  const back = new THREE.MeshStandardMaterial({ map: L.boxSide({ ...label, title: 'Notice' }), roughness: 0.45 })
  const side = new THREE.MeshStandardMaterial({ map: L.boxSide(label), roughness: 0.4 })
  const end = new THREE.MeshStandardMaterial({ map: L.boxEnd(label), roughness: 0.5 })
  const b = mesh(geo, [side, side, end, end, front, back])
  b.position.y = h / 2
  g.add(b)
  g.userData.height = h
  return g
}

/* ---------- Mini capsules / comprimés dans un flacon ---------- */
const miniCap = (() => {
  const { capGeo, bodyGeo } = capsulePair(0.055, 0.045, 0.012, 1.035, 18, 5)
  return { capGeo, bodyGeo }
})()

function pillsInside(count, rad, y0, y1, seed = 1) {
  const g = new THREE.Group()
  const cols = [0x25a06d, 0x7fd6b1, 0xf5f8f6, 0xf0a030, 0x3aa6a0]
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const A = new THREE.InstancedMesh(miniCap.capGeo, M.capsuleGloss, count)
  const B = new THREE.InstancedMesh(miniCap.bodyGeo, M.capsuleGloss, count)
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const c = new THREE.Color()
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2
    const rr = Math.sqrt(rnd()) * rad
    e.set(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28)
    q.setFromEuler(e)
    m4.compose(new THREE.Vector3(Math.cos(a) * rr, y0 + rnd() * (y1 - y0), Math.sin(a) * rr), q, new THREE.Vector3(1, 1, 1).multiplyScalar(0.9 + rnd() * 0.3))
    A.setMatrixAt(i, m4)
    B.setMatrixAt(i, m4)
    A.setColorAt(i, c.setHex(cols[Math.floor(rnd() * cols.length)]))
    B.setColorAt(i, c.setHex(0xf7f7f2))
  }
  g.add(A, B)
  return g
}

/* ---------- Flacon ambré à bouchon ---------- */
function amberBottle(label) {
  const g = new THREE.Group()
  const R = 0.42
  const pts = [[0, 0], [R - 0.07, 0], ...arc(R - 0.07, 0.07, 0.07, -Math.PI / 2, 0, 6), [R, 0.8]]
  for (let i = 1; i <= 10; i++) {
    const a = (i / 10) * (Math.PI / 2)
    pts.push([0.2 + (R - 0.2) * Math.cos(a), 0.8 + 0.2 * Math.sin(a)])
  }
  pts.push([0.2, 1.14], [0.235, 1.14], [0.235, 1.18], [0, 1.18])
  g.add(mesh(lathe(pts), M.amberGlass, { cast: false }))
  g.add(Object.assign(pillsInside(26, 0.28, 0.1, 0.62, 7), {}))
  // bouchon moleté
  const capGeo = new THREE.CylinderGeometry(0.255, 0.255, 0.26, 72, 1)
  const pos = capGeo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i)
    if (Math.abs(capGeo.attributes.normal.getY(i)) < 0.5) {
      const a = Math.atan2(z, x)
      const k = 1 + 0.018 * Math.sign(Math.sin(a * 30)) * 0.5
      pos.setX(i, x * k)
      pos.setZ(i, z * k)
    }
  }
  capGeo.computeVertexNormals()
  const cap = mesh(capGeo, M.plasticWhite)
  cap.position.y = 1.18 + 0.08
  g.add(cap)
  const ring = mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.035, 48), M.plasticMint)
  ring.position.y = 1.18 + 0.215
  g.add(ring)
  // étiquette
  const len = Math.PI * 2 * 0.8
  const lab = mesh(
    new THREE.CylinderGeometry(R + 0.006, R + 0.006, 0.52, 72, 1, true, -len / 2, len),
    new THREE.MeshStandardMaterial({ map: L.wrapLabel(label), roughness: 0.45, side: THREE.DoubleSide }),
    { cast: false },
  )
  lab.position.y = 0.4
  g.add(lab)
  g.userData.height = 1.5
  return g
}

/* ---------- Compte-gouttes ---------- */
function dropperBottle(label) {
  const g = new THREE.Group()
  const R = 0.34
  const pts = [[0, 0], [R - 0.06, 0], ...arc(R - 0.06, 0.06, 0.06, -Math.PI / 2, 0, 6), [R, 0.7]]
  for (let i = 1; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2)
    pts.push([0.17 + (R - 0.17) * Math.cos(a), 0.7 + 0.16 * Math.sin(a)])
  }
  pts.push([0.17, 0.98], [0.2, 0.98], [0.2, 1.02], [0, 1.02])
  g.add(mesh(lathe(pts), M.clearGlass, { cast: false }))
  // liquide
  const lp = [[0, 0.05], [R - 0.06, 0.05], [R - 0.045, 0.1], [R - 0.045, 0.62], [0.14, 0.82], [0, 0.82]]
  g.add(mesh(lathe(lp), M.liquidMint, { cast: false }))
  // collerette + poire
  const collar = mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.2, 48), M.plasticWhite)
  collar.position.y = 1.1
  g.add(collar)
  const bulbPts = [[0.12, 0], [0.16, 0.06], [0.17, 0.22], [0.14, 0.36], [0.09, 0.46], [0, 0.5]]
  const bulb = mesh(lathe(bulbPts, 40), M.plasticMint)
  bulb.position.y = 1.2
  g.add(bulb)
  const lab = mesh(
    new THREE.CylinderGeometry(R + 0.006, R + 0.006, 0.42, 64, 1, true, -Math.PI * 0.72, Math.PI * 1.44),
    new THREE.MeshStandardMaterial({ map: L.wrapLabel({ ...label, size: 56 }), roughness: 0.5, side: THREE.DoubleSide }),
    { cast: false },
  )
  lab.position.y = 0.34
  g.add(lab)
  g.userData.height = 1.7
  return g
}

/* ---------- Tube de crème ---------- */
function tubeProduct(label) {
  const g = new THREE.Group()
  const mat = new THREE.MeshStandardMaterial({ map: L.tubeLabel(label), roughness: 0.28 })
  const capH = 0.3
  const cap = mesh(new THREE.CylinderGeometry(0.27, 0.3, capH, 56), M.plasticWhite)
  cap.position.y = capH / 2
  g.add(cap)
  const bodyH = 1.35
  const bodyGeo = new THREE.CylinderGeometry(0.4, 0.31, bodyH, 72, 1, true, -Math.PI, Math.PI * 2)
  const body = mesh(bodyGeo, mat)
  body.position.y = capH + bodyH / 2
  g.add(body)
  const shoulder = mesh(new THREE.CylinderGeometry(0.31, 0.27, 0.08, 56), M.plasticWhite)
  shoulder.position.y = capH + 0.02
  g.add(shoulder)
  const crimp = mesh(new RoundedBoxGeometry(0.8, 0.26, 0.09, 3, 0.03), mat)
  crimp.position.y = capH + bodyH + 0.1
  g.add(crimp)
  g.userData.height = capH + bodyH + 0.25
  return g
}

/* ---------- Flacon pompe ---------- */
function pumpBottle(label) {
  const g = new THREE.Group()
  const R = 0.36
  const pts = [[0, 0], [R - 0.07, 0], ...arc(R - 0.07, 0.07, 0.07, -Math.PI / 2, 0, 6), [R, 0.78]]
  for (let i = 1; i <= 9; i++) {
    const a = (i / 9) * (Math.PI / 2)
    pts.push([0.16 + (R - 0.16) * Math.cos(a), 0.78 + 0.18 * Math.sin(a)])
  }
  pts.push([0.16, 0.98], [0, 0.98])
  g.add(mesh(lathe(pts), M.frostedMint, { cast: false }))
  // gel intérieur
  g.add(mesh(lathe([[0, 0.05], [R - 0.05, 0.05], [R - 0.04, 0.12], [R - 0.04, 0.7], [0, 0.72]]), M.liquidMint, { cast: false }))
  const collar = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 48), M.plasticWhite)
  collar.position.y = 1.05
  g.add(collar)
  const stem = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 24), M.plasticWhite)
  stem.position.y = 1.25
  g.add(stem)
  const head = mesh(new RoundedBoxGeometry(0.46, 0.15, 0.2, 3, 0.05), M.plasticWhite)
  head.position.set(0.08, 1.42, 0)
  g.add(head)
  const nozzle = mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.26, 20), M.plasticMint)
  nozzle.rotation.z = Math.PI / 2
  nozzle.position.set(0.36, 1.42, 0)
  g.add(nozzle)
  const lab = mesh(
    new THREE.CylinderGeometry(R + 0.006, R + 0.006, 0.46, 64, 1, true, -Math.PI * 0.7, Math.PI * 1.4),
    new THREE.MeshStandardMaterial({ map: L.wrapLabel({ ...label, bg: '#ffffff' }), roughness: 0.5, side: THREE.DoubleSide }),
    { cast: false },
  )
  lab.position.y = 0.4
  g.add(lab)
  g.userData.height = 1.6
  return g
}

/* ---------- Spray ---------- */
function sprayBottle(label) {
  const g = new THREE.Group()
  const R = 0.31
  const body = lathe([
    [0, 0], [R - 0.06, 0], ...arc(R - 0.06, 0.06, 0.06, -Math.PI / 2, 0, 6), [R, 0.95],
    ...arc(0.14 + (R - 0.14) * 0.5, 0.95, (R - 0.14) * 0.5, 0, Math.PI / 2, 8).map((p, i) => [p[0], p[1] + 0.05 * 0]),
    [0.14, 1.12], [0, 1.12],
  ])
  g.add(mesh(body, new THREE.MeshStandardMaterial({ color: 0xf2faf6, roughness: 0.2 })))
  const collar = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 40), M.plasticWhite)
  collar.position.y = 1.18
  g.add(collar)
  const head = mesh(new RoundedBoxGeometry(0.34, 0.26, 0.2, 3, 0.06), M.plasticMint)
  head.position.set(0.05, 1.36, 0)
  g.add(head)
  const nozzle = mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.2, 20), M.plasticWhite)
  nozzle.rotation.z = Math.PI / 2
  nozzle.position.set(0.28, 1.4, 0)
  g.add(nozzle)
  const trig = mesh(new RoundedBoxGeometry(0.08, 0.22, 0.12, 2, 0.03), M.plasticMint)
  trig.position.set(0.2, 1.2, 0)
  trig.rotation.z = -0.35
  g.add(trig)
  const lab = mesh(
    new THREE.CylinderGeometry(R + 0.005, R + 0.005, 0.56, 64, 1, true, -Math.PI * 0.7, Math.PI * 1.4),
    new THREE.MeshStandardMaterial({ map: L.wrapLabel({ ...label, size: 44 }), roughness: 0.5, side: THREE.DoubleSide }),
    { cast: false },
  )
  lab.position.y = 0.5
  g.add(lab)
  g.userData.height = 1.55
  return g
}

/* ---------- Pot de baume ---------- */
function jarProduct(label) {
  const g = new THREE.Group()
  const R = 0.58
  const pts = [[0, 0], [R - 0.08, 0], ...arc(R - 0.08, 0.08, 0.08, -Math.PI / 2, 0, 6), [R, 0.5], [R - 0.04, 0.58], [R - 0.14, 0.6], [0, 0.6]]
  g.add(mesh(lathe(pts, 72), M.frostedMint, { cast: false }))
  const cream = mesh(new THREE.CylinderGeometry(R - 0.07, R - 0.07, 0.46, 64), M.cream, { cast: false })
  cream.position.y = 0.3
  g.add(cream)
  const capSide = M.plasticWhite
  const capTop = new THREE.MeshStandardMaterial({ map: L.capTop(label.label || label), roughness: 0.3 })
  const cap = mesh(new THREE.CylinderGeometry(R - 0.03, R - 0.03, 0.26, 72), [capSide, capTop, capSide])
  cap.position.y = 0.6 + 0.13
  g.add(cap)
  g.userData.height = 0.9
  return g
}

/** Construit un produit selon son type ; origine au pied, hauteur dans userData.height. */
export function buildProduct(p) {
  switch (p.kind) {
    case 'box': return boxProduct(p.label)
    case 'box2': return boxProduct(p.label, 0.82, 1.1, 0.5)
    case 'amber': return amberBottle(p.label)
    case 'dropper': return dropperBottle(p.label)
    case 'tube': return tubeProduct(p.label)
    case 'pump': return pumpBottle(p.label)
    case 'spray': return sprayBottle(p.label)
    case 'jar': return jarProduct(p)
    default: return boxProduct(p.label)
  }
}

/** Comprimé rond (axe Y) pour instanciation. */
export function tabletGeo() {
  const r = 0.12
  const t = 0.05
  const pts = [[0, t], [r - 0.03, t], ...arc(r - 0.03, t - 0.03, 0.03, Math.PI / 2, 0, 5), [r, -t + 0.03], ...arc(r - 0.03, -t + 0.03, 0.03, 0, -Math.PI / 2, 5), [0, -t]]
  return lathe(pts, 40)
}

/** Croix de pharmacie (forme plate à extruder). */
export function crossShape(arm = 0.62, len = 1.9) {
  const a = arm / 2
  const l = len / 2
  const s = new THREE.Shape()
  s.moveTo(-a, l); s.lineTo(a, l); s.lineTo(a, a); s.lineTo(l, a); s.lineTo(l, -a)
  s.lineTo(a, -a); s.lineTo(a, -l); s.lineTo(-a, -l); s.lineTo(-a, -a); s.lineTo(-l, -a)
  s.lineTo(-l, a); s.lineTo(-a, a); s.lineTo(-a, l)
  return s
}
