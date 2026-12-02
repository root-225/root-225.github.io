import * as THREE from 'three'
import { ringsMap, grainMap, sidewallBump, flakeNormal, capTex, decalTex } from './textures.js'

const TAU = Math.PI * 2
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// ---------- geometry helpers -------------------------------------------------
function circlePath(cx, cy, r) {
  const p = new THREE.Path()
  p.absarc(cx, cy, r, 0, TAU, true)
  return p
}

function extrudeRing(rOut, rIn, holes, depth, z0, bevel = 0.0007, seg = 72) {
  const s = new THREE.Shape()
  s.absarc(0, 0, rOut, 0, TAU, false)
  if (rIn > 0) s.holes.push(circlePath(0, 0, rIn))
  for (const h of holes) s.holes.push(circlePath(h[0], h[1], h[2]))
  const g = new THREE.ExtrudeGeometry(s, {
    depth: depth - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: seg,
  })
  g.translate(0, 0, z0 + bevel)
  return g
}

function sectorShape(r0, r1, a0, a1, n = 28) {
  const s = new THREE.Shape()
  s.moveTo(Math.cos(a0) * r0, Math.sin(a0) * r0)
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n
    s.lineTo(Math.cos(a) * r1, Math.sin(a) * r1)
  }
  for (let i = n; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / n
    s.lineTo(Math.cos(a) * r0, Math.sin(a) * r0)
  }
  return s
}

function extrudeSector(r0, r1, a0, a1, depth, z0, bevel = 0.0012) {
  const g = new THREE.ExtrudeGeometry(sectorShape(r0, r1, a0, a1), {
    depth: Math.max(0.0005, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 6,
  })
  g.translate(0, 0, z0 + bevel)
  return g
}

function lathe(points, segs = 128) {
  // points: [r, z]; axis becomes +Z
  const g = new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(p[0], p[1])), segs)
  g.rotateX(Math.PI / 2)
  return g
}

// ---------- tyre -----------------------------------------------------------------
export function buildTyreGeometry(N = 520, M = 210) {
  const half = [
    [0.2159, 0.1],
    [0.2228, 0.1125],
    [0.236, 0.1138],
    [0.262, 0.1168],
    [0.292, 0.1145],
    [0.318, 0.1045],
    [0.3315, 0.0875],
    [0.3375, 0.058],
    [0.3398, 0.028],
    [0.3405, 0.0],
  ]
  const pts = []
  for (const p of half) pts.push(new THREE.Vector3(p[0], p[1], 0))
  for (let i = half.length - 2; i >= 0; i--) pts.push(new THREE.Vector3(half[i][0], -half[i][1], 0))
  pts.push(new THREE.Vector3(0.2159, -0.05, 0), new THREE.Vector3(0.2159, 0, 0), new THREE.Vector3(0.2159, 0.05, 0))
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal')
  const prof = curve.getSpacedPoints(M) // M+1 points, last == first

  const NB = 40
  const groove = (theta, z) => {
    const az = Math.abs(z)
    if (az > 0.09) return 0
    const edge = 1 - smooth(0.079, 0.09, az)
    const cg = (c, w) => 1 - smooth(w * 0.5, w * 0.5 + 0.003, Math.abs(az - c))
    let d = Math.max(cg(0.0285, 0.0105), cg(0.0675, 0.0072))
    const u = (theta / TAU) * NB
    const a = u + az * 4.5 + (z < 0 ? 0.5 : 0)
    const fr = a - Math.floor(a)
    const slot = 1 - smooth(0.07, 0.17, Math.abs(fr - 0.5))
    d = Math.max(d, slot * smooth(0.037, 0.043, az))
    // fine sipes on blocks
    const b = (theta / TAU) * NB * 2 + z * 22
    const fb = b - Math.floor(b)
    const sipe = (1 - smooth(0.02, 0.06, Math.abs(fb - 0.5))) * 0.38 * smooth(0.034, 0.04, az) * (1 - smooth(0.06, 0.07, az))
    return Math.max(d * 0.0092, sipe * 0.0036) * edge
  }

  const pos = new Float32Array((N + 1) * (M + 1) * 3)
  const uv = new Float32Array((N + 1) * (M + 1) * 2)
  let k = 0
  let k2 = 0
  let swMin = 1
  let swMax = 0
  for (let i = 0; i <= N; i++) {
    const th = (i / N) * TAU
    const c = Math.cos(th)
    const s = Math.sin(th)
    for (let j = 0; j <= M; j++) {
      const p = prof[j]
      let r = p.x
      if (r > 0.322) r -= groove(th, p.y)
      pos[k++] = c * r
      pos[k++] = s * r
      pos[k++] = p.y
      uv[k2++] = i / N
      uv[k2++] = j / M
      if (i === 0 && p.y > 0.098 && p.x > 0.236 && p.x < 0.3) {
        swMin = Math.min(swMin, j / M)
        swMax = Math.max(swMax, j / M)
      }
    }
  }
  const idx = []
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < M; j++) {
      const a = i * (M + 1) + j
      const b = (i + 1) * (M + 1) + j
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  // orientation check at the crown (r max, z ~ 0)
  let jc = 0
  let rmax = 0
  for (let j = 0; j <= M; j++) if (prof[j].x > rmax && Math.abs(prof[j].y) < 0.01) { rmax = prof[j].x; jc = j }
  const nrm = g.attributes.normal
  const pp = g.attributes.position
  const vi = jc
  const dot = nrm.getX(vi) * pp.getX(vi) + nrm.getY(vi) * pp.getY(vi)
  if (dot < 0) {
    const ia = g.index.array
    for (let t = 0; t < ia.length; t += 3) {
      const tmp = ia[t + 1]
      ia[t + 1] = ia[t + 2]
      ia[t + 2] = tmp
    }
    g.computeVertexNormals()
  }
  // fix seam normals (i = 0 vs i = N)
  const n = g.attributes.normal
  for (let j = 0; j <= M; j++) {
    const a = j
    const b = N * (M + 1) + j
    const x = n.getX(a) + n.getX(b)
    const y = n.getY(a) + n.getY(b)
    const z = n.getZ(a) + n.getZ(b)
    const l = Math.hypot(x, y, z) || 1
    n.setXYZ(a, x / l, y / l, z / l)
    n.setXYZ(b, x / l, y / l, z / l)
  }
  g.userData.sidewall = [swMin, swMax]
  return g
}

// ---------- the wheel assembly ------------------------------------------------
export function buildWheel({ quality = 1 } = {}) {
  const root = new THREE.Group()
  const parts = {}
  const phi0 = (76 * Math.PI) / 180 // caliper angular centre
  const dirR = new THREE.Vector2(Math.cos(phi0), Math.sin(phi0))
  const PCD = 0.057

  const mk = (id, startAt, delay) => {
    const group = new THREE.Group()
    group.name = id
    const anchor = new THREE.Object3D()
    group.add(anchor)
    parts[id] = { id, group, anchor, mats: [], meshes: [], delay, spin: false, off: new THREE.Vector3() }
    root.add(group)
    return parts[id]
  }
  const addMesh = (part, geo, mat, parent = part.group) => {
    const m = new THREE.Mesh(geo, mat)
    m.castShadow = true
    m.receiveShadow = true
    m.userData.partId = part.id
    parent.add(m)
    part.meshes.push(m)
    if (!part.mats.includes(mat)) part.mats.push(mat)
    return m
  }

  // ---- tyre
  const tyre = mk('tyre')
  tyre.spin = true
  const tyreGeo = buildTyreGeometry(quality > 0.7 ? 400 : 260, quality > 0.7 ? 150 : 110)
  const tyreGeoLow = buildTyreGeometry(150, 64)
  const [vA, vB] = tyreGeo.userData.sidewall
  const rubber = new THREE.MeshStandardMaterial({
    color: 0x1d1d1e,
    roughness: 0.86,
    metalness: 0,
    bumpMap: sidewallBump(quality > 0.7 ? 4096 : 2048, 1024, vA, vB),
    bumpScale: 2.4,
  })
  const tyreMesh = addMesh(tyre, tyreGeo, rubber)
  tyre.anchor.position.set(0, 0.34, 0)
  tyre.geometry = tyreGeo
  tyre.material = rubber

  // ---- rim
  const rim = mk('rim')
  rim.spin = true
  const barrel = new THREE.MeshStandardMaterial({ color: 0x2c2f33, metalness: 1, roughness: 0.34 })
  const lipMat = new THREE.MeshStandardMaterial({ color: 0xcfd2d6, metalness: 1, roughness: 0.1 })
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xff5a1f, metalness: 0.2, roughness: 0.38 })
  const outerPts = [
    [0.2185, -0.105], [0.2262, -0.1035], [0.229, -0.0985], [0.2287, -0.0925],
    [0.2165, -0.0885], [0.2165, -0.07], [0.2045, -0.058], [0.2045, 0.058],
    [0.2165, 0.07], [0.2165, 0.0885], [0.2287, 0.0925], [0.229, 0.0985], [0.2262, 0.1035], [0.2185, 0.105],
  ]
  const loop = [...outerPts, ...outerPts.slice().reverse().map((p) => [p[0] - 0.0042, p[1]])]
  const barrelGeo = lathe(loop, 160)
  const bm = addMesh(rim, barrelGeo, barrel)
  bm.material.side = THREE.DoubleSide
  // polished lips + orange pinstripe
  const lipOut = lathe(
    [[0.2262, 0.0925], [0.2292, 0.0985], [0.2265, 0.1038], [0.2185, 0.1058], [0.2185, 0.1], [0.2268, 0.097], [0.2268, 0.0925]],
    160
  )
  addMesh(rim, lipOut, lipMat)
  const lipIn = lathe(
    [[0.2262, -0.0925], [0.2292, -0.0985], [0.2265, -0.1038], [0.2185, -0.1058], [0.2185, -0.1], [0.2268, -0.097], [0.2268, -0.0925]],
    160
  )
  addMesh(rim, lipIn, lipMat)
  addMesh(rim, lathe([[0.2295, 0.0958], [0.2301, 0.0958], [0.2301, 0.0922], [0.2295, 0.0922]], 160), orangeMat)

  // spokes (V pairs)
  const spokeGeo = (r0, r1, w0, w1, depth, dish) => {
    const sh = new THREE.Shape()
    const n = 16
    const wAt = (t) => w0 + (w1 - w0) * Math.pow(t, 0.85)
    sh.moveTo(r0, -wAt(0) / 2)
    for (let i = 1; i <= n; i++) {
      const t = i / n
      sh.lineTo(r0 + (r1 - r0) * t, -wAt(t) / 2)
    }
    for (let i = n; i >= 0; i--) {
      const t = i / n
      sh.lineTo(r0 + (r1 - r0) * t, wAt(t) / 2)
    }
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.0035, bevelSize: 0.0035, bevelSegments: 3, curveSegments: 4 })
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const t = Math.min(1, Math.max(0, (p.getX(i) - r0) / (r1 - r0)))
      p.setZ(i, p.getZ(i) + dish * Math.pow(t, 1.6))
    }
    g.computeVertexNormals()
    g.translate(0, 0, 0.03)
    return g
  }
  const spokes = []
  for (let k = 0; k < 5; k++) {
    for (const side of [-1, 1]) {
      const g = spokeGeo(0.04, 0.214, 0.044, 0.02, 0.016, 0.021)
      g.rotateZ((k * TAU) / 5 + side * 0.215)
      spokes.push(g)
    }
  }
  const lugHoles = []
  for (let k = 0; k < 5; k++) lugHoles.push([Math.cos((k * TAU) / 5) * PCD, Math.sin((k * TAU) / 5) * PCD, 0.0105])
  const padGeo = extrudeRing(0.084, 0.034, lugHoles, 0.016, 0.03, 0.0015)
  spokes.push(padGeo)
  // use a merged geometry for fewer draw calls
  mergeInto(rim, spokes, barrel, addMesh)
  // centre cap
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.04, 0.012, 64).rotateX(Math.PI / 2),
    [
      new THREE.MeshStandardMaterial({ color: 0x15161a, metalness: 0.7, roughness: 0.4 }),
      new THREE.MeshStandardMaterial({ map: capTex(), metalness: 0.5, roughness: 0.35 }),
      new THREE.MeshStandardMaterial({ color: 0x15161a, metalness: 0.7, roughness: 0.4 }),
    ]
  )
  cap.position.z = 0.049
  cap.castShadow = true
  cap.userData.partId = 'rim'
  rim.group.add(cap)
  rim.meshes.push(cap)
  rim.anchor.position.set(Math.cos(-0.9) * 0.2285, Math.sin(-0.9) * 0.2285, 0.1)

  // ---- lug nuts
  const nuts = mk('nuts')
  nuts.spin = true
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe2e4e8, metalness: 1, roughness: 0.14 })
  const nutGeo = (() => {
    const hex = new THREE.CylinderGeometry(0.0108, 0.0108, 0.026, 6).rotateX(Math.PI / 2).translate(0, 0, 0.013 + 0.012)
    const cone = new THREE.CylinderGeometry(0.0112, 0.0152, 0.012, 24).rotateX(Math.PI / 2).translate(0, 0, 0.006)
    const top = new THREE.SphereGeometry(0.0108, 20, 8, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.5).translate(0, 0, 0.038)
    return mergeGeos([hex, cone, top])
  })()
  for (let k = 0; k < 5; k++) {
    const a = (k * TAU) / 5
    const m = addMesh(nuts, nutGeo, chrome)
    m.position.set(Math.cos(a) * PCD, Math.sin(a) * PCD, 0.046)
  }
  nuts.anchor.position.set(Math.cos(TAU * 0.2) * PCD, Math.sin(TAU * 0.2) * PCD, 0.088)

  // ---- brake disc
  const disc = mk('disc')
  disc.spin = true
  const ringTex = ringsMap(1024)
  const cast = new THREE.MeshStandardMaterial({ color: 0xa9abae, metalness: 1, roughness: 0.52, roughnessMap: ringTex, bumpMap: ringTex, bumpScale: 0.6 })
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x17181a, metalness: 0.6, roughness: 0.5, roughnessMap: grainMap(256, 190, 50, 9) })
  const ventMat = new THREE.MeshStandardMaterial({ color: 0x6a5f58, metalness: 0.9, roughness: 0.7 })
  const R = 0.165
  const holes = []
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * TAU
    holes.push([Math.cos(a) * 0.128, Math.sin(a) * 0.128, 0.0048])
    holes.push([Math.cos(a + TAU / 56) * 0.1475, Math.sin(a + TAU / 56) * 0.1475, 0.0048])
  }
  const plateOut = extrudeRing(R, 0.098, holes, 0.008, -0.026, 0, 56)
  const plateIn = extrudeRing(R, 0.098, holes, 0.008, -0.046, 0, 56)
  for (const g of [plateOut, plateIn]) {
    const t = ringTex.clone()
    t.needsUpdate = true
    t.repeat.set(1 / (2 * R), 1 / (2 * R))
    t.offset.set(0.5, 0.5)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    const m = cast.clone()
    m.roughnessMap = t
    m.bumpMap = t
    addMesh(disc, g, m)
  }
  // vanes
  const vaneGeo = new THREE.BoxGeometry(0.066, 0.0042, 0.012)
  const vanes = new THREE.InstancedMesh(vaneGeo, ventMat, 40)
  const tmp = new THREE.Object3D()
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * TAU
    tmp.position.set(Math.cos(a) * 0.1315, Math.sin(a) * 0.1315, -0.032)
    tmp.rotation.set(0, 0, a + 0.35)
    tmp.updateMatrix()
    vanes.setMatrixAt(k, tmp.matrix)
  }
  vanes.userData.partId = 'disc'
  vanes.castShadow = true
  disc.group.add(vanes)
  disc.meshes.push(vanes)
  // hat
  const hatTop = extrudeRing(0.103, 0.034, lugHoles.map((h) => [h[0], h[1], 0.0075]), 0.012, 0.0, 0.0008)
  addMesh(disc, hatTop, hatMat)
  const hatWall = lathe([[0.1, 0.012], [0.1015, 0.0], [0.1055, -0.03], [0.1085, -0.045], [0.0985, -0.045], [0.0965, -0.03], [0.0955, 0.0], [0.0945, 0.012]], 96)
  hatWall.computeVertexNormals()
  const hw = addMesh(disc, hatWall, hatMat)
  hw.material.side = THREE.DoubleSide
  disc.anchor.position.set(0.0, -R, -0.032)

  // ---- hub
  const hub = mk('hub')
  hub.spin = true
  const steel = new THREE.MeshStandardMaterial({ color: 0x4a4d52, metalness: 1, roughness: 0.46, roughnessMap: grainMap(512, 200, 50, 21), bumpMap: grainMap(512, 128, 90, 22), bumpScale: 0.8 })
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x25272a, metalness: 0.95, roughness: 0.6 })
  const flange = extrudeRing(0.074, 0.0, lugHoles.map(() => null).filter(Boolean), 0.016, -0.016, 0.001)
  addMesh(hub, flange, steel)
  const spigot = new THREE.CylinderGeometry(0.032, 0.034, 0.016, 48).rotateX(Math.PI / 2).translate(0, 0, 0.008)
  addMesh(hub, spigot, steel)
  const bearing = lathe([[0.0, -0.016], [0.052, -0.016], [0.052, -0.05], [0.056, -0.052], [0.056, -0.078], [0.046, -0.082], [0.0, -0.082]], 64)
  addMesh(hub, bearing, darkSteel)
  // splined shaft end
  const shaft = new THREE.CylinderGeometry(0.02, 0.02, 0.05, 32).rotateX(Math.PI / 2).translate(0, 0, -0.105)
  addMesh(hub, shaft, steel)
  const studGeo = new THREE.CylinderGeometry(0.0062, 0.0062, 0.07, 14).rotateX(Math.PI / 2).translate(0, 0, 0.019)
  for (let k = 0; k < 5; k++) {
    const a = (k * TAU) / 5
    const m = addMesh(hub, studGeo, chrome)
    m.position.set(Math.cos(a) * PCD, Math.sin(a) * PCD, 0)
  }
  hub.anchor.position.set(-0.05, 0.02, -0.085)

  // ---- pads
  const pads = mk('pads')
  const frict = new THREE.MeshStandardMaterial({ color: 0x2b2a29, roughness: 0.95, metalness: 0.05, bumpMap: grainMap(256, 128, 120, 31), bumpScale: 1.6, map: grainMap(256, 70, 40, 32, true) })
  const backing = new THREE.MeshStandardMaterial({ color: 0x70747a, metalness: 1, roughness: 0.5, roughnessMap: grainMap(256, 190, 50, 33) })
  const padOut = new THREE.Group()
  const padIn = new THREE.Group()
  pads.group.add(padOut, padIn)
  const pa = 0.46
  addMesh(pads, extrudeSector(0.108, 0.162, phi0 - pa, phi0 + pa, 0.0075, -0.018, 0.0006), frict, padOut)
  addMesh(pads, extrudeSector(0.108, 0.162, phi0 - pa, phi0 + pa, 0.0045, -0.0105, 0.0004), backing, padOut)
  addMesh(pads, extrudeSector(0.108, 0.162, phi0 - pa, phi0 + pa, 0.0075, -0.0535, 0.0006), frict, padIn)
  addMesh(pads, extrudeSector(0.108, 0.162, phi0 - pa, phi0 + pa, 0.0045, -0.058, 0.0004), backing, padIn)
  pads.padOut = padOut
  pads.padIn = padIn
  pads.anchor.position.set(dirR.x * 0.138, dirR.y * 0.138, -0.0535)

  // ---- caliper
  const caliper = mk('caliper')
  const paint = new THREE.MeshPhysicalMaterial({
    color: 0xff5416,
    metalness: 0.25,
    roughness: 0.34,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    normalMap: flakeNormal(512, 4, 0.16),
    normalScale: new THREE.Vector2(0.6, 0.6),
  })
  const ca = 0.62
  const cOut = extrudeSector(0.104, 0.198, phi0 - ca, phi0 + ca, 0.018, -0.006, 0.0028)
  const cIn = extrudeSector(0.104, 0.198, phi0 - ca, phi0 + ca, 0.012, -0.07, 0.0022)
  const cBridge = extrudeSector(0.17, 0.198, phi0 - ca * 0.88, phi0 + ca * 0.88, 0.082, -0.07, 0.003)
  addMesh(caliper, mergeGeos([cOut, cIn, cBridge]), paint)
  // pistons (visible in the inner gap) + bolts + bleed nipple
  const piston = new THREE.CylinderGeometry(0.0155, 0.0155, 0.006, 32).rotateX(Math.PI / 2)
  const pistonMat = new THREE.MeshStandardMaterial({ color: 0xb7b9bd, metalness: 1, roughness: 0.25 })
  for (const [da, dr] of [[-0.3, 0.128], [0.3, 0.128], [-0.3, 0.158], [0.3, 0.158]]) {
    for (const z of [-0.0087, -0.0553]) {
      const m = addMesh(caliper, piston, pistonMat)
      m.position.set(Math.cos(phi0 + da) * dr, Math.sin(phi0 + da) * dr, z)
    }
  }
  const boltGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.01, 6).rotateX(Math.PI / 2)
  for (const da of [-0.52, 0.52]) {
    const m = addMesh(caliper, boltGeo, chrome)
    m.position.set(Math.cos(phi0 + da) * 0.12, Math.sin(phi0 + da) * 0.12, 0.0148)
  }
  const bleed = new THREE.CylinderGeometry(0.0045, 0.0065, 0.02, 12)
  const bm2 = addMesh(caliper, bleed, chrome)
  bm2.position.set(Math.cos(phi0) * 0.205, Math.sin(phi0) * 0.205, -0.03)
  bm2.rotation.z = phi0 - Math.PI / 2
  // decal
  const decal = new THREE.Mesh(
    new THREE.PlaneGeometry(0.098, 0.0306),
    new THREE.MeshBasicMaterial({ map: decalTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, toneMapped: true })
  )
  decal.position.set(Math.cos(phi0) * 0.152, Math.sin(phi0) * 0.152, 0.0125)
  decal.rotation.z = phi0 - Math.PI / 2
  decal.userData.partId = 'caliper'
  caliper.group.add(decal)
  caliper.meshes.push(decal)
  caliper.anchor.position.set(Math.cos(phi0 - 0.35) * 0.192, Math.sin(phi0 - 0.35) * 0.192, 0.012)

  // ----------- explode layout
  const E = {
    hub: { z: -0.46, s: 0.45 },
    disc: { z: -0.2, s: 0.34 },
    caliper: { z: -0.2, r: 0.3, s: 0.22 },
    pads: { z: -0.1, r: 0.14, s: 0.3 },
    rim: { z: 0.36, s: 0.1 },
    nuts: { z: 0.66, s: 0.0 },
    tyre: { z: 0.8, s: 0.0 },
  }
  const _v = new THREE.Vector3()
  function setExplode(e) {
    for (const id of Object.keys(E)) {
      const o = E[id]
      const t = smooth(o.s, o.s + 0.55, e)
      const g = parts[id].group
      g.position.set(dirR.x * (o.r || 0) * t, dirR.y * (o.r || 0) * t, o.z * t)
      if (id === 'pads') {
        padOut.position.z = 0.085 * t
        padIn.position.z = -0.085 * t
      }
    }
  }
  setExplode(0)

  // collect all part meshes for raycasting
  const pickables = []
  for (const p of Object.values(parts)) pickables.push(...p.meshes)

  // spin animation helper (spin the whole wheel, not the caliper/pads)
  const spinIds = Object.values(parts).filter((p) => p.spin)
  function spin(angle) {
    for (const p of spinIds) p.group.rotation.z = angle
  }

  const materials = new Set()
  root.traverse((o) => {
    if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => materials.add(m))
  })

  return { root, parts, setExplode, spin, pickables, materials: [...materials], tyreGeo, tyreGeoLow, rubber, E, phi0 }
}

function mergeGeos(list) {
  // minimal merge without extra imports at module level usage
  return mergeGeometriesLocal(list)
}

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
function mergeGeometriesLocal(list) {
  const prepared = list.map((g) => {
    let x = g.index ? g.toNonIndexed() : g
    for (const k of Object.keys(x.attributes)) if (!['position', 'normal', 'uv'].includes(k)) x.deleteAttribute(k)
    if (!x.attributes.uv) x.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(x.attributes.position.count * 2), 2))
    if (!x.attributes.normal) x.computeVertexNormals()
    return x
  })
  return mergeGeometries(prepared, false)
}

function mergeInto(part, geos, mat, addMesh) {
  addMesh(part, mergeGeometriesLocal(geos), mat)
}
