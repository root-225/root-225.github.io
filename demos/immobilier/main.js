import * as THREE from 'three'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { mountFilm } from '../_shared/film.js'
import { createWorld } from './world.js'
import { HOTSPOTS, LISTINGS, QUARTIERS, STOPS } from './data.js'
gsap.registerPlugin(ScrollTrigger)

async function main() {

const qs = new URLSearchParams(location.search)
const AUTOPLAY = qs.get('autoplay') === '1'
const dbg = qs.has('debug') ? (...a) => console.log('[immo]', Math.round(performance.now()), ...a) : () => {}
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches
const isMobile = matchMedia('(pointer: coarse)').matches || innerWidth < 760
const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s))
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const TOUR_DURATION = 25.6

if (AUTOPLAY) document.body.classList.add('autoplay')
if (isMobile) document.body.classList.add('is-mobile')

const quality = {
  dpr: Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.75),
  shadow: isMobile ? 1024 : 2048,
  mirror: isMobile ? 256 : 512,
  far: isMobile ? 24 : 70,
  garden: !isMobile,
  bloom: !isMobile,
  msaa: isMobile ? 0 : 4,
}

// ---------------------------------------------------------------- Rendu
const canvas = $('#gl')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
renderer.setPixelRatio(quality.dpr)
renderer.setSize(innerWidth, innerHeight, false)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.8
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.transmissionResolutionScale = 0.5

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 1800)

// ---------------------------------------------------------------- Chargement
const loaderEl = $('#loader')
const pctEl = $('#ldPct')
const barEl = $('#ldBar')
const hintEl = $('#ldHint')
let shown = 0
let target = 0
let compiling = false
const manager = new THREE.LoadingManager()
manager.onProgress = (_u, loaded, total) => { target = total ? (loaded / total) * 92 : 0 }
const hints = ['Préparation de la villa…', 'Pose de la lumière…', 'Remplissage du bassin…', 'Plantation des palmiers…']
const progTick = gsap.ticker.add(() => {
  shown += (target - shown) * 0.12
  const v = Math.round(shown)
  pctEl.textContent = v
  barEl.style.transform = `scaleX(${shown / 100})`
  if (!compiling) hintEl.textContent = hints[Math.min(3, Math.floor(shown / 26))]
})
dbg('start')
const world = await createWorld({ renderer, scene, manager, quality })
dbg('world')
for (const h of HOTSPOTS) world.hotspotProxy(h.id, h.pos)

// ---------------------------------------------------------------- Niveau de qualité (adaptatif)
const forcedQ = qs.get('q')
const gpuName = (() => {
  try {
    const gl = renderer.getContext()
    const e = gl.getExtension('WEBGL_debug_renderer_info')
    return e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''
  } catch { return '' }
})()
const weakGpu = /Intel.*(UHD|HD Graphics)|Mali|Adreno|PowerVR|SwiftShader|llvmpipe|Basic Render/i.test(gpuName)
let tier = 0
if (!AUTOPLAY && forcedQ !== 'high' && (forcedQ === 'low' || isMobile || weakGpu)) tier = 1
world.setCheap(tier >= 1)

// ---------------------------------------------------------------- Post-traitement
const rt = new THREE.WebGLRenderTarget(innerWidth * quality.dpr, innerHeight * quality.dpr, { type: THREE.HalfFloatType, samples: quality.msaa })
const composer = new EffectComposer(renderer, rt)
composer.setPixelRatio(quality.dpr)
composer.setSize(innerWidth, innerHeight)
composer.addPass(new RenderPass(scene, camera))
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.15, 0.75, 2.2)
if (quality.bloom) composer.addPass(bloom)
composer.addPass(new OutputPass())
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, vig: { value: 0.28 }, grain: { value: 0.035 }, night: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time; uniform float vig; uniform float grain; uniform float night; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5; float v = smoothstep(0.85, 0.2, length(d * vec2(1.0, 0.9)));
      c.rgb *= mix(1.0 - vig, 1.0, v);
      // étalonnage doux : ombres teintées froides, hautes lumières chaudes
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb = mix(c.rgb, c.rgb * vec3(1.03, 1.0, 0.96), smoothstep(0.5, 1.0, l));
      c.rgb = mix(c.rgb, c.rgb * vec3(0.97, 1.0, 1.04), (1.0 - smoothstep(0.0, 0.4, l)) * 0.6);
      c.rgb = mix(vec3(l), c.rgb, 1.2);
      c.rgb += (h(vUv * 1200.0 + time) - 0.5) * grain;
      gl_FragColor = c;
    }`,
})
composer.addPass(grade)

// précompilation asynchrone des shaders, dans la configuration réelle du rendu (cible HDR du compositeur)
compiling = true
hintEl.textContent = 'Mise en lumière de la villa…'
target = 94
{
  const warm = []
  composer.passes.forEach((p) => {
    const mats = []
    for (const v of Object.values(p)) {
      if (v?.isShaderMaterial) mats.push(v)
      else if (Array.isArray(v)) v.forEach((x) => x?.isShaderMaterial && mats.push(x))
    }
    if (p.material?.isShaderMaterial) mats.push(p.material)
    if (p.fsQuad?.material) mats.push(p.fsQuad.material)
    mats.forEach((m) => warm.push(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)))
  })
  const warmScene = new THREE.Scene()
  warm.forEach((m) => { m.frustumCulled = false; warmScene.add(m) })
  renderer.setRenderTarget(composer.renderTarget1)
  await Promise.race([
    Promise.all([world.compile(camera), renderer.compileAsync(warmScene, camera)]),
    new Promise((r) => setTimeout(r, 40000)),
  ]).catch(() => {})
  renderer.setRenderTarget(null)
}
dbg('compiled', renderer.info.programs.length)
target = 99

// ---------------------------------------------------------------- Smooth scroll
const lenis = REDUCED ? null : new Lenis({ lerp: 0.09, smoothWheel: true, wheelMultiplier: 0.95 })
lenis?.on('scroll', ScrollTrigger.update)
gsap.ticker.lagSmoothing(0)
const scrollY = () => (lenis ? lenis.scroll : window.scrollY)
const scrollTo = (target, opts = {}) => {
  const y = typeof target === 'number' ? target : $(target).getBoundingClientRect().top + window.scrollY
  if (lenis) lenis.scrollTo(y, { duration: opts.duration ?? 1.6, easing: (t) => 1 - Math.pow(1 - t, 3), force: true, immediate: opts.immediate })
  else window.scrollTo({ top: y, behavior: opts.immediate ? 'auto' : 'smooth' })
}

// ---------------------------------------------------------------- Caméra : trajectoire pilotée par le défilement
const V3 = THREE.Vector3
const posCurve = new THREE.CatmullRomCurve3(STOPS.map((s) => new V3(...s.pos)), false, 'centripetal')
const tgtCurve = new THREE.CatmullRomCurve3(STOPS.map((s) => new V3(...s.tgt)), false, 'centripetal')
const N = STOPS.length
let anchors = []
const stopIndex = Object.fromEntries(STOPS.map((s, i) => [s.id, i]))

function computeAnchors() {
  const vh = innerHeight
  const hold = vh * 0.2
  anchors = STOPS.map((s, i) => {
    const el = $(s.el)
    const top = el.getBoundingClientRect().top + window.scrollY
    const extra = Math.max(0, el.offsetHeight - vh)
    return { start: i === 0 ? 0 : Math.max(0, top - hold), end: top + extra + (i === 0 ? hold : hold) }
  })
}
function paramAt(y) {
  if (y <= anchors[0].end) return 0
  for (let i = 1; i < N; i++) {
    if (y < anchors[i].start) {
      const a = anchors[i - 1].end, b = anchors[i].start
      return i - 1 + ease(clamp((y - a) / (b - a), 0, 1))
    }
    if (y <= anchors[i].end) return i
  }
  return N - 1
}

const pose = { pos: new V3(), tgt: new V3(), fov: 36 }
const scrollPose = { pos: new V3(), tgt: new V3(), fov: 36 }
let param = 0, paramS = 0

function evalScrollPose(u, out) {
  const t = clamp(u / (N - 1), 0, 1)
  posCurve.getPoint(t, out.pos)
  tgtCurve.getPoint(t, out.tgt)
  const i = Math.min(N - 2, Math.floor(u)), f = u - i
  out.fov = STOPS[i].fov + (STOPS[i + 1].fov - STOPS[i].fov) * f
  return out
}

// Vol caméra (clic sur une annonce, visite intérieure) et introduction
const fly = { active: false, t: 0, from: { pos: new V3(), tgt: new V3(), fov: 36 }, to: null, inside: false, lift: 4 }
const intro = { active: false, t: 0 }
const introPos = new THREE.CatmullRomCurve3([new V3(-27, 1.5, 31), new V3(-13, 2.0, 32), new V3(5, 4.0, 31), new V3(19, 6.2, 28)])
const introTgt = new THREE.CatmullRomCurve3([new V3(-3, 3.0, 0), new V3(-2.4, 3.3, 0), new V3(-1.6, 3.6, 0), new V3(-1.2, 3.7, 0)])

const orbit = { yaw: 0, pitch: 0, yawT: 0, pitchT: 0, dragging: false, auto: false, lastScroll: 0 }
const mouse = { x: 0, y: 0, sx: 0, sy: 0 }

function copyPose(a, b) { a.pos.copy(b.pos); a.tgt.copy(b.tgt); a.fov = b.fov }

function flyTo(p, { duration = 2.0, inside = false, lift = 4 } = {}) {
  copyPose(fly.from, pose)
  fly.to = { pos: p.pos.clone(), tgt: p.tgt.clone(), fov: p.fov }
  fly.inside = inside
  fly.lift = lift
  fly.active = true
  fly.t = 0
  gsap.killTweensOf(fly)
  gsap.to(fly, { t: 1, duration, ease: 'power3.inOut' })
  if (inside) { orbit.yawT = 0; orbit.pitchT = 0 }
}
function releaseFly(duration = 1.6) {
  if (!fly.active) return
  copyPose(fly.from, pose)
  fly.to = null
  fly.inside = false
  fly.t = 0
  gsap.killTweensOf(fly)
  gsap.to(fly, { t: 1, duration, ease: 'power2.inOut', onComplete: () => { fly.active = false } })
}

const tmpA = new V3(), tmpB = new V3(), tmpC = new V3()
let viewShiftX = 0, viewShiftY = 0
function updateCamera(dt) {
  const y = scrollY()
  param = paramAt(y)
  paramS += (param - paramS) * (1 - Math.exp(-dt * 7))
  evalScrollPose(paramS, scrollPose)

  if (intro.active) {
    const t = intro.t
    introPos.getPoint(t, pose.pos)
    introTgt.getPoint(t, pose.tgt)
    pose.fov = 48 + (STOPS[0].fov - 48) * t
  } else if (fly.active) {
    const e = fly.t
    const dest = fly.to ?? scrollPose
    pose.pos.lerpVectors(fly.from.pos, dest.pos, e)
    pose.tgt.lerpVectors(fly.from.tgt, dest.tgt, e)
    pose.pos.y += Math.sin(e * Math.PI) * (fly.to ? fly.lift : 0)
    pose.fov = fly.from.fov + (dest.fov - fly.from.fov) * e
  } else {
    copyPose(pose, scrollPose)
  }

  // orbite / regard
  if (orbit.auto && !orbit.dragging) orbit.yawT += dt * 0.22
  const k = 1 - Math.exp(-dt * 7)
  orbit.yaw += (orbit.yawT - orbit.yaw) * k
  orbit.pitch += (orbit.pitchT - orbit.pitch) * k
  mouse.sx += (mouse.x - mouse.sx) * (1 - Math.exp(-dt * 3.5))
  mouse.sy += (mouse.y - mouse.sy) * (1 - Math.exp(-dt * 3.5))

  tmpA.copy(pose.pos)
  tmpB.copy(pose.tgt)
  if (fly.inside && fly.to && !intro.active) {
    // regard à 360° depuis un point fixe
    tmpC.copy(tmpB).sub(tmpA)
    const base = Math.atan2(tmpC.x, tmpC.z)
    const yaw = base + orbit.yaw
    const pitch = clamp(Math.asin(tmpC.y / tmpC.length()) + orbit.pitch, -0.7, 0.7)
    const len = 6
    tmpB.set(tmpA.x + Math.sin(yaw) * Math.cos(pitch) * len, tmpA.y + Math.sin(pitch) * len, tmpA.z + Math.cos(yaw) * Math.cos(pitch) * len)
  } else {
    // orbite autour de la cible
    tmpC.copy(tmpA).sub(tmpB)
    const sph = new THREE.Spherical().setFromVector3(tmpC)
    sph.theta += orbit.yaw
    sph.phi = clamp(sph.phi - orbit.pitch, 0.25, 1.52)
    tmpC.setFromSpherical(sph)
    tmpA.copy(tmpB).add(tmpC)
  }
  // parallaxe souris
  const dist = tmpA.distanceTo(tmpB)
  const px = mouse.sx * dist * 0.012
  const py = mouse.sy * dist * 0.008
  camera.position.copy(tmpA)
  camera.up.set(0, 1, 0)
  camera.lookAt(tmpB)
  camera.translateX(px)
  camera.translateY(py)
  // respiration discrète
  const tt = performance.now() * 0.0003
  if (!REDUCED) { camera.position.y += Math.sin(tt * 2.1) * 0.03; camera.position.x += Math.cos(tt * 1.7) * 0.03 }

  // champ de vision adapté au format
  const aspect = innerWidth / innerHeight
  const widen = aspect < 1.5 ? Math.pow(1.5 / aspect, 0.42) : 1
  const fov = fly.inside && fly.to ? 72 : pose.fov
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * widen))
  camera.near = fly.inside ? 0.05 : 0.2
  camera.updateProjectionMatrix()
}

function applyViewOffset() {
  const w = innerWidth, h = innerHeight
  const aspect = w / h
  viewShiftX = aspect > 1.25 ? 0.13 : 0
  viewShiftY = aspect <= 1.25 ? 0.1 : 0
  camera.setViewOffset(w, h, -viewShiftX * w, viewShiftY * h, w, h)
}

// ---------------------------------------------------------------- Jour / nuit
const todState = { v: 0 }
const todBtn = $('#todBtn')
const todLabel = $('#todLabel')
const todRange = $('#todRange')
const segBtns = $$('.seg button')
function reflectTod() {
  const v = todState.v
  document.body.dataset.tod = v > 0.42 ? 'night' : 'day'
  todLabel.textContent = v < 0.25 ? 'Jour' : v < 0.75 ? 'Crépuscule' : 'Nuit'
  todRange.value = Math.round(v * 100)
  todRange.style.setProperty('--p', v * 100 + '%')
  const idx = v < 0.25 ? 0 : v < 0.75 ? 1 : 2
  segBtns.forEach((b, i) => b.classList.toggle('on', i === idx))
}
function setTod(v, duration = 2.6) {
  gsap.killTweensOf(todState)
  if (REDUCED) duration = 0.01
  gsap.to(todState, { v, duration, ease: 'power2.inOut', onUpdate: () => { world.setTime(todState.v); reflectTod() } })
}
todBtn.addEventListener('click', () => setTod(todState.v < 0.5 ? 1 : 0))
segBtns.forEach((b) => b.addEventListener('click', () => setTod(parseFloat(b.dataset.tod))))
todRange.addEventListener('input', () => { gsap.killTweensOf(todState); todState.v = todRange.value / 100; world.setTime(todState.v); reflectTod() })

// ---------------------------------------------------------------- Fiches (points d'intérêt et annonces)
const card = $('#card')
const cardPh = $('#cardPh')
let cardOpen = null
let snapshotReq = false
function fillCard({ kick, title, text, specs, cta }) {
  $('#cardKick').textContent = kick
  $('#cardTitle').textContent = title
  $('#cardText').textContent = text
  $('#cardSpecs').innerHTML = specs.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')
  $('#cardCta').textContent = cta || 'Prendre rendez-vous'
  cardPh.style.backgroundImage = ''
  cardPh.classList.remove('has')
  card.classList.add('open')
  card.setAttribute('aria-hidden', 'false')
  setTimeout(() => (snapshotReq = true), AUTOPLAY ? 350 : 900)
}
function closeCard() {
  card.classList.remove('open')
  card.setAttribute('aria-hidden', 'true')
  cardOpen = null
  $$('.hs').forEach((h) => h.classList.remove('on'))
  $$('.tag').forEach((h) => h.classList.remove('on'))
  $$('#cards li').forEach((h) => h.classList.remove('on'))
}
$('#cardX').addEventListener('click', () => { closeCard(); if (fly.active && fly.to && !fly.inside) releaseFly() })

function openHotspot(id, { scroll = true } = {}) {
  const h = HOTSPOTS.find((x) => x.id === id)
  if (!h) return
  if (scroll && Math.abs(param - stopIndex[id]) > 0.3) scrollTo('#stop-' + id, { duration: 1.4 })
  cardOpen = 'h:' + id
  fillCard({ kick: h.kicker, title: h.title, text: h.text, specs: h.specs, cta: 'Visiter cette villa' })
  $$('.hs').forEach((el) => el.classList.toggle('on', el.dataset.id === id))
}
$$('[data-open]').forEach((b) => b.addEventListener('click', () => openHotspot(b.dataset.open)))

// points chauds HTML (positions projetées chaque image)
const hsLayer = $('#hotspots')
const hsEls = HOTSPOTS.map((h) => {
  const b = document.createElement('button')
  b.className = 'hs'
  b.type = 'button'
  b.dataset.id = h.id
  b.innerHTML = `<i></i><span>${h.title}</span>`
  b.setAttribute('aria-label', `${h.title} — voir les détails`)
  b.addEventListener('click', (e) => { e.stopPropagation(); openHotspot(h.id) })
  hsLayer.appendChild(b)
  return { el: b, pos: new V3(...h.pos), id: h.id }
})

// ---------------------------------------------------------------- Annonces
const fmtPrice = (p) => `${p} M FCFA`
const state = { type: 'all', quartier: 'all', max: 700, selected: null }
const cardsEl = $('#cards')
const tagsEl = $('#tags')
const qSel = $('#fQuartier')
QUARTIERS.forEach((q) => { const o = document.createElement('option'); o.value = q; o.textContent = q; qSel.appendChild(o) })

const liEls = LISTINGS.map((l) => {
  const li = document.createElement('li')
  li.dataset.id = l.id
  li.innerHTML = `<button type="button" class="lc">
    <span class="lc-top"><span class="lc-q">${l.quartier} · ${l.type === 'villa' ? 'Villa' : 'Appartement'}</span><span class="lc-p">${fmtPrice(l.price)}</span></span>
    <span class="lc-n">${l.name}</span>
    <span class="lc-d">${l.desc}</span>
    <span class="lc-s"><b>${l.beds}</b> ch. <i></i> <b>${l.area}</b> m² <i></i> ${l.land}</span>
  </button>`
  li.querySelector('button').addEventListener('click', () => selectListing(l.id))
  cardsEl.appendChild(li)
  const t = document.createElement('button')
  t.type = 'button'
  t.className = 'tag'
  t.dataset.id = l.id
  t.innerHTML = `<b>${l.price} M</b><span>${l.name}</span>`
  t.addEventListener('click', (e) => { e.stopPropagation(); selectListing(l.id) })
  tagsEl.appendChild(t)
  return { l, li, tag: t }
})

const match = (l) => (state.type === 'all' || l.type === state.type) && (state.quartier === 'all' || l.quartier === state.quartier) && l.price <= state.max
function applyFilters() {
  let n = 0
  liEls.forEach(({ l, li, tag }) => {
    const ok = match(l)
    li.classList.toggle('off', !ok)
    tag.classList.toggle('off', !ok)
    if (ok) n++
  })
  $('#fCount').textContent = n === 0 ? 'Aucun bien ne correspond : élargissez vos critères.' : `${n} bien${n > 1 ? 's' : ''} correspondant${n > 1 ? 's' : ''}`
  const vis = $$('#cards li:not(.off)')
  if (!REDUCED) gsap.fromTo(vis, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.55, stagger: 0.06, ease: 'power3.out', overwrite: true })
}
$$('.chip').forEach((c) => c.addEventListener('click', () => { $$('.chip').forEach((x) => x.classList.toggle('on', x === c)); state.type = c.dataset.type; applyFilters() }))
qSel.addEventListener('change', () => { state.quartier = qSel.value; applyFilters() })
$('#fPrice').addEventListener('input', (e) => {
  state.max = +e.target.value
  $('#fPriceOut').textContent = fmtPrice(state.max)
  e.target.style.setProperty('--p', ((state.max - 50) / 650) * 100 + '%')
  applyFilters()
})
$('#fPrice').style.setProperty('--p', '100%')

function listingPose(l) {
  const b = world.buildings[l.building]
  b.group.updateMatrixWorld(true)
  const pos = b.group.localToWorld(new V3(...l.cam.off))
  const tgt = b.group.localToWorld(new V3(...l.cam.look))
  return { pos, tgt, fov: l.cam.fov }
}
function selectListing(id) {
  const l = LISTINGS.find((x) => x.id === id)
  if (!l) return
  state.selected = id
  cardOpen = 'l:' + id
  liEls.forEach((e) => { e.li.classList.toggle('on', e.l.id === id); e.tag.classList.toggle('on', e.l.id === id) })
  flyTo(listingPose(l), { duration: 2.2, lift: l.building === 'D' ? 6 : 10 })
  fly.scrollAtStart = scrollY()
  fillCard({
    kick: `${l.quartier} · ${l.type === 'villa' ? 'Villa' : 'Appartement'}`,
    title: l.name,
    text: l.desc,
    specs: [['Prix', fmtPrice(l.price)], ['Surface', `${l.area} m²`], ['Chambres', l.beds], ['Extérieur', l.land]],
    cta: 'Visiter ce bien',
  })
  $('#cardCta').dataset.go = '#contact'
}
applyFilters()

// ---------------------------------------------------------------- Interaction directe : orbite + rayons
const ray = new THREE.Raycaster()
const ndc = new THREE.Vector2()
let down = null
const isUI = (t) => t.closest('button, a, input, select, textarea, label, .panel, .card, .cards, .filters, summary, details')
window.addEventListener('pointerdown', (e) => {
  if (isUI(e.target)) return
  down = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId, t: performance.now() }
  orbit.dragging = true
})
window.addEventListener('pointermove', (e) => {
  mouse.x = (e.clientX / innerWidth - 0.5) * 2
  mouse.y = -(e.clientY / innerHeight - 0.5) * 2
  if (!down || !orbit.dragging) return
  const dx = e.clientX - down.x, dy = e.clientY - down.y
  down.x = e.clientX; down.y = e.clientY
  down.moved += Math.abs(dx) + Math.abs(dy)
  const inside = fly.inside && fly.to
  if (inside) { orbit.yawT -= dx * 0.0042; orbit.pitchT = clamp(orbit.pitchT + dy * 0.0032, -0.6, 0.6) }
  else { orbit.yawT -= dx * 0.0052; orbit.pitchT = clamp(orbit.pitchT + dy * 0.0035, -0.5, 0.6) }
  orbit.lastScroll = scrollY()
  document.body.classList.add('dragging')
})
const endDrag = (e) => {
  if (!down) return
  orbit.dragging = false
  document.body.classList.remove('dragging')
  if (down.moved < 6) pick(e)
  down = null
}
window.addEventListener('pointerup', endDrag)
window.addEventListener('pointercancel', endDrag)

function pick(e) {
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1)
  // le décalage de vue est pris en compte par la caméra elle-même
  ray.setFromCamera(ndc, camera)
  const hit = ray.intersectObjects(world.proxies, false)[0]
  if (hit && Math.abs(param - 2.5) < 2.2) { openHotspot(hit.object.userData.hotspot, { scroll: true }); return }
  if (Math.abs(param - stopIndex.biens) < 0.5) {
    const hits = ray.intersectObjects([world.buildings.A.group, world.buildings.B.group, world.buildings.C.group, world.buildings.D.group], true)
    for (const h of hits) {
      let o = h.object
      while (o) {
        const key = Object.keys(world.buildings).find((k) => world.buildings[k].group === o)
        if (key) {
          const l = LISTINGS.find((x) => x.building === key && match(x)) || LISTINGS.find((x) => x.building === key)
          if (l) selectListing(l.id)
          return
        }
        o = o.parent
      }
    }
  }
}

// retour automatique de l'orbite quand on défile
function relaxOrbit() {
  if (Math.abs(scrollY() - orbit.lastScroll) > 60 && !orbit.dragging && !(fly.inside && fly.to)) { orbit.yawT = 0; orbit.pitchT = 0; orbit.auto = false }
}

// ---------------------------------------------------------------- Visite intérieure
const enterBtn = $('#enterBtn'), exitBtn = $('#exitBtn'), orbitBtn = $('#orbitBtn'), insideHint = $('#insideHint')
function enterInside() {
  closeCard()
  lenis?.stop()
  document.body.classList.add('inside')
  exitBtn.hidden = false
  insideHint.hidden = false
  setTimeout(() => (insideHint.hidden = true), 5000)
  flyTo({ pos: new V3(1.2, 1.62, 2.1), tgt: new V3(-5.4, 1.2, -1.6), fov: 72 }, { duration: 2.6, inside: true, lift: 0 })
  orbit.yawT = 0
}
function exitInside() {
  document.body.classList.remove('inside')
  exitBtn.hidden = true
  insideHint.hidden = true
  orbit.yawT = 0; orbit.pitchT = 0
  releaseFly(1.8)
  lenis?.start()
}
enterBtn.addEventListener('click', enterInside)
exitBtn.addEventListener('click', exitInside)
orbitBtn.addEventListener('click', () => { orbit.auto = !orbit.auto; orbitBtn.textContent = orbit.auto ? 'Arrêter la rotation' : 'Tourner autour'; orbit.lastScroll = scrollY() })

// ---------------------------------------------------------------- Navigation
$$('[data-go]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault()
  if (fly.active && fly.to && !fly.inside) releaseFly(0.9)
  scrollTo(a.dataset.go, { duration: 1.8 })
}))
$('#contactForm').addEventListener('submit', (e) => {
  e.preventDefault()
  const nom = new FormData(e.target).get('nom')?.toString().trim()
  $('#formOk').textContent = nom ? `Merci ${nom}, votre demande de visite est enregistrée (démonstration : aucun message n'est envoyé).` : 'Indiquez votre nom pour continuer.'
})

// ---------------------------------------------------------------- Défilement : apparitions
function split(el) {
  const txt = el.textContent
  el.innerHTML = ''
  const out = []
  for (const ch of txt) {
    const w = document.createElement('span'); w.className = 'ch'
    const i = document.createElement('span'); i.textContent = ch
    w.appendChild(i); el.appendChild(w); out.push(i)
  }
  return out
}
const chars = []
$$('[data-split]').forEach((el) => {
  const em = el.querySelector('em')
  chars.push(...split(em || el))
})
// Film IA : le rendu WebGL est suspendu tant qu'il couvre l'écran
let filmCover = false
const filmFx = mountFilm($('#film'), { gsap, ScrollTrigger, onCover: (v) => { if (filmCover && !v) gSkip = 30; filmCover = v } })
if (!REDUCED && !AUTOPLAY) {
  $$('.reveal').forEach((el) => gsap.from(el, { opacity: 0, y: 36, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 85%', toggleActions: 'play none none reverse' } }))
}
ScrollTrigger.create({
  trigger: '#jour-nuit', start: 'top 60%', end: 'bottom 40%',
  onEnter: () => setTod(1, 3.4),
  onLeave: () => setTod(0, 2.2),
  onEnterBack: () => setTod(1, 3.0),
  onLeaveBack: () => setTod(0, 2.2),
})
ScrollTrigger.create({ trigger: '#biens', start: 'top 70%', end: 'bottom 30%', onLeave: () => { if (cardOpen?.startsWith('l:')) closeCard(); releaseFly() }, onLeaveBack: () => { if (cardOpen?.startsWith('l:')) closeCard(); releaseFly() } })
lenis?.on('scroll', () => {
  relaxOrbit()
  if (fly.active && fly.to && !fly.inside && state.selected) {
    // l'utilisateur reprend la main : on revient à la trajectoire
    if (Math.abs(scrollY() - (fly.scrollAtStart ?? scrollY())) > 140) { releaseFly(); fly.scrollAtStart = null; state.selected = null }
  }
})

// ---------------------------------------------------------------- Projection des points chauds
const proj = new V3()
function updateOverlays() {
  const w = innerWidth, h = innerHeight
  const inVilla = param > 0.55 && param < 4.7
  hsEls.forEach(({ el, pos, id }) => {
    proj.copy(pos).project(camera)
    const onScreen = proj.z < 1 && Math.abs(proj.x) < 1.05 && Math.abs(proj.y) < 1.05
    const near = Math.abs(param - stopIndex[id]) < 1.05
    const vis = inVilla && onScreen && near && !fly.inside && !filmFx.timeline.scrollTrigger.isActive
    el.classList.toggle('show', vis)
    if (vis) el.style.transform = `translate3d(${(proj.x * 0.5 + 0.5) * w}px, ${(-proj.y * 0.5 + 0.5) * h}px, 0)`
  })
  const inBiens = Math.abs(param - stopIndex.biens) < 0.6 && !fly.inside
  const slot = {}
  liEls.forEach(({ l, tag }) => {
    const b = world.buildings[l.building]
    proj.copy(b.anchor).project(camera)
    const onScreen = proj.z < 1 && Math.abs(proj.x) < 1.1 && Math.abs(proj.y) < 1.1
    const k = (slot[l.building] = (slot[l.building] ?? -1) + (match(l) ? 1 : 0))
    const vis = inBiens && onScreen && match(l)
    tag.classList.toggle('show', vis)
    if (vis) tag.style.transform = `translate3d(${(proj.x * 0.5 + 0.5) * w}px, ${(-proj.y * 0.5 + 0.5) * h + k * 46}px, 0)`
  })
}

// ---------------------------------------------------------------- Redimensionnement
function onResize() {
  const w = innerWidth, h = innerHeight
  renderer.setSize(w, h, false)
  composer.setSize(w, h)
  bloom.setSize?.(w, h)
  camera.aspect = w / h
  applyViewOffset()
  ScrollTrigger.refresh()
  computeAnchors()
}
let rz
window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(onResize, 120) })
document.fonts?.ready.then(() => { ScrollTrigger.refresh(); computeAnchors() })
applyViewOffset()
computeAnchors()

// ---------------------------------------------------------------- Gouverneur de performance
let gAcc = 0, gN = 0, gSkip = 30
function applyTier(l) {
  tier = l
  world.setCheap(l >= 1)
  if (l >= 2) {
    quality.dpr = Math.max(0.8, quality.dpr * 0.72)
    renderer.setPixelRatio(quality.dpr)
    composer.setPixelRatio(quality.dpr)
    composer.renderTarget1.samples = 0
    composer.renderTarget2.samples = 0
    composer.setSize(innerWidth, innerHeight)
  }
  gSkip = 30
}
function governor(deltaMs) {
  if (AUTOPLAY || forcedQ || navigator.webdriver || tier >= 2 || !ready) return
  if (gSkip > 0) { gSkip--; return }
  gAcc += Math.min(250, deltaMs || 16); gN++
  if (gN >= 40) {
    if (gAcc / gN > 52) applyTier(tier + 1)
    gAcc = 0; gN = 0
  }
}

// ---------------------------------------------------------------- Boucle
let last = performance.now()
let frames = 0
let ready = false
gsap.ticker.add((time, deltaMs) => {
  if (document.hidden) return
  lenis?.raf(time * 1000)
  const dt = Math.min(0.05, (deltaMs || 16) / 1000)
  world.update(dt)
  updateCamera(dt)
  const s = world.state
  renderer.toneMappingExposure = s.exposure
  bloom.strength = s.bloom
  bloom.enabled = quality.bloom && (tier === 0 || s.lamps > 0.05)
  bloom.threshold = 2.4 - 1.5 * s.lamps
  grade.uniforms.time.value = (performance.now() % 1000) / 1000
  grade.uniforms.vig.value = 0.2 + 0.18 * s.lamps
  if (!filmCover) {
    composer.render(dt)
    governor(deltaMs)
  }
  if (snapshotReq && !filmCover) {
    snapshotReq = false
    try { cardPh.style.backgroundImage = `url(${canvas.toDataURL('image/jpeg', 0.72)})`; cardPh.classList.add('has') } catch { /* ignore */ }
  }
  updateOverlays()
  frames++
  if (frames < 5) dbg('frame', frames, renderer.info.programs.length)
  if (!ready && frames === 3) { ready = true; onReady() }
})

// ---------------------------------------------------------------- Introduction + visite scénarisée
function hideLoader() {
  gsap.ticker.remove(progTick)
  pctEl.textContent = '100'
  barEl.style.transform = 'scaleX(1)'
  if (AUTOPLAY) { loaderEl.remove(); return }
  gsap.to(loaderEl, { opacity: 0, duration: 0.9, delay: 0.35, ease: 'power2.out', onComplete: () => loaderEl.remove() })
}

function playIntro(duration = 4.6) {
  if (REDUCED && !AUTOPLAY) { document.body.classList.add('intro-done'); lenis?.start(); return }
  intro.active = true
  intro.t = 0
  lenis?.stop()
  const tl = gsap.timeline({ onComplete: () => { intro.active = false; lenis?.start(); document.body.classList.add('intro-done') } })
  tl.to(intro, { t: 1, duration, ease: 'power2.inOut' }, 0)
  tl.fromTo('#top', { yPercent: -120, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1.1, ease: 'power3.out' }, duration * 0.55)
  tl.from(chars, { yPercent: 115, duration: 1.15, stagger: 0.045, ease: 'power4.out' }, 0.5)
  tl.from('.eyebrow', { opacity: 0, y: 14, duration: 1, ease: 'power2.out' }, 1.2)
  tl.from('.hero .lead', { opacity: 0, y: 18, duration: 1, ease: 'power2.out' }, 2.0)
  tl.from('.hero .cta-row', { opacity: 0, y: 18, duration: 1, ease: 'power2.out' }, 2.4)
  tl.from('.scroll-cue, .drag-tip', { opacity: 0, duration: 1 }, duration - 0.6)
  return tl
}

function runTour() {
  window.__tourDuration = TOUR_DURATION
  const tl = gsap.timeline()
  const at = (t, fn) => tl.call(fn, null, t)
  const fst = filmFx.timeline.scrollTrigger
  const fy = (k) => fst.start + (fst.end - fst.start) * k
  at(4.7, () => scrollTo(fy(0), { duration: 1.1 }))
  at(5.9, () => scrollTo(fy(0.9), { duration: 3.0 }))
  at(9.0, () => scrollTo('#stop-salon', { duration: 1.4 }))
  at(10.3, () => openHotspot('salon', { scroll: false }))
  at(12.0, () => { closeCard(); scrollTo('#stop-piscine', { duration: 1.3 }) })
  at(13.7, () => scrollTo('#stop-suite', { duration: 1.7 }))
  at(15.4, () => openHotspot('suite', { scroll: false }))
  at(16.9, () => { closeCard(); scrollTo('#jour-nuit', { duration: 1.3 }) })
  at(18.0, () => setTod(1, 2.0))
  at(19.7, () => scrollTo('#biens', { duration: 1.3 }))
  at(21.0, () => selectListing('palmiers'))
  at(22.9, () => { closeCard(); releaseFly(1.2); state.selected = null; scrollTo('#hero', { duration: 2.3 }) })
  at(23.0, () => setTod(0, 2.0))
  at(23.4, () => document.body.classList.add('ending'))
  at(23.6, () => $('#endcard').classList.add('show'))
  return tl
}

function onReady() {
  // état initial : lampes éteintes, jour
  reflectTod()
  hideLoader()
  window.__ready = true
  if (AUTOPLAY) {
    document.body.style.cursor = 'none'
    playIntro(4.5)
    runTour()
    window.__tourStart = performance.now()
  } else {
    playIntro(4.8)
  }
}

// pas de rendu en arrière-plan : le ticker GSAP s'arrête avec la page ; au retour on évite un saut de delta
document.addEventListener('visibilitychange', () => { if (!document.hidden) gsap.ticker.lagSmoothing(0) })

// accès debug (lecture seule) pour les contrôles automatisés
window.__immo = { renderer, composer, bloom, scene, world, camera, scrollTo, setTod, selectListing, openHotspot, enterInside, exitInside, get param() { return param } }

}

main().catch((e) => console.error(e))
