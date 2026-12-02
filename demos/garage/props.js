import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { lightCone, dust, beamDust } from './fx.js'
import { ringsMap, grainMap, flakeNormal, dialTex, floorMarkingsTex, signTex, canvasTex } from './textures.js'

const A = '/demos-assets/garage/'

function normalize(obj, { height, width, depth } = {}) {
  const box = new THREE.Box3().setFromObject(obj)
  const size = box.getSize(new THREE.Vector3())
  let s = 1
  if (height) s = height / size.y
  else if (width) s = width / size.x
  else if (depth) s = depth / size.z
  obj.scale.multiplyScalar(s)
  const b2 = new THREE.Box3().setFromObject(obj)
  const c = b2.getCenter(new THREE.Vector3())
  const wrap = new THREE.Group()
  obj.position.x -= c.x
  obj.position.z -= c.z
  obj.position.y -= b2.min.y
  wrap.add(obj)
  wrap.userData.size = b2.getSize(new THREE.Vector3())
  return wrap
}

function shadowAll(o, cast = true, receive = true) {
  o.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = cast
      c.receiveShadow = receive
    }
  })
}

export async function buildWorld({ scene, renderer, manager, quality = 1, tyreGeo, rubber, mobile = false }) {
  const world = new THREE.Group()
  scene.add(world)
  const gl = new GLTFLoader(manager)
  gl.setMeshoptDecoder(MeshoptDecoder)
  const tl = new THREE.TextureLoader(manager)
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy())

  const loadTex = (url, srgb) =>
    new Promise((res) => {
      tl.load(url, (t) => {
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
        t.wrapS = t.wrapT = THREE.RepeatWrapping
        t.anisotropy = maxAniso
        res(t)
      })
    })

  const [hdr, floorD, floorN, floorA, lamp, toolbox, tin, pump] = await Promise.all([
    new HDRLoader(manager).loadAsync(A + 'auto_service_1k.hdr'),
    loadTex(A + 'floor_Diffuse.jpg', true),
    loadTex(A + 'floor_nor_gl.jpg', false),
    loadTex(A + 'floor_arm.jpg', false),
    gl.loadAsync(A + 'hanging_industrial_lamp.glb'),
    gl.loadAsync(A + 'metal_toolbox.glb'),
    gl.loadAsync(A + 'oil_tin.glb'),
    gl.loadAsync(A + 'tire_pump.glb'),
  ])

  hdr.mapping = THREE.EquirectangularReflectionMapping
  scene.environment = hdr
  scene.environmentIntensity = 0.5
  scene.environmentRotation.set(0, 0.6, 0)

  const concrete = ({ rep = [8, 8], tint = 0xffffff, rough = 1, metal = 0, cc = 0, nScale = 1 }) => {
    const d = floorD.clone()
    const n = floorN.clone()
    const a = floorA.clone()
    for (const t of [d, n, a]) {
      t.repeat.set(rep[0], rep[1])
      t.needsUpdate = true
    }
    return new THREE.MeshStandardMaterial({
      map: d,
      normalMap: n,
      normalScale: new THREE.Vector2(nScale, nScale),
      roughnessMap: a,
      roughness: rough,
      metalness: metal,
      color: tint,
    })
  }

  // ---------------- room ----------------
  const floorMat = concrete({ rep: [14, 14], tint: 0x8f8f8f, rough: 0.95, cc: 0.35, nScale: 1.2 })
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), floorMat)
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  world.add(floor)

  const bay = new THREE.Mesh(
    new THREE.PlaneGeometry(5.4, 5.4),
    new THREE.MeshStandardMaterial({ map: floorMarkingsTex(), transparent: true, roughness: 0.75, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  )
  bay.rotation.x = -Math.PI / 2
  bay.position.y = 0.002
  bay.receiveShadow = true
  world.add(bay)

  const wallMat = concrete({ rep: [8, 3], tint: 0x6c6a68, rough: 1, nScale: 1.4 })
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(26, 8), wallMat)
  backWall.position.set(0, 4, -6.2)
  backWall.receiveShadow = true
  world.add(backWall)
  const sideMat = concrete({ rep: [8, 3], tint: 0x5c5a58, rough: 1, nScale: 1.4 })
  const wallL = new THREE.Mesh(new THREE.PlaneGeometry(26, 8), sideMat)
  wallL.position.set(-9, 4, 0)
  wallL.rotation.y = Math.PI / 2
  const wallR = wallL.clone()
  wallR.position.x = 9
  wallR.rotation.y = -Math.PI / 2
  const wallF = new THREE.Mesh(new THREE.PlaneGeometry(26, 8), sideMat)
  wallF.position.set(0, 4, 9)
  wallF.rotation.y = Math.PI
  world.add(wallL, wallR, wallF)
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshStandardMaterial({ color: 0x1a1a1b, roughness: 1 }))
  ceiling.position.y = 6.2
  ceiling.rotation.x = Math.PI / 2
  world.add(ceiling)

  // painted dado + safety stripe on back wall
  const dado = new THREE.Mesh(new THREE.PlaneGeometry(26, 1.25), new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.55, metalness: 0.2 }))
  dado.position.set(0, 0.625, -6.18)
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(26, 0.1), new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.5 }))
  stripe.position.set(0, 1.3, -6.175)
  world.add(dado, stripe)

  // sign
  const stex = signTex()
  const signMat = new THREE.MeshStandardMaterial({ map: stex, roughness: 0.6, metalness: 0.1, emissive: 0xffffff, emissiveMap: stex, emissiveIntensity: 0.22 })
  const sign = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.4, 0.08), signMat)
  sign.position.set(-0.4, 3.7, -6.1)
  world.add(sign)

  // LED strips (emissive, picked up by bloom)
  const ledMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.38, 0.08).multiplyScalar(2.6), toneMapped: false })
  const led1 = new THREE.Mesh(new THREE.BoxGeometry(14, 0.035, 0.035), ledMat)
  led1.position.set(0, 5.4, -6.1)
  const ledV = new THREE.Mesh(new THREE.BoxGeometry(0.035, 3.2, 0.035), ledMat)
  ledV.position.set(-3.5, 3.7, -6.1)
  const ledV2 = ledV.clone()
  ledV2.position.x = 2.7
  world.add(led1, ledV, ledV2)

  // ceiling trusses
  const steel = new THREE.MeshStandardMaterial({ color: 0x232426, metalness: 0.85, roughness: 0.55 })
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(26, 0.22, 0.16), steel)
    b.position.set(0, 5.9, -5 + i * 2.6)
    world.add(b)
  }
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 26), steel)
    b.position.set(-9 + i * 3, 6.05, 0)
    world.add(b)
  }

  // ---------------- turntable stage ----------------
  const ringTex = ringsMap(1024, 140, 70)
  const stageTop = new THREE.MeshStandardMaterial({ color: 0x8a8c90, metalness: 1, roughness: 0.55, roughnessMap: ringTex, bumpMap: ringTex, bumpScale: 0.8 })
  const stageSide = new THREE.MeshPhysicalMaterial({ color: 0xff5a1f, roughness: 0.4, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1 })
  const stage = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.76, 0.07, 96), [stageSide, stageTop, stageSide])
  stage.position.y = 0.035
  stage.castShadow = true
  stage.receiveShadow = true
  world.add(stage)
  const stageDark = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.012, 96), new THREE.MeshStandardMaterial({ color: 0x101112, roughness: 0.6, metalness: 0.5 }))
  stageDark.position.y = 0.0

  // ---------------- lamps + lights ----------------
  const lampSrc = lamp.scene
  const lampDefs = [
    { pos: [0.2, 4.55, 0.3], key: true },
    { pos: [-3.3, 4.5, -1.6] },
    { pos: [3.1, 4.5, -1.7] },
    { pos: [-3.0, 4.5, 1.2], cone: false },
    { pos: [0.0, 4.5, -3.8], cone: false },
  ]
  const lamps = []
  for (const d of lampDefs) {
    const l = normalize(lampSrc.clone(true), { width: 0.8 })
    l.position.set(d.pos[0], d.pos[1] - l.userData.size.y, d.pos[2])
    shadowAll(l, false, false)
    // emissive boost for bloom
    l.traverse((c) => {
      if (c.isMesh && c.material) {
        c.material = c.material.clone()
        if (c.material.emissiveMap || (c.material.emissive && c.material.emissive.getHex() > 0)) c.material.emissiveIntensity = 3.2
      }
    })
    world.add(l)
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 6.2 - d.pos[1], 8), new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.6 }))
    cable.position.set(d.pos[0], d.pos[1] + (6.2 - d.pos[1]) / 2, d.pos[2])
    world.add(cable)

    const spot = new THREE.SpotLight(0xfff0dc, 0, 0, 0.52, 0.8, 2)
    spot.position.set(d.pos[0], d.pos[1] - l.userData.size.y * 0.55, d.pos[2])
    spot.target.position.set(0, 0, -0.2)
    if (d.key) {
      world.add(spot, spot.target)
      spot.castShadow = true
      spot.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048)
      spot.shadow.bias = -0.0003
      spot.shadow.normalBias = 0.015
      spot.shadow.camera.near = 1.5
      spot.shadow.camera.far = 9
    }
    const h = spot.position.y
    const cone = lightCone({ height: h, angle: d.key ? 0.52 : 0.62, intensity: d.key ? 0.2 : 0.14 })
    cone.position.copy(spot.position)
    if (d.cone !== false) world.add(cone)
    lamps.push({ spot, cone, key: !!d.key, base: d.key ? 150 : 0, mesh: l })
  }
  // coloured accent lights (cheap, no shadows)
  const rim = new THREE.SpotLight(0xff6a24, 0, 0, 0.7, 0.9, 2)
  rim.position.set(-2.6, 2.4, -2.8)
  rim.target.position.set(0, 0.45, 0)
  const kick = new THREE.SpotLight(0x9ec3ff, 0, 0, 0.7, 0.9, 2)
  kick.position.set(3.2, 2.0, -2.4)
  kick.target.position.set(0, 0.45, 0)
  world.add(rim, rim.target, kick, kick.target)
  const accent = { rim, kick, rimBase: 70, kickBase: 28 }
  const focusLight = new THREE.SpotLight(0xffe2c0, 0, 0, 0.5, 0.95, 2)
  focusLight.target.position.set(0, 1, 0)
  world.add(focusLight, focusLight.target)

  // ---------------- props ----------------
  const focus = {}

  // tyre stacks (reuse generated tyre)
  const stack = (x, z, n, rot = 0) => {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(tyreGeo, rubber)
      m.castShadow = false
      m.receiveShadow = true
      m.rotation.x = -Math.PI / 2
      m.rotation.z = rot + i * 0.9
      m.position.set(x + (i % 2) * 0.012, 0.1125 + i * 0.2235, z)
      world.add(m)
    }
  }
  stack(4.7, 0.6, 4, 0.2)
  stack(-4.9, -0.2, 3, 1.1)
  stack(5.0, 1.6, 2, 0.5)

  // workbench
  const benchTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.07, 0.85),
    new THREE.MeshStandardMaterial({ map: (() => { const t = floorD.clone(); t.repeat.set(1.5, 0.6); t.needsUpdate = true; return t })(), color: 0xbdbdbd, metalness: 0.85, roughness: 0.42, roughnessMap: (() => { const t = floorA.clone(); t.repeat.set(1.5, 0.6); t.needsUpdate = true; return t })() })
  )
  benchTop.position.set(3.2, 0.935, -1.8)
  benchTop.receiveShadow = true
  world.add(benchTop)
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.42, metalness: 0.3 })
  for (const [dx, dz] of [[-1.12, -0.38], [1.12, -0.38], [-1.12, 0.38], [1.12, 0.38]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.9, 0.07), frameMat)
    leg.position.set(3.2 + dx, 0.45, -1.8 + dz)
    world.add(leg)
  }
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.04, 0.75), steel)
  shelf.position.set(3.2, 0.25, -1.8)
  world.add(shelf)
  const apron = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 0.03), frameMat)
  apron.position.set(3.2, 0.85, -1.4)
  world.add(apron)

  // oil tins + toolbox
  const tin1 = normalize(tin.scene.clone(true), { height: 0.3 })
  tin1.position.set(3.15, 0.97, -1.8)
  tin1.rotation.y = 0.5
  const tin2 = normalize(tin.scene.clone(true), { height: 0.3 })
  tin2.position.set(3.42, 0.97, -1.72)
  tin2.rotation.y = -0.4
  const tin3 = normalize(tin.scene.clone(true), { height: 0.3 })
  tin3.position.set(1.7, 0.0, -0.6)
  tin3.rotation.y = 1
  const tb = normalize(toolbox.scene.clone(true), { width: 0.62 })
  tb.position.set(3.95, 0.97, -1.85)
  tb.rotation.y = -0.15
  const pumpObj = normalize(pump.scene.clone(true), { height: 0.82 })
  pumpObj.position.set(-1.7, 0.0, 0.9)
  pumpObj.rotation.y = 0.5
  for (const o of [tin1, tin2, tin3, tb, pumpObj]) {
    shadowAll(o, false, true)
    world.add(o)
  }
  focus.vidange = new THREE.Vector3(3.28, 1.1, -1.76)

  // A/C manifold gauge set
  const gauges = new THREE.Group()
  const alu = new THREE.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 1, roughness: 0.28 })
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.075, 0.07), alu)
  body.position.y = 0.04
  gauges.add(body)
  const mkGauge = (kind, x) => {
    const g = new THREE.Group()
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.034, 48).rotateX(Math.PI / 2), alu)
    const faceMat = new THREE.MeshStandardMaterial({ map: dialTex(kind), roughness: 0.25, metalness: 0.0 })
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.056, 48), faceMat)
    face.position.z = 0.0175
    const glass = new THREE.Mesh(
      new THREE.CircleGeometry(0.058, 48),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0, transparent: true, opacity: 0.12, roughness: 0.02, metalness: 0, clearcoat: 1, depthWrite: false })
    )
    glass.position.z = 0.0185
    g.add(bezel, face, glass)
    g.position.set(x, 0.145, 0.0)
    return g
  }
  gauges.add(mkGauge('low', -0.075), mkGauge('high', 0.075))
  const knobMat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.1 })
  const k1 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 24), knobMat(0x1f63ff))
  k1.position.set(-0.075, 0.04, 0.045)
  k1.rotation.x = Math.PI / 2
  const k2 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 24), knobMat(0xe5301f))
  k2.position.set(0.075, 0.04, 0.045)
  k2.rotation.x = Math.PI / 2
  gauges.add(k1, k2)
  const hoseMat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0 })
  const hose = (c, pts) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 48, 0.0095, 10), hoseMat(c))
  gauges.add(
    hose(0x1f63ff, [[-0.13, 0.04, 0.0], [-0.22, 0.01, 0.06], [-0.3, 0.012, 0.2], [-0.16, 0.012, 0.32], [-0.35, 0.012, 0.42]]),
    hose(0xe5301f, [[0.13, 0.04, 0.0], [0.22, 0.01, 0.07], [0.34, 0.012, 0.18], [0.5, 0.012, 0.1], [0.62, 0.012, 0.26]]),
    hose(0xf2c230, [[0.0, 0.01, 0.03], [0.0, 0.012, 0.14], [0.08, 0.012, 0.26], [0.0, 0.012, 0.36]])
  )
  gauges.position.set(2.45, 0.97, -1.95)
  gauges.rotation.y = 0.35
  shadowAll(gauges, false, true)
  world.add(gauges)
  focus.clim = new THREE.Vector3(2.45, 1.12, -1.9)

  // diagnostic station (roll cab + monitor with live canvas)
  const diag = new THREE.Group()
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.9, 0.55), new THREE.MeshPhysicalMaterial({ color: 0x1c1d20, metalness: 0.6, roughness: 0.4, clearcoat: 0.6 }))
  cab.position.y = 0.45
  const cabStripe = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 0.56), frameMat)
  cabStripe.position.y = 0.88
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.35, 16), steel)
  pole.position.set(0, 1.1, -0.1)
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.44, 0.04), new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.4, metalness: 0.5 }))
  const monitor = new THREE.Group()
  monitor.add(bezel)
  const mCanvas = document.createElement('canvas')
  mCanvas.width = 1024
  mCanvas.height = 640
  const mCtx = mCanvas.getContext('2d')
  const mTex = new THREE.CanvasTexture(mCanvas)
  mTex.colorSpace = THREE.SRGBColorSpace
  mTex.anisotropy = 8
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.39), new THREE.MeshBasicMaterial({ map: mTex, toneMapped: false, color: new THREE.Color(1.5, 1.5, 1.5) }))
  screen.position.z = 0.0215
  monitor.add(screen)
  monitor.position.set(0, 1.45, 0.02)
  monitor.rotation.x = -0.08
  diag.add(cab, cabStripe, pole, monitor)
  for (const [x, z] of [[-0.3, -0.2], [0.3, -0.2], [-0.3, 0.2], [0.3, 0.2]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 20).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x090909, roughness: 0.8 }))
    w.position.set(x, 0.03, z)
    diag.add(w)
  }
  diag.position.set(-3.4, 0, -1.9)
  diag.rotation.y = 0.5
  shadowAll(diag, false, true)
  screen.castShadow = false
  world.add(diag)
  focus.diagnostic = new THREE.Vector3(-3.4, 1.42, -1.9)

  // body panel on a stand
  const panelGrp = new THREE.Group()
  const pg = new THREE.PlaneGeometry(1.2, 0.82, 90, 60)
  const pp = pg.attributes.position
  for (let i = 0; i < pp.count; i++) {
    const x = pp.getX(i)
    const y = pp.getY(i)
    const nx = x / 0.6
    const ny = y / 0.41
    let z = 0.1 * (1 - nx * nx) * 0.8 + 0.05 * (1 - ny * ny)
    z += 0.022 * Math.exp(-Math.pow((y - 0.07) / 0.035, 2))
    z -= 0.018 * Math.exp(-Math.pow((y + 0.2) / 0.05, 2)) * (0.6 + 0.4 * nx)
    pp.setZ(i, z)
  }
  pg.computeVertexNormals()
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0xe94a0e,
    metalness: 0.55,
    roughness: 0.3,
    clearcoat: 1,
    clearcoatRoughness: 0.035,
    normalMap: flakeNormal(512, 8, 0.22),
    normalScale: new THREE.Vector2(0.5, 0.5),
    side: THREE.DoubleSide,
  })
  paintMat.normalMap.repeat.set(5, 4)
  const panel = new THREE.Mesh(pg, paintMat)
  panel.position.set(0, 1.0, 0)
  panelGrp.add(panel)
  const standMat = new THREE.MeshStandardMaterial({ color: 0x2a2b2e, metalness: 0.9, roughness: 0.5 })
  for (const x of [-0.45, 0.45]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.1, 14), standMat)
    leg.position.set(x, 0.55, -0.1)
    leg.rotation.x = 0.08
    panelGrp.add(leg)
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.7), standMat)
    foot.position.set(x, 0.02, 0.05)
    panelGrp.add(foot)
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.0, 14).rotateZ(Math.PI / 2), standMat)
  bar.position.set(0, 0.62, -0.08)
  panelGrp.add(bar)
  panelGrp.position.set(-2.8, 0, 1.3)
  panelGrp.rotation.y = 0.75
  shadowAll(panelGrp, false, true)
  world.add(panelGrp)
  focus.carrosserie = new THREE.Vector3(-2.8, 1.02, 1.35)

  // ----- atmosphere
  const particles = dust(mobile ? 220 : 480)
  world.add(particles)
  scene.fog = new THREE.FogExp2(0x0b0a09, 0.038)
  // dust motes suspended inside the lamp beams
  const beamPts = beamDust(
    lamps.filter((l) => l.cone.parent).map((l, i) => {
      const h = l.spot.position.y
      return { x: l.spot.position.x, y: h, z: l.spot.position.z, h, r: Math.tan(l.key ? 0.52 : 0.62) * h, k: i }
    }),
    mobile ? 40 : 90,
  )
  world.add(beamPts)

  // monitor drawing
  let mt = 0
  const drawMonitor = (t) => {
    const g = mCtx
    const w = 1024
    const h = 640
    g.fillStyle = '#06080a'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#ff5a1f'
    g.fillRect(0, 0, w, 54)
    g.fillStyle = '#0b0b0b'
    g.font = '700 32px "IBM Plex Mono", monospace'
    g.fillText('ATELIER 225 · DIAG-OBD II', 22, 38)
    g.textAlign = 'right'
    g.fillText(new Date(Date.UTC(2026, 0, 1, 8, 0, 0) + t * 1000).toISOString().slice(11, 19), w - 22, 38)
    g.textAlign = 'left'
    const rows = [
      ['RPM', (780 + Math.sin(t * 1.3) * 40 + 20 * Math.sin(t * 7)).toFixed(0), 'tr/min'],
      ['ECT', (88 + Math.sin(t * 0.3) * 1.5).toFixed(1), '°C'],
      ['MAP', (34 + Math.sin(t * 0.9) * 2).toFixed(0), 'kPa'],
      ['STFT B1', (Math.sin(t * 0.7) * 4).toFixed(1), '%'],
      ['O2 B1S1', (0.45 + Math.sin(t * 5) * 0.35).toFixed(2), 'V'],
      ['VBAT', (13.9 + Math.sin(t) * 0.1).toFixed(2), 'V'],
    ]
    g.font = '600 30px "IBM Plex Mono", monospace'
    rows.forEach((r, i) => {
      const y = 108 + i * 50
      g.fillStyle = '#7d8790'
      g.fillText(r[0], 24, y)
      g.fillStyle = '#f4efe7'
      g.fillText(r[1], 220, y)
      g.fillStyle = '#ff5a1f'
      g.fillText(r[2], 360, y)
    })
    // waveform
    g.strokeStyle = '#ff5a1f'
    g.lineWidth = 3
    g.beginPath()
    for (let x = 0; x < 540; x += 3) {
      const y = 200 + Math.sin((x + t * 160) * 0.045) * 38 + Math.sin((x + t * 90) * 0.13) * 12
      x === 0 ? g.moveTo(480 + x, y) : g.lineTo(480 + x, y)
    }
    g.stroke()
    g.strokeStyle = 'rgba(255,255,255,0.12)'
    g.lineWidth = 1
    for (let i = 0; i < 6; i++) {
      g.beginPath()
      g.moveTo(480, 110 + i * 40)
      g.lineTo(1000, 110 + i * 40)
      g.stroke()
    }
    g.strokeStyle = '#3fb6a8'
    g.lineWidth = 2
    g.beginPath()
    for (let x = 0; x < 540; x += 3) {
      const y = 340 + Math.sin((x + t * 60) * 0.03) * 22
      x === 0 ? g.moveTo(480 + x, y) : g.lineTo(480 + x, y)
    }
    g.stroke()
    // DTC list
    g.fillStyle = '#10161a'
    g.fillRect(24, 430, w - 48, 180)
    g.font = '600 28px "IBM Plex Mono", monospace'
    const dtc = [['P0300', 'Ratés d\'allumage détectés', '#ff5a1f'], ['P0171', 'Mélange pauvre banc 1', '#ffb020'], ['C0035', 'Capteur vitesse roue AV-G', '#3fb6a8']]
    dtc.forEach((r, i) => {
      g.fillStyle = r[2]
      g.fillText(r[0], 44, 475 + i * 46)
      g.fillStyle = '#e8e3da'
      g.fillText(r[1], 190, 475 + i * 46)
    })
    g.fillStyle = (Math.floor(t * 2) % 2) ? '#ff5a1f' : 'transparent'
    g.fillRect(w - 70, 450, 22, 22)
    mTex.needsUpdate = true
  }
  drawMonitor(0)

  const update = (t, dt, state) => {
    mt += dt
    if (state.monitorLive && mt > 0.1) {
      mt = 0
      drawMonitor(t)
    }
    for (const l of lamps) l.cone.material.uniforms.uTime.value = t
    particles.material.uniforms.uTime.value = t
    beamPts.material.uniforms.uTime.value = t
    beamPts.material.uniforms.uI.value = 0.15 + 0.85 * (state?.power ?? 1)
  }

  return { world, lamps, accent, focus, focusLight, update, particles, wallStage: stage, hdr, ledMat }
}
