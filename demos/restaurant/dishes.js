import * as THREE from 'three'
import { rng, canvasTex, shadowify } from './util.js'

// Global switch set by main.js (transmission glass costs an extra pass on weak GPUs).
export const quality = { transmission: true }

/* ---------- Ceramics ---------- */

export function makePlate({ color = 0x1c1917, rim = 0xcfa65e, scale = 1, glaze = 0.22 } = {}) {
  const g = new THREE.Group()
  const prof = [
    [0.0, 0.0095], [0.05, 0.0098], [0.088, 0.0125], [0.116, 0.0215], [0.127, 0.029], [0.1325, 0.0305],
    [0.135, 0.0295], [0.1345, 0.0275], [0.131, 0.0225], [0.12, 0.0135], [0.095, 0.007], [0.062, 0.0035], [0.056, 0.0],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: glaze,
    metalness: 0,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    side: THREE.DoubleSide,
  })
  const plate = new THREE.Mesh(new THREE.LatheGeometry(prof, 128), mat)
  g.add(plate)
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.1336, 0.0007, 8, 160),
    new THREE.MeshStandardMaterial({ color: rim, metalness: 1, roughness: 0.28 }),
  )
  ring.rotation.x = Math.PI / 2
  ring.position.y = 0.0302
  g.add(ring)
  g.scale.setScalar(scale)
  shadowify(g)
  g.userData.topY = 0.0098 * scale
  return g
}

export function makeBowl({ color = 0xece3d2, r = 0.05, h = 0.03 } = {}) {
  const prof = [
    [0, 0.0], [r * 0.55, 0.0], [r * 0.9, h * 0.35], [r, h], [r - 0.0018, h], [r * 0.88 - 0.002, h * 0.4], [r * 0.5, 0.003], [0, 0.003],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const m = new THREE.Mesh(
    new THREE.LatheGeometry(prof, 64),
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, clearcoat: 0.7, side: THREE.DoubleSide }),
  )
  shadowify(m)
  return m
}

let glassMat, wineMat
function glassMaterial() {
  if (!glassMat) {
    glassMat = quality.transmission
      ? new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          roughness: 0.02,
          metalness: 0,
          transmission: 1,
          thickness: 0.004,
          ior: 1.5,
          envMapIntensity: 1.6,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          roughness: 0.02,
          transparent: true,
          opacity: 0.16,
          envMapIntensity: 1.8,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
  }
  return glassMat
}

/** Stemmed glass with ruby bissap (hibiscus) inside. */
export function makeGlass({ liquid = true, level = 0.115 } = {}) {
  const g = new THREE.Group()
  const outer = [
    [0.0, 0.0], [0.031, 0.0], [0.0325, 0.0015], [0.0305, 0.0035], [0.004, 0.0068], [0.0033, 0.05], [0.0042, 0.07],
    [0.016, 0.085], [0.031, 0.104], [0.0375, 0.13], [0.036, 0.155], [0.0335, 0.175],
    [0.0325, 0.175], [0.0348, 0.155], [0.0362, 0.13], [0.0302, 0.104], [0.0145, 0.087], [0.0022, 0.0775], [0.0, 0.0775],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const glass = new THREE.Mesh(new THREE.LatheGeometry(outer, 72), glassMaterial())
  glass.castShadow = false
  glass.renderOrder = 3
  g.add(glass)
  if (liquid) {
    if (!wineMat) {
      wineMat = new THREE.MeshPhysicalMaterial({
        color: 0x7a0f1f,
        roughness: 0.04,
        clearcoat: 1,
        emissive: 0x2a0206,
        emissiveIntensity: 0.8,
      })
    }
    const w = level
    const prof = [
      [0.0, 0.0795], [0.0135, 0.088], [0.0285, 0.104], [0.0335, 0.12], [0.0348, w], [0.0, w],
    ].map(([x, y]) => new THREE.Vector2(x, Math.min(y, w)))
    const wine = new THREE.Mesh(new THREE.LatheGeometry(prof, 56), wineMat)
    g.add(wine)
  }
  return g
}

/** Beeswax candle (the flame itself is a billboard added by the world). */
export function makeCandle({ h = 0.14, r = 0.0195 } = {}) {
  const g = new THREE.Group()
  const wax = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r * 1.04, h, 28),
    new THREE.MeshPhysicalMaterial({
      color: 0xf1dfba,
      roughness: 0.42,
      emissive: 0x4a2208,
      emissiveIntensity: 0.55,
      sheen: 1,
      sheenColor: new THREE.Color(0xffc98a),
    }),
  )
  wax.position.y = h / 2
  const glow = new THREE.Mesh(new THREE.CircleGeometry(r * 0.78, 20), new THREE.MeshBasicMaterial({ color: 0xffa23a }))
  glow.rotation.x = -Math.PI / 2
  glow.position.y = h + 0.0004
  const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.0006, 0.0006, 0.011, 6), new THREE.MeshBasicMaterial({ color: 0x120a06 }))
  wick.position.y = h + 0.005
  g.add(wax, glow, wick)
  g.userData.flameY = h + 0.008
  shadowify(g, true, false)
  return g
}

/* ---------- Procedural food ---------- */

function attiekeMound({ R = 0.062, H = 0.05, grains = 5200, seed = 3 } = {}) {
  const r = rng(seed)
  const g = new THREE.Group()
  const rad = (th) => R * (1 + 0.07 * Math.sin(3 * th + 1.0) + 0.05 * Math.sin(5 * th + 0.4))
  // dense core so there are no holes between grains
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xc9b787, roughness: 1 }),
  )
  core.scale.set(R * 0.96, H * 0.94, R * 0.96)
  g.add(core)
  const geo = new THREE.IcosahedronGeometry(1, 0)
  geo.scale(0.0021, 0.0013, 0.0016)
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0 })
  const inst = new THREE.InstancedMesh(geo, mat, grains)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const s = new THREE.Vector3()
  const p = new THREE.Vector3()
  const c = new THREE.Color()
  const light = new THREE.Color(0xf7edd2)
  const dark = new THREE.Color(0xd7c391)
  for (let i = 0; i < grains; i++) {
    const th = r() * Math.PI * 2
    const phi = Math.acos(Math.pow(r(), 0.7)) * 0.98 // bias toward the shoulders
    const rr = rad(th)
    const jit = 0.0011 + r() * 0.0014
    p.set(rr * Math.sin(phi) * Math.cos(th), H * Math.cos(phi), rr * Math.sin(phi) * Math.sin(th))
    p.multiplyScalar(1).addScaledVector(p.clone().normalize(), jit * 0.4)
    e.set(r() * 6.28, r() * 6.28, r() * 6.28)
    q.setFromEuler(e)
    const k = 0.7 + r() * 0.9
    s.set(k, k * (0.8 + r() * 0.4), k)
    m.compose(p, q, s)
    inst.setMatrixAt(i, m)
    c.copy(light).lerp(dark, Math.pow(r(), 1.5) * 0.85)
    inst.setColorAt(i, c)
  }
  // a few grains tumbling onto the plate
  inst.castShadow = true
  inst.receiveShadow = true
  g.add(inst)
  core.castShadow = true
  core.receiveShadow = true
  return g
}

function fishTexture() {
  return canvasTex(1024, 512, (g, w, h) => {
    const r = rng(21)
    // skin: warm caramel with darker back
    const base = g.createLinearGradient(0, 0, 0, h)
    base.addColorStop(0, '#2c150a')
    base.addColorStop(0.22, '#7a4118')
    base.addColorStop(0.55, '#a8662a')
    base.addColorStop(0.85, '#8b4d1e')
    base.addColorStop(1, '#2c150a')
    g.fillStyle = base
    g.fillRect(0, 0, w, h)
    // spice rub blotches
    for (let i = 0; i < 520; i++) {
      const x = r() * w
      const y = r() * h
      const rad = 4 + r() * 22
      const gr = g.createRadialGradient(x, y, 0, x, y, rad)
      const hot = r() > 0.5
      gr.addColorStop(0, hot ? 'rgba(176,64,18,.34)' : 'rgba(40,18,6,.28)')
      gr.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = gr
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2)
    }
    // scale arcs
    g.strokeStyle = 'rgba(25,10,4,.32)'
    g.lineWidth = 1.6
    for (let row = 0; row < 18; row++) {
      for (let col = 0; col < 60; col++) {
        const x = col * 18 + (row % 2) * 9 + 30
        const y = row * 24 + 40
        if (x > w - 130) continue
        g.beginPath()
        g.arc(x, y, 11, 0.2, Math.PI - 0.2)
        g.stroke()
      }
    }
    // grill marks (diagonal, slightly irregular)
    for (let i = -4; i < 14; i++) {
      g.save()
      g.translate(i * 82 + 90, 0)
      g.rotate(0.55)
      g.fillStyle = 'rgba(14,6,2,.62)'
      g.fillRect(0, -80, 17 + r() * 9, h * 2)
      g.restore()
    }
    // char flecks + herbs
    for (let i = 0; i < 420; i++) {
      g.fillStyle = r() > 0.35 ? 'rgba(12,5,2,.55)' : 'rgba(86,120,40,.65)'
      g.fillRect(r() * w, r() * h, 2 + r() * 5, 2 + r() * 4)
    }
    // salt glints
    for (let i = 0; i < 160; i++) {
      g.fillStyle = 'rgba(255,238,200,.45)'
      g.fillRect(r() * w, r() * h, 2, 2)
    }
    // dorsal ridge + gill line
    g.strokeStyle = 'rgba(15,6,2,.7)'
    g.lineWidth = 5
    g.beginPath()
    g.moveTo(w * 0.06, h * 0.2)
    g.bezierCurveTo(w * 0.35, h * 0.12, w * 0.6, h * 0.1, w * 0.84, h * 0.22)
    g.stroke()
    g.lineWidth = 4
    g.beginPath()
    g.arc(w * 0.82, h * 0.5, h * 0.34, Math.PI * 0.62, Math.PI * 1.38)
    g.stroke()
  })
}

function makeFish() {
  const P = [
    [-0.112, 0.0], [-0.131, 0.031], [-0.102, 0.017], [-0.07, 0.011], [-0.035, 0.024], [0.01, 0.038], [0.055, 0.037],
    [0.095, 0.027], [0.122, 0.012], [0.135, 0.0],
  ]
  const full = [...P.slice(0, -1), P[P.length - 1], ...P.slice(1, -1).reverse().map(([x, y]) => [x, -y])]
  const curve = new THREE.CatmullRomCurve3(full.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal')
  const pts = curve.getPoints(160).map((p) => new THREE.Vector2(p.x, p.y))
  const shape = new THREE.Shape(pts)
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.0125,
    bevelSize: 0.0065,
    bevelSegments: 7,
    curveSegments: 4,
  })
  geo.rotateX(-Math.PI / 2)
  geo.computeBoundingBox()
  geo.translate(0, -geo.boundingBox.min.y, 0)
  // planar UVs over the silhouette
  const pos = geo.attributes.position
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) + 0.14) / 0.28
    uv[i * 2 + 1] = (-pos.getZ(i) + 0.05) / 0.1
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  const tex = fishTexture()
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex,
    bumpMap: tex,
    bumpScale: 0.9,
    roughness: 0.52,
    clearcoat: 0.35,
    clearcoatRoughness: 0.4,
  })
  const fish = new THREE.Group()
  const body = new THREE.Mesh(geo, mat)
  fish.add(body)
  const topY = geo.boundingBox.max.y - geo.boundingBox.min.y
  const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 18, 12), new THREE.MeshPhysicalMaterial({ color: 0xe8dcc0, roughness: 0.3, clearcoat: 1 }))
  eyeW.scale.set(1, 0.55, 1)
  eyeW.position.set(0.1, topY - 0.0045, -0.008)
  const eyeP = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 12, 8), new THREE.MeshStandardMaterial({ color: 0x080403, roughness: 0.2 }))
  eyeP.scale.set(1, 0.6, 1)
  eyeP.position.set(0.1, topY - 0.0035, -0.0085)
  fish.add(eyeW, eyeP)
  shadowify(fish)
  return fish
}

function onionRing(R, tube, color) {
  const m = new THREE.Mesh(
    new THREE.TorusGeometry(R, tube, 8, 32),
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.5, transmission: 0 }),
  )
  m.rotation.x = Math.PI / 2
  return m
}

function onionBundle() {
  const g = new THREE.Group()
  const cols = [0xcf9bb8, 0xe6c9d4, 0xbf7fa4]
  for (let i = 0; i < 3; i++) {
    const R = 0.014 + i * 0.0045
    const ring = onionRing(R, 0.0017, cols[i])
    ring.scale.set(1, 1, 0.8 + i * 0.05)
    g.add(ring)
  }
  shadowify(g)
  return g
}

function tomatoSlice() {
  const tex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#b8231a'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#e4503a'
    g.beginPath()
    g.arc(w / 2, h / 2, w * 0.42, 0, 7)
    g.fill()
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3
      g.fillStyle = '#f19a7d'
      g.beginPath()
      g.ellipse(w / 2 + Math.cos(a) * w * 0.2, h / 2 + Math.sin(a) * h * 0.2, 14, 8, a, 0, 7)
      g.fill()
      g.fillStyle = '#f3dba0'
      g.beginPath()
      g.arc(w / 2 + Math.cos(a) * w * 0.27, h / 2 + Math.sin(a) * h * 0.27, 3, 0, 7)
      g.fill()
    }
  })
  const top = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.3, clearcoat: 0.7 })
  const side = new THREE.MeshPhysicalMaterial({ color: 0xa81d14, roughness: 0.35, clearcoat: 0.6 })
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.0045, 28), [side, top, top])
  shadowify(m)
  return m
}

function leafCluster(seed = 2, n = 10, spread = 0.03) {
  const r = rng(seed)
  const g = new THREE.Group()
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  shape.bezierCurveTo(0.008, 0.004, 0.011, 0.012, 0, 0.022)
  shape.bezierCurveTo(-0.011, 0.012, -0.008, 0.004, 0, 0)
  const geo = new THREE.ShapeGeometry(shape, 8)
  const mat = new THREE.MeshStandardMaterial({ color: 0x3f7a2a, roughness: 0.55, side: THREE.DoubleSide })
  for (let i = 0; i < n; i++) {
    const l = new THREE.Mesh(geo, mat)
    l.rotation.set(-Math.PI / 2 + (r() - 0.5) * 0.7, 0, r() * 6.28)
    l.position.set((r() - 0.5) * spread, r() * 0.006, (r() - 0.5) * spread)
    l.scale.setScalar(0.8 + r() * 0.7)
    l.castShadow = true
    g.add(l)
  }
  return g
}

function plantainSlices({ n = 15, seed = 8 } = {}) {
  const r = rng(seed)
  const g = new THREE.Group()
  const shape = new THREE.Shape()
  shape.absellipse(0, 0, 0.026, 0.0155, 0, Math.PI * 2, false, 0)
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.0035, bevelEnabled: true, bevelThickness: 0.0035, bevelSize: 0.0035, bevelSegments: 4, curveSegments: 20 })
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) + 0.03) / 0.06
    uv[i * 2 + 1] = (pos.getZ(i) + 0.02) / 0.04
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  const tex = canvasTex(256, 192, (c, w, h) => {
    const gr = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.52)
    gr.addColorStop(0, '#f0b43a')
    gr.addColorStop(0.55, '#d98a1c')
    gr.addColorStop(0.9, '#8a3f0c')
    gr.addColorStop(1, '#4a1d06')
    c.fillStyle = gr
    c.fillRect(0, 0, w, h)
    const rr = rng(4)
    for (let i = 0; i < 220; i++) {
      c.fillStyle = rr() > 0.5 ? 'rgba(90,40,8,.35)' : 'rgba(255,214,120,.3)'
      c.beginPath()
      c.arc(rr() * w, rr() * h, 1 + rr() * 4, 0, 7)
      c.fill()
    }
    c.strokeStyle = 'rgba(70,28,6,.5)'
    c.lineWidth = 3
    c.beginPath()
    c.ellipse(w / 2, h / 2, w * 0.18, h * 0.16, 0, 0, 7)
    c.stroke()
  })
  const mat = new THREE.MeshPhysicalMaterial({ map: tex, bumpMap: tex, bumpScale: 0.6, roughness: 0.42, clearcoat: 0.35 })
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, mat)
    const row = Math.floor(i / 5)
    const col = i % 5
    const a = (col - 2) * 0.33 + (r() - 0.5) * 0.1
    const rad = 0.038 + row * 0.01
    m.position.set(Math.sin(a) * rad * 1.5 - 0.01, 0.003 + row * 0.0085, Math.cos(a) * rad * 0.5 - 0.02 + row * 0.006)
    m.rotation.set((r() - 0.5) * 0.35, a * 0.8 + (r() - 0.5) * 0.4, (r() - 0.5) * 0.28)
    m.castShadow = true
    m.receiveShadow = true
    g.add(m)
  }
  return g
}

function scotchBonnet(seed = 1) {
  const r = rng(seed)
  const geo = new THREE.SphereGeometry(0.0105, 24, 16)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const a = Math.atan2(z, x)
    const lobe = 1 + 0.14 * Math.sin(a * 4) * (1 - Math.abs(y) / 0.0105) - 0.1 * (y < -0.004 ? (y + 0.004) / -0.006 : 0)
    p.setXYZ(i, x * lobe, y * (0.9 + (y > 0 ? 0 : -0.1)), z * lobe)
  }
  geo.computeVertexNormals()
  const g = new THREE.Group()
  const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: r() > 0.5 ? 0xe5421a : 0xf08a1a, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 }))
  m.position.y = 0.0105
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0009, 0.0016, 0.006, 6), new THREE.MeshStandardMaterial({ color: 0x38601f, roughness: 0.7 }))
  stem.position.y = 0.0225
  g.add(m, stem)
  shadowify(g)
  return g
}

function berry(seed = 1, R = 0.0095) {
  const r = rng(seed)
  const geo = new THREE.SphereGeometry(R, 20, 14)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const n = 1 + 0.07 * Math.sin(x * 900 + y * 500) * Math.sin(z * 800 - y * 700)
    p.setXYZ(i, x * n, y * n * 0.92, z * n)
  }
  geo.computeVertexNormals()
  const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: r() > 0.4 ? 0xb3122c : 0x9c0f26, roughness: 0.38, clearcoat: 0.8, sheen: 0.5, sheenColor: new THREE.Color(0xff6a7a) }))
  m.position.y = R * 0.9
  m.castShadow = true
  return m
}

function sauceCup(color = 0xc4361a) {
  const g = new THREE.Group()
  g.add(makeBowl({ color: 0x23201d, r: 0.04, h: 0.026 }))
  const sauce = new THREE.Mesh(
    new THREE.CircleGeometry(0.0345, 40),
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 }),
  )
  sauce.rotation.x = -Math.PI / 2
  sauce.position.y = 0.0185
  g.add(sauce)
  return g
}

/* ---------- Composed dishes ---------- */

/**
 * Builds dish `id` centred on the origin (y = 0 is the table surface).
 * `A(name)` clones a loaded Poly Haven model.
 */
export function buildDish(id, A) {
  const g = new THREE.Group()
  g.name = id
  const put = (o, x = 0, y = 0, z = 0, ry = 0, s = 1) => {
    o.position.set(x, y, z)
    o.rotation.y = ry
    o.scale.multiplyScalar(s)
    g.add(o)
    return o
  }
  const mdl = (name, ...a) => put(shadowify(A(name)), ...a)

  switch (id) {
    case 'attieke': {
      const plate = put(makePlate({ color: 0x1b1816 }), 0, 0, 0)
      const top = plate.userData.topY
      put(attiekeMound(), -0.034, top, 0.018)
      put(makeFish(), 0.018, top, -0.022, 0.38)
      const on = put(onionBundle(), -0.066, top + 0.004, -0.062, 0.3)
      on.rotation.x = 0.08
      put(tomatoSlice(), 0.075, top + 0.0023, 0.06, 0.6)
      put(tomatoSlice(), 0.092, top + 0.0038, 0.046, 1.0)
      put(leafCluster(3, 9, 0.034), -0.075, top, 0.062)
      mdl('food_lime_01', 0.1, top, 0.002, 0.4, 0.9).rotation.z = 0.05
      g.userData.steam = new THREE.Vector3(-0.03, top + 0.04, 0.02)
      break
    }
    case 'kedjenou': {
      const board = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.205, 0.016, 64),
        new THREE.MeshPhysicalMaterial({ color: 0x1d1613, roughness: 0.35, clearcoat: 0.4 }),
      )
      shadowify(board)
      put(board, 0, 0.008, 0)
      const pot = mdl('ceramic_pot', 0, 0.016, 0, 0.4, 0.46)
      put(scotchBonnet(1), 0.15, 0.016, 0.06, 0.2, 1.2)
      put(scotchBonnet(2), 0.17, 0.016, 0.02, 1.0, 1.2)
      put(scotchBonnet(3), 0.14, 0.016, -0.02, 2.0, 1.1)
      mdl('food_lime_01', -0.15, 0.016, 0.1, 0.4, 1.0)
      mdl('yellow_onion', -0.16, 0.016, -0.06, 0.8, 0.9)
      g.userData.steam = new THREE.Vector3(0.0, 0.17, 0.0)
      g.userData.pot = pot
      break
    }
    case 'alloco': {
      const plate = mdl('carved_wooden_plate', 0, 0, 0, 0.3, 1.18)
      put(plantainSlices(), 0.012, 0.016, 0.012, 0.2)
      const cup = put(sauceCup(), 0.1, 0.0, -0.075, 0.2)
      cup.position.y = 0.0
      put(leafCluster(9, 8, 0.03), -0.075, 0.018, -0.04)
      mdl('food_lime_01', -0.095, 0.0, 0.1, 1.1, 0.9)
      g.userData.steam = new THREE.Vector3(0.01, 0.045, 0.01)
      break
    }
    case 'salade': {
      mdl('wooden_bowl_01', 0, 0, 0, 0.4, 1.15)
      // pomegranate arils
      const r = rng(5)
      const aril = new THREE.IcosahedronGeometry(0.0042, 1)
      const arilMat = new THREE.MeshPhysicalMaterial({ color: 0xa7122a, roughness: 0.18, clearcoat: 1, transmission: 0 })
      const arils = new THREE.InstancedMesh(aril, arilMat, 130)
      const m = new THREE.Matrix4()
      for (let i = 0; i < 130; i++) {
        const a = r() * 6.28
        const d = Math.sqrt(r()) * 0.1
        m.setPosition(Math.cos(a) * d, 0.052 + r() * 0.012, Math.sin(a) * d)
        arils.setMatrixAt(i, m)
      }
      arils.castShadow = true
      g.add(arils)
      mdl('food_avocado_01', -0.03, 0.04, 0.0, 0.6, 1.25).rotation.z = 0.4
      mdl('food_lychee_01', 0.05, 0.05, 0.035, 0.2, 1.1)
      mdl('food_lychee_01', 0.075, 0.045, -0.02, 1.4, 1.1)
      mdl('food_lychee_01', 0.032, 0.05, -0.058, 2.4, 1.0)
      mdl('food_pomegranate_01', 0.0, 0.04, -0.06, 0.8, 0.9)
      put(leafCluster(14, 12, 0.14), 0.0, 0.058, 0.01)
      mdl('food_lime_01', 0.19, 0.0, 0.03, 0.6, 1.0)
      break
    }
    case 'fondant': {
      const plate = put(makePlate({ color: 0xe9e1d3, rim: 0xb9904a, glaze: 0.16 }), 0, 0, 0)
      const top = plate.userData.topY
      mdl('strawberry_chocolate_cake', -0.004, top, 0.004, 0.5, 0.95)
      for (let i = 0; i < 5; i++) put(berry(i + 1), 0.066 + Math.cos(i * 1.7) * 0.025, top, -0.05 + i * 0.028)
      put(leafCluster(17, 6, 0.02), 0.08, top + 0.004, 0.02)
      // cocoa dust arc
      const r = rng(31)
      const dust = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0016, 6, 4), new THREE.MeshStandardMaterial({ color: 0x24120b, roughness: 1 }), 260)
      const m = new THREE.Matrix4()
      for (let i = 0; i < 260; i++) {
        const a = 2.4 + r() * 2.6
        const d = 0.075 + r() * 0.04
        m.setPosition(Math.cos(a) * d, top + 0.0012, Math.sin(a) * d)
        dust.setMatrixAt(i, m)
      }
      g.add(dust)
      break
    }
    case 'carotte': {
      const plate = put(makePlate({ color: 0x26302a, rim: 0xd2a860, glaze: 0.2 }), 0, 0, 0)
      const top = plate.userData.topY
      mdl('carrot_cake', 0, top, 0.0, 0.8, 0.95)
      mdl('food_ginger_01', 0.1, top, 0.07, 0.8, 0.22).rotation.x = 0
      // coconut shavings
      const r = rng(41)
      const sh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.0012, 0.004), new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.8 }), 90)
      const m = new THREE.Matrix4()
      const q = new THREE.Quaternion()
      const e = new THREE.Euler()
      const sc = new THREE.Vector3(1, 1, 1)
      for (let i = 0; i < 90; i++) {
        const a = r() * 6.28
        const d = Math.sqrt(r()) * 0.1
        e.set((r() - 0.5) * 0.6, r() * 6.28, (r() - 0.5) * 0.6)
        q.setFromEuler(e)
        m.compose(new THREE.Vector3(Math.cos(a) * d, top + 0.0018 + (d < 0.07 ? 0.075 : 0) * (d < 0.09 ? 1 : 0), Math.sin(a) * d), q, sc)
        sh.setMatrixAt(i, m)
      }
      sh.castShadow = true
      sh.visible = false
      g.add(sh)
      put(leafCluster(21, 5, 0.02), -0.09, top, 0.07)
      break
    }
  }
  const box = new THREE.Box3().setFromObject(g)
  g.userData.height = box.max.y
  return g
}
