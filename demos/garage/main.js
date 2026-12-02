import * as THREE from 'three'
import Lenis from 'lenis'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SERVICES, PARTS, REVIEWS, fmtPrice } from './data.js'
import { buildWheel } from './wheel.js'
import { buildWorld } from './props.js'
import { mountFilm } from '../_shared/film.js'
import { patchScan, scanUniforms, createComposer } from './fx.js'

gsap.registerPlugin(ScrollTrigger)

const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

const qs = new URLSearchParams(location.search)
const PROMO = qs.get('autoplay') === '1'
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches && !PROMO
const coarse = matchMedia('(pointer: coarse)').matches
const lowPower = !PROMO && (coarse || Math.min(innerWidth, innerHeight) < 600)
const forcedTier = qs.get('tier') !== null ? +qs.get('tier') : null
const CAPTURE = qs.get('capture') === '1'
let tier = forcedTier ?? (lowPower ? 0 : 2)
const html = document.documentElement
if (PROMO) {
  html.classList.add('promo')
  document.body.classList.add('promo')
}

// UI scale for promo recordings (so text stays legible at 1080 px wide)
function setUnit() {
  const portrait = innerHeight > innerWidth
  let u = 1
  if (PROMO) u = clamp(Math.min(innerWidth / (portrait ? 540 : 1440), innerHeight / (portrait ? 960 : 900)), portrait ? 1 : 0.5, 2.4)
  html.style.setProperty('--u', u.toFixed(3))
}
setUnit()

/* ------------------------------------------------------------------ DOM refs */
const loaderEl = $('#loader')
const loaderFill = $('#loader-fill')
const loaderPct = $('#loader-pct')
const labelsEl = $('#labels')
const infoEl = $('#infocard')
const dragHint = $('#drag-hint')

/* ------------------------------------------------------------------ renderer */
const canvas = $('#gl')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: tier < 1, powerPreference: 'high-performance', alpha: false })
const maxDprFor = () => (tier >= 2 ? 1.75 : tier === 1 ? 1.25 : lowPower ? 1.25 : 1)
const dprNow = () => Math.min(window.devicePixelRatio || 1, maxDprFor())
renderer.setPixelRatio(dprNow())
renderer.setSize(innerWidth, innerHeight, false)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.05
renderer.outputColorSpace = THREE.SRGBColorSpace

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x090807)
const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 0.05, 80)

/* ------------------------------------------------------------------ loading */
const manager = new THREE.LoadingManager()
let loadPct = 0
manager.onProgress = (_u, loaded, total) => {
  loadPct = Math.max(loadPct, Math.round((loaded / Math.max(total, 1)) * 100))
  setLoader(loadPct)
}
function setLoader(p) {
  loaderFill.style.width = p + '%'
  loaderPct.textContent = Math.round(p) + '%'
}

window.__marks = []
const mark = (l) => window.__marks.push([l, Math.round(performance.now())])
async function boot() {
  mark("boot")
  setLoader(2)
  // web fonts are drawn into canvases (tyre text, decals): wait for them
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('800 100px "Barlow Condensed"'),
        document.fonts.load('700 30px "Barlow Condensed"'),
        document.fonts.load('600 30px "IBM Plex Mono"'),
        document.fonts.load('600 30px "Barlow"'),
      ]),
      new Promise((r) => setTimeout(r, 2500)),
    ])
  } catch {}
  setLoader(8)
  mark("fonts")

  const quality = lowPower ? 0.5 : 1
  const wheel = buildWheel({ quality })
  setLoader(20)
  mark("wheel built")
  const stage = new THREE.Group()
  stage.position.set(0, 0.0705 + 0.3405, 0)
  stage.add(wheel.root)
  scene.add(stage)
  wheel.materials.filter((m) => m.isMeshStandardMaterial).forEach(patchScan)

  const world = await buildWorld({ scene, renderer, manager, quality, tyreGeo: wheel.tyreGeoLow, rubber: wheel.rubber, mobile: lowPower })
  mark("world loaded")
  setLoader(96)
  return { wheel, stage, world }
}

/* ------------------------------------------------------------------ camera rig + shots */
const rig = { tx: 0, ty: 0.45, tz: 0, az: 32, el: 12, r: 0.6, rw: 0.6, fov: 34, yaw: 0.56, rx: 0, e: 0, ox: 0.14, oy: 0, roll: 0 }
const shots = {
  intro: { tgt: [0, 1.0, 0], az: -18, el: 26, r: 3.4, rw: 3.4, fov: 36, yaw: 0.2, rx: 0, e: 0, off: [0, 0], offP: [0, 0] },
  hero: { tgt: [0, 0.46, 0], az: 30, el: 10, r: 0.56, rw: 0.56, fov: 34, yaw: 0.52, rx: 0, e: 0, off: [0.15, -0.01], offP: [0, 0.28] },
  'svc-vidange': { tgt: [3.4, 1.12, -1.78], az: -24, el: 16, r: 0.5, rw: 0.62, fov: 34, yaw: 0.52, rx: 0, e: 0, off: [0.17, 0], offP: [0, 0.2] },
  'svc-clim': { tgt: [2.45, 1.07, -1.9], az: -20, el: 22, r: 0.3, rw: 0.36, fov: 34, yaw: 0.52, rx: 0, e: 0, off: [0.17, 0], offP: [0, 0.2] },
  'svc-diagnostic': { tgt: [-3.4, 1.4, -1.9], az: 28, el: 5, r: 0.36, rw: 0.44, fov: 34, yaw: 0.52, rx: 0, e: 0, off: [0.17, 0], offP: [0, 0.22] },
  'svc-carrosserie': { tgt: [-2.8, 1.0, 1.38], az: 43, el: 8, r: 0.56, rw: 0.62, fov: 34, yaw: 0.52, rx: 0, e: 0, off: [0.17, 0], offP: [0, 0.2] },
  'svc-freinage': { tgt: [0, 0.44, 0.0], az: -38, el: 12, r: 0.62, rw: 0.62, fov: 34, yaw: 0.5 + Math.PI, rx: 0, e: 0.62, off: [0.17, 0], offP: [0, 0.2] },
  diagnostic: { tgt: [0, 0.45, 0], az: -26, el: 8, r: 0.52, rw: 0.52, fov: 34, yaw: -0.46, rx: 0, e: 0, off: [-0.17, 0], offP: [0, 0.2] },
  explode: {
    tgt: [0.17, 0.45, 0.17], az: 18, el: 13, r: 0.52, rw: 0.62, rE: 0.6, rwE: 1.34, fov: 34, yaw: 1.2, rx: 0, e: 0, off: [0.12, 0.02], offP: [0, -0.06],
    portrait: { tgt: [0, 0.72, 0], r: 0.62, rw: 0.62, rE: 1.55, rwE: 0.5, yaw: Math.PI, rx: -Math.PI / 2 - 0.3, el: 8, az: 0 },
  },
  avis: { tgt: [0, 1.3, -0.4], az: 0, el: 6, r: 2.2, rw: 2.2, fov: 40, yaw: 0.52, rx: 0, e: 0, off: [0, -0.18], offP: [0, 0.2] },
  rdv: { tgt: [0, 0.46, 0], az: 20, el: 7, r: 0.54, rw: 0.54, fov: 34, yaw: 0.38, rx: 0, e: 0, off: [-0.17, 0], offP: [0, 0.22] },
  contact: { tgt: [-0.2, 2.4, -2.4], az: 8, el: -3, r: 2.7, rw: 3.4, fov: 40, yaw: 0.52, rx: 0, e: 0, off: [0.12, 0], offP: [0, 0.2] },
}
let currentShot = 'intro'
function applyShot(name, instant = false, dur = 2.0) {
  const aspect = innerWidth / innerHeight
  const portrait = aspect < 1
  let s = shots[name]
  if (portrait && s.portrait) s = { ...s, ...s.portrait }
  const o = portrait ? s.offP : s.off
  const target = {
    tx: s.tgt[0], ty: s.tgt[1], tz: s.tgt[2], az: s.az, el: s.el, fov: s.fov,
    yaw: s.yaw, rx: s.rx, ox: o[0], oy: o[1], r: s.r, rw: s.rw,
  }
  currentShot = name
  rig.rE = s.rE ?? s.r
  rig.rwE = s.rwE ?? s.rw
  rig.isExplode = name === 'explode'
  rig.shotE = s.e
  // take the shortest way round for azimuth / yaw
  const wrap = (from, to) => from + ((((to - from + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI
  target.yaw = wrap(rig.yaw, target.yaw)
  gsap.killTweensOf(rig, 'tx,ty,tz,az,el,fov,yaw,rx,ox,oy,r,rw')
  if (instant) Object.assign(rig, target)
  else gsap.to(rig, { ...target, duration: dur, ease: 'power3.inOut', overwrite: false })
}

const state = {
  section: 'hero',
  e: 0, // exploded amount (smoothed)
  eScroll: 0,
  hover: null,
  selected: null,
  userYaw: 0,
  userPitch: 0,
  velYaw: 0,
  dragging: false,
  spinSpeed: 0.3,
  spinAngle: 0,
  scan: 0,
  scanOn: false,
  power: 0,
  monitorLive: false,
  intro: true,
  mx: 0,
  my: 0,
  smx: 0,
  smy: 0,
  service: 'vidange',
  paused: false,
  explodeP: 0,
}

/* ------------------------------------------------------------------ main */
const ctx = {}
boot()
  .then(init)
  .catch((err) => {
    console.error('boot failed', err)
    loaderEl.querySelector('.loader-meta span').textContent = 'Erreur de chargement 3D'
  })

async function init({ wheel, stage, world }) {
  mark('init')
  Object.assign(ctx, { wheel, stage, world })
  let composerBits = null
  const size = () => ({ w: Math.round(innerWidth * dprNow()), h: Math.round(innerHeight * dprNow()) })
  const buildComposer = () => {
    if (composerBits) {
      composerBits.composer.dispose?.()
      composerBits = null
    }
    document.body.classList.toggle('composer', tier >= 1)
    renderer.setPixelRatio(dprNow())
    renderer.setSize(innerWidth, innerHeight, false)
    if (tier >= 1) {
      composerBits = createComposer(renderer, scene, camera, { tier, size: size() })
      composerBits.composer.setPixelRatio(dprNow())
      composerBits.composer.setSize(innerWidth, innerHeight)
    }
  }
  buildComposer()
  mark('composer')
  // compile against the same target the first frame renders into (composer buffer => other tone-mapping/colour-space programs)
  try {
    if (composerBits) renderer.setRenderTarget(composerBits.composer.readBuffer)
    await renderer.compileAsync(scene, camera)
  } catch (e) { console.warn('compileAsync', e) }
  renderer.setRenderTarget(null)
  mark('compiled')

  // scan line sprite (billboard bar)
  const scanBar = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 0.012),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.4, 0.1).multiplyScalar(3), transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false })
  )
  const scanGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 0.2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { c: { value: new THREE.Color(1, 0.35, 0.08) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: 'uniform vec3 c; varying vec2 vUv; void main(){ float d=abs(vUv.y-0.5)*2.0; float a=pow(1.0-d,3.0)*0.35; a*=smoothstep(0.0,0.12,vUv.x)*smoothstep(1.0,0.88,vUv.x); gl_FragColor=vec4(c*a,a);}',
    })
  )
  const scanGroup = new THREE.Group()
  scanGroup.add(scanBar, scanGlow)
  scanGroup.visible = false
  scene.add(scanGroup)

  /* ---- lights power (intro ignition) */
  const applyPower = (p) => {
    state.power = p
    for (const l of world.lamps) l.spot.intensity = l.base * p
    world.accent.rim.intensity = world.accent.rimBase * p
    world.accent.kick.intensity = world.accent.kickBase * p
    for (const l of world.lamps) l.cone.material.uniforms.uI.value = (l.key ? 0.2 : 0.14) * p
    scene.environmentIntensity = 0.12 + 0.4 * p
    if (world.ledMat) world.ledMat.color.setRGB(1, 0.38, 0.08).multiplyScalar(2.6 * (0.1 + 0.9 * p))
    world.lamps.forEach((l) =>
      l.mesh.traverse((c) => {
        if (c.isMesh && c.material && c.material.emissiveIntensity !== undefined && c.material.emissive?.getHex() > 0) c.material.emissiveIntensity = 3.2 * p
      })
    )
  }
  applyPower(0)

  /* ---- film (AI cinematic) : pause WebGL while it covers the viewport */
  let filmCover = false
  const filmEl = document.getElementById('film')
  mountFilm(filmEl, { gsap, ScrollTrigger, onCover: (v) => (filmCover = v) })

  /* ---- section/shot management */
  const sectionsOrder = ['hero', 'services', 'diagnostic', 'explode', 'avis', 'rdv', 'contact']
  function shotForSection(id) {
    return id === 'services' ? 'svc-' + state.service : id
  }
  function setSection(id) {
    if (state.section === id && !state._force) return
    state.section = id
    document.body.dataset.section = id
    $$('[data-rail]').forEach((li) => li.classList.toggle('on', li.dataset.rail === id))
    $$('.nav nav a').forEach((a) => a.classList.toggle('on', a.dataset.go === id))
    state.scanOn = id === 'diagnostic'
    state.monitorLive = id === 'services' && state.service === 'diagnostic'
    if (id !== 'explode') {
      closeInfo()
      labelsEl.classList.remove('show')
    }
    dragHint.classList.toggle('show', !PROMO && (id === 'hero' || id === 'explode'))
    // free the user rotation gently
    const wrapped = ((((state.userYaw + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI
    state.userYaw = wrapped
    gsap.to(state, { userYaw: 0, userPitch: 0, duration: 1.4, ease: 'power3.out', overwrite: 'auto' })
    state.velYaw = 0
    if (!state.intro) applyShot(shotForSection(id), false, reduce ? 0.01 : 2.0)
  }

  sectionsOrder.forEach((id) => {
    const el = document.getElementById(id)
    ScrollTrigger.create({
      trigger: el,
      start: id === 'explode' ? 'top 40%' : 'top 58%',
      end: id === 'explode' ? 'bottom 60%' : 'bottom 58%',
      onToggle: (self) => self.isActive && setSection(id),
    })
  })
  ScrollTrigger.create({
    trigger: '#explode',
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => {
      state.explodeP = self.progress
      state.eScroll = smooth(0.1, 0.62, self.progress)
      $('#ex-fill').style.width = state.eScroll * 100 + '%'
      $('#ex-pct').textContent = Math.round(state.eScroll * 100) + '%'
    },
  })

  /* ---- Lenis */
  const lenis = new Lenis({ duration: 1.15, smoothWheel: !reduce, wheelMultiplier: 0.9, touchMultiplier: 1.4 })
  lenis.on('scroll', ScrollTrigger.update)
  gsap.ticker.lagSmoothing(PROMO ? 0 : 500, 33)
  ctx.lenis = lenis
  lenis.stop()
  $$('[data-go]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault()
      const id = a.dataset.go
      if (a.dataset.prefill) {
        const sel = $('#f-service')
        if (state.selected) sel.value = 'freinage'
      }
      if (id === 'services' && a.id === 'svc-cta') {
        $('#f-service').value = state.service
      }
      lenis.scrollTo('#' + id, { duration: 1.8, offset: 0 })
    })
  )

  /* ---- services UI */
  const chips = $('#chips')
  SERVICES.forEach((s) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.role = 'tab'
    b.textContent = s.short
    b.dataset.id = s.id
    b.addEventListener('click', () => selectService(s.id))
    chips.appendChild(b)
  })
  const fService = $('#f-service')
  fService.innerHTML = '<option value="">Choisir…</option>' + SERVICES.map((s) => `<option value="${s.id}">${s.name} — dès ${fmtPrice(s.price)} FCFA</option>`).join('')
  function selectService(id) {
    state.service = id
    const s = SERVICES.find((x) => x.id === id)
    $$('button', chips).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.id === id)))
    const svc = $('#svc')
    gsap.fromTo(svc, { opacity: 0.0, y: 10 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' })
    $('#svc-n').textContent = s.n
    $('#svc-name').textContent = s.name
    $('#svc-text').textContent = s.text
    $('#svc-items').innerHTML = s.items.map((i) => `<li>${i}</li>`).join('')
    $('#svc-price').textContent = fmtPrice(s.price)
    $('#svc-time').textContent = s.time
    state.monitorLive = state.section === 'services' && id === 'diagnostic'
    if (state.section === 'services') applyShot('svc-' + id, false, 1.9)
  }
  selectService('vidange')

  /* ---- reviews */
  $('#reviews').innerHTML = REVIEWS.map(
    (r) => `<figure class="panel review"><span class="stars" aria-label="${r.stars} étoiles sur 5">${'★'.repeat(r.stars)}</span><blockquote>${r.text}</blockquote><figcaption>${r.name}<span>${r.car}</span></figcaption></figure>`
  ).join('')

  /* ---- diagnostic HUD */
  const HUD = [
    ['Pression pneu AV-G', '2,3 bar', 'ok', 'OK'],
    ['Température disque', '38 °C', 'ok', 'OK'],
    ['Voile du disque', '0,04 mm', 'ok', 'OK'],
    ['Épaisseur plaquettes', '3,1 mm', 'warn', 'À SURVEILLER'],
    ['Jeu roulement de roue', '0,09 mm', 'warn', 'LÉGER JEU'],
    ['Code défaut P0300', 'cyl. 2', 'bad', 'À TRAITER'],
  ]
  $('#hud-list').innerHTML = HUD.map((h) => `<li><span class="k">${h[0]}</span><span class="v">${h[1]}</span><span class="s ${h[2]}">${h[3]}</span></li>`).join('')
  const hudItems = $$('#hud-list li')
  const hudFill = $('#hud-fill')
  const hudPct = $('#hud-pct')
  const updateHud = (p) => {
    hudFill.style.width = p * 100 + '%'
    hudPct.textContent = Math.round(p * 100) + '%'
    hudItems.forEach((li, i) => li.classList.toggle('on', p > (i + 0.6) / (HUD.length + 0.4)))
  }

  /* ---- hotspot labels + legend */
  const partIds = ['hub', 'disc', 'pads', 'caliper', 'rim', 'nuts', 'tyre']
  // screen offsets (px, before UI scale) per part: [dx, dy] landscape / portrait
  const LBL = {
    hub: { L: [-80, 70], P: [-60, 40] },
    disc: { L: [-30, 120], P: [70, 40] },
    pads: { L: [-70, -100], P: [-70, -10] },
    caliper: { L: [70, -130], P: [60, -40] },
    rim: { L: [40, 105], P: [-70, 30] },
    nuts: { L: [80, -90], P: [70, -30] },
    tyre: { L: [60, -125], P: [-70, -20] },
  }
  const lblEls = {}
  const legend = $('#legend')
  partIds.forEach((id) => {
    const p = PARTS[id]
    const d = document.createElement('div')
    d.className = 'lbl'
    d.innerHTML = `<div class="ln"></div><button type="button" aria-label="${p.label} — ${p.title}"><span class="dot"></span></button><div class="tx"><i>${p.n}</i>${p.label}</div>`
    d.querySelector('button').addEventListener('click', () => openPart(id))
    d.querySelector('.tx').addEventListener('click', () => openPart(id))
    labelsEl.appendChild(d)
    lblEls[id] = d
    const li = document.createElement('li')
    li.innerHTML = `<button type="button"><i>${p.n}</i>${p.label}</button>`
    li.querySelector('button').addEventListener('click', () => openPart(id))
    legend.appendChild(li)
  })
  const sortedLegend = [...partIds].sort((a, b) => PARTS[a].n.localeCompare(PARTS[b].n))
  legend.innerHTML = ''
  sortedLegend.forEach((id) => {
    const li = document.createElement('li')
    li.innerHTML = `<button type="button" data-part="${id}"><i>${PARTS[id].n}</i>${PARTS[id].label}</button>`
    li.querySelector('button').addEventListener('click', () => openPart(id))
    legend.appendChild(li)
  })
  const lblDy = {}
  const tmpV = new THREE.Vector3()
  const css = (el, k, v) => el.style.setProperty(k, v)
  function updateLabels() {
    const show = state.section === 'explode' && state.e > 0.55 && !state.intro
    labelsEl.classList.toggle('show', show)
    if (!show) return
    const u = parseFloat(getComputedStyle(html).getPropertyValue('--u')) || 1
    const portrait = innerWidth < innerHeight
    for (const id of partIds) {
      const a = wheel.parts[id].anchor
      a.getWorldPosition(tmpV)
      tmpV.project(camera)
      // account for view offset (projection already includes it)
      const x = (tmpV.x * 0.5 + 0.5) * innerWidth
      const y = (-tmpV.y * 0.5 + 0.5) * innerHeight
      const o = LBL[id][portrait ? 'P' : 'L']
      let dx = o[0] * u
      const dy = o[1] * u
      const el = lblEls[id]
      const left = dx < 0
      el.classList.toggle('left', left)
      const L = Math.hypot(dx, dy)
      const ang = Math.atan2(dy, dx)
      const ln = el.querySelector('.ln')
      const tx = el.querySelector('.tx')
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`
      ln.style.cssText = `position:absolute;left:0;top:0;height:1.5px;width:${L}px;background:var(--orange);transform-origin:0 50%;transform:rotate(${ang}rad);`
      tx.style.cssText = `position:absolute;left:0;top:0;transform:translate(${dx}px, ${dy}px) translate(${left ? '-100%' : '0'}, -50%);`
    }
  }

  /* ---- info card */
  function openPart(id) {
    const p = PARTS[id]
    state.selected = id
    $('#ic-n').textContent = `PIÈCE ${p.n} / 07`
    $('#ic-title').textContent = p.title
    $('#ic-text').textContent = p.text
    $('#ic-price').textContent = fmtPrice(p.price)
    $('#ic-unit').textContent = p.unit
    infoEl.hidden = false
    infoEl.style.animation = 'none'
    void infoEl.offsetWidth
    infoEl.style.animation = ''
    $$('#legend button').forEach((b) => b.classList.toggle('on', b.dataset.part === id))
    $$('.lbl').forEach((l) => l.classList.remove('on'))
    lblEls[id]?.classList.add('on')
  }
  function closeInfo() {
    state.selected = null
    infoEl.hidden = true
    $$('#legend button').forEach((b) => b.classList.remove('on'))
    $$('.lbl').forEach((l) => l.classList.remove('on'))
  }
  $('#info-close').addEventListener('click', closeInfo)
  addEventListener('keydown', (e) => e.key === 'Escape' && closeInfo())

  /* ---- booking form */
  const form = $('#booking')
  const dateInput = $('#f-date')
  const today = new Date()
  const iso = (d) => d.toISOString().slice(0, 10)
  dateInput.min = iso(today)
  const tomorrow = new Date(today.getTime() + 86400000)
  dateInput.value = iso(tomorrow)
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    const err = $('#form-err')
    const ok = $('#form-ok')
    let bad = false
    $$('input[required], select[required]', form).forEach((f) => {
      const empty = !f.value.trim()
      f.classList.toggle('bad', empty)
      if (empty) bad = true
    })
    const tel = form.elements.tel.value.replace(/\D/g, '')
    if (!bad && tel.length < 8) {
      form.elements.tel.classList.add('bad')
      bad = true
    }
    if (bad) {
      err.textContent = 'Merci de compléter les champs en surbrillance (téléphone à 8 chiffres minimum).'
      err.hidden = false
      ok.hidden = true
      return
    }
    err.hidden = true
    const s = SERVICES.find((x) => x.id === form.elements.service.value)
    const d = new Date(form.elements.date.value + 'T12:00:00')
    const ref = 'RDV-225-' + String(Math.floor(1000 + Math.random() * 8999))
    $('#form-ok-text').textContent = `${ref} · ${s.name}, ${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}, ${form.elements.slot.value.split('·')[0].trim().toLowerCase()}. Nous vous rappelons au ${form.elements.tel.value} sous 2 heures pour confirmer.`
    ok.hidden = false
    form.classList.add('sent')
    gsap.fromTo(ok, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.6 })
    setTimeout(() => form.classList.remove('sent'), 6000)
  })

  /* ---- pointer: parallax, hover, drag */
  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  let down = null
  const isUI = (t) => t.closest && t.closest('a,button,input,select,textarea,label,.infocard,.panel,.nav,.lbl')
  addEventListener('pointermove', (e) => {
    if (PROMO) return
    state.mx = (e.clientX / innerWidth) * 2 - 1
    state.my = (e.clientY / innerHeight) * 2 - 1
    if (down && !isUI(down.target)) {
      const dx = e.clientX - down.x
      const dy = e.clientY - down.y
      if (!down.drag && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy) * 1.1) down.drag = true
      if (down.drag) {
        state.dragging = true
        const ddx = e.clientX - down.lx
        state.userYaw += ddx * 0.0085
        state.velYaw = ddx * 0.0085
        const ddy = e.clientY - down.ly
        state.userPitch = clamp(state.userPitch + ddy * 0.003, -0.5, 0.5)
        gsap.killTweensOf(state, 'userYaw,userPitch')
      }
      down.lx = e.clientX
      down.ly = e.clientY
    }
    hoverTest(e)
  })
  addEventListener('pointerdown', (e) => {
    if (PROMO) return
    down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, drag: false, target: e.target }
  })
  addEventListener('pointerup', (e) => {
    if (PROMO) return
    if (down && !down.drag && !isUI(down.target)) {
      const id = pick(e.clientX, e.clientY)
      if (id && (state.section === 'explode' || state.section === 'hero' || state.section === 'rdv')) openPart(id)
    }
    down = null
    state.dragging = false
    document.body.style.cursor = ''
  })
  addEventListener('pointercancel', () => {
    down = null
    state.dragging = false
  })
  function pick(cx, cy) {
    ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1)
    // account for view offset: unproject through the offset camera (matrices already include it)
    ray.setFromCamera(ndc, camera)
    const hit = ray.intersectObjects(wheel.pickables, false)[0]
    return hit ? hit.object.userData.partId : null
  }
  let lastHover = 0
  function hoverTest(e) {
    const now = performance.now()
    if (now - lastHover < 50) return
    lastHover = now
    if (state.dragging || isUI(e.target) || !(state.section === 'explode' || state.section === 'hero' || state.section === 'rdv')) {
      state.hover = null
      return
    }
    const id = pick(e.clientX, e.clientY)
    state.hover = id
    document.body.style.cursor = id ? 'pointer' : down?.drag ? 'grabbing' : ''
  }

  /* ---- resize */
  function resize() {
    setUnit()
    renderer.setPixelRatio(dprNow())
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    if (composerBits) {
      composerBits.composer.setPixelRatio(dprNow())
      composerBits.composer.setSize(innerWidth, innerHeight)
    }
    ScrollTrigger.refresh()
    applyShot(shotForSection(state.section), true)
  }
  addEventListener('resize', resize)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()

  /* ---- render loop */
  let lastT = performance.now()
  const clock = { getDelta() { const n = performance.now(); const d = (n - lastT) / 1000; lastT = n; return d } }
  // quality governor: drop a tier when frames are slow (weak GPUs)
  let gov = { n: 0, sum: 0, since: 0, warm: 0 }
  const tmpDir = new THREE.Vector3()
  const right = new THREE.Vector3()
  const hl = {}
  partIds.forEach((id) => (hl[id] = 0))
  let t = 0
  let firstFrame = false

  function frame(_time, _dt, fixedDt) {
    const rawDt = fixedDt ?? clock.getDelta()
    const dt = Math.min(rawDt, 0.05)
    t += dt
    if (!fixedDt) lenis.raf(performance.now())
    // governor
    if (forcedTier === null && !CAPTURE && firstFrame && tier > 0) {
      gov.warm += rawDt
      if (gov.warm > 2.0) {
        gov.n++
        gov.sum += rawDt
        if (gov.n >= 30) {
          const avg = gov.sum / gov.n
          if (avg > 0.036) {
            tier--
            buildComposer()
            camera.aspect = innerWidth / innerHeight
            camera.updateProjectionMatrix()
            gov = { n: 0, sum: 0, since: 0, warm: -1.0 }
          } else gov = { n: 0, sum: 0, since: 0, warm: 2.1 }
        }
      }
    }

    // pointer smoothing
    state.smx = lerp(state.smx, state.mx, 1 - Math.pow(0.001, dt))
    state.smy = lerp(state.smy, state.my, 1 - Math.pow(0.001, dt))

    // exploded amount
    const eTarget = state.section === 'explode' ? state.eScroll : rig.shotE ?? 0
    state.e = lerp(state.e, eTarget, 1 - Math.pow(0.0025, dt))
    wheel.setExplode(state.e)

    // spin
    const spinTarget = state.scanOn ? 0.25 : state.section === 'explode' ? 0.22 : 0.32
    if (!state.intro) state.spinSpeed = lerp(state.spinSpeed, spinTarget, 1 - Math.pow(0.2, dt))
    state.spinAngle += state.spinSpeed * dt
    wheel.spin(state.spinAngle)

    // drag inertia
    if (!state.dragging && Math.abs(state.velYaw) > 0.0001) {
      state.userYaw += state.velYaw
      state.velYaw *= Math.pow(0.04, dt)
    }

    // stage orientation
    const sway = state.intro ? 0 : Math.sin(t * 0.35) * 0.06
    stage.rotation.order = 'YXZ'
    stage.rotation.y = rig.yaw + state.userYaw + sway
    stage.rotation.x = rig.rx + state.userPitch * (rig.rx < -1 ? 0.6 : 1)

    // highlight
    for (const id of partIds) {
      const target = state.hover === id || state.selected === id ? 1 : 0
      hl[id] = lerp(hl[id], target, 1 - Math.pow(0.0005, dt))
      for (const m of wheel.parts[id].mats) {
        if (m.emissive) {
          m.emissive.setRGB(1, 0.32, 0.06)
          m.emissiveIntensity = hl[id] * 0.55
        }
      }
    }

    // camera
    const aspect = camera.aspect
    const tanH = Math.tan(THREE.MathUtils.degToRad(rig.fov) / 2)
    const ex = rig.isExplode ? state.e : 0
    const rV = lerp(rig.r, rig.rE ?? rig.r, ex)
    const rH = lerp(rig.rw, rig.rwE ?? rig.rw, ex)
    const dist = Math.max(rV / tanH, rH / (tanH * Math.min(aspect, 1.9)))
    const az = THREE.MathUtils.degToRad(rig.az)
    const el = THREE.MathUtils.degToRad(rig.el)
    // gentle idle drift
    const drift = state.intro ? 0 : Math.sin(t * 0.25) * 0.02
    tmpDir.set(Math.sin(az + drift) * Math.cos(el), Math.sin(el), Math.cos(az + drift) * Math.cos(el))
    camera.position.set(rig.tx, rig.ty, rig.tz).addScaledVector(tmpDir, dist)
    // parallax
    right.set(tmpDir.z, 0, -tmpDir.x).normalize()
    const px = PROMO ? 0 : state.smx
    const py = PROMO ? 0 : state.smy
    camera.position.addScaledVector(right, px * 0.09 * dist * 0.6)
    camera.position.y -= py * 0.05 * dist * 0.6
    camera.lookAt(rig.tx, rig.ty, rig.tz)
    camera.fov = rig.fov
    // composition offset (shifts subject on screen)
    const W = innerWidth
    const H = innerHeight
    camera.setViewOffset(W, H, -rig.ox * W, rig.oy * H, W, H)
    camera.updateProjectionMatrix()

    // follow-spot on the point of interest
    {
      const fl = world.focusLight
      const kf = rig.fl ?? 1
      const wide = clamp(rV * 2.2 / dist, 0.3, 0.9)
      right.set(tmpDir.z, 0, -tmpDir.x).normalize()
      fl.position.set(rig.tx, rig.ty, rig.tz).addScaledVector(tmpDir, dist * 0.55).addScaledVector(right, -dist * 0.35)
      fl.position.y += dist * 0.5
      fl.target.position.set(rig.tx, rig.ty, rig.tz)
      fl.angle = Math.min(1.0, Math.atan((rH + 0.2) / (dist * 0.7)) + 0.12)
      const d = fl.position.distanceTo(fl.target.position)
      fl.intensity = 5.2 * d * d * kf * state.power
    }

    // scan
    if (state.scanOn || state.scan > 0.001) {
      const on = state.scanOn ? 1 : 0
      scanUniforms.uScanOn.value = lerp(scanUniforms.uScanOn.value, on, 1 - Math.pow(0.01, dt))
      if (state.scanOn) state.scanClock = (state.scanClock || 0) + dt
      const cyc = (state.scanClock || 0) % 6.2
      const p = clamp(cyc / 3.6, 0, 1)
      state.scan = p
      const yTop = stage.position.y + 0.38
      const yBot = 0.05
      const y = lerp(yTop, yBot, smooth(0, 1, p))
      scanUniforms.uScanPos.value = cyc < 3.8 ? y : -5
      scanGroup.visible = scanUniforms.uScanOn.value > 0.05 && cyc < 3.8
      scanGroup.position.set(0, y, 0)
      scanGroup.rotation.y = az
      scanGroup.scale.setScalar(1)
      updateHud(cyc >= 3.6 ? 1 : p)
    } else {
      scanGroup.visible = false
      scanUniforms.uScanOn.value = 0
    }

    // labels
    camera.updateMatrixWorld()
    stage.updateMatrixWorld(true)
    updateLabels()

    // world
    world.update(t, dt, state)

    // render
    if (!firstFrame) mark('pre-render p=' + renderer.info.programs.length)
    if (filmCover && firstFrame && !CAPTURE) {
      // film fully covers the canvas: skip the GPU work
    } else if (composerBits) {
      composerBits.grade.uniforms.uTime.value = t
      composerBits.composer.render(dt)
    } else renderer.render(scene, camera)

    if (!firstFrame) {
      firstFrame = true
      mark("first frame")
      requestAnimationFrame(() => {
        mark("ready")
        window.__ready = true
        beginExperience()
      })
    }
  }
  if (CAPTURE) {
    // deterministic frame stepping for offline capture: window.__capture.step(dt)
    gsap.ticker.sleep()
    let vt = 0
    window.__capture = {
      step(dt = 1 / 30) {
        vt += dt
        gsap.updateRoot(vt)
        frame(0, 0, dt)
        return vt
      },
      time: () => vt,
    }
    window.__capture.step(1 / 30)
  } else gsap.ticker.add(frame)
  document.addEventListener('visibilitychange', () => {
    if (CAPTURE) return
    if (document.hidden) {
      gsap.ticker.remove(frame)
      state.paused = true
    } else {
      clock.getDelta()
      gsap.ticker.add(frame)
      state.paused = false
    }
  })

  /* ---------------------------------------------------------------- intro + tour */
  const h1 = $('#h1')
  // split headline letters
  $$('.split', h1).forEach((s) => {
    const txt = s.textContent
    s.textContent = ''
    ;[...txt].forEach((c) => {
      const ch = document.createElement('span')
      ch.className = 'ch'
      ch.textContent = c
      s.appendChild(ch)
    })
  })

  function sectionY(id) {
    return document.getElementById(id).getBoundingClientRect().top + window.scrollY
  }
  function scrollProxy(from, to, dur, ease = 'power2.inOut') {
    const o = { y: from }
    return gsap.fromTo(o, { y: from }, { y: to, duration: dur, ease, immediateRender: false, onUpdate: () => lenis.scrollTo(o.y, { immediate: true, force: true }) })
  }

  let started = false
  function beginExperience() {
    if (started) return
    started = true
    // Hide loader
    setLoader(100)
    window.setTimeout(() => loaderEl.classList.add('done'), PROMO ? 0 : 250)
    const T = PROMO ? 0.2 : 0.45
    applyShot('intro', true)
    state.spinSpeed = 8
    gsap.set($$('.mega .ch'), { yPercent: 112 })
    const intro = gsap.timeline({ delay: T })
    const dur = reduce ? 0.8 : 4.6
    // light ignition (flicker)
    const pw = { v: 0 }
    intro.to(pw, {
      keyframes: [
        { v: 0.0, duration: 0.01 },
        { v: 0.55, duration: 0.07 },
        { v: 0.08, duration: 0.09 },
        { v: 0.85, duration: 0.06 },
        { v: 0.3, duration: 0.14 },
        { v: 1, duration: 0.2 },
      ],
      onUpdate: () => applyPower(pw.v),
    }, 0.2)
    // camera dolly into the hero frame
    intro.add(() => {
      const aspect = innerWidth / innerHeight
      const s = shots.hero
      const o = aspect < 1 ? s.offP : s.off
      gsap.to(rig, { tx: s.tgt[0], ty: s.tgt[1], tz: s.tgt[2], az: s.az, el: s.el, fov: s.fov, yaw: s.yaw, r: s.r, rw: s.rw, ox: o[0], oy: o[1], duration: dur, ease: 'power3.inOut' })
      gsap.to(state, { spinSpeed: 0.32, duration: dur, ease: 'power2.out' })
    }, 0.1)
    // title letters
    intro.to($$('.mega .ch'), { y: 0, yPercent: 0, duration: 1.0, ease: 'power4.out', stagger: 0.055 }, reduce ? 0 : 2.2)
    intro.add(() => {
      document.body.classList.add('ready')
    }, reduce ? 0.2 : 3.4)
    intro.add(() => {
      document.body.classList.add('intro-done')
      state.intro = false
      currentShot = 'hero'
      if (!PROMO) lenis.start()
      setSection('hero')
      state._force = false
      dragHint.classList.toggle('show', !PROMO)
    }, dur + 0.1)
    intro.eventCallback('onStart', () => {})
    ctx.intro = intro
    if (PROMO) runTour(dur)
  }

  function runTour(introDur) {
    const tl = gsap.timeline({ delay: 0.2 })
    const t0 = introDur + 0.1 // intro done
    const q = (time, fn) => tl.add(fn, time)
    document.body.classList.add('ready')
    const H = innerHeight
    const yF = sectionY('film')
    const yS = sectionY('services')
    const yD = sectionY('diagnostic')
    const yE = sectionY('explode')
    const eEnd = document.getElementById('explode').offsetHeight - H
    const yA = sectionY('avis')
    const yR = sectionY('rdv')
    let time = t0 + 0.6
    // hero -> services
    // hero -> film (reveal fast, then ~3.5 s fully revealed)
    tl.add(scrollProxy(0, yF, 1.0), time)
    time += 1.0
    tl.add(scrollProxy(yF, yF + H * 0.75, 1.2, 'none'), time)
    time += 1.2
    tl.add(scrollProxy(yF + H * 0.75, yF + H * 1.4, 3.6, 'none'), time)
    time += 3.6
    tl.add(scrollProxy(yF + H * 1.4, yS, 0.6), time)
    time += 0.5
    q(time + 1.0, () => selectService('carrosserie'))
    q(time + 2.2, () => selectService('freinage'))
    q(time + 0.5, () => selectService('vidange'))
    time += 3.4
    // diagnostic with scan
    tl.add(scrollProxy(yS, yD, 1.0), time)
    q(time + 0.6, () => (state.scanClock = 0))
    time += 3.5
    // exploded view
    tl.add(scrollProxy(yD, yE, 0.9), time)
    time += 1.0
    tl.add(scrollProxy(yE, yE + eEnd * 0.7, 4.4, 'power1.inOut'), time)
    q(time + 3.9, () => openPart('disc'))
    q(time + 4.7, () => openPart('caliper'))
    time += 5.8
    q(time - 0.2, () => closeInfo())
    // reviews -> booking
    tl.add(scrollProxy(yE + eEnd * 0.7, yA, 0.9), time)
    time += 2.3
    tl.add(scrollProxy(yA, yR, 0.9), time)
    q(time + 0.5, () => typeInto(form.elements.name, 'Kouadio Armand'))
    q(time + 0.9, () => typeInto(form.elements.tel, '+225 07 00 00 00 00'))
    q(time + 1.3, () => typeInto(form.elements.car, 'Toyota Corolla 2014'))
    q(time + 1.6, () => { form.elements.service.value = 'freinage' })
    time += 2.0
    // back to hero / CTA
    tl.add(scrollProxy(yR, 0, 1.8, 'power3.inOut'), time)
    time += 2.1
    window.__tourDuration = Math.round((time + 0.2) * 10) / 10
    tl.add(() => {}, time)
    ctx.tour = tl
  }
  function typeInto(el, text) {
    const o = { n: 0 }
    gsap.to(o, { n: text.length, duration: 0.5, ease: 'none', onUpdate: () => (el.value = text.slice(0, Math.round(o.n))) })
  }
  // estimate duration immediately so it is available before the tour is built
  window.__tourDuration = PROMO ? 35 : 0

  // debug / test hooks
  window.__garage = {
    applyShot, setSection, selectService, openPart, closeInfo, state, rig, wheel, world, scene, camera, renderer, scanUniforms,
    setE: (v) => { state.section = 'explode'; state.eScroll = v },
    go: (id) => lenis.scrollTo('#' + id, { immediate: true, force: true }),
    sectionY,
    beginExperience,
  }
}
