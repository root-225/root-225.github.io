// Boîte à outils : matériaux PBR, boîtes à UV métriques, palmiers procéduraux, mobilier procédural.
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export function mulberry32(a) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function makeKit({ A, manager, anisotropy = 8 }) {
  const texLoader = new THREE.TextureLoader(manager)
  const cache = new Map()
  const tex = (file, srgb = false) => {
    if (cache.has(file)) return cache.get(file)
    const t = texLoader.load(A + 'tex/' + file)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = anisotropy
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    cache.set(file, t)
    return t
  }

  function pbr(name, { tile = 2, color = 0xffffff, roughness = 1, normal = 1, ao = 1 } = {}) {
    const arm = tex(`${name}_arm.webp`)
    const m = new THREE.MeshStandardMaterial({
      map: tex(`${name}_Diffuse.webp`, true),
      normalMap: tex(`${name}_nor_gl.webp`),
      normalScale: new THREE.Vector2(normal, normal),
      roughnessMap: arm,
      aoMap: arm,
      aoMapIntensity: ao,
      roughness,
      metalness: 0,
      color,
    })
    m.userData.tile = tile
    return m
  }

  // Pelouse / feuillage : on garde le relief et le micro-contraste du scan PBR, mais on recolore
  // en vert soutenu (le scan brut est brun/sec, il donnait un sol terne).
  function lush(m, { dark = [0.06, 0.1, 0.03], light = [0.2, 0.3, 0.075], gain = 1.0 } = {}) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uDark = { value: new THREE.Vector3(...dark) }
      sh.uniforms.uLight = { value: new THREE.Vector3(...light) }
      sh.uniforms.uGain = { value: gain }
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uDark; uniform vec3 uLight; uniform float uGain;')
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
            vec4 sd = texture2D( map, vMapUv );
            float lm = dot(sd.rgb, vec3(0.3, 0.59, 0.11));
            float hue = smoothstep(0.02, 0.32, lm);
            diffuseColor.rgb *= mix(uDark, uLight, hue) * uGain * (0.75 + 1.1 * lm);
          #endif`,
        )
    }
    m.customProgramCacheKey = () => 'lush' + dark.join() + light.join() + gain
    return m
  }

  const lampMats = [] // { m, base }
  const lampMat = (color, base = 4) => {
    const m = new THREE.MeshStandardMaterial({ color: 0x222018, emissive: color, emissiveIntensity: 0, roughness: 0.5 })
    lampMats.push({ m, base })
    return m
  }

  const M = {
    plaster: pbr('white_stucco', { tile: 3, color: 0xf3eee4, normal: 0.6 }),
    plasterWarm: pbr('white_stucco', { tile: 3, color: 0xe6d9c3, normal: 0.6 }),
    concrete: pbr('concrete_wall_008', { tile: 2.6, color: 0xe3dfd6, roughness: 0.95 }),
    concreteDark: pbr('concrete_wall_008', { tile: 2.6, color: 0x8b8780, roughness: 0.95 }),
    wood: pbr('wood_planks', { tile: 1.5, color: 0xeed2a8, roughness: 0.88 }),
    woodDark: pbr('wood_planks', { tile: 1.5, color: 0x9a7650, roughness: 0.85 }),
    deck: pbr('wood_floor', { tile: 2.0, color: 0xdac6a6, roughness: 0.9 }),
    floorInt: pbr('wood_floor', { tile: 2.6, color: 0xf0e6d6, roughness: 0.75 }),
    marble: pbr('marble_01', { tile: 2.0, color: 0xf2e9d8, roughness: 0.9 }),
    poolTile: pbr('marble_01', { tile: 0.9, color: 0x4fd0d6, roughness: 0.35 }),
    grass: lush(pbr('leafy_grass', { tile: 2.4, color: 0xffffff, roughness: 1, normal: 1.1 }), { gain: 1.0 }),
    bark: pbr('bark_brown_02', { tile: 1.6, color: 0xffffff, normal: 1 }),
    asphalt: new THREE.MeshStandardMaterial({ color: 0x2b2a2a, roughness: 0.92 }),
    frame: new THREE.MeshStandardMaterial({ color: 0x15171a, metalness: 0.85, roughness: 0.38 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc09a58, metalness: 1, roughness: 0.28 }),
    fabric: new THREE.MeshPhysicalMaterial({ color: 0xe6dccb, roughness: 0.95, sheen: 0.8, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xfff3dc) }),
    fabricDark: new THREE.MeshPhysicalMaterial({ color: 0x8f866f, roughness: 0.95, sheen: 0.6, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xd8cdb4) }),
    linen: new THREE.MeshPhysicalMaterial({ color: 0xf4efe6, roughness: 0.92, sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xffffff) }),
    terracotta: new THREE.MeshPhysicalMaterial({ color: 0xb4663f, roughness: 0.95, sheen: 0.6, sheenColor: new THREE.Color(0xf0b890) }),
    olive: new THREE.MeshPhysicalMaterial({ color: 0x6f7650, roughness: 0.95, sheen: 0.6, sheenColor: new THREE.Color(0xc2c8a0) }),
    leaf: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }),
    hedge: lush(pbr('leafy_grass', { tile: 0.55, color: 0xffffff, roughness: 0.9, normal: 2.2 }), { dark: [0.03, 0.075, 0.02], light: [0.12, 0.23, 0.05], gain: 1.1 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xeaf4f2,
      transmission: 1,
      roughness: 0.04,
      thickness: 0.06,
      ior: 1.5,
      specularIntensity: 1,
      envMapIntensity: 1.25,
      attenuationColor: new THREE.Color(0xcfe9e4),
      attenuationDistance: 2.5,
    }),
    glassCheap: new THREE.MeshPhysicalMaterial({
      color: 0xbcd6d6,
      roughness: 0.03,
      metalness: 0,
      transparent: true,
      opacity: 0.22,
      envMapIntensity: 1.4,
      depthWrite: false,
    }),
    lampWarm: lampMat(0xffc487, 2.4),
    lampPool: lampMat(0x35e0e8, 2.6),
    lampGarden: lampMat(0xffd7a0, 3),
    shade: lampMat(0xffd8a6, 1.1),
  }
  M.poolTile.userData.tile = 0.9
  M.bark.color.setRGB(1.7, 1.55, 1.4)
  M.bark.aoMapIntensity = 0.3

  // Boîte avec UV en mètres (le motif garde une échelle réelle). rot = grain vertical.
  function boxGeo(w, h, d, tile, rot) {
    const g = new THREE.BoxGeometry(w, h, d)
    const uv = g.attributes.uv
    const sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]
    const ox = Math.random(), oy = Math.random()
    for (let f = 0; f < 6; f++) {
      for (let v = 0; v < 4; v++) {
        const i = f * 4 + v
        let u = uv.getX(i), t = uv.getY(i)
        let su = sizes[f][0], sv = sizes[f][1]
        if (rot) { [u, t] = [t, u]; [su, sv] = [sv, su] }
        uv.setXY(i, (u * su) / tile + ox, (t * sv) / tile + oy)
      }
    }
    return g
  }

  function box(parent, mat, x0, x1, y0, y1, z0, z1, o = {}) {
    const first = Array.isArray(mat) ? mat[0] : mat
    const g = boxGeo(x1 - x0, y1 - y0, z1 - z0, first.userData.tile || 2, o.rot)
    const m = new THREE.Mesh(g, mat)
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    m.castShadow = o.cast ?? true
    m.receiveShadow = o.recv ?? true
    parent.add(m)
    return m
  }

  function rbox(parent, mat, w, h, d, x, y, z, r = 0.05, rot = [0, 0, 0]) {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat)
    m.position.set(x, y, z)
    m.rotation.set(rot[0], rot[1], rot[2])
    m.castShadow = m.receiveShadow = true
    parent.add(m)
    return m
  }

  function cyl(parent, mat, r0, r1, h, x, y, z, seg = 24) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat)
    m.position.set(x, y, z)
    m.castShadow = m.receiveShadow = true
    parent.add(m)
    return m
  }

  // ---------- Textures canvas ----------
  function canvasTex(w, h, draw, srgb = true) {
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    draw(c.getContext('2d'), w, h)
    const t = new THREE.CanvasTexture(c)
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = anisotropy
    return t
  }

  const rugTex = () =>
    canvasTex(512, 320, (g, w, h) => {
      g.fillStyle = '#e4d8c3'; g.fillRect(0, 0, w, h)
      for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${150 + Math.random() * 80},${130 + Math.random() * 70},${100 + Math.random() * 60},0.12)`; g.fillRect(Math.random() * w, Math.random() * h, 3, 1.5) }
      g.strokeStyle = '#b9965a'; g.lineWidth = 6; g.strokeRect(26, 26, w - 52, h - 52)
      g.strokeStyle = '#c9b48d'; g.lineWidth = 2; g.strokeRect(44, 44, w - 88, h - 88)
      g.fillStyle = 'rgba(165,120,75,0.35)'; g.beginPath(); g.ellipse(w / 2, h / 2, 120, 60, 0, 0, 6.3); g.fill()
    })

  const artTex = (palette = 0) =>
    canvasTex(512, 300, (g, w, h) => {
      const pal = [['#e9dcc3', '#c78a58', '#8d6b3f', '#2f3b34'], ['#efe6d6', '#b8764e', '#d6b27a', '#5b6a52']][palette]
      g.fillStyle = pal[0]; g.fillRect(0, 0, w, h)
      g.fillStyle = pal[1]; g.beginPath(); g.arc(w * 0.62, h * 0.52, h * 0.34, 0, 6.3); g.fill()
      g.fillStyle = pal[2]; g.beginPath(); g.arc(w * 0.34, h * 0.64, h * 0.2, 0, 6.3); g.fill()
      g.fillStyle = pal[3]; g.fillRect(w * 0.08, h * 0.78, w * 0.84, 5)
      g.fillStyle = 'rgba(0,0,0,0.05)'; for (let i = 0; i < 400; i++) g.fillRect(Math.random() * w, Math.random() * h, 2, 2)
    })

  const interiorTex = () =>
    canvasTex(256, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h)
      gr.addColorStop(0, '#d9cbb2'); gr.addColorStop(0.7, '#b59f7c'); gr.addColorStop(1, '#6d5a40')
      g.fillStyle = gr; g.fillRect(0, 0, w, h)
      g.fillStyle = 'rgba(255,238,205,0.5)'
      for (let i = 0; i < 6; i++) g.fillRect(10 + i * 40, 20, 14, 6)
      g.fillStyle = 'rgba(60,45,32,0.55)'; g.fillRect(24, 150, 90, 40); g.fillRect(150, 140, 60, 50)
      g.fillStyle = 'rgba(230,200,150,0.5)'; g.fillRect(122, 90, 8, 100)
    })

  // Masse végétale irrégulière (buisson, haie)
  function blobGeo(r = 0.7, detail = 3, amp = 0.2, seed = 1) {
    let g = new THREE.IcosahedronGeometry(r, detail)
    g.deleteAttribute('normal')
    g = mergeVertices(g, 1e-4)
    const p = g.attributes.position
    const rnd = mulberry32(seed)
    const ph = [rnd() * 9, rnd() * 9, rnd() * 9]
    const v = new THREE.Vector3()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      const n = Math.sin(v.x * 3.1 + ph[0]) * Math.sin(v.y * 3.7 + ph[1]) + Math.sin(v.z * 4.3 + ph[2]) * Math.cos(v.x * 5.1 + ph[1]) + 0.5 * Math.sin((v.x + v.y + v.z) * 9 + ph[2]) + 0.7 * Math.sin(v.x * 17 + ph[0]) * Math.sin(v.y * 15 + ph[1]) * Math.sin(v.z * 13 + ph[2])
      v.multiplyScalar(1 + amp * n * 0.5)
      p.setXYZ(i, v.x, v.y, v.z)
    }
    g.computeVertexNormals()
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 8, uv.getY(i) * 6)
    return g
  }

  function hedgeGeo(w = 1.8, h = 1.0, d = 1.0) {
    const g = new RoundedBoxGeometry(w, h, d, 3, 0.3)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 1.3), uv.getY(i) * (h / 1.3))
    return g
  }

  // ---------- Palmier ----------
  function makePalmGeometry(seed, H = 8, lean = 1, lo = false) {
    const rnd = mulberry32(seed)
    const pts = []
    const dirA = rnd() * 6.28
    for (let i = 0; i <= 6; i++) {
      const t = i / 6
      const bend = lean * H * 0.16 * t * t
      pts.push(new THREE.Vector3(Math.cos(dirA) * bend + Math.sin(t * 5 + seed) * 0.05, t * H, Math.sin(dirA) * bend))
    }
    const curve = new THREE.CatmullRomCurve3(pts)
    // tronc
    const segs = lo ? 12 : 30, ring = lo ? 6 : 10, baseR = 0.24
    const pos = [], nor = [], uv = [], col = [], idx = []
    for (let s = 0; s <= segs; s++) {
      const t = s / segs
      const p = curve.getPoint(t)
      const tan = curve.getTangent(t)
      const B = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 0, 1)).normalize()
      const N = new THREE.Vector3().crossVectors(B, tan).normalize()
      const r = baseR * (1 - 0.42 * t) * (1 + 0.07 * Math.sin(t * H * 9)) + (t < 0.05 ? ((0.05 - t) / 0.05) * 0.16 : 0)
      for (let k = 0; k <= ring; k++) {
        const a = (k / ring) * Math.PI * 2
        const nx = Math.cos(a) * N.x + Math.sin(a) * B.x
        const ny = Math.cos(a) * N.y + Math.sin(a) * B.y
        const nz = Math.cos(a) * N.z + Math.sin(a) * B.z
        pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r)
        nor.push(nx, ny, nz)
        uv.push((k / ring) * 1.2, (t * H) / 1.4)
        col.push(1, 1, 1)
      }
    }
    for (let s = 0; s < segs; s++)
      for (let k = 0; k < ring; k++) {
        const a = s * (ring + 1) + k, b = a + ring + 1
        idx.push(a, b, a + 1, b, b + 1, a + 1)
      }
    const trunk = new THREE.BufferGeometry()
    trunk.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    trunk.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    trunk.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    trunk.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    trunk.setIndex(idx)

    // couronne
    const top = curve.getPoint(1)
    const cp = [], cn = [], cc = [], cu = []
    const base = new THREE.Color(0x2a5a1f), tip = new THREE.Color(0x7aa33f)
    const nF = lo ? 10 : 16
    for (let f = 0; f < nF; f++) {
      const a = f * 2.39996 + rnd() * 0.4
      const e0 = 0.15 + rnd() * 1.0 - (f % 3 === 0 ? 0.0 : 0.0)
      const Lf = 3.0 + rnd() * 1.3
      const h = new THREE.Vector3(Math.cos(a), 0, Math.sin(a))
      const prev = []
      const nS = lo ? 12 : 22
      for (let s = 0; s <= nS; s++) {
        const u = s / nS
        prev.push(new THREE.Vector3(top.x + h.x * Lf * u * 0.9, top.y + Lf * (Math.sin(e0) * u * 1.2 - 0.95 * u * u), top.z + h.z * Lf * u * 0.9))
      }
      for (let s = 1; s < nS; s++) {
        const p = prev[s]
        const u = s / nS
        const tan = prev[s + 1].clone().sub(prev[s - 1]).normalize()
        const side = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize()
        for (const sg of [-1, 1]) {
          const len = (0.25 + Lf * 0.3 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.05)), 0.7)) * (0.85 + rnd() * 0.3)
          const ld = side.clone().multiplyScalar(sg * 0.9).add(new THREE.Vector3(0, -0.55 - u * 0.25, 0)).add(tan.clone().multiplyScalar(0.45)).normalize()
          const w = 0.085
          const p0 = p.clone().addScaledVector(tan, -w)
          const p1 = p.clone().addScaledVector(tan, w)
          const mid = p.clone().addScaledVector(ld, len * 0.5)
          const tipP = p.clone().addScaledVector(ld, len).addScaledVector(tan, 0.1)
          const nrm = new THREE.Vector3().crossVectors(p1.clone().sub(p0), tipP.clone().sub(p0)).normalize()
          if (nrm.y < 0) nrm.negate()
          const m0 = mid.clone().addScaledVector(tan, -w * 0.9)
          const m1 = mid.clone().addScaledVector(tan, w * 0.9)
          const tri = [p0, p1, m1, p0, m1, m0, m0, m1, tipP]
          const cols = [base, base, base.clone().lerp(tip, 0.5), base, base.clone().lerp(tip, 0.5), base.clone().lerp(tip, 0.5), base.clone().lerp(tip, 0.5), base.clone().lerp(tip, 0.5), tip]
          tri.forEach((v, i) => { cp.push(v.x, v.y, v.z); cn.push(nrm.x, nrm.y, nrm.z); cc.push(cols[i].r, cols[i].g, cols[i].b); cu.push(0, 0) })
        }
      }
      // nervure (rachis)
      for (let s = 0; s < nS; s++) {
        const a0 = prev[s], b0 = prev[s + 1]
        const wd = 0.035 * (1 - s / nS) + 0.008
        const q = [a0.clone().add(new THREE.Vector3(0, wd, 0)), b0.clone().add(new THREE.Vector3(0, wd, 0)), b0.clone().add(new THREE.Vector3(wd, 0, wd)), a0.clone().add(new THREE.Vector3(wd, 0, wd))]
        ;[0, 1, 2, 0, 2, 3].forEach((i) => { cp.push(q[i].x, q[i].y, q[i].z); cn.push(0, 1, 0); cc.push(0.25, 0.38, 0.13); cu.push(0, 0) })
      }
    }
    const crown = new THREE.BufferGeometry()
    crown.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3))
    crown.setAttribute('normal', new THREE.Float32BufferAttribute(cn, 3))
    crown.setAttribute('uv', new THREE.Float32BufferAttribute(cu, 2))
    crown.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3))
    // le matériau feuille est partagé avec le tronc via groupes : on convertit le tronc en non-indexé
    const t2 = trunk.toNonIndexed()
    // coques de noix de coco (même matériau, couleur brune)
    const coco = []
    for (let i = 0; i < 4; i++) {
      const sph = new THREE.SphereGeometry(0.13, 8, 6).toNonIndexed()
      sph.translate(top.x + Math.cos(i * 1.7) * 0.22, top.y - 0.22 - (i % 2) * 0.1, top.z + Math.sin(i * 1.7) * 0.22)
      const n = sph.attributes.position.count
      sph.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, k) => (k % 3 === 0 ? 0.32 : k % 3 === 1 ? 0.22 : 0.1)), 3))
      coco.push(sph)
    }
    const cocoG = mergeGeometries(coco)
    return { trunk: t2, crown, coco: cocoG, height: H }
  }

  function palmMesh(seed, H, lean) {
    const p = makePalmGeometry(seed, H, lean)
    const g = new THREE.Group()
    const trunk = new THREE.Mesh(p.trunk, M.bark)
    trunk.castShadow = trunk.receiveShadow = true
    const leaves = new THREE.Mesh(p.crown, M.leaf)
    leaves.castShadow = true; leaves.receiveShadow = true
    const coco = new THREE.Mesh(p.coco, M.leaf)
    coco.castShadow = true
    g.add(trunk, leaves, coco)
    return g
  }

  // ---------- Mobilier procédural ----------
  function sofa(g, x, y, z, rotY, w = 3.2) {
    const s = new THREE.Group()
    s.position.set(x, y, z); s.rotation.y = rotY
    rbox(s, M.fabric, w, 0.3, 1.02, 0, 0.27, 0, 0.06)
    for (let i = 0; i < 3; i++) rbox(s, M.fabric, (w - 0.6) / 3 - 0.02, 0.2, 0.84, -((w - 0.6) / 3) + i * ((w - 0.6) / 3), 0.5, 0.07, 0.06)
    rbox(s, M.fabric, w, 0.62, 0.26, 0, 0.62, -0.4, 0.07)
    for (let i = 0; i < 3; i++) rbox(s, M.fabric, (w - 0.6) / 3 - 0.06, 0.5, 0.24, -((w - 0.6) / 3) + i * ((w - 0.6) / 3), 0.74, -0.26, 0.09, [-0.22, 0, 0])
    rbox(s, M.fabric, 0.3, 0.62, 1.02, -w / 2 + 0.15, 0.5, 0, 0.07)
    rbox(s, M.fabric, 0.3, 0.62, 1.02, w / 2 - 0.15, 0.5, 0, 0.07)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(s, M.brass, 0.025, 0.02, 0.12, sx * (w / 2 - 0.12), 0.06, sz * 0.4, 8)
    rbox(s, M.terracotta, 0.5, 0.5, 0.14, -w / 2 + 0.7, 0.74, 0.12, 0.07, [-0.3, 0.25, 0.1])
    rbox(s, M.olive, 0.46, 0.46, 0.14, w / 2 - 0.7, 0.72, 0.13, 0.07, [-0.28, -0.3, -0.05])
    rbox(s, M.linen, 0.5, 0.4, 0.14, w / 2 - 0.45, 0.72, 0.1, 0.07, [-0.28, 0.1, 0.12])
    g.add(s)
    return s
  }

  function bed(g, x, y, z) {
    const b = new THREE.Group()
    b.position.set(x, y, z)
    box(b, M.woodDark, -1.1, 1.1, 0, 0.26, -1.15, 1.1, { rot: false })
    rbox(b, M.linen, 2.0, 0.3, 2.05, 0, 0.4, -0.02, 0.08)
    rbox(b, M.linen, 2.06, 0.16, 1.45, 0, 0.58, 0.28, 0.07)
    rbox(b, M.olive, 2.08, 0.08, 0.5, 0, 0.67, 0.78, 0.04)
    for (const sx of [-0.5, 0.5]) {
      rbox(b, M.linen, 0.8, 0.2, 0.46, sx, 0.66, -0.78, 0.09, [-0.25, 0, 0])
      rbox(b, M.fabricDark, 0.5, 0.4, 0.14, sx, 0.78, -0.55, 0.06, [-0.5, sx * 0.2, 0])
    }
    rbox(b, M.fabricDark, 2.5, 1.05, 0.14, 0, 0.6, -1.2, 0.06)
    for (const sx of [-1.55, 1.55]) {
      box(b, M.woodDark, sx - 0.25, sx + 0.25, 0.05, 0.5, -1.1, -0.65, { rot: false })
      cyl(b, M.brass, 0.03, 0.05, 0.28, sx, 0.64, -0.88, 12)
      const sh = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.2, 20, 1, true), M.shade)
      sh.material.side = THREE.DoubleSide
      sh.position.set(sx, 0.9, -0.88); b.add(sh)
    }
    g.add(b)
    return b
  }

  function lounger(g, x, z, rotY) {
    const l = new THREE.Group()
    l.position.set(x, 0.3, z); l.rotation.y = rotY
    box(l, M.frame, -0.9, 0.9, 0.18, 0.2, -0.35, 0.35, { cast: true })
    for (const sx of [-0.8, 0.8]) for (const sz of [-0.3, 0.3]) cyl(l, M.frame, 0.02, 0.02, 0.18, sx, 0.09, sz, 6)
    rbox(l, M.linen, 1.25, 0.1, 0.62, -0.28, 0.27, 0, 0.04)
    rbox(l, M.linen, 0.8, 0.1, 0.62, 0.55, 0.42, 0, 0.04, [0, 0, 0.55])
    g.add(l)
    return l
  }

  function parasol(g, x, z) {
    const p = new THREE.Group()
    p.position.set(x, 0.3, z)
    cyl(p, M.frame, 0.025, 0.025, 2.6, 0, 1.3, 0, 8)
    const mat = new THREE.MeshStandardMaterial({ color: 0xf1e8d6, roughness: 0.95, side: THREE.DoubleSide })
    const c = new THREE.Mesh(new THREE.ConeGeometry(1.9, 0.55, 8, 1, true), mat)
    c.position.y = 2.7; c.castShadow = true; c.receiveShadow = true
    p.add(c)
    g.add(p)
    return p
  }

  // Fusionne les maillages statiques d'un groupe par matériau / ombres : beaucoup moins d'appels de rendu.
  function mergeStatic(root, skip = new Set()) {
    root.updateWorldMatrix(true, true)
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert()
    const buckets = new Map()
    const removed = []
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || skip.has(o) || Array.isArray(o.material)) return
      const mat = o.material
      if (mat.transparent || mat.transmission > 0 || mat.vertexColors || mat === M.glass || mat === M.glassCheap) return
      const g = o.geometry
      if (!g.attributes.position || g.attributes.uv1 || g.attributes.skinIndex || g.morphAttributes?.position) return
      const key = `${mat.uuid}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}|${o.renderOrder}`
      if (!buckets.has(key)) buckets.set(key, { mat, cast: o.castShadow, recv: o.receiveShadow, geos: [] })
      const c = (g.index ? g.toNonIndexed() : g.clone())
      for (const name of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(name)) c.deleteAttribute(name)
      if (!c.attributes.uv) c.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((c.attributes.position.count) * 2), 2))
      if (!c.attributes.normal) c.computeVertexNormals()
      o.updateWorldMatrix(true, false)
      c.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld))
      buckets.get(key).geos.push(c)
      removed.push(o)
    })
    removed.forEach((o) => o.parent.remove(o))
    let n = 0
    for (const { mat, cast, recv, geos } of buckets.values()) {
      const merged = mergeGeometries(geos, false)
      if (!merged) continue
      const m = new THREE.Mesh(merged, mat)
      m.castShadow = cast
      m.receiveShadow = recv
      m.name = 'merged'
      root.add(m)
      n++
      geos.forEach((x) => x.dispose())
    }
    return { before: removed.length, after: n }
  }

  return { M, mergeStatic, blobGeo, hedgeGeo, tex, pbr, box, rbox, cyl, boxGeo, canvasTex, rugTex, artTex, interiorTex, palmMesh, makePalmGeometry, sofa, bed, lounger, parasol, lampMats, lampMat }
}
