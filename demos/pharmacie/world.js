// Monde 3D : studio clair, capsule héros, essaim, carrousel produits, hélice, croix de garde
import * as THREE from 'three'
import { PRODUCTS } from './data.js'
import { createContactShadows } from './contact.js'
import { M, buildProduct, capsulePair, tabletGeo, crossShape } from './builders.js'

export const POS = {
  hero: new THREE.Vector3(0, 0, 0),
  products: new THREE.Vector3(16, 0, -4),
  tips: new THREE.Vector3(16, 0, -20),
  garde: new THREE.Vector3(-18, 0, -22),
}
export const RING_R = 2.75
export const PODIUM_TOP = 0.4
export const ITEM_SCALE = 1.12

const rndSeed = (seed) => {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}

function smooth(t) {
  t = Math.min(1, Math.max(0, t))
  return t * t * (3 - 2 * t)
}

export function createWorld({ scene, renderer, textures, isMobile, reduced, level }) {
  const lo = level <= 1
  const mid = level === 2
  const root = new THREE.Group()
  scene.add(root)
  const updaters = []

  /* ---------- Ciel dégradé + brouillard ---------- */
  const bottom = new THREE.Color(0xd6efe4)
  const top = new THREE.Color(0xf6fbf9)
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(190, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTop: { value: top }, uBot: { value: bottom } },
      vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 vP;uniform vec3 uTop;uniform vec3 uBot;void main(){float h=clamp(normalize(vP).y*1.6+0.12,0.,1.);gl_FragColor=vec4(mix(uBot,uTop,smoothstep(0.,1.,h)),1.);}',
    }),
  )
  sky.renderOrder = -10
  scene.add(sky)
  scene.fog = new THREE.Fog(0xd6efe4, 26, 95)

  /* ---------- Lumières ---------- */
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc9eadb, 0.5))
  const key = new THREE.DirectionalLight(0xffffff, 2.6)
  key.position.set(6, 10, 7)
  key.castShadow = true
  const sm = lo || isMobile ? 1024 : 2048
  key.shadow.mapSize.set(sm, sm)
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 })
  key.shadow.radius = 5
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.03
  scene.add(key, key.target)
  const keyOffset = new THREE.Vector3(6, 10, 7)
  const keyGoal = new THREE.Vector3()
  function followKey(v) {
    keyGoal.copy(v)
  }

  /* ---------- Sol marbre + podiums ---------- */
  const { marble, oak } = textures
  marble.map.repeat.set(70, 70)
  ;[marble.map, marble.arm, marble.nor].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(70, 70)
    t.anisotropy = 8
  })
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(320, 320),
    new THREE.MeshStandardMaterial({
      map: marble.map, roughnessMap: marble.arm, normalMap: marble.nor, normalScale: new THREE.Vector2(0.35, 0.35),
      color: new THREE.Color().setRGB(1.12, 1.62, 2.8), roughness: 1, metalness: 0, envMapIntensity: 0.85,
    }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.set(8, 0, -8)
  floor.receiveShadow = true
  root.add(floor)

  ;[oak.map, oak.arm, oak.nor].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(7, 1)
    t.anisotropy = 8
  })
  function podium(center, r, h = PODIUM_TOP) {
    const side = new THREE.MeshStandardMaterial({ map: oak.map, roughnessMap: oak.arm, normalMap: oak.nor, color: 0xfff7ea, roughness: 1, envMapIntensity: 0.9 })
    const topMat = new THREE.MeshStandardMaterial({ color: 0xfbfefd, roughness: 0.16, metalness: 0, envMapIntensity: 1.1 })
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.012, h, 128), [side, topMat, topMat])
    m.position.set(center.x, h / 2, center.z)
    m.castShadow = true
    m.receiveShadow = true
    root.add(m)
    // liseré lumineux discret
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r * 0.985, 0.012, 8, 160),
      new THREE.MeshStandardMaterial({ color: 0xbff0d8, emissive: 0x7fe3b4, emissiveIntensity: 0.9, roughness: 0.4 }),
    )
    ring.rotation.x = Math.PI / 2
    ring.position.set(center.x, h + 0.004, center.z)
    root.add(ring)
    return m
  }
  podium(POS.products, 4.15)
  podium(POS.tips, 2.7)
  podium(POS.garde, 3.3)

  /* ---------- Capsule héros ---------- */
  const heroCap = new THREE.Group()
  const hp = capsulePair(0.6, 0.9, 0.05)
  const heroCapHalf = new THREE.Mesh(hp.capGeo, M.heroCapMint)
  const heroBodyHalf = new THREE.Mesh(hp.bodyGeo, M.heroBody)
  heroCapHalf.castShadow = heroBodyHalf.castShadow = true
  heroCap.add(heroCapHalf, heroBodyHalf)
  const tilt = new THREE.Group()
  tilt.add(heroCap)
  tilt.position.set(0, 1.4, 0)
  root.add(tilt)

  // granules
  const PN = lo ? 60 : 96
  const pellets = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 14), M.pearl, PN)
  pellets.castShadow = true
  pellets.frustumCulled = false
  heroCap.add(pellets)
  const pr = rndSeed(31)
  const pData = []
  const pcols = [0xffffff, 0x9fe3c4, 0x25a06d, 0xfff2cf, 0x7fd6b1, 0xf5b95a]
  const tmpC = new THREE.Color()
  for (let i = 0; i < PN; i++) {
    const side = i % 2 ? 1 : -1
    const a = pr() * Math.PI * 2
    const rad = Math.sqrt(pr()) * 0.42
    const x = side * (0.2 + pr() * 1.0)
    const sc = 0.045 + pr() * 0.04
    const b = new THREE.Vector3(pr() - 0.5, pr() - 0.5, pr() - 0.5).normalize().multiplyScalar(0.5 + pr() * 1.1)
    pData.push({ side, home: new THREE.Vector3(x, Math.cos(a) * rad, Math.sin(a) * rad), burst: b, sc, delay: pr() * 0.45, w: 0.5 + pr() * 1.1, ph: pr() * 6.28 })
    pellets.setColorAt(i, tmpC.setHex(pcols[Math.floor(pr() * pcols.length)]))
  }
  const _m = new THREE.Matrix4()
  const _p = new THREE.Vector3()
  const _q = new THREE.Quaternion()
  const _s = new THREE.Vector3()
  const GAP = 1.0

  /* ---------- Essaim de mini capsules ---------- */
  const mp = capsulePair(0.1, 0.09, 0.02, 1.035, 20, 6)
  const SN = lo ? 90 : mid ? 150 : 220
  const swA = new THREE.InstancedMesh(mp.capGeo, M.capsuleGloss, SN)
  const swB = new THREE.InstancedMesh(mp.bodyGeo, M.capsuleGloss, SN)
    swA.frustumCulled = swB.frustumCulled = false
  root.add(swA, swB)
  const sr = rndSeed(77)
  const swarm = []
  const capCols = [0x25a06d, 0x7fd6b1, 0xf5f8f6, 0x3aa6a0, 0x0f6b4a, 0xf0a030, 0xbfe8d6]
  for (let i = 0; i < SN; i++) {
    let x, y, z
    if (i < SN * 0.34) {
      // autour du héros
      const th = sr() * Math.PI * 2
      const ph = Math.acos(2 * sr() - 1)
      const r = 2.6 + sr() * 4.6
      x = r * Math.sin(ph) * Math.cos(th) * 1.15
      y = 1.5 + r * Math.cos(ph) * 0.55
      z = r * Math.sin(ph) * Math.sin(th) - 0.5
      if (z > 1.5) z -= 5
    } else {
      x = -24 + sr() * 50
      y = 0.6 + sr() * 5.5
      z = -29 + sr() * 32
      const dx = x - 16, dz = z + 4
      if (dx * dx + dz * dz < 4.4 * 4.4 && y < 3.6) y += 3.6
      const ex = x - 16, ez = z + 20
      if (ex * ex + ez * ez < 3 * 3 && y < 5) y += 3
      const gx = x + 18, gz = z + 22
      if (gx * gx + gz * gz < 3.6 * 3.6 && y < 4.8) y += 3.2
    }
    swarm.push({
      p: new THREE.Vector3(x, y, z),
      ax: new THREE.Vector3(sr() - 0.5, sr() - 0.5, sr() - 0.5).normalize(),
      sp: (sr() - 0.5) * 0.9, a0: sr() * 6.28,
      sc: 1.1 + sr() * 1.5, ph: sr() * 6.28, bob: 0.1 + sr() * 0.22,
      off: new THREE.Vector3(),
    })
    swA.setColorAt(i, tmpC.setHex(capCols[Math.floor(sr() * capCols.length)]))
    swB.setColorAt(i, tmpC.setHex(sr() > 0.35 ? 0xf8f8f3 : 0xfff0c9))
  }

  /* ---------- Comprimés flottants ---------- */
  const TN = lo ? 12 : mid ? 20 : 28
  const tabs = new THREE.InstancedMesh(tabletGeo(), M.tablet, TN)
    tabs.frustumCulled = false
  root.add(tabs)
  const tabData = []
  const tr = rndSeed(5)
  for (let i = 0; i < TN; i++) {
    const th = tr() * Math.PI * 2
    const r = 2.4 + tr() * 4.2
    tabData.push({
      p: new THREE.Vector3(Math.cos(th) * r * 1.2, 0.9 + tr() * 3.4, Math.sin(th) * r - 1),
      ax: new THREE.Vector3(tr() - 0.5, tr() - 0.5, tr() - 0.5).normalize(),
      sp: (tr() - 0.5) * 0.8, a0: tr() * 6.28, sc: 1.7 + tr() * 1.3, ph: tr() * 6.28,
    })
    tabs.setColorAt(i, tmpC.setHex(tr() > 0.7 ? 0xcff3e2 : 0xffffff))
  }

  /* ---------- Gros produits flottants autour du héros ---------- */
  const floaters = []
  const FLO = [
    [1, 2.9, 1.0, 1.5, 1.0],
    [0, -1.2, 3.3, -3.0, 0.95],
    [2, 3.7, 2.7, -0.8, 0.95],
    [3, 1.5, 0.5, 2.9, 0.8],
    [4, 4.4, 1.1, -2.3, 0.9],
    [6, -5.4, 3.3, -3.6, 0.9],
    [7, -3.9, 0.55, 2.4, 0.7],
  ]
  FLO.forEach(([pi, x, y, z, s], i) => {
    const g = buildProduct(PRODUCTS[pi])
    g.scale.setScalar(s * ITEM_SCALE)
    const holder = new THREE.Group()
    holder.add(g)
    g.position.y = -(g.userData.height * s * ITEM_SCALE) / 2
    holder.position.set(x, y, z)
    root.add(holder)
    floaters.push({ g: holder, base: new THREE.Vector3(x, y, z), ph: i * 1.7, sp: 0.18 + (i % 3) * 0.07, tilt: 0.18 + (i % 2) * 0.1 })
  })

  /* ---------- Carrousel produits ---------- */
  const ring = new THREE.Group()
  ring.position.copy(POS.products)
  root.add(ring)
  const items = []
  const step = (Math.PI * 2) / PRODUCTS.length
  PRODUCTS.forEach((p, i) => {
    const a = i * step
    const g = buildProduct(p)
    g.scale.setScalar(ITEM_SCALE)
    const holder = new THREE.Group()
    holder.position.set(RING_R * Math.sin(a), PODIUM_TOP, RING_R * Math.cos(a))
    holder.rotation.y = a
    holder.userData.pi = i
    holder.add(g)
    ring.add(holder)
    g.traverse((o) => (o.userData.pi = i))
    items.push({ holder, g, a, h: g.userData.height * ITEM_SCALE, lift: 0, spin: 0 })
  })

  /* ---------- Hélice (conseils) ---------- */
  const helix = new THREE.Group()
  helix.position.set(POS.tips.x, 2.55, POS.tips.z)
  root.add(helix)
  const HN = lo ? 34 : 48
  const sph = new THREE.SphereGeometry(1, 20, 14)
  const hA = new THREE.InstancedMesh(sph, M.capsuleGloss, HN)
  const hB = new THREE.InstancedMesh(sph, M.capsuleGloss, HN)
  hA.castShadow = hB.castShadow = true
  const rungs = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10), M.clearGlass, HN)
  const HR = 0.95, HH = 4.4
  const up = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i < HN; i++) {
    const t = i / (HN - 1)
    const ang = t * Math.PI * 4.6
    const y = (t - 0.5) * HH
    const pa = new THREE.Vector3(Math.cos(ang) * HR, y, Math.sin(ang) * HR)
    const pb = new THREE.Vector3(Math.cos(ang + Math.PI) * HR, y, Math.sin(ang + Math.PI) * HR)
    const sc = 0.15 + 0.05 * Math.sin(t * 9)
    hA.setMatrixAt(i, _m.compose(pa, _q.identity(), _s.set(sc, sc, sc)))
    hB.setMatrixAt(i, _m.compose(pb, _q.identity(), _s.set(sc, sc, sc)))
    hA.setColorAt(i, tmpC.setHex(0x25a06d).lerp(new THREE.Color(0x9fe3c4), t))
    hB.setColorAt(i, tmpC.setHex(0xffffff).lerp(new THREE.Color(0xbfe8d6), 1 - t))
    const mid = pa.clone().add(pb).multiplyScalar(0.5)
    const dir = pb.clone().sub(pa)
    const len = dir.length()
    _q.setFromUnitVectors(up, dir.normalize())
    rungs.setMatrixAt(i, _m.compose(mid, _q, _s.set(0.03, len, 0.03)))
  }
  helix.add(hA, hB, rungs)
  // gouttes d'eau
  const drops = []
  const waterMat = M.glass
    ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, thickness: 0.8, ior: 1.33, roughness: 0.0, attenuationColor: new THREE.Color(0xa8e6ff), attenuationDistance: 2.2, envMapIntensity: 1.4 })
    : new THREE.MeshStandardMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.45, roughness: 0.03, envMapIntensity: 1.8, depthWrite: false })
  const dg = new THREE.SphereGeometry(1, 32, 22)
  for (let i = 0; i < (lo ? 4 : 7); i++) {
    const m = new THREE.Mesh(dg, waterMat)
    const s = 0.22 + (i % 3) * 0.1
    m.scale.set(s, s * 1.12, s)
    helix.add(m)
    drops.push({ m, r: 2.0 + (i % 3) * 0.5, ph: i * 0.95, y: (i - 3) * 0.55, sp: 0.25 + 0.05 * i })
  }

  /* ---------- Croix de garde ---------- */
  const sign = new THREE.Group()
  sign.position.set(POS.garde.x, 2.55, POS.garde.z)
  root.add(sign)
  const geoPanel = new (THREE.ExtrudeGeometry)(
    (() => {
      const s = new THREE.Shape()
      const w = 1.5, r = 0.28
      s.moveTo(-w + r, -w); s.lineTo(w - r, -w); s.quadraticCurveTo(w, -w, w, -w + r)
      s.lineTo(w, w - r); s.quadraticCurveTo(w, w, w - r, w); s.lineTo(-w + r, w)
      s.quadraticCurveTo(-w, w, -w, w - r); s.lineTo(-w, -w + r); s.quadraticCurveTo(-w, -w, -w + r, -w)
      return s
    })(),
    { depth: 0.22, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 6, curveSegments: 16 },
  )
  geoPanel.translate(0, 0, -0.11)
  const panel = new THREE.Mesh(geoPanel, new THREE.MeshStandardMaterial({ color: 0xfbfefd, roughness: 0.18, envMapIntensity: 1.2 }))
  panel.castShadow = true
  sign.add(panel)
  const crossMat = new THREE.MeshStandardMaterial({
    color: 0x12b472, emissive: new THREE.Color(0x0fa968), emissiveIntensity: 1.1, roughness: 0.3,
  })
  const crossMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(crossShape(0.7, 2.0), { depth: 0.1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 5 }),
    crossMat,
  )
  crossMesh.position.z = 0.2
  sign.add(crossMesh)
  const crossBack = crossMesh.clone()
  crossBack.position.z = -0.3
  crossBack.rotation.y = Math.PI
  sign.add(crossBack)
  const glowLight = new THREE.PointLight(0x4de0a0, 9, 11, 1.6)
  glowLight.position.set(0, 0, 1.6)
  sign.add(glowLight)
  // anneau de capsules en orbite
  const oc = new THREE.InstancedMesh(mp.capGeo, M.capsuleGloss, 30)
  const ob = new THREE.InstancedMesh(mp.bodyGeo, M.capsuleGloss, 30)
  oc.frustumCulled = ob.frustumCulled = false
  sign.add(oc, ob)
  for (let i = 0; i < 30; i++) {
    oc.setColorAt(i, tmpC.setHex(capCols[i % 5]))
    ob.setColorAt(i, tmpC.setHex(0xf8f8f3))
  }
  // halo au sol
  const glowTex = (() => {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const g = c.getContext('2d')
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    gr.addColorStop(0, 'rgba(255,255,255,.95)')
    gr.addColorStop(0.35, 'rgba(255,255,255,.35)')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 128, 128)
    return new THREE.CanvasTexture(c)
  })()
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0x45dca0, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), glowMat)
  glow.rotation.x = -Math.PI / 2
  glow.position.set(POS.garde.x, PODIUM_TOP + 0.02, POS.garde.z)
  root.add(glow)
  const openColor = new THREE.Color(0x12b472)
  const closedColor = new THREE.Color(0xe9a34a)
  const curColor = openColor.clone()
  let isOpen = true

  /* ---------- Poussière lumineuse ---------- */
  const DN = lo ? 150 : 360
  const dpos = new Float32Array(DN * 3)
  const dr = rndSeed(9)
  for (let i = 0; i < DN; i++) {
    dpos[i * 3] = -26 + dr() * 54
    dpos[i * 3 + 1] = 0.3 + dr() * 7
    dpos[i * 3 + 2] = -30 + dr() * 40
  }
  const dgeo = new THREE.BufferGeometry()
  dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3))
  const dust = new THREE.Points(
    dgeo,
    new THREE.PointsMaterial({ map: glowTex, color: 0xffffff, size: 0.12, transparent: true, opacity: 0.8, depthWrite: false, sizeAttenuation: true }),
  )
  dust.frustumCulled = false
  root.add(dust)

  /* ---------- Mise à jour ---------- */
  const pointerWorld = new THREE.Vector3(999, 999, 999)
  const tmpV = new THREE.Vector3()
  const tmpE = new THREE.Euler()

  function update(dt, time, s) {
    const gs = s.zoneGarde !== false
    if (gs !== gardeShown) {
      gardeShown = gs
      gardeMeshes.forEach((g) => (g.visible = gs))
    }
    const anim = reduced ? 0.15 : 1
    // lumière clé suit la caméra
    keyGoal.y = 0
    key.target.position.lerp(keyGoal, 1 - Math.exp(-dt * 3))
    key.position.copy(key.target.position).add(keyOffset)

    // capsule héros
    const split = s.split
    heroCapHalf.position.x = split * GAP
    heroBodyHalf.position.x = -split * GAP
    tilt.rotation.z = 0.3 + Math.min(1, split) * 0.2 + Math.sin(time * 0.5) * 0.03 * anim
    tilt.rotation.y = s.heroYaw + time * 0.1 * anim + s.pointer.x * 0.35
    tilt.rotation.x = s.pointer.y * 0.12
    tilt.position.y = 1.4 + Math.sin(time * 0.8) * 0.08 * anim
    for (let i = 0; i < PN; i++) {
      const d = pData[i]
      const w = smooth((split - d.delay) / (1 - d.delay + 0.001))
      const hx = d.home.x + d.side * split * GAP
      const ang = time * d.w * 0.9 + d.ph
      const bx = d.burst.x * 0.9
      const by = d.burst.y * Math.cos(ang) - d.burst.z * Math.sin(ang)
      const bz = d.burst.y * Math.sin(ang) + d.burst.z * Math.cos(ang)
      _p.set(hx + (bx - hx) * w, d.home.y + (by - d.home.y) * w + Math.sin(time * 1.3 + d.ph) * 0.03 * w, d.home.z + (bz - d.home.z) * w)
      _s.setScalar(d.sc)
      pellets.setMatrixAt(i, _m.compose(_p, _q.identity(), _s))
    }
    pellets.instanceMatrix.needsUpdate = true

    // essaim
    const px = pointerWorld.x, py = pointerWorld.y
    for (let i = 0; i < SN; i++) {
      const d = swarm[i]
      const t = time * 0.4 * anim
      _p.copy(d.p)
      _p.y += Math.sin(time * 0.6 * anim + d.ph) * d.bob
      // répulsion du pointeur (héros)
      if (s.heroActive) {
        const dx = _p.x - px, dy = _p.y - py
        const dd = Math.hypot(dx, dy)
        const tgtX = dd < 2.2 ? (dx / (dd + 0.001)) * (2.2 - dd) * 0.8 : 0
        const tgtY = dd < 2.2 ? (dy / (dd + 0.001)) * (2.2 - dd) * 0.8 : 0
        d.off.x += (tgtX - d.off.x) * Math.min(1, dt * 4)
        d.off.y += (tgtY - d.off.y) * Math.min(1, dt * 4)
      } else {
        d.off.multiplyScalar(1 - Math.min(1, dt * 3))
      }
      _p.add(d.off)
      _q.setFromAxisAngle(d.ax, d.a0 + t * d.sp * 6)
      _s.setScalar(d.sc)
      _m.compose(_p, _q, _s)
      swA.setMatrixAt(i, _m)
      swB.setMatrixAt(i, _m)
    }
    swA.instanceMatrix.needsUpdate = swB.instanceMatrix.needsUpdate = true

    // comprimés
    for (let i = 0; i < TN; i++) {
      const d = tabData[i]
      _p.copy(d.p)
      _p.y += Math.sin(time * 0.7 * anim + d.ph) * 0.18
      _q.setFromAxisAngle(d.ax, d.a0 + time * 0.35 * anim * d.sp * 3)
      _s.setScalar(d.sc)
      tabs.setMatrixAt(i, _m.compose(_p, _q, _s))
    }
    tabs.instanceMatrix.needsUpdate = true

    // flotteurs
    floaters.forEach((f, i) => {
      f.g.scale.setScalar(Math.max(0.001, 1 - (s.fHide || 0)))
      f.g.position.set(f.base.x, f.base.y + Math.sin(time * f.sp * 2 + f.ph) * 0.18 * anim, f.base.z)
      tmpE.set(Math.sin(time * 0.3 + f.ph) * f.tilt * anim, time * 0.22 * anim * (i % 2 ? 1 : -1) + f.ph, Math.cos(time * 0.25 + f.ph) * f.tilt * anim)
      f.g.rotation.copy(tmpE)
    })

    // carrousel
    ring.rotation.y = s.ringAngle
    items.forEach((it, i) => {
      const sel = s.selected === i ? s.selAmt : 0
      it.lift += (sel - it.lift) * Math.min(1, dt * 6)
      it.holder.position.y = PODIUM_TOP + it.lift * 0.28 + (reduced ? 0 : Math.sin(time * 0.9 + i) * 0.012)
      it.holder.rotation.y = it.a + (s.selected === i ? s.itemSpin : 0) * it.lift
    })

    // hélice + gouttes
    helix.rotation.y = s.helixRot + time * 0.18 * anim
    drops.forEach((d, i) => {
      const a = time * d.sp * anim + d.ph
      d.m.position.set(Math.cos(a) * d.r, d.y + Math.sin(time * 0.8 + i) * 0.2 * anim, Math.sin(a) * d.r)
    })

    // croix
    sign.rotation.y = Math.sin(time * 0.35 * anim) * 0.28 + s.signYaw
    sign.position.y = 2.55 + Math.sin(time * 0.7 * anim) * 0.07
    curColor.lerp(isOpen ? openColor : closedColor, 1 - Math.exp(-dt * 3))
    crossMat.emissive.copy(curColor)
    crossMat.color.copy(curColor)
    crossMat.emissiveIntensity = (isOpen ? 1.15 : 0.7) * (level >= 3 ? 1.5 : 1)
    glowMat.color.copy(curColor)
    glowMat.opacity = isOpen ? 0.55 : 0.32
    glowLight.color.copy(curColor)
    glowLight.intensity = isOpen ? 9 : 4
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2 + time * 0.35 * anim
      _p.set(Math.cos(a) * 2.45, Math.sin(a * 2 + time * 0.5) * 0.35 + Math.sin(a) * 0.0, Math.sin(a) * 2.45)
      _q.setFromAxisAngle(tmpV.set(0.3, 1, 0.2).normalize(), a * 3)
      _s.setScalar(2.4)
      _m.compose(_p, _q, _s)
      oc.setMatrixAt(i, _m)
      ob.setMatrixAt(i, _m)
    }
    oc.instanceMatrix.needsUpdate = ob.instanceMatrix.needsUpdate = true

    // poussière
    dust.rotation.y = time * 0.004 * anim
    dust.position.y = Math.sin(time * 0.2) * 0.2 * anim
  }

  // Intersection du pointeur avec le plan z du héros
  function setPointerRay(ray) {
    const t = -ray.origin.z / ray.direction.z
    if (t > 0) {
      pointerWorld.copy(ray.origin).addScaledVector(ray.direction, t)
    }
  }

  // meshes de la zone « garde » : masqués tant que la caméra est loin (héros / services)
  const gardeMeshes = []
  root.children.forEach((o) => {
    if (Math.hypot(o.position.x - POS.garde.x, o.position.z - POS.garde.z) < 6) o.traverse((m) => m.isMesh && gardeMeshes.push(m))
  })
  let gardeShown = true

  /* ---------- Ombres de contact sous les objets flottants (héros) ---------- */
  const contact = createContactShadows({
    renderer, scene, root,
    casters: [tilt, ...floaters.map((f) => f.g)],
    center: new THREE.Vector3(-0.5, 0, -0.25), width: 14, depth: 12, height: 5,
    res: level >= 3 ? 192 : 128, darkness: 0.62,
  })
  function updateContact(s) {
    const on = (s.level ?? 3) >= 1 && !s.paused && (s.fHide || 0) < 0.97 && !(s.hideContact)
    contact.plane.visible = on
    if (on) contact.update(s.level >= 3 ? 2 : 3)
  }

  return {
    updateContact,
    root, items, ring, heroCap: tilt, update, followKey, setPointerRay, pickRoot: ring,
    setOpen: (v) => (isOpen = v),
    itemWorld: (i, out) => {
      items[i].holder.getWorldPosition(out)
      out.y += items[i].h * 0.55
      return out
    },
    step,
  }
}
