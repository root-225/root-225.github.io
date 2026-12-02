// Lagune Motors — showroom 3D immersif (démo portfolio root225r01)
import * as THREE from 'three'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { createFloor } from './floor.js'
import { mountFilm } from '../_shared/film.js'
import { PAINTS, RIMS, SEATS, HOTSPOTS, BASE_PRICE, fcfa } from './config.js'

gsap.registerPlugin(ScrollTrigger)

/* ------------------------------------------------------------------ flags */
const qs = new URLSearchParams(location.search)
const PROMO = qs.get('autoplay') === '1'
const SKIP_INTRO = qs.get('intro') === '0'
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches
const COARSE = matchMedia('(pointer: coarse)').matches
const SMALL = Math.min(innerWidth, innerHeight) < 700 || /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent)
const LOW = SMALL // moins d'effets sur mobile
const DPR = Math.min(window.devicePixelRatio || 1, LOW ? 1.25 : 1.75)
const ASSET = '/demos-assets/automobile/'

if (PROMO) {
  document.body.classList.add('promo')
  document.documentElement.classList.add('promo')
}
document.body.classList.add('is-intro')
window.__ready = false
window.__tourDuration = 26.4

const $ = (s, el = document) => el.querySelector(s)
const $$ = (s, el = document) => [...el.querySelectorAll(s)]
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt))

/* --------------------------------------------------------------- renderer */
const canvas = $('#gl')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false })
renderer.setPixelRatio(DPR)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.12
// ombre de contact gérée dans le shader du sol (floor.js) : pas de shadow map inutile
renderer.shadowMap.enabled = false
renderer.shadowMap.type = THREE.PCFShadowMap

const BG = new THREE.Color('#061513')
const scene = new THREE.Scene()
scene.background = BG.clone()
scene.environmentIntensity = 1
scene.environmentRotation.y = 0.0

const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 120)

const size = { w: 1, h: 1 }
function measure() {
  size.w = canvas.clientWidth || innerWidth
  size.h = canvas.clientHeight || innerHeight
}
measure()

const rt = new THREE.WebGLRenderTarget(size.w * DPR, size.h * DPR, { type: THREE.HalfFloatType, samples: LOW ? 0 : 4 })
const composer = new EffectComposer(renderer, rt)
composer.setPixelRatio(DPR)
composer.addPass(new RenderPass(scene, camera))
const bloom = new UnrealBloomPass(new THREE.Vector2(size.w, size.h), 0.28, 0.7, 1.05)
composer.addPass(bloom)
composer.addPass(new OutputPass())
const finalPass = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uFade: { value: 0 },
    uNight: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uGrain: { value: LOW ? 0.02 : 0.03 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uFade, uNight, uGrain; uniform vec2 uRes; varying vec2 vUv;
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    void main(){
      vec2 c = vUv - 0.5;
      float d = length(c * vec2(uRes.x / uRes.y, 1.0));
      // léger aberration chromatique sur les bords
      vec2 off = c * 0.0018 * smoothstep(0.2, 0.9, d);
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      // halo lagune derrière la voiture
      float g = smoothstep(0.95, 0.0, length((vUv - vec2(0.5, 0.46)) * vec2(1.1, 1.5)));
      col += vec3(0.012, 0.062, 0.052) * g * (1.0 - uNight * 0.55);
      col *= 1.0 - smoothstep(0.42, 1.05, d) * 0.6;
      col += (hash(vUv * uRes + fract(uTime) * 91.7) - 0.5) * uGrain;
      gl_FragColor = vec4(col * uFade, 1.0);
    }`,
})
composer.addPass(finalPass)

/* ----------------------------------------------------------------- loader */
const loaderEl = $('#loader')
const loaderNum = $('#loader-num')
const loaderFill = $('#loader-fill')
const manager = new THREE.LoadingManager()
const PART = { glb: 2580420, hdr: 1597780, tex: 1268959 }
const loaded = { glb: 0, hdr: 0, tex: 0 }
let shown = 0
function overall() {
  return (loaded.glb + loaded.hdr + loaded.tex) / (PART.glb + PART.hdr + PART.tex)
}
function paintLoader(p) {
  const v = Math.round(clamp(p, 0, 1) * 100)
  loaderNum.textContent = v
  loaderFill.style.width = v + '%'
}
const loaderTick = () => {
  shown = Math.max(shown, Math.min(overall(), 0.99))
  paintLoader(shown)
}
const tickTimer = setInterval(loaderTick, 60)

const gltfLoader = new GLTFLoader(manager)
gltfLoader.setMeshoptDecoder(MeshoptDecoder)
const hdrLoader = new HDRLoader(manager)
const texLoader = new THREE.TextureLoader(manager)

const load = {
  gltf: new Promise((res, rej) =>
    gltfLoader.load(
      ASSET + 'car.glb',
      (g) => {
        loaded.glb = PART.glb
        res(g)
      },
      (e) => (loaded.glb = e.total ? (e.loaded / e.total) * PART.glb : e.loaded),
      rej,
    ),
  ),
  hdr: new Promise((res, rej) =>
    hdrLoader.load(
      ASSET + 'studio.hdr',
      (t) => {
        loaded.hdr = PART.hdr
        res(t)
      },
      (e) => (loaded.hdr = e.total ? (e.loaded / e.total) * PART.hdr : e.loaded),
      rej,
    ),
  ),
  albedo: new Promise((res, rej) =>
    texLoader.load(ASSET + 'floor_diff.jpg', (t) => ((loaded.tex += 676597), res(t)), undefined, rej),
  ),
  normal: new Promise((res, rej) =>
    texLoader.load(ASSET + 'floor_nor.jpg', (t) => ((loaded.tex += 592362), res(t)), undefined, rej),
  ),
}

/* ------------------------------------------------------------------ state */
const state = {
  paint: PAINTS[0],
  rim: RIMS[0],
  seat: SEATS[0],
  view: 'ext',
  lights: false,
  doors: false,
  night: 0,
}
const world = {
  car: null,
  paint1: null,
  paint2: null,
  rims: [],
  rimInner: [],
  seatMat: null,
  headMat: null,
  tailMats: [],
  wheels: [],
  doors: [],
  anchors: {},
  interior: { pos: new THREE.Vector3(0.35, 0.95, -0.2), look: new THREE.Vector3(0, 0.8, 1.5) },
  floor: null,
  beams: [],
  spots: [],
  key: null,
}
const Q = { level: 0, floorScale: 0.6, dpr: DPR }
const fx = { lights: 0, doors: 0, wheelSpeed: 0, wheelAngle: 0 }

/* ------------------------------------------------------------ build scene */
function pbrTune(mat) {
  mat.envMapIntensity = 1
}

function buildCar(gltf) {
  const car = gltf.scene
  world.car = car
  car.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(car)

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x0b1316,
    metalness: 0,
    roughness: 0.04,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    envMapIntensity: 1.6,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    side: THREE.FrontSide,
  })

  const byName = {}
  car.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = false
    o.receiveShadow = false
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    mats.forEach((m, i) => {
      byName[m.name] = m
      if (m.name === 'Glass') {
        o.castShadow = false
        o.renderOrder = 5
        if (Array.isArray(o.material)) o.material[i] = glass
        else o.material = glass
      }
      // retire les logos de marque présents dans les textures d'origine
      if (m.emissiveMap && m.emissiveMap.image && m.emissiveMap.image.width === 512 && m.emissiveMap.image.height === 128) {
        m.emissiveMap = null
        m.emissive.setRGB(0, 0, 0)
      }
    })
  })

  // peintures (clearcoat)
  world.paint1 = byName['Paint 1 Carmine']
  world.paint2 = byName['Paint 2 Carmine']
  ;[world.paint1, world.paint2].forEach((m) => {
    m.clearcoat = 1
    m.clearcoatRoughness = 0.035
    m.envMapIntensity = 1
  })

  // jantes
  world.rims = [byName['Rim2']]
  world.rimInner = [byName['Rim1']]
  // sellerie
  world.seatMat = byName['Interior 3 Carmine']
  // pneus : on retire les logos de la texture d'origine
  const tire = byName['Tireside']
  if (tire) {
    tire.map = null
    tire.color.set(0x161616)
    tire.roughness = 0.55
  }
  // plaque d'immatriculation fictive
  const lic = byName['License']
  if (lic) {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 128
    const g = c.getContext('2d')
    g.fillStyle = '#e9e4d4'
    g.fillRect(0, 0, 512, 128)
    g.fillStyle = '#17302b'
    g.fillRect(0, 0, 58, 128)
    g.fillStyle = '#e9e4d4'
    g.font = '700 26px sans-serif'
    g.fillText('CI', 14, 78)
    g.fillStyle = '#14100a'
    g.font = '700 74px sans-serif'
    g.fillText('0825 LM 01', 80, 92)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    lic.map = t
    lic.color.set(0xffffff)
    lic.needsUpdate = true
  }

  // phares / feux
  world.headMat = byName['Headlight']
  world.tailMats = [byName['Brakelight'], byName['Signallight']].filter(Boolean)

  // roues + portes
  ;['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'].forEach((n) => {
    const w = car.getObjectByName(n)
    if (w) world.wheels.push(w)
  })
  ;['BodyDoorLColor1', 'BodyDoorRColor1'].forEach((n) => {
    const d = car.getObjectByName(n)
    if (d) world.doors.push({ node: d, base: d.rotation.clone(), side: n.includes('DoorL') ? 1 : -1 })
  })

  // ancrages des points d'intérêt (coordonnées monde)
  const bx = (name) => {
    const o = car.getObjectByName(name)
    return o ? new THREE.Box3().setFromObject(o) : null
  }
  const ctr = (b) => b.getCenter(new THREE.Vector3())
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  const hood = bx('BodyHood')
  const eng = bx('Engine')
  const head = bx('BodyHeadlights')
  const seats = bx('InteriorSeatsColor1')
  const wFL = bx('WheelFrontLRim')
  const wFR = bx('WheelFrontRRim')
  const wheelL = wFL ? ctr(wFL) : V(1.0, 0.36, 1.35)
  const wheelR = wFR ? ctr(wFR) : V(-1.0, 0.36, 1.35)
  const hoodTop = hood ? hood.max.y : 0.9
  const engC = eng ? ctr(eng) : V(0, 0.5, 1.7)

  world.anchors = {
    moteur: [{ pos: V(engC.x, hoodTop + 0.02, engC.z + 0.15), normal: V(0, 1, 0.35), dist: 3.9, extra: V(0.25, 0.2, 0.9) }],
    jantes: [
      { pos: V(wheelL.x + 0.14, wheelL.y, wheelL.z), normal: V(1, 0, 0), dist: 3.3, extra: V(0, 0.12, 0.5) },
      { pos: V(wheelR.x - 0.14, wheelR.y, wheelR.z), normal: V(-1, 0, 0), dist: 3.3, extra: V(0, 0.12, 0.5) },
    ],
    interieur: [
      { pos: V(0.96, 0.86, seats ? ctr(seats).z : -0.3), normal: V(1, 0.15, 0), dist: 3.8, extra: V(0, 0.3, 0.2) },
      { pos: V(-0.96, 0.86, seats ? ctr(seats).z : -0.3), normal: V(-1, 0.15, 0), dist: 3.8, extra: V(0, 0.3, 0.2) },
    ],
    phares: head
      ? [
          { pos: V(head.max.x - 0.18, (head.min.y + head.max.y) / 2, head.max.z - 0.02), normal: V(0.55, 0, 1), dist: 3.1, extra: V(0.3, 0.1, 0) },
          { pos: V(head.min.x + 0.18, (head.min.y + head.max.y) / 2, head.max.z - 0.02), normal: V(-0.55, 0, 1), dist: 3.1, extra: V(-0.3, 0.1, 0) },
        ]
      : [{ pos: V(0.6, 0.62, 2.2), normal: V(0.5, 0, 1), dist: 2.1, extra: V(0, 0, 0) }],
  }

  // caméra intérieure : derrière le volant
  const steer = bx('InteriorSteeringWheel01') || bx('InteriorSteeringBase')
  if (steer) {
    const s = ctr(steer)
    // poste de conduite central : on regarde droit devant, légèrement vers le combiné
    world.interior.pos.set(s.x, s.y + 0.2, s.z - 0.6)
    world.interior.look.set(s.x, s.y + 0.02, s.z + 1.0)
  }

  // phares : lumière + faisceaux
  const hx = head ? [head.min.x + 0.2, head.max.x - 0.2] : [-0.62, 0.62]
  const hy = head ? (head.min.y + head.max.y) / 2 : 0.62
  const hz = head ? head.max.z - 0.05 : 2.2
  hx.forEach((x) => {
    const sp = new THREE.SpotLight(0xfff0d6, 0, 14, 0.55, 0.9, 1.6)
    sp.position.set(x, hy, hz)
    sp.target.position.set(x * 0.7, 0, hz + 6)
    scene.add(sp, sp.target)
    world.spots.push(sp)

    const beam = makeBeam()
    beam.position.set(x, hy, hz)
    beam.rotation.x = Math.PI / 2 + 0.07
    scene.add(beam)
    world.beams.push(beam)
  })

  scene.add(car)
}

function makeBeam() {
  const geo = new THREE.ConeGeometry(1.25, 7.5, 40, 1, true)
  geo.translate(0, -3.75, 0) // apex à l'origine, s'ouvre vers -Y
  geo.rotateX(Math.PI) // vers +Y (puis rotation.x -> +Z)
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uOp: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying float vT;
      void main(){
        vT = position.y / 7.5;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOp; varying vec3 vN; varying vec3 vV; varying float vT;
      void main(){
        float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.7);
        float a = f * pow(1.0 - clamp(vT, 0.0, 1.0), 2.2) * smoothstep(0.0, 0.05, vT) * uOp;
        gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * a, a);
      }`,
  })
  return new THREE.Mesh(geo, mat)
}

/* ---------------------------------------------------------- scene lights */
function buildLights() {
  const key = new THREE.DirectionalLight(0xfff3e2, 0.03) // quasi nul : sert uniquement aux ombres douces (l'éclairage vient du HDRI)
  key.position.set(3.5, 7.5, 4.5)
  key.castShadow = false
  key.shadow.mapSize.set(2048, 2048)
  const sc = key.shadow.camera
  sc.left = -4.2
  sc.right = 4.2
  sc.top = 4.2
  sc.bottom = -4.2
  sc.near = 1
  sc.far = 20
  key.shadow.bias = -0.0005
  key.shadow.normalBias = 0.02
  key.shadow.radius = 5
  scene.add(key)
  world.key = key

  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.42, transparent: true, depthWrite: false }))
  shadowPlane.rotation.x = -Math.PI / 2
  shadowPlane.position.y = 0.004
  shadowPlane.receiveShadow = true
  shadowPlane.visible = !LOW
  scene.add(shadowPlane)
}

/* ----------------------------------------------------------------- paints */
const paintCol = { c1: new THREE.Color(), c2: new THREE.Color(), m: 0.6, r: 0.27 }
function applyPaint(p, animate = true) {
  state.paint = p
  const c1 = new THREE.Color(p.hex)
  const c2 = new THREE.Color(p.accent)
  if (!animate || !world.paint1) {
    paintCol.c1.copy(c1)
    paintCol.c2.copy(c2)
    paintCol.m = p.metal
    paintCol.r = p.rough
    syncPaint()
    return
  }
  gsap.to(paintCol, { m: p.metal, r: p.rough, duration: 0.8, ease: 'power2.out', onUpdate: syncPaint })
  gsap.to(paintCol.c1, { r: c1.r, g: c1.g, b: c1.b, duration: 0.8, ease: 'power2.inOut' })
  gsap.to(paintCol.c2, { r: c2.r, g: c2.g, b: c2.b, duration: 0.8, ease: 'power2.inOut' })
}
function syncPaint() {
  if (!world.paint1) return
  world.paint1.color.copy(paintCol.c1)
  world.paint1.metalness = paintCol.m
  world.paint1.roughness = paintCol.r
  world.paint2.color.copy(paintCol.c2)
  world.paint2.metalness = 0.3
  world.paint2.roughness = 0.4
}

const rimCol = { f: new THREE.Color(), i: new THREE.Color(), m: 1, r: 0.1 }
function applyRim(r, animate = true) {
  state.rim = r
  const f = new THREE.Color(r.face)
  const i = new THREE.Color(r.inner)
  const sync = () => {
    world.rims.forEach((m) => {
      m.color.copy(rimCol.f)
      m.metalness = rimCol.m
      m.roughness = rimCol.r
    })
    world.rimInner.forEach((m) => m.color.copy(rimCol.i))
  }
  if (!animate || !world.rims.length) {
    rimCol.f.copy(f)
    rimCol.i.copy(i)
    rimCol.m = r.metal
    rimCol.r = r.rough
    sync()
    return
  }
  gsap.to(rimCol, { m: r.metal, r: r.rough, duration: 0.7, onUpdate: sync })
  gsap.to(rimCol.f, { r: f.r, g: f.g, b: f.b, duration: 0.7 })
  gsap.to(rimCol.i, { r: i.r, g: i.g, b: i.b, duration: 0.7 })
}

const seatCol = new THREE.Color()
function applySeat(s, animate = true) {
  state.seat = s
  const c = new THREE.Color(s.hex)
  if (!animate || !world.seatMat) {
    seatCol.copy(c)
    if (world.seatMat) world.seatMat.color.copy(seatCol)
    return
  }
  gsap.to(seatCol, { r: c.r, g: c.g, b: c.b, duration: 0.7, onUpdate: () => world.seatMat.color.copy(seatCol) })
}

/* ---------------------------------------------------------------- lights */
function setLights(on, immediate = false) {
  gsap.to(fx, { lights: on ? 1 : 0, duration: immediate ? 0 : on ? 0.6 : 0.8, ease: 'power2.out', overwrite: 'auto' })
}
function applyLights() {
  const a = fx.lights
  if (world.headMat) {
    world.headMat.emissive.setRGB(1, 0.9, 0.72)
    world.headMat.emissiveIntensity = a * 9
  }
  world.tailMats.forEach((m, i) => {
    m.emissive.setRGB(1, 0.04, 0.02)
    m.emissiveIntensity = a * (i === 0 ? 4 : 1.2)
  })
  world.spots.forEach((s) => (s.intensity = a * 160))
  world.beams.forEach((b) => (b.material.uniforms.uOp.value = a * (0.1 + state.night * 0.2)))
  if (world.floor) world.floor.userData.uniforms.uHead.value = a * (0.45 + state.night * 0.35)
  bloom.strength = 0.26 + a * 0.2 + state.night * 0.12
}
function effectiveLights() {
  return state.lights || state.night > 0.5
}

/* ---------------------------------------------------------------- doors */
function setDoors(open) {
  state.doors = open
  world.doors.forEach((d) => {
    gsap.to(d.node.rotation, { z: d.base.z + (open ? d.side * 0.95 : 0), duration: 1.1, ease: 'power3.inOut' })
  })
}

/* ---------------------------------------------------------- camera rig */
const rig = { az: 0.62, el: 0.13, r: 7.6, fov: 30, ty: 0.5, sx: 0, sy: 0, night: 0 }
const user = { yaw: 0, pitch: 0, vy: 0, vp: 0, idle: 0, dragging: false }
const inUser = { yaw: 0, pitch: 0 }
const view = { interior: 0 }
const focus = { k: 0, id: null, pos: new THREE.Vector3(), look: new THREE.Vector3(), sx: 0, sy: 0 }
const intro = { k: 1 }

const aspect = () => size.w / size.h
const isPortrait = () => aspect() < 1.05

function poses() {
  const p = isPortrait()
  const up = p ? 0.2 : 0
  const base = [
    { az: 0.62, el: 0.12, r: 8.9, fov: 30, ty: 0.55, sx: p ? 0 : 0.19, sy: p ? 0.02 : -0.13, night: 0 },
    { az: 1.5, el: 0.06, r: 9.9, fov: 30, ty: 0.55, sx: p ? 0 : 0.25, sy: up, night: 0 },
    { az: -0.62, el: 0.035, r: 7.9, fov: 36, ty: 0.5, sx: p ? 0 : -0.27, sy: p ? up + 0.01 : -0.04, night: 0 },
    { az: 0.85, el: 0.15, r: 9.4, fov: 30, ty: 0.5, sx: p ? 0 : -0.16, sy: p ? up + 0.04 : 0, night: 0 },
    { az: 2.5, el: 0.12, r: 8.4, fov: 30, ty: 0.5, sx: p ? 0 : 0.22, sy: p ? up + 0.08 : 0, night: 0 },
    { az: -0.28, el: 0.09, r: 9.0, fov: 30, ty: 0.5, sx: 0, sy: p ? 0.2 : 0.16, night: 1 },
  ]
  return base
}

const sectionEls = $$('.sec')
let offsets = []
let maxScroll = 1
function measureSections() {
  maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight)
  offsets = sectionEls.map((s) => Math.min(s.offsetTop, maxScroll))
  // la caméra reste sur la pose « héros » pendant le film épinglé, puis glisse vers « design »
  if (filmST && offsets.length > 1) offsets[0] = Math.min(Math.max(0, filmST.end), offsets[1] - 1)
}
let filmST = null
let filmCover = false

let scrollPx = 0
let sScroll = 0
let scrollVel = 0
let activeIdx = 0
const interiorPose = { pos: new THREE.Vector3(), look: new THREE.Vector3() }
const tmp = { pos: new THREE.Vector3(), look: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() }

function samplePoseFromScroll(s) {
  const P = poses()
  let i = 0
  for (let k = 0; k < offsets.length; k++) if (s >= offsets[k] - 1) i = k
  const j = Math.min(i + 1, P.length - 1)
  const span = Math.max(1, offsets[j] - offsets[i])
  let u = i === j ? 0 : clamp((s - offsets[i]) / span, 0, 1)
  u = smooth(0.08, 0.92, u)
  const a = P[i]
  const b = P[j]
  const out = {}
  for (const k of Object.keys(a)) out[k] = lerp(a[k], b[k], u)
  out.i = i
  return out
}

function fitR() {
  const a = aspect()
  return a >= 1.45 ? 1 : 1 + (1.45 / Math.max(a, 0.3) - 1) * 0.58
}

function updateCamera(dt, t) {
  // scroll doux
  sScroll = damp(sScroll, scrollPx, REDUCED ? 30 : 5.5, dt)
  const sp = samplePoseFromScroll(sScroll)
  rig.az = sp.az
  rig.el = sp.el
  rig.r = sp.r
  rig.fov = sp.fov
  rig.ty = sp.ty
  rig.sx = sp.sx
  rig.sy = sp.sy
  rig.night = sp.night

  const idleDrift = REDUCED ? 0 : Math.sin(t * 0.22) * 0.02
  const az = rig.az + user.yaw + idleDrift + (1 - intro.k) * 0
  const el = clamp(rig.el + user.pitch, 0.015, 1.1)
  const rr = rig.r * fitR()
  tmp.look.set(0, rig.ty, 0)
  tmp.pos.set(rr * Math.cos(el) * Math.sin(az), tmp.look.y + rr * Math.sin(el), rr * Math.cos(el) * Math.cos(az))
  let fov = rig.fov
  let sx = rig.sx
  let sy = rig.sy

  // intro : travelling d'ouverture
  if (intro.k < 1) {
    const k = intro.k
    const e = 1 - k
    tmp.pos.set(
      rr * Math.cos(el + 0.01) * Math.sin(az - 1.35 * e),
      tmp.look.y + rr * Math.sin(el) + 0.3 * e,
      rr * Math.cos(el) * Math.cos(az - 1.35 * e),
    )
    tmp.pos.sub(tmp.look).multiplyScalar(1 + 0.55 * e).add(tmp.look)
    fov = lerp(24, fov, k)
    tmp.pos.y -= 0.35 * e
  }

  // vue intérieure
  if (view.interior > 0.001) {
    const k = view.interior
    const yaw = inUser.yaw
    const pit = inUser.pitch
    interiorPose.pos.copy(world.interior.pos)
    tmp.a.copy(world.interior.look).sub(interiorPose.pos)
    // applique le regard libre (drag)
    const len = tmp.a.length()
    const base = Math.atan2(tmp.a.x, tmp.a.z)
    const ph = Math.asin(clamp(tmp.a.y / len, -1, 1))
    const A = base + yaw
    const Pp = ph + pit
    interiorPose.look.set(
      interiorPose.pos.x + len * Math.cos(Pp) * Math.sin(A),
      interiorPose.pos.y + len * Math.sin(Pp),
      interiorPose.pos.z + len * Math.cos(Pp) * Math.cos(A),
    )
    const e = k * k * (3 - 2 * k)
    tmp.pos.lerp(interiorPose.pos, e)
    tmp.look.lerp(interiorPose.look, e)
    fov = lerp(fov, 64, e)
    sx = lerp(sx, 0, e)
    sy = lerp(sy, 0, e)
  }

  // focus sur un point d'intérêt
  if (focus.k > 0.001) {
    const e = focus.k * focus.k * (3 - 2 * focus.k)
    tmp.pos.lerp(focus.pos, e)
    tmp.look.lerp(focus.look, e)
    fov = lerp(fov, 34, e)
    sx = lerp(sx, focus.sx, e)
    sy = lerp(sy, focus.sy, e)
  }

  camera.position.copy(tmp.pos)
  camera.lookAt(tmp.look)
  camera.fov = fov
  camera.near = view.interior > 0.5 ? 0.03 : 0.1
  if (Math.abs(sx) + Math.abs(sy) > 0.0005) camera.setViewOffset(size.w, size.h, -sx * size.w, sy * size.h, size.w, size.h)
  else camera.clearViewOffset()
  camera.aspect = size.w / size.h
  camera.updateProjectionMatrix()
  return sp
}

/* ---------------------------------------------------------- hotspots UI */
const hsLayer = $('#hotspots')
const card = $('#spec-card')
const hs = {}
HOTSPOTS.forEach((h) => {
  const b = document.createElement('button')
  b.className = 'hotspot'
  b.type = 'button'
  b.setAttribute('aria-label', `${h.label} — voir la fiche`)
  b.innerHTML = `<span class="ring"></span><span class="dot"></span><span class="label">${h.label}</span>`
  b.addEventListener('click', () => openHotspot(h.id))
  hsLayer.appendChild(b)
  hs[h.id] = { el: b, data: h, best: 0, vis: false }
})
let hotspotsOn = false
const camDir = new THREE.Vector3()
const proj = new THREE.Vector3()

function bestAnchor(id) {
  const list = world.anchors[id]
  if (!list) return null
  camera.getWorldPosition(camDir)
  let best = null
  let score = -9
  list.forEach((a) => {
    const d = tmp.c.copy(camDir).sub(a.pos).normalize()
    const s = d.dot(tmp.b.copy(a.normal).normalize())
    if (s > score) {
      score = s
      best = a
    }
  })
  return { a: best, score }
}

function updateHotspots() {
  const show = hotspotsOn && view.interior < 0.05 && intro.k >= 1
  for (const id in hs) {
    const o = hs[id]
    const r = show ? bestAnchor(id) : null
    let vis = false
    if (r && r.a && r.score > 0.12) {
      proj.copy(r.a.pos).project(camera)
      if (proj.z < 1 && Math.abs(proj.x) < 1.02 && Math.abs(proj.y) < 1.02) {
        const x = (proj.x * 0.5 + 0.5) * size.w
        const y = (-proj.y * 0.5 + 0.5) * size.h
        o.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
        vis = true
      }
    }
    if (vis !== o.vis) {
      o.vis = vis
      o.el.classList.toggle('show', vis)
      o.el.tabIndex = vis ? 0 : -1
    }
  }
}

let openId = null
function openHotspot(id) {
  if (openId === id) return closeCard()
  const o = hs[id]
  if (!o) return
  if (view.interior > 0.5 && id !== 'interieur') setView('ext')
  openId = id
  document.body.classList.add('focus-mode')
  for (const k in hs) hs[k].el.classList.toggle('active', k === id)

  const h = o.data
  $('#spec-kicker').textContent = `Kora GT · ${h.label}`
  $('#spec-title').textContent = h.title
  $('#spec-text').textContent = h.text
  $('#spec-list').innerHTML = h.specs.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')

  // pose caméra
  if (id === 'interieur') {
    setView('int')
  } else {
    const r = bestAnchor(id)
    const a = r.a
    tmp.a.copy(a.normal).normalize().add(a.extra.clone().multiplyScalar(0.6)).normalize().multiplyScalar(a.dist)
    focus.look.copy(a.pos)
    focus.pos.copy(a.pos).add(tmp.a)
    focus.pos.y = Math.max(focus.pos.y, a.pos.y + 0.05)
    focus.sx = isPortrait() ? 0 : -0.17
    focus.sy = isPortrait() ? 0.2 : 0
    gsap.to(focus, { k: 1, duration: 1.3, ease: 'power2.inOut', overwrite: 'auto' })
  }

  // position de la fiche
  card.hidden = false
  card.classList.remove('in')
  if (isPortrait()) {
    card.style.left = '16px'
    card.style.right = '16px'
    card.style.width = 'auto'
    card.style.top = 'auto'
    card.style.bottom = '16px'
  } else {
    card.style.width = ''
    card.style.right = 'auto'
    card.style.bottom = 'auto'
    card.style.left = Math.round(size.w * 0.6) + 'px'
    card.style.top = Math.round(size.h * 0.5 - 150) + 'px'
  }
  gsap.delayedCall(id === 'interieur' ? 1.6 : 0.9, () => openId === id && card.classList.add('in'))
}
function closeCard() {
  if (!openId) return
  const wasInterior = openId === 'interieur'
  openId = null
  document.body.classList.remove('focus-mode')
  for (const k in hs) hs[k].el.classList.remove('active')
  card.classList.remove('in')
  setTimeout(() => !openId && (card.hidden = true), 380)
  gsap.to(focus, { k: 0, duration: 1.1, ease: 'power2.inOut', overwrite: 'auto' })
  if (wasInterior && state.view === 'int') setView('ext')
}
$('.spec-close').addEventListener('click', closeCard)
window.addEventListener('keydown', (e) => e.key === 'Escape' && closeCard())

/* --------------------------------------------------------------- views */
let viewTl = null
function setView(v) {
  if (state.view === v) return
  state.view = v
  $$('#view-seg button').forEach((b) => b.classList.toggle('on', b.dataset.view === v))
  if (viewTl) viewTl.kill()
  viewTl = gsap.timeline()
  if (v === 'int') {
    // on s'avance vers l'avant avant de plonger dans l'habitacle
    viewTl.to(user, { yaw: 0, pitch: 0, duration: 0.6, ease: 'power2.inOut' }, 0)
    viewTl.to(view, { interior: 1, duration: 1.5, ease: 'power2.inOut' }, 0.35)
    gsap.to(focus, { k: 0, duration: 0.6, overwrite: 'auto' })
    inUser.yaw = 0
    inUser.pitch = 0
    $('#hint-text').textContent = 'Glissez pour regarder autour de vous'
  } else {
    viewTl.to(view, { interior: 0, duration: 1.2, ease: 'power2.inOut' }, 0)
    $('#hint-text').textContent = 'Glissez pour tourner autour de la voiture'
  }
}

/* ------------------------------------------------------- pointer / drag */
const drag = { down: false, x: 0, y: 0, sx: 0, sy: 0, t: 0, moved: false, id: null }
canvas.addEventListener('pointerdown', (e) => {
  drag.down = true
  drag.x = drag.sx = e.clientX
  drag.y = drag.sy = e.clientY
  drag.t = performance.now()
  drag.moved = false
  drag.id = e.pointerId
  user.dragging = true
  user.vy = user.vp = 0
  canvas.classList.add('dragging')
  try {
    canvas.setPointerCapture(e.pointerId)
  } catch {}
})
canvas.addEventListener('pointermove', (e) => {
  mouse.x = (e.clientX / size.w) * 2 - 1
  mouse.y = (e.clientY / size.h) * 2 - 1
  if (!drag.down) return
  const dx = e.clientX - drag.x
  const dy = e.clientY - drag.y
  drag.x = e.clientX
  drag.y = e.clientY
  if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) {
    if (!drag.moved) {
      drag.moved = true
      if (openId && openId !== 'interieur') closeCard()
      document.body.classList.add('touched')
    }
  }
  if (view.interior > 0.5) {
    inUser.yaw = clamp(inUser.yaw - dx * 0.005, -1.7, 1.7)
    inUser.pitch = clamp(inUser.pitch - dy * 0.003, -0.5, 0.5)
  } else {
    user.vy = -dx * 0.0055
    user.vp = dy * 0.0035
    user.yaw += user.vy
    user.pitch = clamp(user.pitch + user.vp, -0.12, 0.55)
  }
  user.idle = 0
})
function endDrag(e) {
  if (!drag.down) return
  drag.down = false
  user.dragging = false
  canvas.classList.remove('dragging')
  if (!drag.moved && performance.now() - drag.t < 450) pickCar(e.clientX, e.clientY)
}
canvas.addEventListener('pointerup', endDrag)
canvas.addEventListener('pointercancel', endDrag)
const mouse = { x: 0, y: 0, px: 0, py: 0 }

// Raycast : un clic sur une zone de la voiture ouvre la fiche correspondante
const ray = new THREE.Raycaster()
function pickCar(cx, cy) {
  if (!world.car || view.interior > 0.5 || intro.k < 1) return
  const ndc = new THREE.Vector2((cx / size.w) * 2 - 1, -(cy / size.h) * 2 + 1)
  ray.setFromCamera(ndc, camera)
  const hits = ray.intersectObject(world.car, true)
  for (const h of hits) {
    let n = h.object
    let id = null
    while (n && !id) {
      const nm = n.name || ''
      if (/Headlight/i.test(nm)) id = 'phares'
      else if (/Wheel|Rim|Brake|Tire/i.test(nm)) id = 'jantes'
      else if (/Hood|Engine/i.test(nm)) id = 'moteur'
      else if (/Interior|Windshield|Window|Seat|Rearwindow/i.test(nm)) id = 'interieur'
      n = n.parent
    }
    if (id) return openHotspot(id)
    break // carrosserie : rien à ouvrir
  }
}

/* --------------------------------------------------------- config UI */
const priceEl = $('#price')
const priceState = { v: BASE_PRICE }
function total() {
  return BASE_PRICE + state.paint.price + state.rim.price + state.seat.price
}
function refreshPrice() {
  gsap.to(priceState, { v: total(), duration: 0.7, ease: 'power2.out', onUpdate: () => (priceEl.textContent = fcfa(priceState.v)) })
  $('#cfg-recap').textContent = `Configuration : ${state.paint.name} · Jantes ${state.rim.name.toLowerCase()} · Sellerie ${state.seat.name.toLowerCase()} — ${fcfa(total())}`
}
function buildConfigUI() {
  const mk = (host, items, cls, onPick, labelKey = 'name') => {
    const el = $(host)
    items.forEach((it, i) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.setAttribute('role', 'radio')
      b.setAttribute('aria-checked', i === 0 ? 'true' : 'false')
      b.setAttribute('aria-label', it.name)
      if (cls === 'sw') {
        b.className = 'sw'
        b.style.setProperty('--c', it.hex)
      } else {
        b.className = 'chip'
        b.innerHTML = `<i style="--c:${it.face}"></i>${it.name}`
      }
      b.addEventListener('click', () => {
        $$('button', el).forEach((x) => x.setAttribute('aria-checked', 'false'))
        b.setAttribute('aria-checked', 'true')
        onPick(it)
      })
      el.appendChild(b)
    })
  }
  mk('#paints', PAINTS, 'sw', (p) => {
    $('#paint-name').textContent = p.name
    applyPaint(p)
    refreshPrice()
  })
  mk('#rims', RIMS, 'chip', (r) => {
    $('#rim-name').textContent = r.name
    applyRim(r)
    refreshPrice()
  })
  mk('#seats', SEATS, 'sw', (s) => {
    $('#seat-name').textContent = s.name
    applySeat(s)
    refreshPrice()
  })
  $$('#view-seg button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)))
  const tl = $('#t-lights')
  tl.addEventListener('click', () => {
    state.lights = !state.lights
    tl.setAttribute('aria-pressed', String(state.lights))
    setLights(effectiveLights())
  })
  const td = $('#t-doors')
  td.addEventListener('click', () => {
    td.setAttribute('aria-pressed', String(!state.doors))
    setDoors(!state.doors)
  })
}

/* ---------------------------------------------------------- form */
function buildForm() {
  const f = $('#essai-form')
  const d = f.elements.date
  const today = new Date()
  d.min = today.toISOString().slice(0, 10)
  f.addEventListener('submit', (e) => {
    e.preventDefault()
    let ok = true
    ;['nom', 'tel', 'date', 'creneau'].forEach((n) => {
      const el = f.elements[n]
      const bad = !el.value.trim() || (n === 'tel' && !/^[+\d][\d\s().-]{7,}$/.test(el.value.trim()))
      el.classList.toggle('bad', bad)
      if (bad) ok = false
    })
    if (!ok) return
    const ref = 'LM-' + Math.floor(1000 + Math.random() * 9000)
    const prenom = f.elements.nom.value.trim().split(/\s+/)[0]
    $('#ok-title').textContent = `Merci ${prenom} !`
    $('#ok-text').textContent = `Votre essai de la Kora GT (${f.elements.type.value}) est préréservé le ${new Date(f.elements.date.value).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} à ${f.elements.creneau.value}. Référence ${ref}. Un conseiller vous rappelle sous 2 heures. (Démonstration : rien n’a été envoyé.)`
    f.hidden = true
    $('#form-ok').hidden = false
  })
  $('#ok-reset').addEventListener('click', () => {
    f.reset()
    f.hidden = false
    $('#form-ok').hidden = true
  })
  f.addEventListener('input', (e) => e.target.classList.remove('bad'))
}

/* ------------------------------------------------------ scroll / nav */
let lenis = null
function setupScroll() {
  if (!REDUCED && !PROMO) {
    lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.95, smoothWheel: true })
    lenis.on('scroll', ScrollTrigger.update)
    gsap.ticker.add((time) => lenis.raf(time * 1000))
    gsap.ticker.lagSmoothing(0)
  }
  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate: (self) => {
      scrollPx = self.scroll()
    },
  })
  scrollPx = window.scrollY
  sScroll = scrollPx

  // compteurs
  $$('.stats').forEach((st) => {
    ScrollTrigger.create({
      trigger: st,
      start: 'top 82%',
      end: 'bottom 10%',
      onEnter: () => runCounters(st),
      onEnterBack: () => runCounters(st),
      onLeave: () => resetCounters(st),
      onLeaveBack: () => resetCounters(st),
    })
  })

  $$('a[href^="#"]').forEach((a) =>
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href')
      const el = id === '#' ? null : $(id)
      if (!el) return
      e.preventDefault()
      closeCard()
      if (lenis) lenis.scrollTo(el, { duration: 1.8, easing: (t) => 1 - Math.pow(1 - t, 4) })
      else window.scrollTo({ top: el.offsetTop, behavior: REDUCED ? 'auto' : 'smooth' })
    }),
  )
}
function runCounters(st) {
  st.classList.add('in')
  $$('[data-count]', st).forEach((el, i) => {
    const to = parseFloat(el.dataset.count)
    const dec = parseInt(el.dataset.dec || '0', 10)
    const o = { v: 0 }
    gsap.to(o, {
      v: to,
      duration: REDUCED ? 0.01 : 2.1,
      delay: i * 0.12,
      ease: 'power3.out',
      overwrite: true,
      onUpdate: () => (el.textContent = o.v.toFixed(dec).replace('.', ',')),
    })
  })
}
function resetCounters(st) {
  st.classList.remove('in')
  $$('[data-count]', st).forEach((el) => {
    gsap.killTweensOf(el)
    el.textContent = '0'
  })
}

const navLinks = $$('.nav-links a')
const dots = $$('#dots li')
const hint = $('#hint')
function updateSectionState() {
  const mid = scrollPx + innerHeight * 0.5
  let idx = 0
  offsets.forEach((o, i) => {
    const s = sectionEls[i]
    if (mid >= s.offsetTop) idx = i
  })
  if (idx !== activeIdx || !updateSectionState.done) {
    activeIdx = idx
    updateSectionState.done = true
    dots.forEach((d, i) => d.classList.toggle('on', i === idx))
    const map = { 1: '#design', 2: '#performance', 3: '#configurateur', 4: '#essai', 5: '#contact' }
    navLinks.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === map[idx]))
    hotspotsOn = idx === 1 || idx === 3
    if (!hotspotsOn && openId && openId !== 'interieur') closeCard()
    if (idx !== 3 && state.view === 'int' && openId !== 'interieur') setView('ext')
    const showHint = (idx === 0 || (idx === 3 && !isPortrait())) && !document.body.classList.contains('touched')
    hint.classList.toggle('show', showHint && !intro.running && !PROMO)
  }
}

/* ------------------------------------------------------------ resize */
let lastW = 0
function onResize() {
  measure()
  const w = size.w
  const h = size.h
  if (!w || !h) return
  renderer.setSize(w, h, false)
  composer.setSize(w, h)
  finalPass.uniforms.uRes.value.set(w * Q.dpr, h * Q.dpr)
  if (world.floor && world.floor.getRenderTarget) {
    world.floor.getRenderTarget().setSize(Math.round(w * Q.dpr * Q.floorScale), Math.round(h * Q.dpr * Q.floorScale))
  }
  measureSections()
  ScrollTrigger.refresh()
  lastW = w
}
let rsTimer
window.addEventListener('resize', () => {
  clearTimeout(rsTimer)
  rsTimer = setTimeout(() => {
    // sur mobile, la barre d'adresse fait varier la hauteur : on ignore ces micro-changements
    if (LOW && Math.abs(canvas.clientWidth - lastW) < 2) return
    onResize()
  }, 120)
})

/* ------------------------------------------------------ qualité adaptative */
// Si la machine peine (iGPU, vieux mobile), on dégrade par paliers : MSAA, reflet du sol, bloom, résolution.
function applyQuality(level) {
  Q.level = level
  if (level >= 1) {
    Q.floorScale = 0.45
    Q.dpr = Math.max(0.85, DPR * 0.85)
  }
  if (level >= 2) {
    Q.floorScale = 0.35
    Q.dpr = Math.max(0.75, DPR * 0.72)
    bloom.enabled = false
  }
  renderer.setPixelRatio(Q.dpr)
  composer.setPixelRatio(Q.dpr)
  finalPass.uniforms.uGrain.value = 0.02
  onResize()
}
const perf = { n: 0, sum: 0, warm: 0 }
function watchPerf(rawDt) {
  if (Q.level >= 2 || Q.locked) return
  if (++perf.warm < 45) return // laisse passer la compilation des shaders
  perf.n++
  perf.sum += rawDt
  if (perf.n >= 30) {
    const avg = perf.sum / perf.n
    perf.n = 0
    perf.sum = 0
    if (avg > (Q.level === 0 ? 0.05 : 0.07)) applyQuality(Q.level + 1)
    else Q.stable = (Q.stable || 0) + 1
  }
}

/* -------------------------------------------------------------- loop */
const clock = new THREE.Timer()
let tAcc = 0
let firstFrame = false
function frame() {
  if (document.hidden) return
  clock.update()
  const rawDt = clock.getDelta()
  const dt = Math.min(rawDt, 0.05)
  tAcc += dt
  if (firstFrame && !filmCover) watchPerf(rawDt)

  // vélocité de scroll -> rotation des roues
  const sv = (scrollPx - frame.lastScroll || 0) / Math.max(dt, 0.001)
  frame.lastScroll = scrollPx
  scrollVel = damp(scrollVel, sv, 6, dt)

  // inertie et retour de la rotation utilisateur
  if (!user.dragging) {
    user.yaw += user.vy
    user.pitch = clamp(user.pitch + user.vp, -0.12, 0.55)
    user.vy *= Math.exp(-dt * 3.2)
    user.vp *= Math.exp(-dt * 3.2)
    user.idle += dt
    if (activeIdx === 3 && state.view === 'ext' && user.idle > 3.5 && !REDUCED && !PROMO) user.yaw += dt * 0.16 // plateau tournant
    else if (user.idle > 1.4 || activeIdx !== 3) {
      user.yaw = damp(user.yaw, Math.round(user.yaw / (Math.PI * 2)) * Math.PI * 2, 1.4, dt)
      user.pitch = damp(user.pitch, 0, 1.6, dt)
    }
  }

  const sp = updateCamera(dt, tAcc)

  // nuit (section contact) : ambiance + phares
  state.night = damp(state.night, rig.night > 0.5 ? 1 : 0, 2.4, dt)
  const n = state.night
  scene.environmentIntensity = lerp(1, 0.3, n) * (0.15 + 0.85 * smooth(0, 1, 1 - fadeOutEnv.k))
  if (world.key) world.key.intensity = 0.03
  scene.background.copy(BG).multiplyScalar(lerp(1, 0.55, n))
  renderer.toneMappingExposure = lerp(1.12, 1.15, n)
  if (world.floor) {
    const u = world.floor.userData.uniforms
    u.uBg.value.copy(scene.background)
    u.uLevel.value = lerp(1, 0.6, n)
    u.uNight.value = n
  }
  finalPass.uniforms.uNight.value = n
  setLightsAuto()
  applyLights()

  // roues
  const targetSpeed = REDUCED ? 0 : activeIdx === 2 ? 11 : 0
  fx.wheelSpeed = damp(fx.wheelSpeed, targetSpeed + clamp(scrollVel * 0.01, -8, 8), 2.2, dt)
  fx.wheelAngle += fx.wheelSpeed * dt
  world.wheels.forEach((w) => (w.rotation.x = fx.wheelAngle))

  updateHotspots()
  updateSectionState()

  finalPass.uniforms.uTime.value = tAcc
  if (!filmCover || !firstFrame) composer.render(dt)

  if (!firstFrame) {
    firstFrame = true
    requestAnimationFrame(() => {
      window.__ready = true
      document.dispatchEvent(new Event('lm:ready'))
    })
  }
}
const fadeOutEnv = { k: 0 } // 0 = studio allumé
let autoLights = false
function setLightsAuto() {
  const want = effectiveLights()
  if (want !== autoLights) {
    autoLights = want
    setLights(want)
  }
}

/* -------------------------------------------------------- intro / tour */
function splitTitle() {
  $$('[data-split]').forEach((el) => {
    const txt = el.textContent
    el.textContent = ''
    ;[...txt].forEach((ch) => {
      const s = document.createElement('span')
      s.className = 'ch'
      s.textContent = ch
      s.setAttribute('aria-hidden', 'true')
      el.appendChild(s)
    })
  })
}

function runIntro() {
  intro.running = true
  const quick = REDUCED || SKIP_INTRO
  const D = quick ? 0.01 : 4.4
  const tl = gsap.timeline({
    onComplete: () => {
      intro.running = false
      document.body.classList.remove('is-intro')
      if (lenis) lenis.start()
      document.documentElement.style.overflow = ''
      updateSectionState.done = false
    },
  })
  intro.k = quick ? 1 : 0
  finalPass.uniforms.uFade.value = quick ? 1 : 0
  fadeOutEnv.k = quick ? 0 : 1
  const chars = $$('.hero-title .ch')
  if (!quick) {
    gsap.set(chars, { yPercent: 115, opacity: 0, rotate: 4 })
    tl.to(finalPass.uniforms.uFade, { value: 1, duration: 1.2, ease: 'power2.out' }, 0)
    tl.to(fadeOutEnv, { k: 0, duration: 2.6, ease: 'power2.inOut' }, 0.1)
    tl.to(intro, { k: 1, duration: D, ease: 'power3.inOut' }, 0)
    // un éclair de phares pendant l'intro
    tl.call(() => setLights(true), null, 0.5)
    tl.call(() => setLights(effectiveLights()), null, 3.1)
    tl.to(chars, { yPercent: 0, opacity: 1, rotate: 0, duration: 1.3, ease: 'power4.out', stagger: 0.055 }, 1.1)
    tl.call(() => document.body.classList.remove('is-intro'), null, D - 1.0)
    tl.call(() => document.body.classList.add('is-ready'), null, 1.8)
  } else {
    document.body.classList.add('is-ready')
    document.body.classList.remove('is-intro')
  }
  return tl
}

function startTour() {
  window.__tourStartedAt = performance.now()
  const scrollTo = (y, d, at, ease = 'power3.inOut') => {
    tour.to(proxy, { y, duration: d, ease, onUpdate: () => window.scrollTo(0, proxy.y) }, at)
  }
  const proxy = { y: 0 }
  const tour = gsap.timeline({ onComplete: () => (window.__tourDone = true) })
  const sec = (id) => Math.min($(id).offsetTop, maxScroll)
  const pickPaint = (i) => () => {
    $$('#paints button')[i]?.click()
  }

  // 0–4.4 s : intro (déjà en cours)
  // 4.4 -> film IA épinglé (~5,7 s : révélation puis plein cadre ~3,3 s), puis design
  const film = $('#film')
  const fy0 = () => Math.min(film.parentElement.offsetTop, maxScroll)
  const fy1 = () => (filmST ? filmST.end : fy0())
  scrollTo(fy0(), 0.8, 4.4)
  const fyMid = fy0() + (fy1() - fy0()) * 0.53
  scrollTo(fyMid, 2.2, 5.2, 'none')
  scrollTo(fy1(), 3.5, 7.4, 'none')
  const S = 6.4 // décalage dû au film
  scrollTo(sec('#design'), 1.1, 4.4 + S)
  tour.call(() => openHotspot('phares'), null, 5.9 + S)
  tour.call(() => closeCard(), null, 7.7 + S)
  // performance
  scrollTo(sec('#performance'), 1.1, 7.6 + S)
  // configurateur
  // en portrait le panneau du configurateur est haut : on le fait remonter pour qu'il soit entièrement visible
  const cfgY = () => {
    const r = $('#cfg').getBoundingClientRect()
    return Math.min(maxScroll, Math.max(sec('#configurateur'), r.bottom + window.scrollY - innerHeight + 28))
  }
  scrollTo(isPortrait() ? cfgY() : sec('#configurateur'), 1.1, 10.5 + S)
  tour.call(pickPaint(2), null, 11.9 + S)
  tour.call(pickPaint(3), null, 12.8 + S)
  tour.call(() => $$('#rims button')[2]?.click(), null, 13.2 + S)
  tour.call(pickPaint(1), null, 13.7 + S)
  tour.call(() => $('#t-lights').click(), null, 14.4 + S)
  tour.call(() => setView('int'), null, 15.0 + S)
  tour.call(() => setView('ext'), null, 16.5 + S)
  // essai (traversée rapide) puis contact de nuit
  scrollTo(sec('#essai'), 0.9, 16.4 + S)
  scrollTo(sec('#contact'), 0.9, 17.2 + S, 'power2.inOut')
  // retour héros / CTA
  scrollTo(0, 1.7, 18.2 + S, 'power3.inOut')
  tour.call(() => state.lights && $('#t-lights').click(), null, 18.4 + S)
  tour.to({}, { duration: 0.1 }, 20 + S)
  window.__tour = tour
}

/* ------------------------------------------------------------- film */
function setupFilm() {
  const sec = $('#film')
  if (!sec) return
  const veil = document.createElement('div')
  veil.className = 'film-veil'
  sec.appendChild(veil)
  const { timeline } = mountFilm(sec, {
    gsap,
    ScrollTrigger,
    onCover: (c) => {
      filmCover = c
      hint.classList.toggle('film-hide', c)
    },
  })
  // fondu final vers l'ambiance du showroom 3D (même teinte que le fond WebGL) : raccord sans à-coup
  timeline.fromTo(veil, { opacity: 0 }, { opacity: 1, ease: 'power1.in', duration: 0.12 }, 0.73)
  const copy = sec.querySelector('.film-copy')
  if (copy) timeline.to(copy, { autoAlpha: 0, y: -18, ease: 'power1.in', duration: 0.1 }, 0.72)
  filmST = timeline.scrollTrigger
  ScrollTrigger.addEventListener('refresh', () => {
    measureSections()
  })
  ScrollTrigger.refresh()
}

/* ------------------------------------------------------------- boot */
async function boot() {
  splitTitle()
  buildConfigUI()
  buildForm()
  setupScroll()
  setupFilm()
  measureSections()

  const [gltf, hdr, albedo, normal] = await Promise.all([load.gltf, load.hdr, load.albedo, load.normal])
  clearInterval(tickTimer)
  paintLoader(1)

  // environnement HDRI -> PMREM
  hdr.mapping = THREE.EquirectangularReflectionMapping
  // écrête les pics de lumière du HDRI (évite les halos de bloom sur le vernis)
  const hd = hdr.image && hdr.image.data
  if (hd instanceof Uint16Array) {
    const cap = THREE.DataUtils.toHalfFloat(9)
    for (let i = 0; i < hd.length; i++) if ((hd[i] & 0x8000) === 0 && hd[i] > cap) hd[i] = cap
  }
  const pmrem = new THREE.PMREMGenerator(renderer)
  // environnement = HDRI de studio + bandeaux lumineux (softboxes) qui dessinent les reflets sur la carrosserie
  const envScene = new THREE.Scene()
  envScene.background = hdr
  envScene.backgroundIntensity = 0.8
  const strip = (w, h, x, y, z, k, col = 0xffffff) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide, toneMapped: false }),
    )
    m.position.set(x, y, z)
    m.lookAt(0, 0, 0)
    envScene.add(m)
  }
  strip(18, 2.6, 0, 10, 0.5, 1.9, 0xfff1de)
  strip(1.6, 10, -10, 4, 1, 5, 0xe9f3ff)
  strip(1.6, 10, 10, 4, -2, 4.2, 0xfff0dc)
  strip(14, 0.9, 0, 1.4, 12, 2.2, 0xfff6ea)
  strip(12, 1.1, 0, 3.2, -11, 4, 0xdfeeff)
  const envRT = pmrem.fromScene(envScene, 0.0, 0.1, 100)
  scene.environment = envRT.texture
  hdr.dispose()
  pmrem.dispose()

  ;[albedo, normal].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
  })
  albedo.colorSpace = THREE.SRGBColorSpace

  buildLights()
  buildCar(gltf)
  applyPaint(PAINTS[0], false)
  applyRim(RIMS[0], false)
  applySeat(SEATS[0], false)

  world.floor = createFloor({
    reflection: !LOW,
    size: [Math.round(size.w * DPR * Q.floorScale), Math.round(size.h * DPR * Q.floorScale)],
    bg: scene.background,
    maps: { albedo, normal },
  })
  scene.add(world.floor)

  onResize()
  refreshPrice()
  priceEl.textContent = fcfa(BASE_PRICE)

  // pré-compilation des shaders avant la 1re image
  $('.loader-note').textContent = 'Préparation des matériaux'
  try {
    await renderer.compileAsync(scene, camera)
  } catch {}

  document.documentElement.style.overflow = 'hidden'
  if (lenis) lenis.stop()
  gsap.ticker.add(frame)
  if (!lenis) gsap.ticker.lagSmoothing(0)

  // 1re image puis ouverture
  const onReady = () => {
    document.removeEventListener('lm:ready', onReady)
    loaderEl.classList.add('done')
    window.scrollTo(0, 0)
    runIntro()
    if (PROMO) gsap.delayedCall(0.2, startTour)
  }
  document.addEventListener('lm:ready', onReady)

  window.__demo = { Q, applyQuality, bloom, composer, finalPass, scene, camera, world, state, rig, user, view, focus, openHotspot, closeCard, setView, setDoors, setLights, applyPaint, applyRim, THREE, gsap, renderer }
}

// Pause du rendu quand l'onglet est masqué
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) clock.reset()
})

boot().catch((err) => {
  console.error('Erreur de chargement', err)
  $('.loader-note').textContent = 'Le showroom 3D n’a pas pu se charger sur cet appareil.'
})
