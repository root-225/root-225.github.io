import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { LOGO_SEGS, LOGO_RING } from './Logo.jsx'
import { rig } from '../rig.js'


const CYAN = new THREE.Color('#2be4f0')
const ORANGE = new THREE.Color('#ff8a1f')
const GAP = 60 // distance between levels along -Z

// One entry per level: where the focal object sits relative to the level origin.
const ZONES = [
  { x: 5, y: 0 }, // B0 perimeter: logo monolith
  { x: -5, y: 0 }, // B1 firewall
  { x: 0, y: 0 }, // B2 server room
  { x: 6, y: 0 }, // B3 AI core
  { x: 0, y: 1 }, // B4 operations screens
  { x: 0, y: 0 }, // B5 studio 3D: client demo monitors
  { x: 5, y: -1 }, // B6 journal skyline
  { x: 0, y: 0 }, // B7 uplink
]
const zoneZ = (i) => -i * GAP

/* ---------- builders ---------- */

function makeLogo(scale = 1) {
  const g = new THREE.Group()
  // Polished chrome: reads as real metal under the room environment map.
  const mat = new THREE.MeshStandardMaterial({ color: '#f2f6fa', metalness: 1, roughness: 0.12, envMapIntensity: 0.9 })
  const thick = 2.2
  for (const [x1, y1, x2, y2] of LOGO_SEGS) {
    const a = new THREE.Vector3(x1 - 50, -(y1 - 53), 0)
    const b = new THREE.Vector3(x2 - 50, -(y2 - 53), 0)
    const len = a.distanceTo(b) + thick
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, thick, thick), mat)
    m.position.copy(a).add(b).multiplyScalar(0.5)
    m.rotation.z = Math.atan2(b.y - a.y, b.x - a.x)
    g.add(m)
  }
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(LOGO_RING.r, 0.9, 8, 96),
    new THREE.MeshBasicMaterial({ color: CYAN.clone().multiplyScalar(0.55) }),
  )
  g.add(ring)
  g.userData.ring = ring
  g.scale.setScalar(scale)
  return g
}

function makeDust(count) {
  const pos = new Float32Array(count * 3)
  const seed = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 80
    pos[i * 3 + 1] = (Math.random() - 0.5) * 50
    pos[i * 3 + 2] = 30 - Math.random() * (GAP * (ZONES.length - 1) + 80)
    seed[i] = Math.random()
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aSeed; uniform float uTime; uniform float uPx; varying float vA;
      void main(){
        vec3 p = position;
        p.y += sin(uTime*.3 + aSeed*40.)*.6;
        p.x += cos(uTime*.2 + aSeed*30.)*.6;
        vec4 mv = modelViewMatrix*vec4(p,1.);
        gl_PointSize = (1.5 + aSeed*2.5) * uPx * (30. / -mv.z);
        vA = .25 + .75*step(.92, fract(aSeed*91. + uTime*.15));
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main(){ float d = length(gl_PointCoord-.5); if(d>.5) discard;
        gl_FragColor = vec4(mix(vec3(.17,.89,.94), vec3(1.,.54,.12), step(.97,vA)), (1.-d*2.)*vA*.45); }`,
  })
  return new THREE.Points(geo, mat)
}

function makeFirewall() {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uBreach: { value: 0 }, uVis: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uBreach; uniform float uVis; varying vec2 vUv;
      float hexDist(vec2 p){ p = abs(p); return max(dot(p, normalize(vec2(1.,1.732))), p.x); }
      float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5); }
      void main(){
        vec2 world = (vUv - .5) * vec2(160., 100.);
        vec2 uv = world / 2.4;
        vec2 r = vec2(1., 1.732), h = r*.5;
        vec2 a = mod(uv, r) - h, b = mod(uv - h, r) - h;
        vec2 gv = dot(a,a) < dot(b,b) ? a : b;
        vec2 id = uv - gv;
        float edge = 1. - smoothstep(0., .07, .5 - hexDist(gv));
        float d = length(world);
        float wave = pow(.5 + .5*sin(d*.25 - uTime*2.5), 12.);
        float flick = step(.985, hash(id + floor(uTime*3.)));
        float fade = 1. - smoothstep(25., 60., d);
        float hole = smoothstep(uBreach*70. - 4., uBreach*70. + 2., d);
        float rim = (1. - smoothstep(0., 6., abs(d - uBreach*70.))) * step(.01, uBreach);
        vec3 col = mix(vec3(.17,.89,.94), vec3(1.,.54,.12), clamp(flick + rim, 0., 1.));
        float alpha = (edge*(.07 + .32*wave) + flick*.12) * fade * hole + rim*.45;
        gl_FragColor = vec4(col, alpha * uVis);
      }`,
  })
  return new THREE.Mesh(new THREE.PlaneGeometry(160, 100), mat)
}

function makeServerRoom() {
  const g = new THREE.Group()
  const rackGeo = new THREE.BoxGeometry(2, 5, 1.6)
  const edges = new THREE.EdgesGeometry(rackGeo)
  const body = new THREE.MeshStandardMaterial({ color: '#141a24', metalness: 0.85, roughness: 0.38 })
  const line = new THREE.LineBasicMaterial({ color: CYAN, transparent: true, opacity: 0.35 })
  const ledPos = []
  const ledSeed = []
  const rows = 11
  for (const side of [-1, 1]) {
    for (let i = 0; i < rows; i++) {
      const x = side * 6.5
      const z = 22 - i * 2.4
      const rack = new THREE.Mesh(rackGeo, body)
      rack.position.set(x, 0, z)
      rack.add(new THREE.LineSegments(edges, line))
      g.add(rack)
      for (let k = 0; k < 16; k++) {
        ledPos.push(x - side * 0.82, -2.1 + k * 0.28, z + (Math.random() - 0.5) * 1.2)
        ledSeed.push(Math.random())
      }
    }
  }
  const lg = new THREE.BufferGeometry()
  lg.setAttribute('position', new THREE.Float32BufferAttribute(ledPos, 3))
  lg.setAttribute('aSeed', new THREE.Float32BufferAttribute(ledSeed, 1))
  const leds = new THREE.Points(
    lg,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
      vertexShader: `attribute float aSeed; uniform float uTime; uniform float uPx; varying vec3 vC;
        void main(){ vec4 mv = modelViewMatrix*vec4(position,1.);
          float on = step(.45, fract(sin(aSeed*91.7 + floor(uTime*(2.+aSeed*6.)))*437.5));
          vC = (aSeed > .9 ? vec3(1.,.54,.12) : (aSeed > .3 ? vec3(.29,.96,.6) : vec3(.17,.89,.94))) * (.15 + on);
          gl_PointSize = 3.5*uPx*(20./-mv.z); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vC; void main(){ if(length(gl_PointCoord-.5)>.5) discard; gl_FragColor = vec4(vC,1.); }`,
    }),
  )
  g.add(leds)
  g.userData.mats = [leds.material]
  g.userData.hit = g.children.filter((c) => c.isMesh && c.geometry === rackGeo)
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 70),
    new THREE.MeshStandardMaterial({ color: '#06090e', metalness: 0.9, roughness: 0.22 }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.set(0, -2.52, 8)
  g.add(floor)
  for (let i = 0; i < 4; i++) {
    const l = new THREE.PointLight(i % 2 ? ORANGE : CYAN, 14, 16, 1.6)
    l.position.set(0, 2.6, 20 - i * 7)
    g.add(l)
  }
  const grid = new THREE.GridHelper(80, 40, CYAN, '#0f2a36')
  grid.position.y = -2.5
  grid.material.transparent = true
  grid.material.opacity = 0.35
  g.add(grid)
  return g
}

function makeAICore() {
  const g = new THREE.Group()
  const N = 260
  const R = 6
  const pts = []
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2
    const r = Math.sqrt(1 - y * y)
    const th = i * 2.39996
    pts.push(new THREE.Vector3(Math.cos(th) * r * R, y * R, Math.sin(th) * r * R))
  }
  // Link each node to its 3 nearest neighbours.
  const nbrs = pts.map(() => [])
  const seg = []
  pts.forEach((p, i) => {
    const near = pts
      .map((q, j) => [p.distanceToSquared(q), j])
      .filter(([, j]) => j !== i)
      .sort((a, b) => a[0] - b[0])
      .slice(0, 3)
    for (const [, j] of near) {
      if (!nbrs[i].includes(j)) {
        nbrs[i].push(j)
        nbrs[j].push(i)
        seg.push(p.x, p.y, p.z, pts[j].x, pts[j].y, pts[j].z)
      }
    }
  })
  const lg = new THREE.BufferGeometry()
  lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3))
  g.add(
    new THREE.LineSegments(
      lg,
      new THREE.LineBasicMaterial({ color: CYAN, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending }),
    ),
  )
  const ng = new THREE.BufferGeometry().setFromPoints(pts)
  g.add(new THREE.Points(ng, new THREE.PointsMaterial({ color: CYAN, size: 0.18, transparent: true, opacity: 0.9 })))

  // Signals travelling along edges.
  const S = 70
  const sigPos = new Float32Array(S * 3)
  const sig = Array.from({ length: S }, () => {
    const a = Math.floor(Math.random() * N)
    return { a, b: nbrs[a][0], t: Math.random() }
  })
  const sg = new THREE.BufferGeometry()
  sg.setAttribute('position', new THREE.BufferAttribute(sigPos, 3))
  g.add(
    new THREE.Points(
      sg,
      new THREE.PointsMaterial({ color: ORANGE, size: 0.22, transparent: true, blending: THREE.AdditiveBlending }),
    ),
  )
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.4, 1),
    new THREE.MeshBasicMaterial({ color: ORANGE, wireframe: true, transparent: true, opacity: 0.4 }),
  )
  const heart = new THREE.Mesh(new THREE.SphereGeometry(0.9, 24, 16), new THREE.MeshBasicMaterial({ color: '#8a4a1c' }))
  g.add(core, heart)

  g.userData.tick = (dt, time) => {
    for (let i = 0; i < S; i++) {
      const s = sig[i]
      s.t += dt * 1.6
      if (s.t >= 1) {
        s.t = 0
        s.a = s.b
        const n = nbrs[s.a]
        s.b = n[Math.floor(Math.random() * n.length)]
      }
      const p = pts[s.a]
      const q = pts[s.b]
      sigPos[i * 3] = p.x + (q.x - p.x) * s.t
      sigPos[i * 3 + 1] = p.y + (q.y - p.y) * s.t
      sigPos[i * 3 + 2] = p.z + (q.z - p.z) * s.t
    }
    sg.attributes.position.needsUpdate = true
    core.rotation.x = time * 0.4
    core.rotation.y = time * 0.55
    heart.scale.setScalar(1 + Math.sin(time * 3) * 0.12)
    g.rotation.y = time * 0.08 + (g.userData.spin ?? 0)
  }
  return g
}

function screenTexture(p) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 300
  const x = c.getContext('2d')
  x.fillStyle = '#060b12'
  x.fillRect(0, 0, 512, 300)
  x.strokeStyle = '#2be4f0'
  x.lineWidth = 4
  x.strokeRect(6, 6, 500, 288)
  x.fillStyle = 'rgba(43,228,240,.07)'
  for (let y = 0; y < 300; y += 4) x.fillRect(0, y, 512, 1)
  x.fillStyle = '#ff8a1f'
  x.font = '600 22px "IBM Plex Mono", monospace'
  x.fillText(`${p.ref} · ${p.status.toUpperCase()}`, 28, 52)
  x.fillStyle = '#ffffff'
  x.font = '700 46px "Chakra Petch", sans-serif'
  x.fillText(p.title.length > 18 ? p.title.slice(0, 17) + '…' : p.title, 28, 130)
  x.fillStyle = '#8794a6'
  x.font = '400 22px "IBM Plex Mono", monospace'
  x.fillText(p.category, 28, 176)
  x.fillStyle = '#4bf59a'
  x.fillText('> access granted_', 28, 256)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function makeScreens(projects) {
  const g = new THREE.Group()
  const n = projects.length
  projects.forEach((p, i) => {
    const a = (i - (n - 1) / 2) * 0.55
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 3.75),
      new THREE.MeshBasicMaterial({ map: screenTexture(p), transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
    )
    m.position.set(Math.sin(a) * 16, (i % 2) * 1.2 - 0.6, -Math.cos(a) * 16 + 12)
    m.lookAt(0, 0, 14)
    m.userData.phase = i
    g.add(m)
  })
  g.userData.tick = (dt, time) =>
    g.children.forEach((m) => (m.position.y += Math.sin(time * 1.2 + m.userData.phase) * 0.004))
  return g
}

function fallbackScreen(d) {
  const c = document.createElement('canvas')
  c.width = 640
  c.height = 360
  const x = c.getContext('2d')
  const gr = x.createLinearGradient(0, 0, 640, 360)
  gr.addColorStop(0, '#0d1520')
  gr.addColorStop(1, '#1b2a38')
  x.fillStyle = gr
  x.fillRect(0, 0, 640, 360)
  x.fillStyle = '#ff8a1f'
  x.font = '600 22px "IBM Plex Mono", monospace'
  x.fillText(d.sector.toUpperCase(), 36, 64)
  x.fillStyle = '#fff'
  x.font = '700 50px "Chakra Petch", sans-serif'
  x.fillText(d.brand, 36, 190)
  x.fillStyle = '#2be4f0'
  x.font = '400 22px "IBM Plex Mono", monospace'
  x.fillText('> ouvrir la démo 3D', 36, 300)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** One monitor per client demo; the screen shows its promo loop (video), else a thumbnail. */
function makeMonitors(demos) {
  const g = new THREE.Group()
  const n = demos.length
  const bezelMat = new THREE.MeshStandardMaterial({ color: '#1a1f27', metalness: 0.8, roughness: 0.3 })
  const hit = []
  const videos = []
  demos.forEach((d, i) => {
    const a = (i - (n - 1) / 2) * 0.46
    const m = new THREE.Group()
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(6.6, 3.9, 0.25), bezelMat)
    const screenMat = new THREE.MeshBasicMaterial({ map: fallbackScreen(d), color: '#858585', toneMapped: false })
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(6.3, 3.6), screenMat)
    screen.position.z = 0.13
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4), bezelMat)
    stand.position.y = -3.1
    m.add(bezel, screen, stand)
    m.position.set(Math.sin(a) * 14, (i % 2) * 0.9, -Math.cos(a) * 14 + 12)
    m.lookAt(0, 0.5, 17)
    m.userData.phase = i
    screen.userData = { label: `${d.brand} — ouvrir la démo`, url: `/demos/${d.slug}/`, frame: m }
    hit.push(screen)
    g.add(m)
    const v = document.createElement('video')
    Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'none' })
    v.src = `/demos-assets/videos/${d.slug}-loop.mp4`
    v.addEventListener('loadeddata', () => {
      const vt = new THREE.VideoTexture(v)
      vt.colorSpace = THREE.SRGBColorSpace
      screenMat.map = vt
      screenMat.needsUpdate = true
    })
    v.addEventListener('error', () =>
      new THREE.TextureLoader().load(`/demos-assets/thumbs/${d.slug}.jpg`, (t) => {
        t.colorSpace = THREE.SRGBColorSpace
        screenMat.map = t
        screenMat.needsUpdate = true
      }),
    )
    videos.push(v)
  })
  g.userData.hit = hit
  g.userData.videos = videos
  g.userData.tick = (dt, time) =>
    g.children.forEach((m) => (m.position.y += Math.sin(time * 1.1 + m.userData.phase) * 0.003))
  return g
}

function makeSkyline() {
  const n = 90
  const geo = new THREE.BoxGeometry(0.5, 1, 0.5)
  geo.translate(0, 0.5, 0)
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff' }), n)
  const base = []
  const m4 = new THREE.Matrix4()
  for (let i = 0; i < n; i++) {
    const x = (i % 15) - 7
    const z = -Math.floor(i / 15) * 1.6
    base.push({ x, z, h: 0.5 + Math.random() * 5, s: Math.random() * 6 })
    mesh.setColorAt(i, (i * 7) % 11 === 0 ? ORANGE : CYAN.clone().multiplyScalar(0.35 + Math.random() * 0.4))
  }
  mesh.userData.tick = (dt, time) => {
    base.forEach((b, i) => {
      const h = b.h * (0.55 + 0.45 * Math.sin(time * 1.4 + b.s))
      m4.makeScale(1, h, 1).setPosition(b.x * 0.9, -3, b.z)
      mesh.setMatrixAt(i, m4)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  mesh.userData.tick(0, 0)
  return mesh
}

function makeUplink() {
  const g = new THREE.Group()
  const logo = makeLogo(0.07)
  g.add(logo)
  const rings = []
  for (let i = 0; i < 4; i++) {
    const r = new THREE.Mesh(
      new THREE.TorusGeometry(4, 0.04, 6, 96),
      new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, blending: THREE.AdditiveBlending }),
    )
    r.userData.o = i / 4
    rings.push(r)
    g.add(r)
  }
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.6, 60, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending }),
  )
  beam.position.y = 30
  g.add(beam)
  g.userData.tick = (dt, time) => {
    logo.rotation.y = Math.sin(time * 0.6) * 0.5
    rings.forEach((r) => {
      const k = (time * 0.25 + r.userData.o) % 1
      r.scale.setScalar(0.6 + k * 2.2)
      r.material.opacity = (1 - k) * 0.35
    })
  }
  return g
}

/* ---------- post-processing ---------- */

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uAb: { value: 0.0015 },
    uGlitch: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uAb; uniform float uGlitch; varying vec2 vUv;
    float hash(float n){ return fract(sin(n)*43758.5453); }
    void main(){
      vec2 uv = vUv;
      float band = floor(uv.y * 24.);
      float jit = (hash(band + floor(uTime*20.)) - .5) * step(.6, hash(band*3.1 + floor(uTime*14.)));
      uv.x += jit * .08 * uGlitch;
      vec2 off = (uv - .5) * uAb + vec2(uGlitch*.012, 0.);
      vec3 col = vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
      col *= .92 + .08*sin(vUv.y*900.);
      col += (hash(vUv.x*91. + vUv.y*517. + uTime) - .5) * .045;
      float v = smoothstep(1.15, .35, length(vUv - .5));
      gl_FragColor = vec4(col * v, 1.);
    }`,
}

/* ---------- component ---------- */

export default function World({ projects, demos, onNavigate }) {
  const host = useRef(null)

  useEffect(() => {
    const el = host.current
    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
    } catch {
      el.classList.add('no-webgl')
      return
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const small = window.innerWidth < 768
    const px = Math.min(window.devicePixelRatio, small ? 1.25 : 1.6)
    renderer.setPixelRatio(px)
    renderer.setSize(window.innerWidth, window.innerHeight)
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#04060b')
    scene.fog = new THREE.FogExp2('#04060b', 0.022)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.8
    const pmrem = new THREE.PMREMGenerator(renderer)
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.add(new THREE.HemisphereLight('#2be4f0', '#05070c', 0.35))
    const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 400)

    // Levels.
    const dust = makeDust(small ? 1400 : 3200)
    scene.add(dust)
    const at = (obj, i, dz = 0) => {
      obj.position.set(ZONES[i].x * (small ? 0.25 : 1), ZONES[i].y, zoneZ(i) + dz)
      scene.add(obj)
      return obj
    }
    const hero = at(makeLogo(0.075), 0)
    const wall = at(makeFirewall(), 1, -16)
    wall.position.x = 0
    const shield = at(makeLogo(0.05), 1)
    const room = at(makeServerRoom(), 2)
    room.position.x = 0
    const ai = at(makeAICore(), 3)
    const screens = at(makeScreens(projects), 4, -6)
    screens.position.x = 0
    const studio = at(makeMonitors(demos), 5, -4)
    studio.position.x = small ? 0 : 4.5
    const sky = at(makeSkyline(), 6, -4)
    const up = at(makeUplink(), 7)
    const tickers = [ai, screens, studio, sky, up]

    // ---- interaction: hover labels, clicks, drag-to-rotate the AI core ----
    hero.traverse((o) => o.isMesh && (o.userData = { label: 'root225r01 — cliquer', burst: true }))
    room.userData.hit.forEach((r) => (r.userData = { label: 'Baie serveur — voir les ports', nav: 'competences' }))
    const aiHit = new THREE.Mesh(new THREE.SphereGeometry(6.5, 16, 12), new THREE.MeshBasicMaterial({ visible: false }))
    aiHit.userData = { label: 'Noyau IA — glisser pour pivoter', drag: true }
    ai.add(aiHit)
    const targets = [...hero.children, ...room.userData.hit, aiHit, ...studio.userData.hit]
    const ray = new THREE.Raycaster()
    const ndc = new THREE.Vector2(9, 9)
    let hovered = null
    let drag = null
    let aiSpin = 0
    let aiTilt = 0
    const overUi = (e) => e.target.closest?.('.card, a, button, input, .term, .gate, .hud-top, .hud-rail')
    const emit = (label) => window.dispatchEvent(new CustomEvent('world-hover', { detail: label }))
    const onMove = (e) => {
      if (drag) {
        aiSpin += (e.clientX - drag.x) * 0.008
        aiTilt = THREE.MathUtils.clamp(aiTilt + (e.clientY - drag.y) * 0.006, -0.8, 0.8)
        drag = { x: e.clientX, y: e.clientY }
        return
      }
      if (overUi(e)) ndc.set(9, 9)
      else ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1)
    }
    const onDown = (e) => {
      if (hovered?.userData.drag && e.pointerType === 'mouse') {
        drag = { x: e.clientX, y: e.clientY }
        e.preventDefault()
      }
    }
    const onUp = () => (drag = null)
    const onClick = (e) => {
      if (!hovered || overUi(e)) return
      const u = hovered.userData
      if (u.url) window.open(u.url, '_blank', 'noopener')
      else if (u.nav) onNavigate?.(u.nav)
      else if (u.burst) {
        rig.glitch = 1.4
        hero.userData.spin = 1
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('click', onClick)
    const pxMats = [dust.material, ...room.userData.mats]
    pxMats.forEach((m) => (m.uniforms.uPx.value = px))

    // Camera path through every level.
    const camPts = ZONES.map((z, i) => new THREE.Vector3(0, z.y + 1.2, zoneZ(i) + 17))
    const lookPts = ZONES.map((z, i) => new THREE.Vector3(0, z.y, zoneZ(i) - 4))
    const camCurve = new THREE.CatmullRomCurve3(camPts)
    const lookCurve = new THREE.CatmullRomCurve3(lookPts)

    const composer = new EffectComposer(renderer)
    composer.addPass(new RenderPass(scene, camera))
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth / 2, window.innerHeight / 2),
      small ? 0.45 : 0.55,
      0.4,
      0.32,
    )
    composer.addPass(bloom)
    const fin = new ShaderPass(FinalShader)
    composer.addPass(fin)
    composer.addPass(new OutputPass())

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight
      camera.updateProjectionMatrix()
      renderer.setSize(window.innerWidth, window.innerHeight)
      composer.setSize(window.innerWidth, window.innerHeight)
    }
    window.addEventListener('resize', onResize)

    const clock = new THREE.Clock()
    let u = 0
    const look = new THREE.Vector3()
    const last = ZONES.length - 1
    renderer.setAnimationLoop(() => {
      const dt = Math.min(clock.getDelta(), 0.05)
      const time = clock.elapsedTime
      const target = THREE.MathUtils.clamp(rig.t / last, 0, 1)
      u += (target - u) * (reduce ? 1 : Math.min(1, dt * 3.2))

      camCurve.getPointAt(u, camera.position)
      lookCurve.getPointAt(u, look)
      camera.position.x += rig.mx * 1.6
      camera.position.y += -rig.my * 0.9
      camera.lookAt(look)

      ray.setFromCamera(ndc, camera)
      const hit = ray.intersectObjects(targets, false)[0]?.object ?? null
      if (hit !== hovered) {
        hovered = hit
        emit(hit?.userData.label ?? null)
        document.body.style.cursor = hit ? (hit.userData.drag ? 'grab' : 'pointer') : ''
      }
      studio.userData.hit.forEach((s) => {
        const f = s.userData.frame
        const k = s === hovered ? 1.08 : 1
        f.scale.setScalar(f.scale.x + (k - f.scale.x) * Math.min(1, dt * 8))
      })
      const near = Math.abs(rig.t - 5) < 0.8
      studio.userData.videos.forEach((v) => (near ? v.paused && v.play().catch(() => {}) : !v.paused && v.pause()))
      ai.rotation.x += (aiTilt - ai.rotation.x) * 0.1
      ai.userData.spin = (ai.userData.spin ?? 0) + (aiSpin - (ai.userData.spin ?? 0)) * 0.1
      hero.userData.spin = Math.max(0, (hero.userData.spin ?? 0) - dt * 0.8)
      hero.rotation.y = Math.sin(time * 0.5) * 0.45 + rig.mx * 0.4 + hero.userData.spin * Math.PI * 4
      hero.userData.ring.rotation.x = time * 0.6
      shield.rotation.y = time * 0.4
      const wallZ = wall.position.z
      wall.material.uniforms.uBreach.value = THREE.MathUtils.clamp(1 - (camera.position.z - wallZ) / 26, 0, 1)
      wall.material.uniforms.uVis.value = THREE.MathUtils.clamp(1.2 - (camera.position.z - wallZ - 18) / 40, 0, 1)
      for (const o of tickers) o.userData.tick(dt, time)
      dust.material.uniforms.uTime.value = time
      room.userData.mats[0].uniforms.uTime.value = time
      wall.material.uniforms.uTime.value = time

      rig.glitch = Math.max(0, rig.glitch - dt * 2.2)
      rig.vel *= 0.9
      fin.uniforms.uTime.value = time
      fin.uniforms.uGlitch.value = reduce ? 0 : rig.glitch
      fin.uniforms.uAb.value = 0.0012 + Math.min(Math.abs(rig.vel) * 0.004, 0.01)
      composer.render()
      window.__ready = true
    })

    return () => {
      renderer.setAnimationLoop(null)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('click', onClick)
      studio.userData.videos.forEach((v) => v.removeAttribute('src'))
      document.body.style.cursor = ''
      pmrem.dispose()
      scene.traverse((o) => {
        o.geometry?.dispose()
        const m = o.material
        ;(Array.isArray(m) ? m : m ? [m] : []).forEach((x) => {
          x.map?.dispose()
          x.dispose()
        })
      })
      composer.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [projects, demos, onNavigate])

  return <div ref={host} className="world" aria-hidden="true" />
}
