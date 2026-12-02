import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { mountFilm } from '../_shared/film.js'
import { PRODUCTS } from './data.js'
import { FONT_LOADS } from './labels.js'
import { createWorld, POS, RING_R } from './world.js'
import { initMaterials } from './builders.js'
import { initGarde, initTips, initUpload, initProductCard, createPins, initForm } from './ui.js'

gsap.registerPlugin(ScrollTrigger)

/* ---------- Contexte ---------- */
const qs = new URLSearchParams(location.search)
const AUTOPLAY = qs.get('autoplay') === '1'
const MANUAL = qs.get('manual') === '1' // ?manual=1 : le temps n'avance que via window.__step(dt) (capture image par image)
if (MANUAL) gsap.ticker.sleep()
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches && !AUTOPLAY
const isMobile = matchMedia('(max-width: 900px)').matches || (matchMedia('(pointer: coarse)').matches && innerWidth < 1100)
const BASE = import.meta.env.BASE_URL + 'demos-assets/pharmacie/'
const $ = (s, r = document) => r.querySelector(s)
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const smoother = (t) => {
  t = clamp(t)
  return t * t * t * (t * (t * 6 - 15) + 10)
}
if (AUTOPLAY) document.body.classList.add('promo')
window.__ready = false
window.__tourDuration = 28

/* ---------- Loader (progression réelle) ---------- */
const loaderEl = $('#loader')
const pctEl = $('#loaderPct')
const barEl = $('#loaderBar')
let pctTarget = 0
let pctShown = 0
function setPct(v) {
  pctTarget = Math.max(pctTarget, v)
}
const pctTick = () => {
  pctShown += (pctTarget - pctShown) * (AUTOPLAY ? 1 : 0.2)
  const p = Math.round(pctShown * 100)
  pctEl.textContent = p
  barEl.style.width = p + '%'
}
if (!MANUAL) gsap.ticker.add(pctTick)

/* ---------- Renderer / scène / caméra ---------- */
const canvas = $('#gl')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
function weakGPU() {
  try {
    const gl = renderer.getContext()
    const e = gl.getExtension('WEBGL_debug_renderer_info')
    const r = e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''
    return (/Intel/i.test(r) && !/Arc|Iris.{0,6}Xe|Iris Plus/i.test(r)) || /SwiftShader|llvmpipe|Software/i.test(r)
  } catch (err) {
    return false
  }
}
// niveaux : 0 = très léger, 1 = léger (rendu direct), 2 = composer + MSAA, 3 = complet (bloom)
let level = qs.get('q') != null ? clamp(+qs.get('q'), 0, 3) : weakGPU() ? 1 : isMobile ? 2 : 3
const DPR_CAP = [0.8, 1, 1.25, 1.75]
let DPR = Math.min(window.devicePixelRatio || 1, DPR_CAP[level], isMobile ? 1.25 : 9)
renderer.setPixelRatio(DPR)
document.body.classList.toggle('lite', level < 2)
initMaterials(level)
renderer.setSize(innerWidth, innerHeight, false)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.02
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 260)
scene.add(camera)

const manager = new THREE.LoadingManager()
manager.onProgress = (_u, loaded, total) => setPct((loaded / total) * 0.8)

function loadTex(file, srgb) {
  return new Promise((res, rej) =>
    new THREE.TextureLoader(manager).load(BASE + file, (t) => {
      if (srgb) t.colorSpace = THREE.SRGBColorSpace
      res(t)
    }, undefined, rej),
  )
}
function loadHDR() {
  return new Promise((res, rej) => new HDRLoader(manager).load(BASE + 'studio.hdr', res, undefined, rej))
}

/* ---------- Post-traitement ---------- */
const FinalShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.3 }, uGrain: { value: 0.028 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse;uniform float uTime,uVig,uGrain;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){vec4 c=texture2D(tDiffuse,vUv);vec2 d=vUv-.5;float v=smoothstep(.85,.2,length(d*vec2(1.,.9)));
  c.rgb*=mix(1.-uVig,1.,v);c.rgb+= (h(vUv*vec2(1920.,1080.)+uTime)-.5)*uGrain;c.rgb=mix(c.rgb,c.rgb*vec3(.985,1.,.99),.5);gl_FragColor=c;}`,
}
let composer, bloom, finalPass
function setupComposer() {
  if (level < 2) return
  const w = innerWidth, h = innerHeight
  const rt = new THREE.WebGLRenderTarget(w * DPR, h * DPR, { type: THREE.HalfFloatType, samples: level >= 3 ? 4 : 2 })
  composer = new EffectComposer(renderer, rt)
  composer.setPixelRatio(DPR)
  composer.setSize(w, h)
  composer.addPass(new RenderPass(scene, camera))
  if (level >= 3) {
    bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.4, 0.6, 1.5)
    composer.addPass(bloom)
  }
  composer.addPass(new OutputPass())
  finalPass = new ShaderPass(FinalShader)
  composer.addPass(finalPass)
}

/* ---------- Stations de caméra ---------- */
const V = (a) => new THREE.Vector3(...a)
const STATIONS = [
  { p: V([0, 1.55, 9.6]), l: V([0, 1.3, 0]), fov: 32, ox: 0.16, oy: 0.0 },
  { p: V([2.0, 1.9, 8.8]), l: V([0, 1.4, 0]), fov: 30, ox: -0.2, oy: 0.0 },
  { p: V([16, 3.0, 5.9]), l: V([16, 0.85, -2.1]), fov: 32, ox: 0.14, oy: 0.0 },
  { p: V([16, 2.2, -13.6]), l: V([16, 2.3, -20]), fov: 32, ox: -0.2, oy: 0.0 },
  { p: V([-18, 2.9, -11.4]), l: V([-18, 2.35, -22]), fov: 32, ox: 0.17, oy: 0.0 },
  { p: V([-24.2, 4.9, -13.2]), l: V([-18.3, 1.9, -22]), fov: 36, ox: 0.13, oy: 0.0 },
]
const FOCUS = { p: V([16, 1.75, 2.5]), l: V([16, 1.0, -1.25]), fov: 30, ox: 0.17 }
const N = STATIONS.length
const DWELL = 0.45

/* ---------- État partagé ---------- */
const pointer = { x: 0, y: 0, sx: 0, sy: 0, ndc: new THREE.Vector2(), inside: false }
const intro = { k: 1, split: 1.7, yaw: Math.PI * 2, vis: 0, flash: 0 }
const S = {
  split: 0, heroYaw: 0, pointer, ringAngle: 0, selected: -1, selAmt: 0, itemSpin: 0, helixRot: 0, signYaw: 0, heroActive: true,
}
const ring = { angle: 0, vel: 0, dragging: false, target: 0 }
const sel = { index: -1, focus: 0, focusTarget: 0 }
let world, lenis, tt = 0, ttTarget = 0
let secTops = [], secH = []
let filmTop = 1e9, filmLen = 0, filmCovered = false
// scroll « virtuel » : le film épinglé ne compte pas dans la progression caméra / panneaux
const vy = (y) => (y <= filmTop ? y : y < filmTop + filmLen ? filmTop : y - filmLen)
const toReal = (v) => (v > filmTop + 1 ? v + filmLen : v)
let started = false
let live = false
let sections = []
let tipHue = 0

/* ---------- Démarrage ---------- */
async function boot() {
  setPct(0.02)
  const fontsP = Promise.race([
    Promise.all(FONT_LOADS.map((f) => document.fonts.load(f).catch(() => null))),
    new Promise((r) => setTimeout(r, 3500)),
  ])
  const [mDiff, mArm, mNor, oDiff, oArm, oNor, hdr] = await Promise.all([
    loadTex('marble_diff.jpg', true), loadTex('marble_arm.jpg'), loadTex('marble_nor.jpg'),
    loadTex('oak_diff.jpg', true), loadTex('oak_arm.jpg'), loadTex('oak_nor.jpg'), loadHDR(),
  ])
  await fontsP
  setPct(0.86)

  const pmrem = new THREE.PMREMGenerator(renderer)
  hdr.mapping = THREE.EquirectangularReflectionMapping
  scene.environment = pmrem.fromEquirectangular(hdr).texture
  scene.environmentIntensity = 1.0
  hdr.dispose()
  pmrem.dispose()

  world = createWorld({
    scene, renderer, isMobile, reduced, level,
    textures: { marble: { map: mDiff, arm: mArm, nor: mNor }, oak: { map: oDiff, arm: oArm, nor: oNor } },
  })
  setPct(0.94)
  setupComposer()
  try { await renderer.compileAsync(scene, camera) } catch (e) { /* ignore */ }
  setPct(1)

  setupUI()
  setupScroll()
  layoutMeasure()
  if (AUTOPLAY) buildTour()
  live = true
  applyCamera(0.016, 0)
  render()
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  window.__ready = true
  await new Promise((r) => setTimeout(r, AUTOPLAY ? 0 : 450))
  loaderEl.classList.add('done')
  if (AUTOPLAY) loaderEl.style.display = 'none'
  gsap.ticker.remove(pctTick)
  if (MANUAL) { pctEl.textContent = 100; barEl.style.width = '100%' }
  started = true
  introTl = playIntro()
  if (AUTOPLAY) tour.play(0)
}
let introTl
// Enregistreur image par image : redémarre intro + tour à t = 0
window.__startTour = () => {
  if (!live) return
  deselect()
  window.scrollTo(0, 0)
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true })
  tt = ttTarget = 0
  introTl && introTl.restart()
  if (tour) tour.restart()
}

/* ---------- UI ---------- */
let card, pins, tipSelect, simUpload
function setupUI() {
  const sim = AUTOPLAY ? { time: qs.get('time') || '11:42', dow: +(qs.get('dow') || 2) } : qs.get('time') ? { time: qs.get('time'), dow: +(qs.get('dow') || 2) } : null
  initGarde(sim, (st) => world.setOpen(st.open))
  tipSelect = initTips((i) => (tipHue = i))
  simUpload = initUpload()
  initForm()
  card = initProductCard({ onSelect: (i) => selectProduct(i), onClose: () => deselect() })
  pins = createPins((i) => selectProduct(i))
}

/* ---------- Sélection produit ---------- */
function shortest(a) {
  const tau = Math.PI * 2
  return ((((a + Math.PI) % tau) + tau) % tau) - Math.PI
}
function selectProduct(i, instant) {
  sel.index = i
  sel.focusTarget = 1
  S.selected = i
  const a = -i * world.step
  ring.target = ring.angle + shortest(a - ring.angle)
  if (instant) ring.angle = ring.target
  card.show(i)
  pins.forEach((p, k) => p.classList.toggle('sel', k === i))
}
function deselect() {
  sel.index = -1
  sel.focusTarget = 0
  card.hide()
  pins.forEach((p) => p.classList.remove('sel'))
}

/* ---------- Scroll (Lenis + ScrollTrigger) ---------- */
function setupScroll() {
  sections = [...document.querySelectorAll('.sec')]
  if (!reduced) {
    lenis = new Lenis({ duration: 1.15, smoothWheel: true, wheelMultiplier: 0.9, touchMultiplier: 1.4 })
    lenis.on('scroll', ScrollTrigger.update)
  }
  gsap.ticker.lagSmoothing(0)
  const filmSec = document.querySelector('.film')
  if (filmSec) mountFilm(filmSec, { gsap, ScrollTrigger, onCover: (v) => (filmCovered = v) })
  const navLinks = [...document.querySelectorAll('.nav a')]
  const dots = [...document.querySelectorAll('.dots button')]
  sections.forEach((sec, i) => {
    ScrollTrigger.create({
      trigger: sec, start: 'top 55%', end: 'bottom 55%',
      onToggle: (self) => {
        if (!self.isActive) return
        dots.forEach((d, k) => d.classList.toggle('on', k === i))
        navLinks.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + sec.id))
      },
    })
  })
  const go = (id) => {
    const i = sections.findIndex((s) => s.id === id)
    if (i < 0) return
    const y = i === 0 ? 0 : toReal(secTops[i] + secH[i] * 0.3)
    if (lenis) lenis.scrollTo(y, { duration: 2.2, easing: (t) => 1 - Math.pow(1 - t, 4) })
    else window.scrollTo({ top: y })
  }
  document.querySelectorAll('a[href^="#"], [data-go]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.dataset.go || a.getAttribute('href').slice(1)
      if (sections.some((s) => s.id === id)) {
        e.preventDefault()
        go(id)
      }
    })
  })
  addEventListener('resize', onResize)
  ScrollTrigger.addEventListener('refresh', layoutMeasure)
  ScrollTrigger.refresh()
}
function layoutMeasure() {
  const y = window.scrollY
  const fs = document.querySelector('.film')
  const fsp = fs && fs.parentElement && fs.parentElement.classList.contains('pin-spacer') ? fs.parentElement : fs
  if (fsp) {
    filmTop = fsp.getBoundingClientRect().top + y
    filmLen = fsp.offsetHeight
  }
  secTops = sections.map((s) => {
    const t = s.getBoundingClientRect().top + y
    return t > filmTop + 1 ? t - filmLen : t
  })
  secH = sections.map((s) => s.offsetHeight)
}
function onResize() {
  const w = innerWidth, h = innerHeight
  renderer.setSize(w, h, false)
  composer && composer.setSize(w, h)
  camera.aspect = w / h
  layoutMeasure()
  ScrollTrigger.refresh()
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) lastT = performance.now()
})

/* ---------- Entrées pointeur / drag du carrousel ---------- */
const raycaster = new THREE.Raycaster()
let drag = null
function productsActive() {
  return tt > 1.75 && tt < 2.55
}
function pickItem(ev) {
  const r = canvas.getBoundingClientRect()
  pointer.ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1)
  raycaster.setFromCamera(pointer.ndc, camera)
  const hits = raycaster.intersectObject(world.ring, true)
  for (const h of hits) {
    let o = h.object
    while (o) {
      if (o.userData && o.userData.pi !== undefined) return o.userData.pi
      o = o.parent
    }
  }
  return -1
}
canvas.addEventListener('pointerdown', (e) => {
  if (!world) return
  canvas.setPointerCapture(e.pointerId)
  drag = { x: e.clientX, y: e.clientY, lx: e.clientX, t: performance.now(), moved: 0 }
  ring.dragging = productsActive()
  ring.vel = 0
})
canvas.addEventListener('pointermove', (e) => {
  pointer.x = (e.clientX / innerWidth) * 2 - 1
  pointer.y = -((e.clientY / innerHeight) * 2 - 1)
  if (drag) {
    const dx = e.clientX - drag.lx
    drag.lx = e.clientX
    drag.moved += Math.abs(dx) + Math.abs(e.clientY - drag.y) * 0
    if (ring.dragging) {
      if (sel.index >= 0 && sel.focusTarget === 1) S.itemSpin += dx * 0.012
      else {
        ring.angle += dx * 0.0062
        ring.vel = ring.vel * 0.6 + dx * 0.4
        ring.target = ring.angle
      }
    }
  } else if (world && productsActive()) {
    canvas.style.cursor = pickItem(e) >= 0 ? 'pointer' : 'grab'
  } else canvas.style.cursor = ''
})
function endDrag(e) {
  if (!drag) return
  const click = drag.moved < 6 && performance.now() - drag.t < 600
  if (click && productsActive()) {
    const i = pickItem(e)
    if (i >= 0) selectProduct(i)
    else if (sel.index >= 0) deselect()
  } else if (ring.dragging && !(sel.index >= 0 && sel.focusTarget === 1)) {
    const pred = ring.angle + ring.vel * 0.0062 * 8
    ring.target = Math.round(pred / world.step) * world.step
  }
  drag = null
  ring.dragging = false
}
canvas.addEventListener('pointerup', endDrag)
canvas.addEventListener('pointercancel', endDrag)
addEventListener('keydown', (e) => {
  if (!productsActive() || !world) return
  if (e.key === 'ArrowRight') selectProduct(((sel.index < 0 ? -1 : sel.index) + 1) % PRODUCTS.length)
  if (e.key === 'ArrowLeft') selectProduct(((sel.index < 0 ? 1 : sel.index) - 1 + PRODUCTS.length) % PRODUCTS.length)
  if (e.key === 'Escape') deselect()
})

/* ---------- Caméra ---------- */
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _pos = new THREE.Vector3(), _look = new THREE.Vector3(), _d = new THREE.Vector3()
const _right = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0)
let camFov = 32, camOx = 0, camOy = 0

function applyCamera(dt, time) {
  const aspect = innerWidth / innerHeight
  const pf = clamp((1.15 - aspect) / (1.15 - 0.5))
  const tc = clamp(tt, 0, N - 1)
  const i = Math.min(N - 2, Math.floor(tc))
  const f = tc - i
  const A = STATIONS[i], B = STATIONS[i + 1]
  const u = smoother((f - DWELL) / (1 - DWELL))
  _pos.lerpVectors(A.p, B.p, u)
  _look.lerpVectors(A.l, B.l, smoother((f - DWELL * 0.9) / (1 - DWELL * 0.9)))
  let fov = A.fov + (B.fov - A.fov) * u
  let ox = A.ox + (B.ox - A.ox) * u
  const sin = Math.sin(Math.PI * u)
  _d.subVectors(B.p, A.p)
  const dist = _d.length()
  _pos.y += sin * Math.min(1.6, dist * 0.08)
  _right.set(-_d.z, 0, _d.x).normalize()
  _pos.addScaledVector(_right, sin * Math.min(3, dist * 0.12) * (i % 2 ? -1 : 1))

  // dérive douce pendant la lecture
  const dwellP = clamp(f / DWELL)
  _a.subVectors(_pos, _look).normalize()
  _right.crossVectors(_up, _a).normalize()
  const drift = (dwellP - 0.5) * (i === N - 1 ? 0 : 0.7) * (1 - u)
  _pos.addScaledVector(_right, drift)

  // intro
  if (intro.k > 0.0001) {
    const k = intro.k
    _a.set(-6.5, 7.5, 17)
    _pos.lerp(_a, k * k)
    _look.y += k * 1.4
    fov += k * 8
  }

  // focus produit
  if (sel.focus > 0.001) {
    const k = smoother(sel.focus) * smoothstep(1.7, 1.95, tt) * (1 - smoothstep(2.4, 2.6, tt))
    _pos.lerp(FOCUS.p, k)
    _look.lerp(FOCUS.l, k)
    fov += (FOCUS.fov - STATIONS[2].fov) * k
    ox += (FOCUS.ox - STATIONS[2].ox) * k
  }

  // portrait : recule, élargit, remonte le sujet
  _d.subVectors(_pos, _look)
  _d.multiplyScalar(1 + (0.62 + 0.55 * clamp(sel.focus)) * pf)
  _pos.copy(_look).add(_d)
  fov *= 1 + 0.55 * pf
  if (pf > 0) ox *= 0
  const oy = 0.17 * pf

  // parallaxe pointeur
  pointer.sx += (pointer.x - pointer.sx) * (1 - Math.exp(-dt * 4))
  pointer.sy += (pointer.y - pointer.sy) * (1 - Math.exp(-dt * 4))
  const par = reduced ? 0 : 1
  _a.subVectors(_pos, _look).normalize()
  _right.crossVectors(_up, _a).normalize()
  _pos.addScaledVector(_right, pointer.sx * 0.45 * par)
  _pos.y += pointer.sy * 0.22 * par

  camera.position.copy(_pos)
  camera.lookAt(_look)
  camFov = fov
  camOx = ox
  camOy = oy
  camera.fov = fov
  camera.aspect = aspect
  const w = innerWidth, h = innerHeight
  camera.setViewOffset(w, h, -ox * w, oy * h, w, h)
  world && world.followKey(_look)
}

/* ---------- Panneaux : visibilité pilotée par le scroll ---------- */
const reveals = []
function collectReveals() {
  sections.forEach((sec, i) => {
    const panel = $('.panel', sec)
    const els = [...sec.querySelectorAll('[data-reveal]')].map((el) => ({ el, d: parseFloat(el.dataset.d || '0'), gate: !('nogate' in el.dataset) }))
    reveals.push({ sec, panel, els, i, last: -1 })
  })
}
function updatePanels(y) {
  if (!reveals.length) collectReveals()
  reveals.forEach((rv) => {
    const i = rv.i
    const f = (y - secTops[i]) / secH[i]
    const vin = i === 0 ? 1 : smoothstep(0.02, 0.2, f)
    const vout = i === N - 1 ? 1 : 1 - smoothstep(0.4, 0.52, f)
    const v = vin * vout
    if (v === rv.last && v === 0) return
    rv.last = v
    rv.panel.classList.toggle('on', v > 0.6)
    rv.els.forEach(({ el, d, gate }) => {
      let vv = v
      if (i === 0 && gate) vv *= intro.vis
      let r = clamp((vv - d * 0.55) / (1 - d * 0.55))
      r = r * r * (3 - 2 * r)
      el.style.setProperty('--r', r.toFixed(3))
    })
  })
}

/* ---------- Pins ---------- */
const _pv = new THREE.Vector3()
const _cv = new THREE.Vector3()
function updatePins() {
  if (!pins) return
  const vis = smoothstep(1.78, 1.95, tt) * (1 - smoothstep(2.4, 2.52, tt)) * (1 - smoothstep(0.1, 0.5, sel.focus) * 0.0)
  pins.forEach((p, i) => {
    if (vis < 0.01) {
      p.style.opacity = 0
      p.style.pointerEvents = 'none'
      return
    }
    world.itemWorld(i, _pv)
    // face au public ?
    _cv.copy(_pv).sub(POS.products).setY(0).normalize()
    const toCam = _a.copy(camera.position).sub(POS.products).setY(0).normalize()
    const front = _cv.dot(toCam)
    _pv.y += world.items[i].h * 0.62
    _pv.project(camera)
    const x = (_pv.x * 0.5 + 0.5) * innerWidth
    const y = (-_pv.y * 0.5 + 0.5) * innerHeight
    const o = clamp((front - 0.35) / 0.4) * vis
    p.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${(0.8 + 0.2 * clamp(front)).toFixed(2)})`
    p.style.opacity = o.toFixed(2)
    p.style.pointerEvents = o > 0.5 ? 'auto' : 'none'
    p.tabIndex = o > 0.5 ? 0 : -1
  })
}

/* ---------- Intro ---------- */
function playIntro() {
  const tl = gsap.timeline({ delay: AUTOPLAY ? 0 : 0.15 })
  if (reduced) {
    intro.k = 0; intro.split = 0; intro.yaw = 0; intro.vis = 1
    gsap.set('.title .wd > *', { y: '0%' })
    return null
  }
  const T = AUTOPLAY ? 0.9 : 1
  tl.to(intro, { k: 0, duration: 4.3 * T, ease: 'power3.inOut' }, 0)
    .to(intro, { yaw: 0, duration: 4.6 * T, ease: 'power3.out' }, 0)
    .to(intro, { split: 0.0, duration: 1.7 * T, ease: 'power3.in' }, 1.2 * T)
    .to(intro, { split: 0.12, duration: 0.14, ease: 'power2.out' }, '>')
    .to(intro, { split: 0, duration: 0.5, ease: 'elastic.out(1,0.5)' }, '>')
  if (bloom) {
    tl.to(bloom, { strength: 0.9, duration: 0.15, ease: 'power2.out' }, 2.9 * T).to(bloom, { strength: 0.4, duration: 1.1, ease: 'power2.inOut' }, '>')
  }
  tl.to('.title .wd > *', { y: '0%', duration: 1.2, ease: 'expo.out', stagger: 0.14 }, 2.5 * T)
    .to(intro, { vis: 1, duration: 1.2, ease: 'power2.out' }, 3.0 * T)
    .from('.top', { y: -30, opacity: 0, duration: 1, ease: 'power3.out' }, 3.0 * T)
    .from('.dots button', { scale: 0, duration: 0.6, stagger: 0.05, ease: 'back.out(2)' }, 3.4 * T)
  gsap.set('.top', { opacity: 1 })
  return tl
}

/* ---------- Tour promo (?autoplay=1) ---------- */
let tour
function ttToY(v) {
  const i = Math.min(N - 1, Math.floor(v))
  if (i >= N - 1) return secTops[N - 1] + (v - (N - 1)) * secH[N - 1] * 0.3
  return secTops[i] + (v - i) * (secTops[i + 1] - secTops[i])
}
function buildTour() {
  const T = { t: 0, f: 0 }
  tour = gsap.timeline({ paused: true })
  const tl = tour
  const upd = () => {
    const y = ttToY(T.t) + T.f * filmLen
    if (lenis) lenis.scrollTo(y, { immediate: true, force: true })
    else window.scrollTo(0, y)
  }
  const mv = (to, dur, ease = 'power2.inOut', at) => tl.to(T, { t: to, duration: dur, ease, onUpdate: upd }, at)
  const pinFrac = Math.min(1, (innerHeight * 1.4) / Math.max(1, filmLen))
  mv(1.0, 1.7, 'power2.inOut', 4.6)        // héros -> film
  tl.to(T, { f: pinFrac, duration: 5.0, ease: 'none', onUpdate: upd })   // film : révélation + plein cadre (~3.5 s visibles)
  tl.to(T, { f: 1, duration: 0.9, ease: 'power1.inOut', onUpdate: upd })
  mv(1.32, 1.6, 'power2.inOut')            // -> services
  mv(1.42, 1.1, 'none')                    // capsule s'ouvre
  tl.call(() => simUpload && simUpload(), null, '>-0.3')
  mv(2.28, 2.6, 'power2.inOut')            // -> produits
  tl.call(() => selectProduct(3), null, '>0.3')
  mv(2.32, 1.5, 'none')
  tl.call(() => selectProduct(5), null, '>0')
  mv(2.34, 1.3, 'none')
  tl.call(() => deselect(), null, '>0')
  mv(3.3, 2.0, 'power2.inOut')             // -> conseils
  tl.call(() => tipSelect && tipSelect(1), null, '>0.2')
  mv(3.36, 1.2, 'none')
  mv(4.3, 1.9, 'power2.inOut')             // -> garde
  mv(4.36, 1.0, 'none')
  mv(5.62, 1.9, 'power2.inOut')            // -> contact (le panneau apparaît à f > 0.1)
  mv(5.78, 1.8, 'none')
  tl.call(() => (window.__tourDone = true), null, '>0.5')
  window.__tourDuration = Math.round(tl.duration() * 10) / 10
}

/* ---------- Rendu + qualité adaptative ---------- */
function render() {
  if (filmCovered) return // le film couvre tout l'écran : inutile de rendre le WebGL
  if (level >= 2) composer.render()
  else renderer.render(scene, camera)
}
let fAcc = 0, fN = 0, fSkip = 40, lastDown = 0
function adapt(rawDt) {
  if (qs.get('q') != null || level === 0) return
  if (fSkip-- > 0) return
  fAcc += rawDt
  fN++
  if (fN < 36) return
  const avg = fAcc / fN
  fAcc = 0
  fN = 0
  if (avg > 0.045 && performance.now() - lastDown > 1500) {
    lastDown = performance.now()
    setLevel(level - 1)
  }
}
function setLevel(l) {
  level = clamp(l, 0, 3)
  DPR = Math.min(window.devicePixelRatio || 1, DPR_CAP[level], isMobile ? 1.25 : 9)
  renderer.setPixelRatio(DPR)
  renderer.setSize(innerWidth, innerHeight, false)
  if (composer) {
    composer.setPixelRatio(DPR)
    composer.setSize(innerWidth, innerHeight)
  }
  if (bloom) bloom.enabled = level >= 3
  document.body.classList.toggle('lite', level < 2)
  fSkip = 30
  console.info('[pharmacie] qualité ->', level)
}
window.__quality = () => level
window.__pharm = { select: (i) => selectProduct(i), deselect: () => deselect(), tip: (i) => tipSelect && tipSelect(i), upload: () => simUpload && simUpload(), snap: () => { tt = ttTarget } }

/* ---------- Boucle ---------- */
let lastT = performance.now()
let clock = 0
let prevSel = 0
if (!MANUAL) {
  gsap.ticker.add((time) => {
    if (!live || document.hidden) return
    const now = performance.now()
    const rawDt = (now - lastT) / 1000
    lastT = now
    frame(time, Math.min(0.05, rawDt), rawDt)
  })
}
let manualT = 0
window.__step = (dt = 1 / 30) => {
  if (!live) return false
  manualT += dt
  gsap.updateRoot(manualT)
  frame(manualT, dt, dt)
  return true
}
window.__manual = MANUAL

function frame(time, dt, rawDt) {
  clock += dt
  if (lenis) lenis.raf(time * 1000)
  const y = vy(window.scrollY)

  // progression de la caméra
  if (secTops.length) {
    let i = 0
    for (let k = 0; k < N; k++) if (y >= secTops[k] - 1) i = k
    ttTarget = i >= N - 1 ? N - 1 : i + clamp((y - secTops[i]) / (secTops[i + 1] - secTops[i]))
  }
  tt += (ttTarget - tt) * (1 - Math.exp(-dt * (AUTOPLAY ? 14 : 7)))
  if (Math.abs(ttTarget - tt) < 0.0005) tt = ttTarget

  if (sel.index >= 0 && (tt < 1.6 || tt > 2.65)) deselect()
  // anneau
  if (!ring.dragging) {
    ring.angle += (ring.target - ring.angle) * (1 - Math.exp(-dt * 6))
  }
  sel.focus += (sel.focusTarget - sel.focus) * (1 - Math.exp(-dt * 4.2))
  S.ringAngle = ring.angle
  S.selAmt = sel.focus
  if (sel.focusTarget === 0 && sel.focus < 0.01) S.selected = -1
  if (sel.focusTarget === 1) S.itemSpin += (0 - S.itemSpin) * 0 // la rotation manuelle reste
  if (sel.focusTarget === 0) S.itemSpin *= 1 - Math.min(1, dt * 3)

  // capsule : séparation liée au scroll
  const f1 = clamp((y - secTops[1]) / secH[1], -1, 2)
  const scrollSplit = smoothstep(0.1, 0.3, f1) * (1 - smoothstep(0.43, 0.56, f1))
  S.split = Math.max(intro.split, scrollSplit)
  S.fHide = smoothstep(0.06, 0.22, f1)
  S.zoneGarde = tt > 2.4
  S.heroYaw = intro.yaw - scrollSplit * 0.45
  S.heroActive = tt < 0.6 && !AUTOPLAY
  S.helixRot = (tt - 3) * 1.1 + tipHue * 0.6
  S.signYaw = pointer.sx * 0.25
  S.level = level
  S.paused = filmCovered
  world.update(dt, clock, S)
  if (!filmCovered) world.updateContact(S)
  world.setPointerRay((() => {
    raycaster.setFromCamera(new THREE.Vector2(pointer.sx, pointer.sy), camera)
    return raycaster.ray
  })())

  applyCamera(dt, clock)
  updatePanels(y)
  updatePins()
  if (finalPass) finalPass.uniforms.uTime.value = clock % 100
  render()
  if (!AUTOPLAY && !MANUAL) adapt(rawDt)
  prevSel = sel.focus
}

boot().catch((e) => {
  console.error(e)
  $('.loader__name').textContent = 'Chargement impossible — rechargez la page.'
})
