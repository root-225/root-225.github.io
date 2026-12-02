// Le domaine : villas voisines, résidence, route, rangées de palmiers.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mulberry32 } from './kit.js'

export function buildEstate({ kit, quality, glassSink }) {
  const { M, box, cyl } = kit
  const group = new THREE.Group()
  group.name = 'estate'
  const buildings = {}
  const rnd = mulberry32(42)
  const interiorMap = kit.interiorTex()

  const interiorMat = (base = 1.1) => {
    const m = new THREE.MeshStandardMaterial({ map: interiorMap, emissiveMap: interiorMap, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.9, color: 0xd9c4a0 })
    kit.lampMats.push({ m, base })
    return m
  }
  const fakeRoom = (parent, x0, x1, y0, y1, z, base) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), interiorMat(base))
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z)
    parent.add(m)
  }
  const cheapGlass = (parent, x0, x1, y0, y1, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), M.glassCheap)
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z)
    parent.add(m)
  }
  const mullions = (parent, x0, x1, y0, y1, z, n) => {
    const w = (x1 - x0) / n
    for (let i = 0; i <= n; i++) box(parent, M.frame, x0 + i * w - 0.03, x0 + i * w + 0.03, y0, y1, z - 0.05, z + 0.05, { cast: false })
    box(parent, M.frame, x0, x1, y1 - 0.08, y1, z - 0.05, z + 0.05, { cast: false })
    box(parent, M.frame, x0, x1, y0, y0 + 0.06, z - 0.05, z + 0.05, { cast: false })
  }
  const fins = (parent, mat, x0, x1, y0, y1, z, step = 0.16) => {
    const n = Math.floor((x1 - x0) / step)
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, y1 - y0, 0.1), mat, n)
    for (let i = 0; i < n; i++) im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x0 + i * step + step / 2, (y0 + y1) / 2, z))
    im.castShadow = im.receiveShadow = true
    parent.add(im)
  }
  const poolPlane = (parent, x, z, w, d, y) => {
    y = 0.27
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshPhysicalMaterial({ color: 0x2fc3cc, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.9, envMapIntensity: 1.6 }),
    )
    m.rotation.x = -Math.PI / 2
    m.position.set(x, y, z)
    parent.add(m)
    const c = 0.28
    box(parent, M.marble, x - w / 2 - c, x + w / 2 + c, 0.2, 0.3, z - d / 2 - c, z - d / 2, { cast: false })
    box(parent, M.marble, x - w / 2 - c, x + w / 2 + c, 0.2, 0.3, z + d / 2, z + d / 2 + c, { cast: false })
    box(parent, M.marble, x - w / 2 - c, x - w / 2, 0.2, 0.3, z - d / 2, z + d / 2, { cast: false })
    box(parent, M.marble, x + w / 2, x + w / 2 + c, 0.2, 0.3, z - d / 2, z + d / 2, { cast: false })
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.4, d - 0.4), M.lampPool)
    glow.rotation.x = -Math.PI / 2; glow.position.set(x, y - 0.015, z); parent.add(glow)
  }

  // ---------- Villa B : Les Palmiers ----------
  {
    const b = new THREE.Group()
    b.position.set(-34, 0, 86); b.rotation.y = Math.PI + 0.18
    box(b, M.deck, -10, 8, -0.1, 0.25, 3, 11)
    box(b, M.concrete, -8, 6, -0.1, 0.25, -5, 3)
    box(b, M.plaster, -8, 6, 0.25, 3.2, -5, -4.7)
    box(b, M.plaster, -8, -7.7, 0.25, 3.2, -5, 3)
    box(b, M.plaster, 5.7, 6, 0.25, 3.2, -5, 3)
    box(b, M.plaster, -8, -6.6, 0.25, 3.2, 2.7, 3)
    box(b, M.woodDark, 3.4, 5.7, 0.25, 3.2, 2.75, 3, { rot: true })
    fins(b, M.wood, 3.5, 5.7, 0.25, 3.2, 3.05)
    box(b, M.concrete, -6.6, 3.4, 0.25, 0.3, -4.7, 3)
    box(b, M.plaster, -6.6, 3.4, 3.0, 3.2, 2.9, 3)
    fakeRoom(b, -6.6, 3.4, 0.3, 3.0, -1.2, 1.1)
    cheapGlass(b, -6.6, 3.4, 0.3, 3.0, 2.95)
    mullions(b, -6.6, 3.4, 0.3, 3.0, 2.95, 5)
    box(b, [M.concrete, M.concrete, M.concrete, M.plaster, M.concrete, M.concrete], -8.8, 10.8, 3.2, 3.5, -5.8, 4.2)
    // étage
    box(b, M.plaster, -1, 10, 3.5, 6.3, -4, -3.7)
    box(b, M.plaster, -1, -0.7, 3.5, 6.3, -4, 2)
    box(b, M.woodDark, 4, 10, 3.5, 6.3, 1.7, 2, { rot: true })
    fins(b, M.wood, 4, 9.9, 3.5, 6.3, 2.1)
    box(b, M.concrete, 9.7, 10, 3.5, 6.3, -4, 2)
    fakeRoom(b, -0.7, 4, 3.55, 6.1, -2.2, 1.0)
    cheapGlass(b, -0.7, 4, 3.55, 6.1, 1.9)
    mullions(b, -0.7, 4, 3.55, 6.1, 1.9, 3)
    box(b, [M.concrete, M.concrete, M.concrete, M.plaster, M.concrete, M.concrete], -1.8, 10.8, 6.3, 6.6, -4.8, 3.2)
    poolPlane(b, -4, 7.4, 8, 3.4, 0.14)
    const bb = [[-12, 6, 10, 0.9], [8.6, 8, 11, 1.0], [10.8, -4, 12, 1.3]]
    for (const [x, z, seed, H] of bb) { const p = kit.palmMesh(seed, H, 1.1); p.position.set(x, 0, z); b.add(p) }
    group.add(b)
    b.updateMatrixWorld(true)
    buildings.B = { group: b, anchor: b.localToWorld(new THREE.Vector3(2, 8.6, 0)) }
  }

  // ---------- Villa C : de la Baie ----------
  {
    const c = new THREE.Group()
    c.position.set(36, 0, 92); c.rotation.y = Math.PI - 0.22
    box(c, M.deck, -14, 14, -0.1, 0.25, 3, 14)
    box(c, M.concrete, -13, 13, -0.1, 0.25, -6, 3)
    box(c, M.plaster, -13, 13, 0.25, 3.4, -6, -5.7)
    box(c, M.plaster, -13, -12.7, 0.25, 3.4, -6, 3)
    box(c, M.plaster, 12.7, 13, 0.25, 3.4, -6, 3)
    box(c, M.woodDark, -12.7, -6, 0.25, 3.4, 2.7, 3, { rot: true })
    fins(c, M.wood, -12.7, -6, 0.25, 3.4, 3.05)
    box(c, M.plasterWarm, 6, 12.7, 0.25, 3.4, 2.7, 3)
    box(c, M.concrete, -6, 6, 0.25, 0.3, -5.7, 3)
    fakeRoom(c, -6, 6, 0.3, 3.1, -2.4, 1.2)
    cheapGlass(c, -6, 6, 0.3, 3.1, 2.9)
    mullions(c, -6, 6, 0.3, 3.1, 2.9, 6)
    box(c, [M.concrete, M.concrete, M.concrete, M.plaster, M.concrete, M.concrete], -14, 14, 3.4, 3.75, -7, 5.5)
    // pergola
    for (const x of [-6, 6]) box(c, M.woodDark, x - 0.1, x + 0.1, 0.25, 3.4, 10.4, 10.6)
    box(c, M.woodDark, -6.2, 6.2, 3.3, 3.45, 10.35, 10.65)
    for (let i = 0; i <= 24; i++) box(c, M.wood, -6.2 + i * 0.5, -6.2 + i * 0.5 + 0.1, 3.4, 3.62, 5.4, 10.6)
    poolPlane(c, 0, 12.6, 10, 3, 0.14)
    for (const [x, z, seed, H] of [[-15.5, 6, 21, 10], [15, 10, 22, 9], [17, -3, 23, 11], [-4, 16.5, 24, 7.5]]) { const p = kit.palmMesh(seed, H, 1.2); p.position.set(x, 0, z); c.add(p) }
    group.add(c)
    c.updateMatrixWorld(true)
    buildings.C = { group: c, anchor: c.localToWorld(new THREE.Vector3(0, 7.2, 0)) }
  }

  // ---------- Résidence D : Lagune ----------
  {
    const d = new THREE.Group()
    d.position.set(0, 0, 124); d.rotation.y = Math.PI + 0.05
    const FL = 3.1, N = 6
    box(d, M.concrete, -13, 13, -0.2, 0.2, -8, 6.5)
    for (let f = 0; f < N; f++) {
      const y0 = f * FL + (f === 0 ? 0.2 : 0)
      const y1 = (f + 1) * FL
      // dalles
      box(d, [M.concrete, M.concrete, M.concrete, M.plaster, M.concrete, M.concrete], -12.6, 12.6, y1 - 0.32, y1, -7.2, f === 0 ? 3.6 : 5.0)
      // fond de chambres et séparations
      for (let u = 0; u < 4; u++) {
        const x0 = -12 + u * 6, x1 = x0 + 6
        fakeRoom(d, x0 + 0.2, x1 - 0.2, y0 + 0.2, y1 - 0.34, -3.5, 0.4 + rnd() * 1.1)
      }
      for (let u = 0; u <= 4; u++) { const x = -12 + u * 6; box(d, M.plaster, x - 0.15, x + 0.15, y0, y1 - 0.32, -7, f === 0 ? 3.3 : 4.8) }
      box(d, M.plaster, -12, 12, y0, y1 - 0.32, -7.3, -7)
      cheapGlass(d, -12, 12, y0 + 0.2, y1 - 0.34, f === 0 ? 3.2 : 3.0)
      mullions(d, -12, 12, y0 + 0.2, y1 - 0.34, f === 0 ? 3.2 : 3.0, 16)
      if (f > 0) {
        const rail = new THREE.Mesh(new THREE.PlaneGeometry(24.2, 1.05), M.glassCheap)
        rail.position.set(0, y0 + 0.55, 4.95); d.add(rail)
        box(d, M.frame, -12.6, 12.6, y0 + 1.08, y0 + 1.13, 4.9, 5.0, { cast: false })
      }
    }
    fins(d, M.wood, -12.6, -9.6, FL * 1, FL * N, 5.05, 0.18)
    fins(d, M.wood, 9.6, 12.6, FL * 1, FL * N, 5.05, 0.18)
    box(d, [M.concrete, M.concrete, M.concrete, M.plaster, M.concrete, M.concrete], -13, 13, FL * N, FL * N + 0.4, -8, 6)
    // pergola de toit
    for (let i = 0; i < 18; i++) box(d, M.wood, -6 + i * 0.5, -5.9 + i * 0.5, FL * N + 2.6, FL * N + 2.8, -2, 4)
    for (const x of [-6, 6]) for (const z of [-2, 4]) box(d, M.frame, x - 0.06, x + 0.06, FL * N + 0.4, FL * N + 2.8, z - 0.06, z + 0.06)
    box(d, M.frame, -6.1, 6.1, FL * N + 2.6, FL * N + 2.75, -2.05, -1.95)
    box(d, M.frame, -6.1, 6.1, FL * N + 2.6, FL * N + 2.75, 3.95, 4.05)
    group.add(d)
    d.updateMatrixWorld(true)
    buildings.D = { group: d, anchor: d.localToWorld(new THREE.Vector3(0, FL * N + 3.4, 0)) }
  }

  // ---------- Route + trottoir ----------
  const road = new THREE.Mesh(new THREE.PlaneGeometry(600, 9), M.asphalt)
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0.02, 36); road.receiveShadow = true
  group.add(road)
  const side = new THREE.Mesh(new THREE.BoxGeometry(600, 0.18, 2.4), M.concrete)
  side.position.set(0, 0.09, 30.8); side.receiveShadow = true; side.castShadow = true
  group.add(side)
  const dash = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.4, 0.18), new THREE.MeshStandardMaterial({ color: 0xdcd6c8, roughness: 0.9 }), 80)
  for (let i = 0; i < 80; i++) dash.setMatrixAt(i, new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(-200 + i * 5, 0.03, 36))
  group.add(dash)

  // ---------- Palmiers lointains (instanciés) ----------
  const variants = [0, 1, 2].map((i) => {
    const p = kit.makePalmGeometry(100 + i * 7, 9 + i * 1.3, 1 + i * 0.2, true)
    const geo = mergeGeometries([p.trunk, p.crown, p.coco], true)
    return geo
  })
  const mats = [M.bark, M.leaf, M.leaf]
  const farCount = quality.far
  const per = Math.ceil(farCount / 3)
  const near = [[0, 0, 24], [-34, 86, 26], [36, 92, 30], [0, 124, 28]]
  variants.forEach((geo, vi) => {
    const im = new THREE.InstancedMesh(geo, mats, per)
    let n = 0
    for (let tries = 0; tries < per * 12 && n < per; tries++) {
      let x, z
      if (rnd() < 0.55) { x = -150 + rnd() * 300; z = 40 + rnd() * 6 - 3 } // bord de route
      else if (rnd() < 0.6) { x = -160 + rnd() * 320; z = -(38 + rnd() * 120) }
      else { x = -160 + rnd() * 320; z = 52 + rnd() * 130 }
      if (x * x + z * z < 30 * 30) continue
      if (near.some(([nx, nz, r]) => (x - nx) ** 2 + (z - nz) ** 2 < r * r)) continue
      if (rnd() < 0.55 && z > 26 && z < 46 && Math.abs(z - 36) < 5) continue
      const s = 0.8 + rnd() * 0.6
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 6.28, 0)), new THREE.Vector3(s, s, s))
      im.setMatrixAt(n++, m)
    }
    im.count = n
    im.castShadow = false
    group.add(im)
  })

  return { group, buildings }
}
