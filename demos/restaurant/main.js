import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { loadAssets, buildWorld, STATIONS, TABLE_Y } from './world.js'
import { quality } from './dishes.js'
import { mountFilm } from '../_shared/film.js'
import { uTime } from './fx.js'
import { DISHES, fcfa } from './data.js'
import { clamp, lerp, smooth, damp } from './util.js'

gsap.registerPlugin(ScrollTrigger)

/* ------------------------------------------------------------------ params */
const qs = new URLSearchParams(location.search)
const PROMO = qs.get('autoplay') === '1'
const DEBUG = qs.has('debug')
const NOGOV = qs.has('nogov')
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches && !PROMO
const mqMobile = matchMedia('(max-width: 899px), (orientation: portrait)')
const coarse = matchMedia('(pointer: coarse)').matches
let isMobile = mqMobile.matches
quality.transmission = !isMobile && !coarse

const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]
const BASE = `${import.meta.env.BASE_URL}demos-assets/restaurant/`
const N = STATIONS.length

document.documentElement.classList.toggle('promo', PROMO)
document.body.classList.add('is-loading')
if (!PROMO && matchMedia('(hover: hover) and (pointer: fine)').matches) document.body.classList.add('has-cursor')
window.__ready = false
window.__tourDuration = 27.4

/* ----------------------------------------------------------------- renderer */
const canvas = $('#gl')
let renderer
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false })
} catch (e) {
  document.body.classList.remove('is-loading')
  $('#loader').classList.add('is-done')
  document.body.classList.add('is-ready', 'no-webgl')
  throw e
}
const DPR_MAX = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 1.75)
let DPR = DPR_MAX
renderer.setPixelRatio(DPR)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0a0604)
scene.fog = new THREE.FogExp2(0x0d0705, 0.1)
const camera = new THREE.PerspectiveCamera(34, 1, 0.03, 70)

/* ------------------------------------------------------------ post-process */
const size = new THREE.Vector2()
renderer.getDrawingBufferSize(size)
const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: isMobile ? 0 : 4 })
const composer = new EffectComposer(renderer, rt)
composer.addPass(new RenderPass(scene, camera))
const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), isMobile ? 0.34 : 0.42, 0.55, 0.92)
composer.addPass(bloom)
{
  // bloom is soft by nature: run its mip chain at quarter resolution (big win on integrated GPUs)
  const setSize = bloom.setSize.bind(bloom)
  bloom.setSize = (w, h) => setSize(w / 2, h / 2)
}
composer.addPass(new OutputPass())
const FinalShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.62 }, uGrain: { value: isMobile ? 0.03 : 0.042 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uVig, uGrain; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5;
      float d = dot(c, c);
      vec2 off = c * d * 0.014;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      col *= 1.0 - smoothstep(0.06, 0.62, d * 1.55) * uVig;
      col += (hash(vUv * vec2(1920.0, 1080.0)) - 0.5) * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }`,
}
const finalPass = new ShaderPass(FinalShader)
composer.addPass(finalPass)

/* ------------------------------------------------------------------ lights */
const key = new THREE.SpotLight(0xffc684, 30, 0, 0.5, 0.9, 2)
key.castShadow = true
key.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048)
key.shadow.bias = -0.00025
key.shadow.normalBias = 0.012
key.shadow.camera.near = 0.4
key.shadow.camera.far = 9
key.shadow.radius = 4
scene.add(key, key.target)
const rim = new THREE.DirectionalLight(0x7f9fff, 0.2)
scene.add(rim, rim.target)
const candleLights = [0, 1, 2].map(() => {
  const l = new THREE.PointLight(0xff8a3c, 0.5, 0, 2)
  scene.add(l)
  return l
})
scene.environmentIntensity = 0.2

// per-station lighting: key offset, aim, power, cone, candle power
const RIG = [
  { k: [-1.0, 1.9, 1.3], a: [0, 0.8, 0.05], I: 22, ang: 0.42, c: 0.5 },
  { k: [-1.0, 2.1, 1.5], a: [0, 0.8, 0.0], I: 19, ang: 0.6, c: 0.4 },
  { k: [-0.7, 2.5, 2.0], a: [0, 0.8, 0.25], I: 34, ang: 0.62, c: 0.5 },
  { k: [-1.1, 2.5, 1.7], a: [0, 0.8, 0.0], I: 42, ang: 0.72, c: 0.55 },
  { k: [-0.8, 1.9, 1.3], a: [0, 0.8, 0.0], I: 11, ang: 0.46, c: 0.3 },
  { k: [-0.6, 2.5, 1.9], a: [0, 1.3, -0.8], I: 52, ang: 0.8, c: 1.0 },
]

/* -------------------------------------------------------------- camera rail */
// p: camera position, t: look-at, both relative to the station. sx = share of the width the subject is pushed right.
const RAIL = [
  { p: [0.52, 1.0, 0.82], t: [0.0, 0.82, 0.04], fov: 32, sx: 0.17, sy: 0.2 },
  { p: [-0.7, 1.2, 1.12], t: [0.0, 0.83, 0.0], fov: 34, sx: -0.18, sy: 0.2 },
  { p: [0.0, 1.3, 2.2], t: [0.0, 0.8, 0.45], fov: 34, sx: 0.13, sy: 0.2 },
  { p: [1.0, 1.4, 1.5], t: [0.0, 0.86, 0.0], fov: 36, sx: 0.16, sy: 0.2 },
  { p: [-0.55, 1.02, 0.84], t: [0.02, 0.83, 0.02], fov: 32, sx: -0.18, sy: 0.2 },
  { p: [0.5, 1.5, 2.6], t: [0.0, 1.35, -0.9], fov: 38, sx: 0.16, sy: 0.2 },
]
const ORBIT = [0.1, 0.22, 0.05, 0.26, 0.18, 0.1] // idle orbit amplitude (rad) per chapter

let railPos, railTgt, curveP, curveT
const vA = new THREE.Vector3()
const vB = new THREE.Vector3()
function distScale() {
  const asp = innerWidth / innerHeight
  return asp < 1 ? 1 + (1 / asp - 1) * 0.5 : 1
}
function buildRail() {
  const ds = distScale()
  const P = []
  const T = []
  RAIL.forEach((k, i) => {
    const st = STATIONS[i]
    const t = new THREE.Vector3(st.x + k.t[0], k.t[1], st.z + k.t[2])
    const p = new THREE.Vector3(st.x + k.p[0], k.p[1], st.z + k.p[2])
    p.sub(t).multiplyScalar(ds).add(t)
    P.push(p)
    T.push(t)
  })
  const ptsP = []
  const ptsT = []
  for (let i = 0; i < N; i++) {
    ptsP.push(P[i])
    ptsT.push(T[i])
    if (i < N - 1) {
      ptsP.push(P[i].clone().lerp(P[i + 1], 0.5).add(new THREE.Vector3(0, 0.22, 0.55)))
      ptsT.push(T[i].clone().lerp(T[i + 1], 0.5))
    }
  }
  curveP = new THREE.CatmullRomCurve3(ptsP, false, 'centripetal')
  curveT = new THREE.CatmullRomCurve3(ptsT, false, 'centripetal')
  railPos = P
  railTgt = T
}

/* ------------------------------------------------------------------ state */
const S = {
  glow: 0, // warm candle boost around the film, eased so the scene/film hand-off is continuous
  u: 0, // smoothed chapter coordinate (0..N-1)
  uRaw: 0,
  uTarget: 0,
  mx: 0,
  my: 0,
  tmx: 0,
  tmy: 0,
  intro: 0, // 0..1 cinematic dolly
  fz: 0, // dish focus 0..1
  focus: -1,
  ring: 0,
  ringTarget: 0,
  ringVel: 0,
  dragging: false,
  active: -1,
  chapter: 0,
  hs: -1,
  t: 0,
  ready: false,
}
let world
let mids = []
let scrollMax = 1

/* ------------------------------------------------------------------- loader */
const manager = new THREE.LoadingManager()
let shown = 0
let target = 0
manager.onProgress = (_u, loaded, total) => {
  target = Math.max(target, loaded / Math.max(total, 1))
}
const pctEl = $('#pct')
const barEl = $('#loaderBar')
function paintLoader() {
  shown = lerp(shown, target, 0.12)
  const p = Math.min(100, Math.round(shown * 100))
  pctEl.textContent = p
  barEl.style.transform = `scaleX(${shown})`
}
const loaderTick = setInterval(paintLoader, 33)

/* -------------------------------------------------------------- UI helpers */
const chapters = $$('.chapter')
const railDots = $$('#rail li')
const navLinks = $$('.nav nav a')

function setChapter(i) {
  if (i === S.chapter && chapters[i].classList.contains('is-active')) return
  S.chapter = i
  chapters.forEach((c, k) => c.classList.toggle('is-active', k === i))
  railDots.forEach((d, k) => d.classList.toggle('is-on', k === i))
  const ids = ['accueil', 'histoire', 'carte', 'ambiance', 'reservation', 'infos']
  navLinks.forEach((a) => a.classList.toggle('is-on', a.getAttribute('href') === `#${ids[i]}`))
  document.body.dataset.side = chapters[i].dataset.side
  if (i !== 2) closeDish()
  if (i !== 3) closeHotspot()
}

function computeMids() {
  const vh = innerHeight
  mids = chapters.map((c) => {
    const r = c.getBoundingClientRect()
    const top = r.top + window.scrollY
    return top + (r.height - vh) / 2
  })
  scrollMax = Math.max(1, document.documentElement.scrollHeight - vh)
}
function uFromScroll(y) {
  if (y <= mids[0]) return 0
  for (let i = 0; i < N - 1; i++) {
    if (y < mids[i + 1]) return i + (y - mids[i]) / (mids[i + 1] - mids[i])
  }
  return N - 1
}
// hold on each chapter for a moment, then travel
function dwell(raw) {
  const i = Math.min(Math.floor(raw), N - 2)
  const f = clamp(raw - i, 0, 1)
  return i + smooth(clamp((f - 0.26) / 0.48))
}

/* ---------------------------------------------------------- carousel + UI */
const dishName = $('#dishName')
const dishPrice = $('#dishPrice')
const dishDesc = $('#dishDesc')
const dishKicker = $('#dishKicker')
const dotsEl = $('#dishDots')
const STEP = (Math.PI * 2) / DISHES.length
DISHES.forEach((d, i) => {
  const li = document.createElement('li')
  const b = document.createElement('button')
  b.type = 'button'
  b.setAttribute('aria-label', d.name)
  b.addEventListener('click', () => goDish(i))
  li.append(b)
  dotsEl.append(li)
})
function activeIndex() {
  return ((Math.round(-S.ringTarget / STEP) % DISHES.length) + DISHES.length) % DISHES.length
}
function paintDish(i) {
  const d = DISHES[i]
  dishKicker.textContent = d.kicker
  dishName.textContent = d.name
  dishPrice.textContent = fcfa(d.price)
  dishDesc.textContent = d.desc
  $$('button', dotsEl).forEach((b, k) => b.classList.toggle('is-on', k === i))
  if ($('#dishCard').classList.contains('is-open') && i !== S.focus) fillCard(i)
}
function goDish(i) {
  const cur = activeIndex()
  let diff = i - cur
  if (diff > DISHES.length / 2) diff -= DISHES.length
  if (diff < -DISHES.length / 2) diff += DISHES.length
  S.ringTarget -= diff * STEP
  S.ringVel = 0
  S.active = -1
}
const stepDish = (d) => goDish((activeIndex() + d + DISHES.length) % DISHES.length)
$('#dishPrev').addEventListener('click', () => stepDish(-1))
$('#dishNext').addEventListener('click', () => stepDish(1))
$('#dishOpen').addEventListener('click', () => openDish(activeIndex()))

const card = $('#dishCard')
function fillCard(i) {
  const d = DISHES[i]
  $('#dcKicker').textContent = d.kicker
  $('#dcName').textContent = d.name
  $('#dcPrice').textContent = fcfa(d.price)
  $('#dcDesc').textContent = d.desc
  $('#dcIngr').innerHTML = d.ingredients.map((x) => `<li>${x}</li>`).join('')
  $('#dcMeta').innerHTML = Object.entries(d.meta)
    .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`)
    .join('')
  S.focus = i
}
function openDish(i) {
  if (S.chapter !== 2) return
  closeHotspot()
  goDish(i)
  fillCard(i)
  card.hidden = false
  document.body.classList.add('has-card')
  requestAnimationFrame(() => card.classList.add('is-open'))
}
function closeDish() {
  if (card.hidden) return
  document.body.classList.remove('has-card')
  card.classList.remove('is-open')
  S.focus = -1
  setTimeout(() => {
    if (!card.classList.contains('is-open')) card.hidden = true
  }, 600)
}
$('#dcClose').addEventListener('click', closeDish)
$('#dcNext').addEventListener('click', () => {
  stepDish(1)
  fillCard(activeIndex())
  S.focus = activeIndex()
})
$('#dcBook').addEventListener('click', closeDish)

const hsCard = $('#hsCard')
function openHotspot(i) {
  const h = world.hotspotData[i]
  S.hs = i
  $('#hsTitle').textContent = h.title
  $('#hsText').textContent = h.text
  closeDish()
  hsCard.hidden = false
  document.body.classList.add('has-card')
  requestAnimationFrame(() => hsCard.classList.add('is-open'))
}
function closeHotspot() {
  S.hs = -1
  if (hsCard.hidden) return
  document.body.classList.remove('has-card')
  hsCard.classList.remove('is-open')
  setTimeout(() => {
    if (!hsCard.classList.contains('is-open')) hsCard.hidden = true
  }, 600)
}
$('#hsClose').addEventListener('click', closeHotspot)
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeDish()
    closeHotspot()
  }
  if (S.chapter === 2 && !/input|textarea|select/i.test(document.activeElement?.tagName || '')) {
    if (e.key === 'ArrowRight') stepDish(1)
    if (e.key === 'ArrowLeft') stepDish(-1)
  }
})

/* --------------------------------------------------------------- reservation */
const slotsEl = $('#slots')
;[['12:00', '12:30', '13:00', '13:30'], ['19:00', '19:30', '20:00', '20:30', '21:00']].forEach((grp, gi) => {
  grp.forEach((h) => {
    const l = document.createElement('label')
    l.innerHTML = `<input type="radio" name="slot" value="${h}" ${h === '20:00' ? 'checked' : ''} /><span>${h.replace(':', 'h')}</span>`
    slotsEl.append(l)
  })
})
const dateEl = $('#resDate')
{
  const d = new Date()
  const iso = (x) => new Date(x.getTime() - x.getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
  dateEl.min = iso(d)
  d.setDate(d.getDate() + 3)
  dateEl.value = iso(d)
}
let covers = 2
const covOut = $('#covOut')
const setCov = (n) => {
  covers = clamp(n, 1, 12)
  covOut.textContent = covers
}
$('#covMinus').addEventListener('click', () => setCov(covers - 1))
$('#covPlus').addEventListener('click', () => setCov(covers + 1))
const form = $('#resForm')
const ok = $('#resOk')
form.addEventListener('submit', (e) => {
  e.preventDefault()
  const name = $('#resName')
  const tel = $('#resTel')
  let valid = true
  ;[name, tel, dateEl].forEach((el) => {
    const bad = !el.value.trim() || (el === tel && el.value.replace(/\D/g, '').length < 8)
    el.setAttribute('aria-invalid', bad ? 'true' : 'false')
    if (bad) valid = false
  })
  if (!valid) {
    ;[name, tel, dateEl].find((el) => el.getAttribute('aria-invalid') === 'true')?.focus()
    return
  }
  const slot = form.querySelector('input[name=slot]:checked')?.value || '20:00'
  const when = new Date(dateEl.value + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  $('#resOkMsg').textContent = `Merci ${name.value.trim().split(' ')[0]} ! Une table pour ${covers} ${covers > 1 ? 'couverts' : 'couvert'}, ${when} à ${slot.replace(':', 'h')}, est notée. (Démonstration — rien n’est envoyé.)`
  form.hidden = true
  ok.hidden = false
  ok.focus()
  S.celebrate = S.t
})
$('#resAgain').addEventListener('click', () => {
  ok.hidden = true
  form.hidden = false
})

/* -------------------------------------------------------------- interaction */
const ray = new THREE.Raycaster()
const ndc = new THREE.Vector2()
let down = null
function setNdc(e) {
  const r = canvas.getBoundingClientRect()
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
}
function pickDish(e) {
  setNdc(e)
  ray.setFromCamera(ndc, camera)
  const hit = ray.intersectObjects(world.items, true).find((h) => h.object.userData.itemIndex !== undefined)
  return hit ? hit.object.userData.itemIndex : -1
}
function pickHotspot(e) {
  setNdc(e)
  ray.setFromCamera(ndc, camera)
  const hit = ray.intersectObjects(world.hotspots, false)[0]
  return hit ? hit.object.userData.i : -1
}
const cursorEl = $('#cursor')
const cur = { x: -100, y: -100, tx: -100, ty: -100 }
canvas.addEventListener('pointerdown', (e) => {
  if (PROMO) return
  down = { x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, moved: false }
  if (S.chapter === 2) {
    S.dragging = true
    S.ringVel = 0
  }
})
addEventListener('pointermove', (e) => {
  S.tmx = (e.clientX / innerWidth) * 2 - 1
  S.tmy = (e.clientY / innerHeight) * 2 - 1
  cur.tx = e.clientX
  cur.ty = e.clientY
  document.body.classList.remove('cursor-hidden')
  if (down) {
    const dx = e.clientX - down.lx
    down.lx = e.clientX
    if (Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) > 7) down.moved = true
    if (S.dragging && S.chapter === 2) {
      const d = dx * 0.0075
      S.ringTarget += d
      S.ringVel = d
      if (S.focus >= 0) closeDish()
    }
  } else if (!PROMO && e.target === canvas) {
    // hover feedback
    if (S.chapter === 3) {
      const h = pickHotspot(e)
      cursorEl.classList.toggle('is-link', h >= 0)
    } else if (S.chapter === 2) {
      cursorEl.classList.toggle('is-link', pickDish(e) >= 0)
      cursorEl.classList.add('is-grab')
    }
  }
  const t = e.target
  if (t !== canvas) {
    cursorEl.classList.remove('is-grab')
    cursorEl.classList.toggle('is-link', !!t.closest?.('a,button,label,input,summary'))
  } else if (S.chapter !== 2) cursorEl.classList.remove('is-grab')
})
document.addEventListener('pointerleave', () => document.body.classList.add('cursor-hidden'))
addEventListener('pointercancel', () => {
  down = null
  S.dragging = false
})
addEventListener('pointerup', (e) => {
  if (!down) return
  const quick = performance.now() - down.t < 450
  const wasDrag = down.moved
  down = null
  S.dragging = false
  if (S.chapter === 2) {
    // inertia then snap
    S.ringTarget += S.ringVel * 14
    S.ringTarget = Math.round(S.ringTarget / STEP) * STEP
    if (!wasDrag && quick && e.target === canvas) {
      const i = pickDish(e)
      if (i >= 0) openDish(i)
      else closeDish()
    }
  } else if (S.chapter === 3 && !wasDrag && e.target === canvas) {
    const h = pickHotspot(e)
    if (h >= 0) openHotspot(h)
    else closeHotspot()
  }
})

/* -------------------------------------------------------------------- scroll */
let lenis = null
let filmCover = false
let filmEl = null
let filmST = null
function initScroll() {
  filmEl = document.querySelector('.film')
  if (filmEl) {
    const f = mountFilm(filmEl, { gsap, ScrollTrigger, onCover: (c) => (filmCover = c) })
    filmST = f.timeline.scrollTrigger
  }
  computeMids()
  if (!PROMO && !reduced) {
    lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.95 })
    lenis.on('scroll', ScrollTrigger.update)
    gsap.ticker.add((t) => lenis.raf(t * 1000))
    gsap.ticker.lagSmoothing(0)
  }
  ScrollTrigger.addEventListener('refresh', computeMids)
  ScrollTrigger.create({
    trigger: '#chapters',
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => {
      document.documentElement.style.setProperty('--prog', self.progress.toFixed(4))
    },
  })
  ScrollTrigger.create({
    trigger: '.foot',
    start: 'top bottom',
    end: 'bottom bottom',
    onToggle: (self) => document.body.classList.toggle('at-foot', self.isActive),
  })
  $$('a[href^="#"]').forEach((a) =>
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href').slice(1)
      const i = chapters.findIndex((c) => c.id === id)
      if (i < 0) return
      e.preventDefault()
      const y = mids[i]
      if (lenis) lenis.scrollTo(y, { duration: 2.0, easing: (t) => 1 - Math.pow(1 - t, 4) })
      else window.scrollTo({ top: y, behavior: reduced ? 'auto' : 'smooth' })
    }),
  )
  ScrollTrigger.refresh()
}

/* ------------------------------------------------------------------- resize */
function resize() {
  const w = innerWidth
  const h = innerHeight
  isMobile = mqMobile.matches
  renderer.setPixelRatio(DPR)
  renderer.setSize(w, h, false)
  composer.setPixelRatio(DPR)
  composer.setSize(w, h)
  bloom.resolution.set(w / 2, h / 2)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  buildRail()
  computeMids()
}
addEventListener('resize', () => {
  resize()
  ScrollTrigger.refresh()
})

/* ---------------------------------------------------------------- the frame */
const tmpP = new THREE.Vector3()
const tmpT = new THREE.Vector3()
const qY = new THREE.Quaternion()
const cfg = { fov: 34, sx: 0, sy: 0 }
const override = { on: false, p: new THREE.Vector3(), t: new THREE.Vector3(), fov: 34 }
const introFrom = { p: new THREE.Vector3(1.7, 2.3, 2.7), t: new THREE.Vector3(0, 0.9, 0) }

function flick(t, i) {
  const a = reduced ? 0.4 : 1
  return 1 + a * (0.16 * Math.sin(t * 9.1 + i * 3.0) + 0.1 * Math.sin(t * 17.3 + i * 1.7) + 0.05 * Math.sin(t * 31.0 + i * 5.0) - 0.12 * Math.max(0, Math.sin(t * 1.3 + i * 2.1) - 0.93) * 8)
}

function updateRig(u, t) {
  const i0 = clamp(Math.floor(u), 0, N - 1)
  const i1 = Math.min(i0 + 1, N - 1)
  const w = smooth(clamp(u - i0))
  const a = RIG[i0]
  const b = RIG[i1]
  const s0 = STATIONS[i0]
  const s1 = STATIONS[i1]
  vA.set(s0.x + a.k[0], a.k[1], s0.z + a.k[2])
  vB.set(s1.x + b.k[0], b.k[1], s1.z + b.k[2])
  key.position.lerpVectors(vA, vB, w)
  vA.set(s0.x + a.a[0], a.a[1], s0.z + a.a[2])
  vB.set(s1.x + b.a[0], b.a[1], s1.z + b.a[2])
  key.target.position.lerpVectors(vA, vB, w)
  key.intensity = lerp(a.I, b.I, w) * (0.97 + 0.03 * Math.sin(t * 2.0)) * (1 + 0.12 * S.glow * (flick(t, 0) - 1))
  key.angle = lerp(a.ang, b.ang, w)
  rim.position.set(key.target.position.x + 1.6, 1.8, key.target.position.z - 2.4)
  rim.target.position.copy(key.target.position)
  candleLights.forEach((l, k) => {
    const A0 = world.candleAnchors[i0][k]
    const A1 = world.candleAnchors[i1][k]
    const p0 = A0 ? a.c : 0
    const p1 = A1 ? b.c : 0
    const inten = lerp(p0, p1, w)
    if (A0 && A1) l.position.lerpVectors(A0, A1, w)
    else if (A0) l.position.copy(A0)
    else if (A1) l.position.copy(A1)
    l.position.y += 0.02
    l.intensity = inten * flick(t, k) * (1 + 0.45 * S.glow)
  })
}

function updateCamera(dt) {
  const t = S.t
  // chapter coordinate
  const i0 = clamp(Math.floor(S.u), 0, N - 2)
  const f = clamp(S.u - i0)
  // position along the rail
  const tt = S.u / (N - 1)
  curveP.getPoint(tt, tmpP)
  curveT.getPoint(tt, tmpT)
  const w = smooth(f)
  const mobile = isMobile
  cfg.fov = lerp(RAIL[i0].fov, RAIL[Math.min(i0 + 1, N - 1)].fov, w)
  const sxA = mobile ? 0 : RAIL[i0].sx
  const sxB = mobile ? 0 : RAIL[Math.min(i0 + 1, N - 1)].sx
  const syA = mobile ? RAIL[i0].sy : 0
  const syB = mobile ? RAIL[Math.min(i0 + 1, N - 1)].sy : 0
  cfg.sx = lerp(sxA, sxB, w)
  cfg.sy = lerp(syA, syB, w)

  // slow orbit + scroll-coupled parallax inside a chapter
  const near = Math.round(S.uRaw)
  const micro = clamp(S.uRaw - near, -0.5, 0.5)
  const amp = lerp(ORBIT[i0], ORBIT[Math.min(i0 + 1, N - 1)], w)
  const ang = (reduced ? 0 : Math.sin(t * 0.22 + i0) * amp) + micro * 0.55
  vA.copy(tmpP).sub(tmpT)
  qY.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, ang)
  vA.applyQuaternion(qY)
  vA.multiplyScalar(1 - Math.abs(micro) * 0.06)
  tmpP.copy(tmpT).add(vA)

  // dish focus (card open)
  if (S.fz > 0.001 && world) {
    const holder = world.items[activeIndexFocus()]
    holder.getWorldPosition(vB)
    const ds = distScale()
    const dp = vB.clone().add(new THREE.Vector3(0.12 * ds, 0.52 * ds, 1.08 * ds))
    const dt2 = vB.clone().add(new THREE.Vector3(0, 0.05, 0))
    const e = smooth(S.fz)
    tmpP.lerp(dp, e)
    tmpT.lerp(dt2, e)
    cfg.fov = lerp(cfg.fov, 30, e)
    cfg.sx = lerp(cfg.sx, mobile ? 0 : 0.0, e)
    cfg.sy = lerp(cfg.sy, mobile ? 0.2 : 0, e)
  }

  // pointer parallax
  const k = reduced ? 0 : 1
  vA.set(S.mx * 0.07 * k, -S.my * 0.04 * k, 0)
  const breathe = reduced ? 0 : Math.sin(t * 0.5) * 0.006
  vA.y += breathe

  // intro dolly
  if (S.intro < 1) {
    const e = 1 - Math.pow(1 - S.intro, 3.2)
    tmpP.lerpVectors(introFrom.p, tmpP, e)
    tmpT.lerpVectors(introFrom.t, tmpT, e)
    cfg.fov = lerp(44, cfg.fov, e)
  }
  camera.position.copy(tmpP).add(vA)
  camera.lookAt(tmpT)
  camera.fov = cfg.fov
  if (override.on) {
    camera.position.copy(override.p)
    camera.lookAt(override.t)
    camera.fov = override.fov
    cfg.sx = 0
    cfg.sy = 0
  }
  const W = innerWidth
  const H = innerHeight
  camera.setViewOffset(W, H, -cfg.sx * W, cfg.sy * H, W, H)
  camera.updateProjectionMatrix()
}
const activeIndexFocus = () => (S.focus >= 0 ? S.focus : activeIndex())

function tickCarousel(dt, t) {
  const rate = S.dragging ? 22 : 5.5
  S.ring = damp(S.ring, S.ringTarget, rate, dt)
  world.carousel.rotation.y = S.ring
  const cur = ((Math.round(-S.ring / STEP) % DISHES.length) + DISHES.length) % DISHES.length
  world.items.forEach((h, i) => {
    const { spin } = h.userData
    spin.rotation.y = -S.ring + t * 0.28 * (reduced ? 0.2 : 1) + i * 1.3
    const act = i === cur ? 1 : 0
    const sc = lerp(h.scale.x, 1 + act * 0.08, 1 - Math.exp(-6 * dt))
    h.scale.setScalar(sc)
  })
  if (S.chapter === 2 || Math.abs(S.u - 2) < 0.6) {
    const idx = activeIndex()
    if (idx !== S.active) {
      S.active = idx
      paintDish(idx)
    }
  }
}

function updateHotspots(t) {
  const on = S.chapter === 3 ? 1 : 0
  world.hotspots.forEach((s, i) => {
    const target = on * (0.75 + 0.25 * Math.sin(t * 2.4 + i * 1.7))
    s.material.opacity = lerp(s.material.opacity, target, 0.12)
    const base = 0.06 + 0.012 * Math.sin(t * 2.4 + i * 1.7)
    s.scale.setScalar(S.hs === i ? base * 1.35 : base)
  })
}

// Adaptive resolution: weak GPUs drop the render scale instead of dropping frames (off in promo mode: deterministic quality).
const gov = { n: 0, sum: 0, cool: 90 }
function govern(raw) {
  if (PROMO || NOGOV || !S.ready || raw > 0.5) return
  if (gov.cool > 0) return void gov.cool--
  gov.n++
  gov.sum += raw
  if (gov.n < 36) return
  const avg = gov.sum / gov.n
  gov.n = gov.sum = 0
  let next = DPR
  if (avg > 0.036 && DPR > 0.55) next = Math.max(0.55, DPR * 0.8)
  else if (avg < 0.0185 && DPR < DPR_MAX) next = Math.min(DPR_MAX, DPR * 1.12)
  if (Math.abs(next - DPR) > 0.01) {
    DPR = next
    gov.cool = 40
    resize()
  }
}

let lastT = performance.now()
function frame() {
  const now = performance.now()
  govern((now - lastT) / 1000)
  const dt = Math.min((now - lastT) / 1000, 0.05)
  lastT = now
  S.t += dt
  uTime.value = S.t
  finalPass.uniforms.uTime.value = S.t % 100

  // scroll → chapter coordinate
  const y = window.scrollY
  S.uRaw = uFromScroll(y)
  S.uTarget = dwell(S.uRaw)
  S.u = reduced || PROMO ? damp(S.u, S.uTarget, 14, dt) : damp(S.u, S.uTarget, 7, dt)
  const ch = clamp(Math.round(S.uRaw), 0, N - 1)
  if (S.ready) setChapter(ch)

  S.mx = damp(S.mx, S.tmx, 3.2, dt)
  S.my = damp(S.my, S.tmy, 3.2, dt)
  S.fz = damp(S.fz, S.focus >= 0 ? 1 : 0, 4, dt)

  // flame shared by the 3D candles and the film's CSS tint (same flick() signal)
  const fp = filmST ? filmST.progress : 0
  S.glow = damp(S.glow, fp > 0.02 && fp < 0.999 ? 1 : 0, 1.6, dt)
  if (filmEl && (S.glow > 0.01 || filmCover)) filmEl.style.setProperty('--flame', (0.5 + 0.5 * flick(S.t, 0) + 0.12 * S.glow).toFixed(3))

  tickCarousel(dt, S.t)
  updateHotspots(S.t)
  updateRig(S.u, S.t)
  updateCamera(dt)

  if (cursorEl && document.body.classList.contains('has-cursor')) {
    cur.x = damp(cur.x, cur.tx, 16, dt)
    cur.y = damp(cur.y, cur.ty, 16, dt)
    cursorEl.style.transform = `translate3d(${cur.x}px, ${cur.y}px, 0)`
  }
  if (!filmCover) composer.render(dt)
}

function startLoop() {
  lastT = performance.now()
  renderer.setAnimationLoop(frame)
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) renderer.setAnimationLoop(null)
  else if (S.ready || world) startLoop()
})

/* --------------------------------------------------------------------- tour */
function scrollTween(from, to, dur, ease = 'power3.inOut') {
  const o = { y: mids[from] }
  return gsap.fromTo(o, { y: mids[from] }, { y: mids[to], duration: dur, ease, immediateRender: false, onUpdate: () => window.scrollTo(0, o.y) })
}
function runTour() {
  computeMids()
  const tl = gsap.timeline()
  const at = (t, fn) => tl.call(fn, null, t)
  // film pin range: reveal completes at ~60% of the scrub; hold there ~3.5 s, then travel on to the carte
  const fs = filmST ? filmST.start : mids[1]
  const fe = filmST ? filmST.end : mids[1]
  const yHold = fs + (fe - fs) * 0.64
  const yTo = (y0, y1, dur, ease) => {
    const o = { y: y0 }
    return gsap.fromTo(o, { y: y0 }, { y: y1, duration: dur, ease, immediateRender: false, onUpdate: () => window.scrollTo(0, o.y) })
  }
  const D = 5.9 // extra time taken by the film
  tl.add(scrollTween(0, 1, 1.3), 4.4)
  tl.add(yTo(mids[1], yHold, 2.2, 'power1.inOut'), 6.9)
  tl.add(yTo(yHold, mids[2], 1.6, 'power2.inOut'), 12.6)
  at(8.4 + D, () => goDish(1))
  at(9.5 + D, () => goDish(2))
  at(10.6 + D, () => openDish(2))
  at(12.1 + D, () => closeDish())
  tl.add(scrollTween(2, 3, 1.2), 12.1 + D)
  at(13.6 + D, () => openHotspot(0))
  at(14.7 + D, () => closeHotspot())
  tl.add(scrollTween(3, 4, 1.1), 14.7 + D)
  at(15.9 + D, () => {
    setCov(4)
    $('#resName').value = 'Awa Koné'
    $('#resTel').value = '+225 07 00 00 00 00'
    const lab = $$('#slots input').find((x) => x.value === '20:30')
    if (lab) lab.checked = true
  })
  tl.add(scrollTween(4, 5, 1.0), 16.9 + D)
  tl.add(scrollTween(5, 0, 1.8, 'power2.inOut'), 18.8 + D)
  tl.call(() => (window.__tourDone = true), null, 21.4 + D)
  return tl
}

/* --------------------------------------------------------------------- boot */
const T0 = performance.now()
const mark = (m) => DEBUG && console.log(`[boot] ${m} ${Math.round(performance.now() - T0)}ms`)
async function boot() {
  resize()
  const assets = await loadAssets(manager, BASE)
  mark('assets')
  target = 1
  // environment
  const pm = new THREE.PMREMGenerator(renderer)
  assets.env.mapping = THREE.EquirectangularReflectionMapping
  scene.environment = pm.fromEquirectangular(assets.env).texture
  assets.env.dispose()
  pm.dispose()

  mark('pmrem')
  world = buildWorld({ scene, assets, isMobile })
  mark('world')
  initScroll()
  window.scrollTo(0, 0)
  computeMids()
  buildRail()
  S.u = 0
  paintDish(0)
  S.active = 0

  // warm the shaders (sequential for a smooth first frame)
  camera.position.copy(introFrom.p)
  camera.lookAt(introFrom.t)
  try {
    // compile against the composer's target: programs are keyed on the target's colour space / tone mapping
    renderer.setRenderTarget(composer.readBuffer)
    await renderer.compileAsync(scene, camera)
  } catch (e) {
    /* non-fatal */
  } finally {
    renderer.setRenderTarget(null)
  }
  mark('compiled')
  startLoop()
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  mark('frames')
  S.ready = true
  clearInterval(loaderTick)
  shown = 1
  paintLoader()
  window.__ready = true

  const wait = PROMO ? 120 : 650
  await new Promise((r) => setTimeout(r, wait))
  $('#loader').classList.add('is-done')
  setChapter(0)

  // cinematic intro
  const introDur = reduced ? 0.4 : PROMO ? 4.4 : 5.2
  gsap.to(renderer, { toneMappingExposure: 1.05, duration: reduced ? 0.3 : 1.8, ease: 'power2.out', delay: 0.15 })
  gsap.to(S, { intro: 1, duration: introDur, ease: 'none' })
  setTimeout(() => document.body.classList.add('is-ready'), reduced ? 100 : PROMO ? 1500 : 2300)
  setTimeout(() => {
    document.body.classList.remove('is-loading')
    ScrollTrigger.refresh()
  }, introDur * 1000 - 400)
  if (PROMO) {
    document.body.classList.remove('is-loading')
    document.body.style.overflow = 'hidden'
    runTour() // timeline is measured from the moment the page is ready
    window.__tourStart = performance.now()
  }
  if (DEBUG) {
    window.__dbg = { S, camera, scene, world, override, THREE, RAIL, goDish, openDish, openHotspot, renderer, composer, bloom, finalPass, key }
  }
}
boot().catch((e) => {
  console.error(e)
  clearInterval(loaderTick)
  $('#loader').classList.add('is-done')
  document.body.classList.remove('is-loading')
  document.body.classList.add('is-ready')
})
