// Monde 3D : ciel HDRI (jour / crépuscule / nuit), soleil, eau, villa, domaine.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { Water } from 'three/addons/objects/Water.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeKit, mulberry32 } from './kit.js'
import { buildVilla } from './villa.js'
import { buildEstate } from './estate.js'

const DEG = Math.PI / 180
const SUN_AZ = 62 * DEG
const A = import.meta.env.BASE_URL + 'demos-assets/immobilier/'

// az0 / el0 : position du soleil (ou de la lune) dans l'image HDR d'origine.
const KEYS = [
  { hdr: 'qwantani_late_afternoon_puresky', az0: 35.9, clampV: 22, skyI: 1.0, envI: 1.0, tint: [1, 1, 1], sunColor: 0xffd9a8, sunI: 4.4, sunEl: 21, exposure: 0.86, bloom: 0.12, lamps: 0, fog: 0.0026, water: 0x2ab4c0 },
  { hdr: 'qwantani_dusk_2_puresky', az0: 32.6, clampV: 12, skyI: 0.52, envI: 0.55, tint: [1, 0.92, 0.98], sunColor: 0xff9a68, sunI: 1.3, sunEl: 6, exposure: 1.0, bloom: 0.26, lamps: 0.92, fog: 0.0042, water: 0x1a8896 },
  { hdr: 'qwantani_night_puresky', az0: 101.7, clampV: 6, skyI: 0.085, envI: 0.2, tint: [0.5, 0.68, 1.25], sunColor: 0x9cb4ff, sunI: 0.5, sunEl: 44, exposure: 1.3, bloom: 0.4, lamps: 1, fog: 0.0034, water: 0x082a38 },
]

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const lerp = (a, b, t) => a + (b - a) * t

function genWaterNormals(size = 256) {
  const rnd = (() => { let s = 1337; return () => ((s = (s * 16807) % 2147483647) / 2147483647) })()
  const waves = []
  for (let i = 0; i < 9; i++) waves.push({ fx: 1 + Math.floor(rnd() * 6), fy: 1 + Math.floor(rnd() * 6), p: rnd() * 6.28, a: 1 / (1 + i * 0.6) })
  const h = new Float32Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0
    for (const w of waves) v += Math.sin(((x * w.fx + y * w.fy) / size) * 6.2832 + w.p) * w.a
    h[y * size + x] = v
  }
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(size, size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = h[y * size + ((x + 1) % size)] - h[y * size + ((x + size - 1) % size)]
    const dy = h[((y + 1) % size) * size + x] - h[((y + size - 1) % size) * size + x]
    const n = new THREE.Vector3(-dx * 0.55, -dy * 0.55, 1).normalize()
    const i = (y * size + x) * 4
    img.data[i] = (n.x * 0.5 + 0.5) * 255
    img.data[i + 1] = (n.y * 0.5 + 0.5) * 255
    img.data[i + 2] = (n.z * 0.5 + 0.5) * 255
    img.data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

function processHDR(tex, clampV, azSun) {
  const d = tex.image.data
  const T = THREE.DataUtils.toHalfFloat(clampV)
  for (let i = 0; i < d.length; i++) {
    const v = d[i]
    if (v > T && v < 0x8000) d[i] = T
  }
  const w = tex.image.width, h = tex.image.height
  let r = 0, g = 0, b = 0, n = 0
  const y1 = Math.floor(h / 2) - 1, y0 = y1 - Math.floor((h * 3) / 180)
  for (let y = y0; y < y1; y++) for (let x = 0; x < w; x += 2) {
    const az = ((x / w - 0.5) * 360 - azSun + 540) % 360 - 180
    if (Math.abs(Math.abs(az) - 180) > 80) continue
    const i = (y * w + x) * 4
    r += THREE.DataUtils.fromHalfFloat(d[i]); g += THREE.DataUtils.fromHalfFloat(d[i + 1]); b += THREE.DataUtils.fromHalfFloat(d[i + 2]); n++
  }
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.minFilter = tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  return new THREE.Color(r / n, g / n, b / n)
}


// Arbres Poly Haven (GLB meshopt) : attributs quantifiés -> flottants (fusion / instanciation), feuillage en alpha-test.
const treeMats = []
function prepTree(root) {
  if (!root) return null
  root.traverse((o) => {
    if (!o.isMesh) return
    const g = o.geometry
    for (const n of Object.keys(g.attributes)) {
      const a = g.attributes[n]
      if (a.isInterleavedBufferAttribute || a.array instanceof Float32Array) continue
      const f = new Float32Array(a.count * a.itemSize)
      for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) f[i * a.itemSize + k] = a.getComponent(i, k)
      g.setAttribute(n, new THREE.BufferAttribute(f, a.itemSize))
    }
    const m = o.material
    if (m.map && /leaves/i.test(m.name || '')) { m.alphaTest = 0.45; m.transparent = false; m.depthWrite = true; m.side = THREE.DoubleSide }
    else if (/branch/i.test(m.name || '')) { m.side = THREE.DoubleSide }
    m.envMapIntensity = 0.9
    m.userData.base = new THREE.Color(...(/leaves/i.test(m.name || '') ? [1.7, 1.9, 1.15] : [1.25, 1.2, 1.1]))
    m.color.copy(m.userData.base)
    if (!treeMats.includes(m)) treeMats.push(m)
  })
  return root
}
// Instancie un modèle d'arbre normalisé à 1 de haut : matrices = [x, y, z, rotY, hauteur, ...]
function instanceTree(model, list, parent) {
  model.updateMatrixWorld(true)
  const bb = new THREE.Box3().setFromObject(model)
  const h = bb.max.y - bb.min.y
  const norm = new THREE.Matrix4().makeScale(1 / h, 1 / h, 1 / h).multiply(new THREE.Matrix4().makeTranslation(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2))
  const mat = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3()
  const mats = list.map(([x, y, z, ry, hh]) => mat.clone().compose(p.set(x, y, z), q.setFromEuler(e.set(0, ry, 0)), sc.set(hh, hh, hh)))
  model.traverse((o) => {
    if (!o.isMesh) return
    const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(norm, o.matrixWorld))
    const im = new THREE.InstancedMesh(g, o.material, mats.length)
    mats.forEach((m4, i) => im.setMatrixAt(i, m4))
    im.frustumCulled = false
    parent.add(im)
  })
}

export async function createWorld({ renderer, scene, manager, quality }) {
  const kit = makeKit({ A, manager, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) })
  const { M } = kit

  // ---------- Chargement ----------
  const gltfLoader = new GLTFLoader(manager)
  gltfLoader.setMeshoptDecoder(MeshoptDecoder)
  const hdrLoader = new HDRLoader(manager)
  const loadModel = async (n) => {
    try {
      return (await gltfLoader.loadAsync(`${A}models/${n}.glb`)).scene
    } catch (e) {
      console.warn('modèle absent', n)
      return null
    }
  }
  const [hdrs, models] = await Promise.all([
    Promise.all(KEYS.map((k) => hdrLoader.loadAsync(`${A}hdr/${k.hdr}.hdr`))),
    Promise.all(['modern_arm_chair_01', 'coffee_table_round_01', 'potted_plant_02', 'ceramic_vase_01', 'outdoor_table_chair_set_01', 'dining_chair_02', 'mid_century_lounge_chair', 'fern_02', 'tree_a', 'tree_b'].map(loadModel)),
  ])
  const L = { armchair: models[0], coffee: models[1], plant: models[2], vase: models[3], outdoor: models[4], chairD: models[5], lounge: models[6], fern: models[7], tree: models[8], tree2: models[9] }
  // ---------- Environnements ----------
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envs = []
  KEYS.forEach((k, i) => {
    k.horizon = processHDR(hdrs[i], k.clampV, k.az0)
    k.tintC = new THREE.Color(...k.tint)
    k.delta = SUN_AZ - k.az0 * DEG
  })
  // l'environnement de jour est prêt tout de suite ; crépuscule et nuit sont calculés au repos (ou à la demande)
  const getEnv = (i) => (envs[i] ??= pmrem.fromEquirectangular(hdrs[i]).texture)
  getEnv(0)
  const idle = (fn, ms) => setTimeout(fn, ms)
  idle(() => getEnv(1), 2500)
  idle(() => getEnv(2), 4500)

  // ---------- Ciel ----------
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { tA: { value: hdrs[0] }, tB: { value: hdrs[1] }, mixAB: { value: 0 }, rotA: { value: 0 }, rotB: { value: 0 }, iA: { value: 1 }, iB: { value: 1 }, tA3: { value: new THREE.Vector3(1, 1, 1) }, tB3: { value: new THREE.Vector3(1, 1, 1) } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: `
      uniform sampler2D tA; uniform sampler2D tB; uniform float mixAB; uniform float rotA; uniform float rotB; uniform float iA; uniform float iB; uniform vec3 tA3; uniform vec3 tB3;
      varying vec3 vDir;
      vec2 eq(vec3 d, float rot){ float phi = atan(d.z, d.x) - rot; return vec2(phi * 0.15915494 + 0.5, asin(clamp(d.y,-1.0,1.0)) * 0.31830989 + 0.5); }
      void main(){
        vec3 d = normalize(vDir);
        vec3 a = texture2D(tA, eq(d, rotA)).rgb * iA * tA3;
        vec3 b = texture2D(tB, eq(d, rotB)).rgb * iB * tB3;
        gl_FragColor = vec4(mix(a, b, mixAB), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), skyMat)
  sky.frustumCulled = false
  sky.renderOrder = -1000
  scene.add(sky)

  // ---------- Sol ----------
  // plan subdivisé : collines douces à l'horizon + variation de teinte pour casser la répétition
  const GS = 200
  const GSIZE = 1800
  const hillAt = (gx, gy) => {
    const r = Math.hypot(gx, gy)
    const n = 0.5 + 0.28 * Math.sin(gx * 0.011 + 1.3) * Math.cos(gy * 0.0093) + 0.22 * Math.sin(gx * 0.023 + gy * 0.017 + 2.0) + 0.1 * Math.sin(gx * 0.05) * Math.sin(gy * 0.043)
    const k = smooth(170, 420, r)
    return k * (6 + 26 * n)
  }
  const groundGeo = new THREE.PlaneGeometry(GSIZE, GSIZE, GS, GS)
  const gp = groundGeo.attributes.position
  const guv = groundGeo.attributes.uv
  const gcol = new Float32Array(gp.count * 3)
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), y = gp.getY(i)
    gp.setZ(i, hillAt(x, y))
    guv.setXY(i, x / 3.6, y / 3.6)
    const n = 0.5 + 0.25 * Math.sin(x * 0.045 + 1.3) * Math.cos(y * 0.037) + 0.2 * Math.sin(x * 0.11 + y * 0.09) + 0.1 * Math.sin(x * 0.31) * Math.sin(y * 0.27)
    const k = 0.82 + 0.42 * n
    gcol[i * 3] = k * (0.95 + 0.25 * (1 - n)); gcol[i * 3 + 1] = k; gcol[i * 3 + 2] = k * 0.85
  }
  groundGeo.computeVertexNormals()
  groundGeo.setAttribute('color', new THREE.BufferAttribute(gcol, 3))
  const groundMat = M.grass.clone()
  groundMat.onBeforeCompile = M.grass.onBeforeCompile
  groundMat.customProgramCacheKey = M.grass.customProgramCacheKey
  groundMat.vertexColors = true
  const ground = new THREE.Mesh(groundGeo, groundMat)
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)

  // ---------- Lisière d'arbres (vrais arbres Poly Haven instanciés) ----------
  const treeline = new THREE.Group()
  treeline.name = 'treeline'
  scene.add(treeline)
  prepTree(L.tree)
  prepTree(L.tree2)
  if (L.tree && L.tree2) {
    const rnd = mulberry32(99)
    const near = [[-34, 86, 26], [36, 92, 30], [0, 124, 28]]
    const far = quality.far > 30 ? 62 : 30
    const mid = quality.far > 30 ? 26 : 12
    const lists = [[], []]
    const put = (n, r0, r1, hMin, hMax) => {
      for (let t = 0, c = 0; t < n * 14 && c < n; t++) {
        const a = rnd() * Math.PI * 2
        const r = r0 + Math.pow(rnd(), 0.75) * (r1 - r0)
        const x = Math.cos(a) * r, z = Math.sin(a) * r
        if (Math.abs(z - 36) < 16 && Math.abs(x) < 280) continue // la route et ses abords
        if (x > -80 && x < 80 && z > 40 && z < 190) continue // domaine
        if (near.some(([nx, nz, nr]) => (x - nx) ** 2 + (z - nz) ** 2 < nr * nr)) continue
        const h = hMin + rnd() * (hMax - hMin) + (r - r0) * 0.012
        lists[c & 1].push([x, hillAt(x, -z) - 0.4, z, rnd() * 6.28, h])
        c++
      }
    }
    put(mid, 62, 190, 8, 12.5)
    put(far, 190, 470, 11, 17)
    instanceTree(L.tree, lists[0], treeline)
    instanceTree(L.tree2, lists[1], treeline)
  }

  // ---------- Lumière ----------
  renderer.shadowMap.autoUpdate = false
  const sun = new THREE.DirectionalLight(0xffffff, 3)
  sun.castShadow = true
  sun.shadow.mapSize.set(quality.shadow, quality.shadow)
  const sc = sun.shadow.camera
  sc.left = -38; sc.right = 38; sc.top = 38; sc.bottom = -38; sc.near = 5; sc.far = 300
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.04
  sun.target.position.set(0, 0, 2)
  scene.add(sun, sun.target)
  scene.fog = new THREE.FogExp2(0xcfd8e0, 0.004)
  const hemi = new THREE.HemisphereLight(0x6f8fe8, 0x161c28, 0)
  scene.add(hemi)

  // étoiles
  const stars = (() => {
    const rnd = mulberry32(5)
    const N = 1600
    const pos = new Float32Array(N * 3)
    const col = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) {
      const u = rnd(), v = 0.06 + rnd() * 0.94
      const a = u * Math.PI * 2, r = Math.sqrt(1 - v * v)
      pos.set([Math.cos(a) * r * 480, v * 480, Math.sin(a) * r * 480], i * 3)
      const b = 0.35 + Math.pow(rnd(), 3) * 0.9
      col.set([b * (0.85 + rnd() * 0.15), b * 0.92, b], i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const m = new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false })
    const p = new THREE.Points(g, m)
    p.frustumCulled = false
    p.renderOrder = -999
    scene.add(p)
    return p
  })()
  // ---------- Villa + domaine ----------
  const villa = buildVilla({ kit, L, quality })
  scene.add(villa.group)
  const estate = buildEstate({ kit, quality })
  scene.add(estate.group)
  // fusion des maillages statiques (le villa est à l'origine, les bâtiments voisins restent des groupes distincts pour le picking)
  const skipVilla = new Set(villa.glassMeshes)
  const mv = kit.mergeStatic(villa.group, skipVilla)
  const me = Object.values(estate.buildings).map((b) => kit.mergeStatic(b.group))
  if (location.search.includes('debug')) console.log('[immo] merge', mv, me)
  // ---------- Eau ----------
  const sunDirV = new THREE.Vector3(0.5, 0.3, 0.8).normalize()
  const water = new Water(new THREE.PlaneGeometry(villa.pool.w, villa.pool.d), {
    textureWidth: quality.mirror,
    textureHeight: quality.mirror,
    waterNormals: genWaterNormals(),
    sunDirection: sunDirV,
    sunColor: 0xffffff,
    waterColor: 0x2ab4c0,
    distortionScale: 0.45,
    fog: true,
    alpha: 0.86,
  })
  water.rotation.x = -Math.PI / 2
  water.position.set(villa.pool.x, villa.pool.y, villa.pool.z)
  water.material.transparent = true
  water.material.uniforms.size.value = 38
  scene.add(water)
  let cheapGlass = false
  const glassMain = () => (cheapGlass ? M.glassCheap : M.glass)
  const origOBR = water.onBeforeRender
  let mirrorTick = 0
  water.onBeforeRender = function (r, s, c, ...rest) {
    if (cheapGlass && (mirrorTick++ & 1)) return // tier 1 : le reflet n'est recalculé qu'une image sur deux
    // le miroir du bassin n'a besoin ni du domaine ni de la lisière : on les masque pour cette passe
    villa.glassMeshes.forEach((m) => (m.material = M.glassCheap))
    estate.group.visible = false
    treeline.visible = false
    origOBR.call(this, r, s, c, ...rest)
    estate.group.visible = true
    treeline.visible = true
    villa.glassMeshes.forEach((m) => (m.material = glassMain()))
  }
  const setCheap = (v) => {
    cheapGlass = v
    villa.glassMeshes.forEach((m) => (m.material = glassMain()))
  }
  // lueur du fond du bassin
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(villa.pool.w - 0.2, villa.pool.d - 0.2), M.lampPool)
  glow.rotation.x = -Math.PI / 2
  glow.position.set(villa.pool.x, -1.38, villa.pool.z)
  scene.add(glow)

  // ---------- Hotspots : cibles de rayon ----------
  const proxies = []
  const hotspotProxy = (id, pos, r = 1.1) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial({ visible: false }))
    m.position.set(...pos)
    m.userData.hotspot = id
    scene.add(m)
    proxies.push(m)
    return m
  }

  // ---------- Temps ----------
  const state = { exposure: 0.8, bloom: 0.14, lamps: 0, tod: 0 }
  const tmpC = new THREE.Color(), tmpC2 = new THREE.Color()
  const sunPos = new THREE.Vector3()
  let envIndex = -1

  function setTime(t) {
    t = Math.min(1, Math.max(0, t))
    state.tod = t
    const seg = t < 0.5 ? 0 : 1
    const f = smooth(0, 1, t < 0.5 ? t * 2 : (t - 0.5) * 2)
    const a = KEYS[seg], b = KEYS[seg + 1]
    skyMat.uniforms.tA.value = hdrs[seg]
    skyMat.uniforms.tB.value = hdrs[seg + 1]
    skyMat.uniforms.mixAB.value = f
    skyMat.uniforms.rotA.value = a.delta
    skyMat.uniforms.rotB.value = b.delta
    skyMat.uniforms.iA.value = a.skyI
    skyMat.uniforms.iB.value = b.skyI
    skyMat.uniforms.tA3.value.set(...a.tint)
    skyMat.uniforms.tB3.value.set(...b.tint)

    // environnement : bascule au milieu du fondu, avec une légère baisse d'intensité pour masquer le raccord
    const ei = f < 0.5 ? seg : seg + 1
    if (ei !== envIndex) {
      envIndex = ei
      scene.environment = getEnv(ei)
      scene.environmentRotation.set(0, -KEYS[ei].delta, 0)
    }
    const dip = 1 - 0.28 * Math.exp(-Math.pow((f - 0.5) / 0.14, 2))
    scene.environmentIntensity = lerp(a.envI, b.envI, f) * dip

    // brouillard
    tmpC.copy(a.horizon).multiplyScalar(a.skyI).multiply(a.tintC)
    tmpC2.copy(b.horizon).multiplyScalar(b.skyI).multiply(b.tintC)
    tmpC.lerp(tmpC2, f)
    scene.fog.color.copy(tmpC)
    scene.fog.density = lerp(a.fog, b.fog, f)

    // soleil / lune
    const el = lerp(a.sunEl, b.sunEl, f) * DEG
    sunPos.set(Math.cos(el) * Math.cos(SUN_AZ), Math.sin(el), Math.cos(el) * Math.sin(SUN_AZ))
    sun.position.copy(sun.target.position).addScaledVector(sunPos, 140)
    renderer.shadowMap.needsUpdate = true
    tmpC.set(a.sunColor).lerp(tmpC2.set(b.sunColor), f)
    sun.color.copy(tmpC)
    sun.intensity = lerp(a.sunI, b.sunI, f)
    sunDirV.copy(sunPos)
    water.material.uniforms.sunColor.value.copy(tmpC).multiplyScalar(1 - 0.85 * smooth(0.2, 0.55, t))

    // lampes
    state.lamps = lerp(a.lamps, b.lamps, smooth(0, 1, f))
    if (seg === 0) state.lamps = a.lamps + (b.lamps - a.lamps) * smooth(0.15, 0.9, f)
    kit.lampMats.forEach(({ m, base }) => (m.emissiveIntensity = base * state.lamps))
    villa.pointLights.forEach(({ light, base }) => (light.intensity = base * state.lamps))

    const nightF = smooth(0.4, 1, t)
    hemi.intensity = 0.26 * nightF
    stars.material.opacity = smooth(0.62, 1, t)
    for (const m of treeMats) m.color.copy(m.userData.base).multiplyScalar(lerp(1, 0.55, nightF))
    state.exposure = lerp(a.exposure, b.exposure, f)
    state.bloom = lerp(a.bloom, b.bloom, f)

    // eau
    const wc = water.material.uniforms.waterColor.value
    wc.set(a.water).lerp(tmpC2.set(b.water), f)
    M.glassCheap.opacity = lerp(0.22, 0.14, state.lamps)
  }
  setTime(0)

  // bruit de fond : légère ondulation de l'eau
  let clock = 0
  function update(dt) {
    clock += dt
    water.material.uniforms.time.value = clock * 0.55
  }

  const worldBuildings = {
    A: { group: villa.group, pos: new THREE.Vector3(0, 0, 0), anchor: new THREE.Vector3(1, 8.2, 0) },
    B: { ...estate.buildings.B, pos: estate.buildings.B.group.position },
    C: { ...estate.buildings.C, pos: estate.buildings.C.group.position },
    D: { ...estate.buildings.D, pos: estate.buildings.D.group.position },
  }

  return {
    setCheap,
    compile: (camera) => renderer.compileAsync(scene, camera),
    setTime,
    update,
    state,
    sky,
    sun,
    water,
    villa,
    estate,
    buildings: worldBuildings,
    hotspotProxy,
    proxies,
    kit,
    sunDir: sunDirV,
    pickables: [villa.group, estate.group],
  }
}
