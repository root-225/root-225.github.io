import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { rng, canvasTex, shadowify, lerp } from './util.js'
import { makePlate, makeGlass, makeCandle, buildDish, quality } from './dishes.js'
import { makeBokeh, makeDust, makeFlames, makeSteam, makeGlow } from './fx.js'

export const TABLE_Y = 0.75

/** Stations: one lit "scene" per chapter, spread along the room. */
export const STATIONS = [
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(4.6, 0, -0.5),
  new THREE.Vector3(9.4, 0, 0),
  new THREE.Vector3(14.4, 0, -0.4),
  new THREE.Vector3(19.0, 0, 0.1),
  new THREE.Vector3(23.4, 0, -0.2),
]

export const MODELS = [
  'strawberry_chocolate_cake', 'carrot_cake', 'bananas', 'food_lime_01', 'lemon', 'food_avocado_01', 'food_lychee_01',
  'food_pomegranate_01', 'food_ginger_01', 'yellow_onion', 'ceramic_pot', 'brass_pot_02', 'carved_wooden_plate',
  'wooden_bowl_01', 'brass_goblets', 'brass_candleholders', 'wine_bottles_01', 'jug_01', 'dining_chair_02',
]

export const CAROUSEL_IDS = ['attieke', 'kedjenou', 'alloco', 'salade', 'fondant', 'carotte']

export async function loadAssets(manager, base) {
  const gl = new GLTFLoader(manager)
  gl.setMeshoptDecoder(MeshoptDecoder)
  const tl = new THREE.TextureLoader(manager)
  const models = {}
  const jobs = MODELS.map(async (n) => {
    const g = await gl.loadAsync(`${base}models/${n}.glb`)
    g.scene.traverse((o) => {
      if (o.isMesh && o.material.map) o.material.map.anisotropy = 8
    })
    models[n] = g.scene
  })
  const hdr = new HDRLoader(manager).loadAsync(`${base}hdri/env.hdr`)
  const tex = {}
  const texJob = (name, rep) => {
    const t = (k, srgb) => {
      const x = tl.load(`${base}tex/${name}_${k}.webp`)
      x.wrapS = x.wrapT = THREE.RepeatWrapping
      x.repeat.set(rep[0], rep[1])
      x.anisotropy = 8
      if (srgb) x.colorSpace = THREE.SRGBColorSpace
      return x
    }
    tex[name] = { map: t('diff', true), normalMap: t('nor'), arm: t('arm') }
  }
  texJob('dark_wood', [1.4, 1.4])
  texJob('marble_01', [1.2, 1.2])
  texJob('plank_flooring_04', [26, 10])
  const [env] = await Promise.all([hdr, ...jobs])
  return { models, env, tex }
}

function pbr(t, extra = {}) {
  return new THREE.MeshStandardMaterial({
    map: t.map,
    normalMap: t.normalMap,
    roughnessMap: t.arm,
    metalnessMap: t.arm,
    aoMap: t.arm,
    roughness: 1,
    metalness: 0,
    ...extra,
  })
}

function clonePbr(t, rep, extra) {
  const c = (x) => {
    const y = x.clone()
    y.repeat.set(rep[0], rep[1])
    y.needsUpdate = true
    return y
  }
  return pbr({ map: c(t.map), normalMap: c(t.normalMap), arm: c(t.arm) }, extra)
}

function fit(obj, size) {
  const b = new THREE.Box3().setFromObject(obj)
  const d = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z)
  obj.scale.multiplyScalar(size / d)
  return obj
}

function linenMaterial(color = 0xeadcc2) {
  const bump = canvasTex(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#808080'
      g.fillRect(0, 0, w, h)
      const r = rng(3)
      for (let i = 0; i < 700; i++) {
        g.fillStyle = `rgba(${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},.08)`
        g.fillRect(0, r() * h, w, 1 + r() * 1.5)
        g.fillRect(r() * w, 0, 1 + r() * 1.5, h)
      }
    },
    { srgb: false, repeat: [3, 3] },
  )
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.96, bumpMap: bump, bumpScale: 2.2, sheen: 0.25, sheenColor: new THREE.Color(0xb9a98c), sheenRoughness: 0.7, side: THREE.DoubleSide })
}

function napkin(color) {
  const geo = new THREE.PlaneGeometry(0.2, 0.15, 32, 24)
  const p = geo.attributes.position
  const r = rng(8)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const fold = Math.abs(Math.sin(x * 40)) * 0.0028 + Math.sin(y * 28 + 1) * 0.0016 + (r() - 0.5) * 0.0004
    p.setZ(i, fold + Math.max(0, 0.04 - Math.abs(y)) * 0.05)
  }
  geo.computeVertexNormals()
  const m = new THREE.Mesh(geo, linenMaterial(color))
  m.rotation.x = -Math.PI / 2
  m.position.y = 0.004
  m.castShadow = true
  m.receiveShadow = true
  return m
}

function signTexture() {
  return canvasTex(1536, 512, (g, w, h) => {
    g.fillStyle = '#120a06'
    g.fillRect(0, 0, w, h)
    const gr = g.createLinearGradient(0, 0, w, h)
    gr.addColorStop(0, '#6d4a1d')
    gr.addColorStop(0.5, '#e8c26e')
    gr.addColorStop(1, '#8a5f27')
    g.strokeStyle = gr
    g.lineWidth = 6
    g.strokeRect(24, 24, w - 48, h - 48)
    g.lineWidth = 2
    g.strokeRect(40, 40, w - 80, h - 80)
    g.fillStyle = gr
    g.textAlign = 'center'
    g.font = '500 200px "Cormorant Garamond", Georgia, serif'
    g.fillText('MAISON', w * 0.5, 235)
    g.font = 'italic 500 150px "Cormorant Garamond", Georgia, serif'
    g.fillText('Attiéké', w * 0.5, 375)
    g.font = '400 36px Jost, sans-serif'
    g.fillStyle = '#d6b273'
    g.fillText('· GASTRONOMIE IVOIRIENNE · COCODY ·', w * 0.5, 450)
  })
}

function reservedCard() {
  const tex = canvasTex(512, 320, (g, w, h) => {
    g.fillStyle = '#f2e6cf'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#b4883e'
    g.lineWidth = 3
    g.strokeRect(14, 14, w - 28, h - 28)
    g.fillStyle = '#4a2a14'
    g.textAlign = 'center'
    g.font = 'italic 500 78px "Cormorant Garamond", Georgia, serif'
    g.fillText('Réservé', w / 2, 140)
    g.font = '400 28px Jost, sans-serif'
    g.fillStyle = '#7a4a22'
    g.fillText('· TABLE 07 ·', w / 2, 200)
    g.font = 'italic 400 34px "Cormorant Garamond", Georgia, serif'
    g.fillText('Maison Attiéké', w / 2, 258)
  })
  const mat = new THREE.MeshStandardMaterial({ map: tex, color: 0xb8aa92, roughness: 0.85 })
  const g = new THREE.Group()
  const a = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.064, 0.002), mat)
  a.position.y = 0.032
  a.rotation.x = -0.18
  const b = a.clone()
  b.rotation.x = 0.18
  b.position.z = -0.022
  // tent card: two leaning panels
  a.position.z = 0.0
  g.add(a)
  shadowify(g)
  return g
}

export function buildWorld({ scene, assets, isMobile }) {
  const { models, tex } = assets
  const A = (n) => models[n].clone(true)
  const AN = (n, node) => {
    const o = models[n].getObjectByName(node).clone(true)
    o.position.set(0, 0, 0)
    return o
  }
  const root = new THREE.Group()
  scene.add(root)

  const woodDark = () => clonePbr(tex.dark_wood, [1.2, 1.2], { color: 0xcfc2b5 })
  const marble = () => clonePbr(tex.marble_01, [1, 1], { color: 0xdad4cc })
  const flames = []
  const candleAnchors = STATIONS.map(() => [])
  const hotspots = []
  const glows = []

  // ---------- Floor + back drop ----------
  const floorMat = pbr(tex.plank_flooring_04, { color: 0x6f625a })
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(64, 26), floorMat)
  floor.rotation.x = -Math.PI / 2
  floor.position.set(10, 0, -3)
  floor.receiveShadow = true
  root.add(floor)

  const back = new THREE.Mesh(
    new THREE.PlaneGeometry(64, 5),
    clonePbr(tex.dark_wood, [24, 2], { color: 0x4a3a30 }),
  )
  back.position.set(10, 2.5, -4.6)
  root.add(back)

  // ---------- helpers to dress tables ----------
  const place = (o, st, x, y, z, ry = 0, s = 1) => {
    o.position.set(STATIONS[st].x + x, y, STATIONS[st].z + z)
    o.rotation.y = ry
    if (s !== 1) o.scale.multiplyScalar(s)
    root.add(o)
    return o
  }

  function roundTable(st, r, material) {
    const g = new THREE.Group()
    const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.045, 96), material)
    top.position.y = TABLE_Y - 0.0225
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, TABLE_Y - 0.06, 32), new THREE.MeshStandardMaterial({ color: 0x120c09, roughness: 0.5, metalness: 0.4 }))
    stem.position.y = (TABLE_Y - 0.06) / 2 + 0.02
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.03, 48), new THREE.MeshStandardMaterial({ color: 0x120c09, roughness: 0.45, metalness: 0.5 }))
    foot.position.y = 0.015
    g.add(top, stem, foot)
    shadowify(g)
    return place(g, st, 0, 0, 0)
  }

  function candleStick(st, x, z, { holder = '01', candleH = 0.12, hy = 0 } = {}) {
    const g = new THREE.Group()
    const h = shadowify(AN('brass_candleholders', `brass_candleholder_${holder}`))
    g.add(h)
    const c = makeCandle({ h: candleH })
    c.position.y = hy
    g.add(c)
    place(g, st, x, TABLE_Y, z)
    const fp = new THREE.Vector3(STATIONS[st].x + x, TABLE_Y + hy + c.userData.flameY, STATIONS[st].z + z)
    flames.push(fp)
    candleAnchors[st].push(fp)
    return g
  }

  function tableCandle(st, x, z, h = 0.15) {
    const c = makeCandle({ h })
    const hold = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.036, 0.022, 32),
      new THREE.MeshStandardMaterial({ color: 0xb98a3a, metalness: 1, roughness: 0.32 }),
    )
    hold.position.y = 0.011
    c.position.y = 0.022
    const g = new THREE.Group()
    g.add(hold, c)
    shadowify(g)
    place(g, st, x, TABLE_Y, z)
    const fp = new THREE.Vector3(STATIONS[st].x + x, TABLE_Y + 0.022 + c.userData.flameY, STATIONS[st].z + z)
    flames.push(fp)
    candleAnchors[st].push(fp)
    return g
  }

  // ======================================================== S0  HERO
  roundTable(0, 0.62, woodDark())
  const heroDish = buildDish('attieke', A)
  place(heroDish, 0, 0.02, TABLE_Y, 0.1, 0.5, 1.12)
  tableCandle(0, -0.32, -0.15, 0.17)
  tableCandle(0, 0.34, -0.3, 0.12)
  place(makeGlass({ level: 0.12 }), 0, 0.3, TABLE_Y, -0.06)
  place(makeGlass({ level: 0.1 }), 0, 0.4, TABLE_Y, 0.12)
  const steam0 = makeSteam({ origin: new THREE.Vector3(STATIONS[0].x - 0.02, TABLE_Y + 0.07, STATIONS[0].z + 0.12), count: 9, radius: 0.04, rise: 0.22, size: 0.075, opacity: 0.22, seed: 3 })
  root.add(steam0)

  // ======================================================== S1  CHEF (market still life)
  {
    const st = 1
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.07, 0.9), clonePbr(tex.plank_flooring_04, [2, 1], { color: 0xb09a86 }))
    slab.position.y = TABLE_Y - 0.035
    const legs = new THREE.Group()
    for (const [x, z] of [[-0.78, -0.38], [0.78, -0.38], [-0.78, 0.38], [0.78, 0.38]]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.07, TABLE_Y - 0.07, 0.07), new THREE.MeshStandardMaterial({ color: 0x1a110c, roughness: 0.6 }))
      l.position.set(x, (TABLE_Y - 0.07) / 2, z)
      legs.add(l)
    }
    const g = new THREE.Group()
    g.add(slab, legs)
    shadowify(g)
    place(g, st, 0, 0, 0)
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.028, 0.56), marble())
    board.castShadow = true
    board.receiveShadow = true
    place(board, st, 0.02, TABLE_Y + 0.014, 0.04)
    const Y = TABLE_Y + 0.028
    const b = shadowify(AN('bananas', 'bananas_bunch'))
    place(b, st, -0.3, Y + 0.045, 0.05, 0.6, 1.0)
    for (const [x, z, ry] of [[0.08, 0.1, 0.4], [0.16, 0.0, 1.4], [0.02, -0.06, 2.4]]) place(shadowify(A('yellow_onion')), st, x, Y, z, ry, 1.0)
    const ginger = shadowify(A('food_ginger_01'))
    fit(ginger, 0.16)
    place(ginger, st, 0.3, Y + 0.0, 0.14, 0.9)
    const bowl = shadowify(A('wooden_bowl_01'))
    place(bowl, st, 0.36, Y, -0.13, 0.4, 1.0)
    for (const [x, y, z] of [[0.33, 0.045, -0.12], [0.4, 0.045, -0.1], [0.36, 0.06, -0.15]]) {
      place(shadowify(A('lemon')), st, x, Y + y, z, x * 20, 1.0)
    }
    place(shadowify(A('food_lime_01')), st, 0.16, Y, 0.22, 0.5, 1.15)
    place(shadowify(A('food_avocado_01')), st, -0.05, Y, 0.2, 0.2, 1.2).rotation.z = 0.0
    place(shadowify(A('food_avocado_01')), st, -0.14, Y, 0.16, 1.9, 1.15)
    place(shadowify(A('food_pomegranate_01')), st, 0.22, Y, 0.24, 0.9, 1.1)
    for (const [x, z] of [[-0.42, 0.22], [-0.46, 0.17], [-0.4, 0.14]]) place(shadowify(A('food_lychee_01')), st, x, Y, z, x * 30, 1.2)
    const jug = shadowify(A('jug_01'))
    place(jug, st, -0.06, Y, -0.28, 0.4, 1.3)
    const pot = shadowify(A('brass_pot_02'))
    place(pot, st, -0.48, Y, -0.22, 0.2, 1.0)
    tableCandle(st, 0.62, -0.2, 0.13)
    root.add(makeSteam({ origin: new THREE.Vector3(STATIONS[st].x - 0.48, Y + 0.1, STATIONS[st].z - 0.22), count: 7, radius: 0.04, rise: 0.25, size: 0.07, opacity: 0.16, seed: 9 }))
  }

  // ======================================================== S2  CARTE (carousel)
  const carousel = new THREE.Group()
  const items = []
  {
    const st = 2
    roundTable(st, 1.15, marble())
    place(carousel, st, 0, TABLE_Y, 0)
    // central candelabra
    const cn = new THREE.Group()
    cn.add(shadowify(AN('brass_candleholders', 'brass_candleholder_02')))
    const c1 = makeCandle({ h: 0.1 })
    c1.position.set(0, 0.325, 0)
    cn.add(c1)
    place(cn, st, 0, TABLE_Y, 0, 0, 0.8)
    const fp = new THREE.Vector3(STATIONS[st].x, TABLE_Y + 0.8 * 0.325 + 0.1 * 0.8 + 0.01, STATIONS[st].z)
    flames.push(fp)
    candleAnchors[st].push(fp)

    const R = 0.74
    CAROUSEL_IDS.forEach((id, i) => {
      const holder = new THREE.Group()
      const spin = new THREE.Group()
      const dish = buildDish(id, A)
      spin.add(dish)
      holder.add(spin)
      const a = (i / CAROUSEL_IDS.length) * Math.PI * 2
      holder.position.set(Math.sin(a) * R, 0, Math.cos(a) * R)
      holder.userData = { index: i, angle: a, spin, dish, id }
      const proxy = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.28, 16), new THREE.MeshBasicMaterial({ visible: false }))
      proxy.position.y = 0.12
      proxy.userData.itemIndex = i
      holder.add(proxy)
      carousel.add(holder)
      items.push(holder)
      if (dish.userData.steam) {
        const s = makeSteam({ origin: dish.userData.steam, count: 8, radius: 0.03, rise: 0.2, size: 0.06, opacity: 0.18, seed: 30 + i })
        spin.add(s)
        // keep steam upright / camera facing => it is a billboard already
      }
    })
    // side ambient candles on table edge
    tableCandle(st, -0.98, -0.3, 0.13)
    tableCandle(st, 0.98, -0.35, 0.16)
  }

  // ======================================================== S3  AMBIANCE
  {
    const st = 3
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.05, 0.98), woodDark())
    top.position.y = TABLE_Y - 0.025
    const g = new THREE.Group()
    g.add(top)
    for (const [x, z] of [[-0.9, -0.4], [0.9, -0.4], [-0.9, 0.4], [0.9, 0.4]]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.07, TABLE_Y - 0.05, 0.07), new THREE.MeshStandardMaterial({ color: 0x120c09, roughness: 0.45, metalness: 0.4 }))
      l.position.set(x, (TABLE_Y - 0.05) / 2, z)
      g.add(l)
    }
    shadowify(g)
    place(g, st, 0, 0, 0)
    // runner
    const run = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.32), linenMaterial(0x6b2a1c))
    run.rotation.x = -Math.PI / 2
    run.receiveShadow = true
    place(run, st, 0, TABLE_Y + 0.002, 0)
    // chairs: front of chair assumed to face -z in model space
    const chairOpts = [[-0.5, 0.78, Math.PI], [0.5, 0.78, Math.PI], [-0.5, -0.78, 0], [0.5, -0.78, 0]]
    chairOpts.forEach(([x, z, ry]) => {
      const c = shadowify(A('dining_chair_02'))
      place(c, st, x, 0, z, ry, 1)
    })
    // dishes
    const d1 = buildDish('attieke', A)
    place(d1, st, -0.55, TABLE_Y, 0.3, 0.2, 1)
    const d2 = buildDish('fondant', A)
    place(d2, st, 0.55, TABLE_Y, 0.3, -0.5, 1)
    const d3 = buildDish('carotte', A)
    place(d3, st, -0.55, TABLE_Y, -0.3, 3.3, 1)
    const d4 = makePlate({ color: 0xe9e1d3, rim: 0xb9904a })
    place(d4, st, 0.55, TABLE_Y, -0.3)
    place(napkin(0xd9c9ab), st, 0.8, TABLE_Y + 0.0, -0.3, 1.6)
    // glasses
    for (const [x, z, lv] of [[-0.3, 0.38, 0.115], [0.3, 0.38, 0.1], [-0.3, -0.38, 0.12], [0.8, 0.38, 0.0]]) {
      place(makeGlass({ level: lv, liquid: lv > 0 }), st, x, TABLE_Y, z)
    }
    // candles
    candleStick(st, -0.02, 0.1, { holder: '01', candleH: 0.1, hy: 0.345 })
    const cd = new THREE.Group()
    cd.add(shadowify(AN('brass_candleholders', 'brass_candleholder_02')))
    for (const x of [-0.088, 0.088]) {
      const c = makeCandle({ h: 0.09 })
      c.position.set(x, 0.3, 0)
      cd.add(c)
    }
    place(cd, st, 0.1, TABLE_Y, -0.1, 0.3, 0.9)
    for (const x of [-0.088, 0.088]) {
      const fp = new THREE.Vector3(STATIONS[st].x + 0.1 + x * 0.9 * Math.cos(0.3), TABLE_Y + 0.9 * 0.3 + 0.9 * 0.09 + 0.01, STATIONS[st].z - 0.1 - x * 0.9 * Math.sin(0.3))
      flames.push(fp)
      candleAnchors[st].push(fp)
    }
    // bottles + jug
    const bt = shadowify(AN('wine_bottles_01', 'wine_bottles_01_bordeaux'))
    place(bt, st, -0.85, TABLE_Y, 0.02, 0.4)
    const bt2 = shadowify(AN('wine_bottles_01', 'wine_bottles_01_alsace'))
    place(bt2, st, -0.76, TABLE_Y, -0.1, 0.9)
    place(shadowify(A('jug_01')), st, 0.78, TABLE_Y, 0.1, 0.5, 1.0)
    place(napkin(0xe9dcc3), st, 0.1, TABLE_Y, 0.4, 0.15)
  }

  // ======================================================== S4  RESERVATION
  {
    const st = 4
    roundTable(st, 0.58, woodDark())
    const p1 = makePlate({ color: 0xe9e1d3, rim: 0xcfa65e })
    place(p1, st, -0.12, TABLE_Y, 0.16, 0.2, 1.05)
    place(napkin(0x7a2e1d), st, -0.12, TABLE_Y + 0.0285, 0.16, 0.1, 0.8).position.y = TABLE_Y + 0.0285
    const p2 = makePlate({ color: 0xe9e1d3, rim: 0xcfa65e })
    place(p2, st, 0.2, TABLE_Y, 0.02, 0.5, 1.05)
    place(napkin(0x7a2e1d), st, 0.2, TABLE_Y + 0.0285, 0.02, -0.4, 0.8).position.y = TABLE_Y + 0.0285
    place(makeGlass({ level: 0.12 }), st, 0.05, TABLE_Y, -0.18)
    place(makeGlass({ level: 0.11 }), st, 0.2, TABLE_Y, -0.22)
    place(reservedCard(), st, -0.02, TABLE_Y, 0.02, -0.25, 1.2)
    tableCandle(st, -0.28, -0.12, 0.2)
    candleStick(st, 0.32, -0.2, { holder: '01', candleH: 0.1, hy: 0.345 })
    place(shadowify(AN('wine_bottles_01', 'wine_bottles_01_burgundy')), st, 0.42, TABLE_Y, 0.2, 0.6)
  }

  // ======================================================== S5  INFOS (bar + sign)
  {
    const st = 5
    const bx = STATIONS[st].x
    const bz = STATIONS[st].z
    const wall = new THREE.Mesh(new THREE.BoxGeometry(5.4, 3.0, 0.1), clonePbr(tex.dark_wood, [4, 2.2], { color: 0x6a5546 }))
    wall.position.set(bx, 1.5, bz - 1.35)
    wall.receiveShadow = true
    root.add(wall)
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.5), new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.55, metalness: 0.5, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 }))
    sign.position.set(bx, 1.95, bz - 1.29)
    root.add(sign)
    // counter
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.0, 0.6), new THREE.MeshStandardMaterial({ color: 0x1a110c, roughness: 0.4, metalness: 0.2 }))
    counter.position.set(bx, 0.5, bz - 0.55)
    counter.castShadow = true
    counter.receiveShadow = true
    root.add(counter)
    const cTop = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.06, 0.7), marble())
    cTop.position.set(bx, 1.03, bz - 0.55)
    cTop.castShadow = true
    cTop.receiveShadow = true
    root.add(cTop)
    // bottles on the counter
    const names = ['bordeaux', 'alsace', 'burgundy', 'champagne']
    names.forEach((n, i) => {
      const b = shadowify(AN('wine_bottles_01', `wine_bottles_01_${n}`))
      b.position.set(bx - 1.2 + i * 0.12, 1.06, bz - 0.7)
      root.add(b)
    })
    const gb = shadowify(AN('brass_goblets', 'brass_goblet_01'))
    gb.position.set(bx + 0.9, 1.06, bz - 0.5)
    root.add(gb)
    const gb2 = shadowify(AN('brass_goblets', 'brass_goblet_02'))
    gb2.position.set(bx + 1.1, 1.06, bz - 0.45)
    root.add(gb2)
    // shelf with bottles behind
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.035, 0.22), new THREE.MeshStandardMaterial({ color: 0x1a110c, roughness: 0.5 }))
    shelf.position.set(bx + 1.5, 1.7, bz - 1.2)
    root.add(shelf)
    for (let i = 0; i < 6; i++) {
      const b = shadowify(AN('wine_bottles_01', `wine_bottles_01_${names[i % 4]}`))
      b.position.set(bx + 0.8 + i * 0.25, 1.72, bz - 1.2)
      root.add(b)
    }
    // pendant bulbs
    for (let i = 0; i < 5; i++) {
      const x = bx - 1.9 + i * 0.95
      const y = 2.25 - (i % 2) * 0.18
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 3 - y, 6), new THREE.MeshBasicMaterial({ color: 0x0b0705 }))
      cord.position.set(x, y + (3 - y) / 2, bz - 0.9)
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.09, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0xb98a3a, metalness: 1, roughness: 0.35, side: THREE.DoubleSide }))
      cap.position.set(x, y + 0.02, bz - 0.9)
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.95, 0.45) }))
      bulb.position.set(x, y - 0.045, bz - 0.9)
      root.add(cord, cap, bulb)
      glows.push(new THREE.Vector3(x, y - 0.045, bz - 0.9))
    }
    // pendant light anchors for the rig
    candleAnchors[st].push(new THREE.Vector3(bx - 0.9, 2.1, bz - 0.9), new THREE.Vector3(bx + 0.95, 2.2, bz - 0.9))
    // counter candles
    for (const x of [-1.5, 0.3]) {
      const c = new THREE.Group()
      const hold = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.022, 32), new THREE.MeshStandardMaterial({ color: 0xb98a3a, metalness: 1, roughness: 0.32 }))
      hold.position.y = 0.011
      const cand = makeCandle({ h: 0.12 })
      cand.position.y = 0.022
      c.add(hold, cand)
      shadowify(c)
      c.position.set(bx + x, 1.06, bz - 0.4)
      root.add(c)
      const fp = new THREE.Vector3(bx + x, 1.06 + 0.022 + cand.userData.flameY, bz - 0.4)
      flames.push(fp)
    }
    // stools
    for (const x of [-0.9, 0.2, 1.2]) {
      const s = new THREE.Group()
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.18, 0.06, 32), new THREE.MeshStandardMaterial({ color: 0x5c2a1b, roughness: 0.55 }))
      seat.position.y = 0.72
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 8), new THREE.MeshStandardMaterial({ color: 0x120c09, metalness: 0.6, roughness: 0.4 }))
      leg.position.y = 0.35
      s.add(seat, leg)
      shadowify(s)
      s.position.set(bx + x, 0, bz + 0.2)
      root.add(s)
    }
  }

  // ---------- flames (billboards) ----------
  root.add(makeFlames(flames))
  root.add(makeGlow(glows, { size: 0.42, opacity: 0.55 }))

  // ---------- Ambient bokeh + dust ----------
  const bokeh = makeBokeh({
    count: isMobile ? 70 : 130,
    area: { x: [-4, 28], y: [0.6, 3.2], z: [-6.5, -3.2] },
    size: [0.14, 0.55],
    opacity: 0.55,
    seed: 17,
  })
  root.add(bokeh)
  const bokehNear = makeBokeh({
    count: isMobile ? 10 : 22,
    area: { x: [-3, 27], y: [0.2, 2.2], z: [0.6, 2.6] },
    size: [0.06, 0.16],
    opacity: 0.16,
    ring: 0.5,
    seed: 41,
    drift: 0.04,
  })
  root.add(bokehNear)
  const dust = makeDust({ count: isMobile ? 350 : 800, area: { x: [-2, 26], y: [0.78, 1.9], z: [-1.4, 1.2] }, seed: 4 })
  root.add(dust)

  // ---------- Hotspots in the ambiance scene ----------
  const hsTex = canvasTex(128, 128, (g, w, h) => {
    g.strokeStyle = 'rgba(255,226,170,.95)'
    g.lineWidth = 6
    g.beginPath()
    g.arc(w / 2, h / 2, 44, 0, 7)
    g.stroke()
    g.fillStyle = 'rgba(255,226,170,.95)'
    g.beginPath()
    g.arc(w / 2, h / 2, 14, 0, 7)
    g.fill()
  })
  const HS = [
    { key: 'bougie', pos: [0.1, TABLE_Y + 0.34, -0.1], title: 'Cire d’abeille de Korhogo', text: 'Nos bougies sont coulées à la main avec la cire de ruches du nord ivoirien. Une flamme chaude, sans parfum, pour laisser la parole aux plats.' },
    { key: 'verre', pos: [0.3, TABLE_Y + 0.16, 0.38], title: 'Bissap maison', text: 'Fleurs d’hibiscus infusées 12 heures, gingembre frais et zeste d’orange. Servi glacé dans un verre soufflé à la bouche.' },
    { key: 'table', pos: [0.55, TABLE_Y + 0.08, 0.3], title: 'Iroko massif', text: 'Tables en iroko de Côte d’Ivoire, huilées à la cire. Chaque cercle, chaque veine raconte une saison de forêt.' },
  ]
  HS.forEach((h, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: hsTex, transparent: true, depthTest: false, depthWrite: false, opacity: 0.0, fog: false }))
    s.position.set(STATIONS[3].x + h.pos[0], h.pos[1], STATIONS[3].z + h.pos[2])
    s.scale.setScalar(0.065)
    s.renderOrder = 30
    s.userData = { hotspot: h, i }
    root.add(s)
    hotspots.push(s)
  })

  return { root, carousel, items, hotspots, hotspotData: HS, candleAnchors, heroDish }
}
