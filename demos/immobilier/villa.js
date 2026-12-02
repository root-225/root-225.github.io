// La villa principale : volumes, vitrages, intérieur, bassin, jardin.
import * as THREE from 'three'
import { mulberry32 } from './kit.js'

export function buildVilla({ kit, L, quality }) {
  const { M, box, rbox, cyl } = kit
  const g = new THREE.Group()
  g.name = 'villa'
  const glassMeshes = []
  const pointLights = [] // { light, base }
  const downlights = []

  const place = (model, pos, rotY = 0, h = 1, parent = g) => {
    if (!model) return null
    const m = model.clone(true)
    const bb = new THREE.Box3().setFromObject(m)
    const s = h / Math.max(0.001, bb.max.y - bb.min.y)
    m.scale.setScalar(s)
    m.position.set(pos[0], pos[1], pos[2])
    m.rotation.y = rotY
    m.updateMatrixWorld(true)
    const bb2 = new THREE.Box3().setFromObject(m)
    m.position.y += pos[1] - bb2.min.y
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
    parent.add(m)
    return m
  }

  const pane = (x0, x1, y0, y1, z, axis = 'z') => {
    const w = axis === 'z' ? x1 - x0 : 0.035
    const d = axis === 'z' ? 0.035 : x1 - x0
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, y1 - y0, d), M.glass)
    m.position.set(axis === 'z' ? (x0 + x1) / 2 : z, (y0 + y1) / 2, axis === 'z' ? z : (x0 + x1) / 2)
    m.castShadow = false
    m.receiveShadow = false
    g.add(m)
    glassMeshes.push(m)
    return m
  }

  const glazing = (x0, x1, y0, y1, z, n) => {
    const w = (x1 - x0) / n
    for (let i = 0; i < n; i++) pane(x0 + i * w + 0.02, x0 + (i + 1) * w - 0.02, y0, y1, z)
    for (let i = 0; i <= n; i++) box(g, M.frame, x0 + i * w - 0.035, x0 + i * w + 0.035, y0, y1, z - 0.06, z + 0.06)
    box(g, M.frame, x0, x1, y1 - 0.1, y1, z - 0.06, z + 0.06)
    box(g, M.frame, x0, x1, y0, y0 + 0.08, z - 0.06, z + 0.06)
  }

  // ---------- Terrasse, bassin ----------
  const hole = { x0: -8.9, x1: 2.4, z0: 5.6, z1: 9.6 }
  box(g, M.deck, -12, 9.6, -0.1, 0.3, 3.2, hole.z0, { rot: false })
  box(g, M.deck, -12, 9.6, -0.1, 0.3, hole.z1, 12.2)
  box(g, M.deck, -12, hole.x0, -0.1, 0.3, hole.z0, hole.z1)
  box(g, M.deck, hole.x1, 9.6, -0.1, 0.3, hole.z0, hole.z1)
  // margelles
  const cw = 0.38
  box(g, M.marble, hole.x0 - cw, hole.x1 + cw, 0.29, 0.34, hole.z0 - cw, hole.z0)
  box(g, M.marble, hole.x0 - cw, hole.x1 + cw, 0.29, 0.34, hole.z1, hole.z1 + cw)
  box(g, M.marble, hole.x0 - cw, hole.x0, 0.29, 0.34, hole.z0, hole.z1)
  box(g, M.marble, hole.x1, hole.x1 + cw, 0.29, 0.34, hole.z0, hole.z1)
  // cuve
  const tw = 0.2
  box(g, M.poolTile, hole.x0, hole.x1, -1.65, -1.45, hole.z0, hole.z1)
  box(g, M.poolTile, hole.x0, hole.x0 + tw, -1.5, 0.3, hole.z0, hole.z1)
  box(g, M.poolTile, hole.x1 - tw, hole.x1, -1.5, 0.3, hole.z0, hole.z1)
  box(g, M.poolTile, hole.x0, hole.x1, -1.5, 0.3, hole.z0, hole.z0 + tw)
  box(g, M.poolTile, hole.x0, hole.x1, -1.5, 0.3, hole.z1 - tw, hole.z1)
  // plage immergée
  box(g, M.poolTile, hole.x1 - 2.6, hole.x1 - tw, -0.35, -0.3, hole.z0 + tw, hole.z1 - tw)
  const pool = {
    x: (hole.x0 + hole.x1) / 2, z: (hole.z0 + hole.z1) / 2, y: 0.17,
    w: hole.x1 - hole.x0 - 2 * tw, d: hole.z1 - hole.z0 - 2 * tw,
  }

  // ---------- Rez-de-chaussée ----------
  box(g, [M.concrete, M.concrete, M.floorInt, M.concrete, M.concrete, M.concrete], -9.2, 4.2, -0.1, 0.3, -5.2, 3.2)
  box(g, M.plaster, -9.2, 4.2, 0.3, 3.5, -5.2, -4.8)
  box(g, M.plaster, -9.2, -8.8, 0.3, 3.5, -5.2, 3.2)
  box(g, M.plaster, 3.8, 4.2, 0.3, 3.5, -5.2, 3.2)
  box(g, M.plaster, 1.2, 1.5, 0.3, 3.5, -4.8, 2.9)
  box(g, M.plaster, -8.8, -8.4, 0.3, 3.5, 2.9, 3.2)
  box(g, M.woodDark, 1.5, 3.8, 0.3, 3.5, 2.92, 3.2, { rot: true })
  glazing(-8.4, 1.2, 0.3, 3.5, 3.05, 5)
  // lames verticales + porte pivot
  const finG = new THREE.BoxGeometry(0.07, 3.2, 0.1)
  const fins = []
  for (let i = 0; i < 16; i++) { const x = 1.6 + i * 0.14; if (x > 2.35 && x < 3.5) continue; fins.push(x) }
  const finM = new THREE.InstancedMesh(finG, M.wood, fins.length)
  fins.forEach((x, i) => finM.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 1.9, 3.26)))
  finM.castShadow = finM.receiveShadow = true
  g.add(finM)
  box(g, M.woodDark, 2.45, 3.4, 0.3, 2.75, 3.2, 3.29, { rot: true })
  box(g, M.brass, 3.2, 3.24, 1.0, 1.9, 3.29, 3.33)

  // ---------- Dalle intermédiaire, étage ----------
  box(g, [M.concrete, M.concrete, M.concrete, M.plaster, M.concrete, M.concrete], -9.8, 4.4, 3.5, 3.85, -5.6, 4.8)
  box(g, [M.concrete, M.concrete, M.concrete, M.wood, M.concrete, M.concrete], 4.4, 8.7, 3.5, 3.85, -5.6, 4.8, { rot: false })
  // piliers fins sous le porte-à-faux
  for (const z of [4.45, -5.3]) box(g, M.frame, 8.35, 8.5, 0.3, 3.5, z - 0.08, z + 0.08)
  box(g, M.woodDark, 4.2, 8.5, 0.3, 3.5, -5.3, -5.0, { rot: true })

  const U = { x0: -2.6, x1: 8.4, z0: -4.0, z1: 2.4, y0: 3.85, y1: 6.7 }
  box(g, M.floorInt, U.x0 + 0.3, U.x1 - 0.3, U.y0, U.y0 + 0.03, U.z0 + 0.3, U.z1 - 0.3, { cast: false })
  box(g, M.plaster, U.x0, U.x1, U.y0, U.y1, U.z0, U.z0 + 0.3)
  box(g, M.plaster, U.x0, U.x0 + 0.3, U.y0, U.y1, U.z0, U.z1)
  box(g, M.concrete, U.x1 - 0.3, U.x1, U.y0, U.y1, U.z0, U.z1)
  box(g, M.concrete, 5.8, U.x1, U.y0, U.y1, U.z1 - 0.3, U.z1)
  glazing(U.x0 + 0.3, 5.8, U.y0, U.y1, U.z1 - 0.15, 4)
  // fente vitrée
  pane(6.0, 8.1, 5.5, 6.2, U.z1 - 0.1)
  // lames du brise-soleil
  const fins2 = []
  for (let i = 0; i < 17; i++) fins2.push(6.0 + i * 0.14)
  const fin2G = new THREE.BoxGeometry(0.07, 2.85, 0.1)
  const finM2 = new THREE.InstancedMesh(fin2G, M.wood, fins2.length)
  fins2.forEach((x, i) => finM2.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 5.27, U.z1 + 0.12)))
  finM2.castShadow = finM2.receiveShadow = true
  g.add(finM2)
  // toiture
  box(g, [M.concrete, M.concrete, M.concrete, M.plaster, M.concrete, M.concrete], -3.4, 9.4, 6.7, 7.05, -4.8, 3.6)
  box(g, M.concrete, -3.4, 9.4, 7.05, 7.2, -4.8, -4.65)
  box(g, M.concrete, -3.4, 9.4, 7.05, 7.2, 3.45, 3.6)
  box(g, M.concrete, -3.4, -3.25, 7.05, 7.2, -4.8, 3.6)
  box(g, M.concrete, 9.25, 9.4, 7.05, 7.2, -4.8, 3.6)
  // balustrade verre
  const bal = new THREE.Mesh(new THREE.BoxGeometry(11.8, 1.05, 0.03), M.glassCheap)
  bal.position.set(2.8, 3.85 + 0.525, 4.68); g.add(bal)
  box(g, M.frame, -3.1, 8.7, 4.88, 4.94, 4.64, 4.72)
  box(g, M.frame, -3.1, 8.7, 3.85, 3.92, 4.64, 4.72)

  // ---------- Éclairage encastré ----------
  const dlG = new THREE.CircleGeometry(0.09, 16)
  dlG.rotateX(Math.PI / 2)
  const dlPos = []
  for (let x = -8.2; x <= 4.0; x += 1.6) dlPos.push([x, 3.495, 4.1])
  for (let x = 4.8; x <= 8.2; x += 1.7) for (const z of [-3, 0, 3.4]) dlPos.push([x, 3.495, z])
  for (let x = -8; x <= 1; x += 1.8) for (const z of [-3.5, -0.5, 2.1]) dlPos.push([x, 3.495, z])
  for (let x = -1.8; x <= 7.6; x += 1.9) for (const z of [-2.8, -0.4, 1.6]) dlPos.push([x, 6.695, z])
  const dl = new THREE.InstancedMesh(dlG, M.lampWarm, dlPos.length)
  dlPos.forEach((p, i) => dl.setMatrixAt(i, new THREE.Matrix4().makeTranslation(...p)))
  g.add(dl)

  const addLight = (color, base, dist, x, y, z) => {
    const l = new THREE.PointLight(color, 0, dist, 2)
    l.position.set(x, y, z)
    g.add(l)
    pointLights.push({ light: l, base })
    return l
  }
  addLight(0xffbf80, 15, 13, -5.2, 2.9, 0.6)
  addLight(0xffc58a, 10, 11, -0.2, 2.9, -1.8)
  addLight(0xffb878, 13, 12, 1.8, 6.2, -0.4)
  addLight(0xffd0a0, 8, 10, 6.6, 3.2, 1.5)
  if (quality.garden) {
    addLight(0x2fe0e6, 12, 12, -3.2, -0.3, 7.6)
  }

  // ---------- Intérieur : salon / salle à manger / cuisine ----------
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 3.2), new THREE.MeshStandardMaterial({ map: kit.rugTex(), roughness: 1 }))
  rug.rotation.x = -Math.PI / 2; rug.position.set(-5.6, 0.31, 0.5); rug.receiveShadow = true; g.add(rug)
  kit.sofa(g, -5.6, 0.3, -1.45, 0, 3.4)
  place(L.armchair, [-8.0, 0.3, 1.2], Math.PI / 2 + 0.35, 0.85)
  place(L.lounge, [-3.1, 0.3, 1.5], -Math.PI / 2 - 0.45, 0.95)
  place(L.coffee, [-5.6, 0.31, 0.75], 0, 0.42)
  // tableau + console
  const art = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.65), new THREE.MeshStandardMaterial({ map: kit.artTex(0), roughness: 0.8 }))
  art.position.set(-5.6, 2.1, -4.77); g.add(art)
  box(g, M.frame, -7.05, -4.15, 1.24, 1.26, -4.8, -4.74, { cast: false })
  box(g, M.woodDark, -8.5, -6.9, 0.3, 0.95, -4.8, -4.4)
  place(L.vase, [-7.7, 0.95, -4.6], 0, 0.42)
  place(L.plant, [-8.4, 0.3, -3.6], 0, 1.35)
  place(L.plant, [0.6, 0.3, 2.3], 0.5, 1.1)
  // lampadaire
  cyl(g, M.brass, 0.02, 0.02, 1.55, -2.3, 1.07, -2.1, 8)
  cyl(g, M.frame, 0.16, 0.16, 0.02, -2.3, 0.31, -2.1, 20)
  const fl = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), M.shade)
  fl.position.set(-2.3, 1.85, -2.1); g.add(fl)
  // salle à manger
  box(g, M.woodDark, -1.7, 0.2, 0.3, 1.03, -2.6, -1.6, { rot: false })
  for (let i = 0; i < 2; i++) {
    place(L.chairD, [-1.2 + i * 1.0, 0.3, -3.05], 0, 0.88)
    place(L.chairD, [-1.2 + i * 1.0, 0.3, -1.15], Math.PI, 0.88)
  }
  for (const x of [-1.15, -0.25]) {
    cyl(g, M.frame, 0.004, 0.004, 1.3, x, 2.85, -2.1, 4)
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.22, 0.2, 24, 1, true), M.shade)
    p.material.side = THREE.DoubleSide
    p.position.set(x, 2.2, -2.1); g.add(p)
  }
  // cuisine
  box(g, M.woodDark, -2.2, 1.1, 0.3, 1.2, -4.78, -4.1)
  box(g, M.marble, -2.25, 1.12, 1.2, 1.26, -4.8, -4.05)
  box(g, M.woodDark, -2.2, 1.1, 2.1, 3.5, -4.78, -4.35)
  place(L.plant, [0.8, 1.26, -4.5], 0, 0.5)

  // ---------- Étage : suite parentale ----------
  const rug2 = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.8), new THREE.MeshStandardMaterial({ map: kit.rugTex(), roughness: 1 }))
  rug2.rotation.x = -Math.PI / 2; rug2.position.set(1.6, 3.89, -1.2); rug2.receiveShadow = true; g.add(rug2)
  kit.bed(g, 1.6, 3.88, -2.5)
  box(g, M.wood, -0.6, 3.8, 3.88, 6.55, -3.72, -3.62, { rot: true })
  place(L.lounge, [5.0, 3.88, 0.6], -Math.PI / 2 - 0.5, 0.95)
  place(L.coffee, [4.0, 3.9, 1.1], 0, 0.36)
  place(L.plant, [-1.7, 3.88, 1.4], 0.3, 1.25)
  const art2 = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.95), new THREE.MeshStandardMaterial({ map: kit.artTex(1), roughness: 0.8 }))
  art2.position.set(6.6, 5.0, U.z0 + 0.33); g.add(art2)
  for (const x of [0.8, 2.4]) {
    cyl(g, M.frame, 0.004, 0.004, 1.0, x, 6.15, -0.8, 4)
    const p = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.22, 24, 1, true), M.shade)
    p.material.side = THREE.DoubleSide
    p.position.set(x, 5.6, -0.8); g.add(p)
  }

  // ---------- Terrasse : mobilier d'extérieur ----------
  place(L.outdoor, [6.6, 0.3, 0.6], 0.4, 0.92)
  lounger(g, 5.4, 6.4, 0, 0)
  lounger(g, 5.4, 8.1, 0, 0)
  place(L.plant, [8.8, 0.3, 4.1], 0, 1.5)
  place(L.plant, [-9.9, 0.3, 4.0], 0, 1.3)
  parasol(g, 5.4, 7.25)

  function lounger(grp, x, z, rotY, i) { kit.lounger(grp, x, z, rotY) }
  function parasol(grp, x, z) { kit.parasol(grp, x, z) }

  // ---------- Hotspots (cibles de rayon) ----------
  const hotspotProxies = []

  // ---------- Jardin ----------
  const rnd = mulberry32(7)
  const garden = new THREE.Group()
  g.add(garden)
  // allée en dalles
  for (let i = 0; i < 9; i++) {
    const m = box(garden, M.marble, 3.0, 3.9, 0.0, 0.05, 13.0 + i * 1.5, 13.75 + i * 1.5)
    m.rotation.y = (rnd() - 0.5) * 0.06
  }
  // haies basses taillées
  const hedgeAt = (x0, x1, z0, z1) => {
    const w = x1 - x0, d = z1 - z0
    const h = new THREE.Mesh(kit.hedgeGeo(w, 0.75, d), M.hedge)
    h.position.set((x0 + x1) / 2, 0.37, (z0 + z1) / 2)
    h.castShadow = h.receiveShadow = true
    garden.add(h)
  }
  hedgeAt(-17, 2.4, 19.9, 21.1)
  hedgeAt(4.5, 17, 19.9, 21.1)
  // buissons / massifs près des murs
  const bushG = kit.blobGeo(0.75, 4, 0.34, 9)
  const bushPos = [[-10.8, 0.55, 2.4], [-10.1, 0.5, -1], [-11, 0.6, 5.6], [10.4, 0.5, 2.6], [10.6, 0.55, 5.0], [5.5, 0.4, 11.1], [-10.6, 0.5, 11.3], [8.6, 0.45, 11.0], [-6, 0.5, 11.2]]
  const bush = new THREE.InstancedMesh(bushG, M.hedge, bushPos.length)
  bushPos.forEach((p, i) => bush.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion(), new THREE.Vector3(1.1 + rnd() * 0.5, 0.8 + rnd() * 0.3, 1.1 + rnd() * 0.4))))
  bush.castShadow = bush.receiveShadow = true
  garden.add(bush)
  // palmiers
  const palms = [
    [12.2, 8.4, 12, 8.2, 1], [12.6, -1.5, 13, 10.5, 1.4], [-14.0, -1.0, 14, 8.5, 0.9],
    [9.8, -9, 17, 11, 1.2], [-9, -10, 18, 9.8, 1],
  ]
  for (const [x, z, seed, H, lean] of palms) {
    const p = kit.palmMesh(seed, H, lean)
    p.position.set(x, 0, z)
    p.rotation.y = rnd() * 6.28
    garden.add(p)
    // spot d'éclairage au pied
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 12), M.lampGarden)
    sp.position.set(x + 0.45, 0.05, z + 0.45)
    garden.add(sp)
    if (false) {
      const l = new THREE.PointLight(0xffc890, 0, 9, 2)
      l.position.set(x + 0.8, 1.0, z + 0.8)
      garden.add(l)
      pointLights.push({ light: l, base: 9 })
    }
  }
  // arbres modèles 3D (si présents)
  const trees = []
  if (L.tree) {
    const spots = [[-17, -6, 0.6], [17.5, -5, 4.0], [-4, -16, 2.0], [6, -18, 5.0], [-20, 7, 3.1], [21, 5, 1.2]]
    let k = 0
    for (const [x, z, r] of spots) {
      const t = place(k++ & 1 && L.tree2 ? L.tree2 : L.tree, [x, 0, z], r, 7.2 + rnd() * 1.5, garden)
      if (t) trees.push(t)
    }
  }
  // fougères
  if (L.fern) {
    for (const [x, z] of [[-10.7, 3.5], [10.7, 3.6], [-10.5, 9.8], [10.4, 8.6], [-7, -5.6], [4, -5.6]]) place(L.fern, [x, 0, z], rnd() * 6.28, 1.0, garden)
  }

  return { group: g, glassMeshes, pointLights, pool, hotspotProxies }
}
