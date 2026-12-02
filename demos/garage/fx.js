import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js'

// ---- volumetric-ish light cone ------------------------------------------------
export function lightCone({ height = 4, angle = 0.5, color = 0xffe2b8, intensity = 0.2 }) {
  const radius = Math.tan(angle) * height
  const geo = new THREE.ConeGeometry(radius, height, 48, 1, true)
  geo.translate(0, -height / 2, 0)
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uI: { value: intensity }, uH: { value: height }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying float vY; varying float vAng;
      void main(){
        vAng = atan(position.z, position.x);
        vec4 wp = modelMatrix * vec4(position,1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        vY = position.y;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uI; uniform float uH; uniform float uTime;
      varying vec3 vN; varying vec3 vV; varying float vY; varying float vAng;
      void main(){
        float f = abs(dot(normalize(vN), normalize(vV)));
        float edge = pow(f, 1.6);
        float along = clamp(-vY / uH, 0.0, 1.0);
        float fade = (1.0 - along) * smoothstep(0.0, 0.06, along);
        float flick = 0.94 + 0.06 * sin(uTime * 1.3 + along * 5.0);
        float haze = 0.82 + 0.18 * sin(vAng * 9.0 + uTime * 0.15 + along * 3.0) * sin(vAng * 4.0 - uTime * 0.09);
        float a = edge * fade * (0.35 + 0.65 * fade) * uI * flick * haze * 1.15;
        gl_FragColor = vec4(uColor * a, a);
      }`,
  })
  const m = new THREE.Mesh(geo, mat)
  m.frustumCulled = false
  m.renderOrder = 5
  return m
}

// ---- floating dust ---------------------------------------------------------------
export function dust(count = 420, box = new THREE.Vector3(9, 5, 9)) {
  const pos = new Float32Array(count * 3)
  const seed = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * box.x
    pos[i * 3 + 1] = Math.random() * box.y
    pos[i * 3 + 2] = (Math.random() - 0.5) * box.z - 1
    seed[i] = Math.random() * 100
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aSeed; uniform float uTime; uniform float uPx; varying float vA;
      void main(){
        vec3 p = position;
        p.x += sin(uTime*0.12 + aSeed)*0.35;
        p.y += uTime*0.03*(0.4+fract(aSeed));
        p.y = mod(p.y, 5.0);
        p.z += cos(uTime*0.1 + aSeed*1.7)*0.3;
        vec4 mv = modelViewMatrix * vec4(p,1.0);
        gl_PointSize = (1.6 + fract(aSeed*7.0)*2.6) * uPx * (3.0 / -mv.z);
        vA = 0.25 + 0.5*fract(aSeed*3.1);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vA * 0.5;
        gl_FragColor = vec4(vec3(1.0,0.86,0.68)*a, a);
      }`,
  })
  const pts = new THREE.Points(g, mat)
  pts.frustumCulled = false
  return pts
}

// ---- dust motes drifting inside the lamp beams ---------------------------------
export function beamDust(beams, perBeam = 90) {
  const n = beams.length * perBeam
  const pos = new Float32Array(n * 3)
  const seed = new Float32Array(n)
  const beam = new Float32Array(n * 3) // radiusAtFloor, height, lamp phase
  let k = 0
  for (const b of beams) {
    for (let i = 0; i < perBeam; i++, k++) {
      pos[k * 3] = b.x
      pos[k * 3 + 1] = b.y
      pos[k * 3 + 2] = b.z
      seed[k] = Math.random() * 100
      beam[k * 3] = b.r
      beam[k * 3 + 1] = b.h
      beam[k * 3 + 2] = b.k
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
  g.setAttribute('aBeam', new THREE.BufferAttribute(beam, 3))
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uI: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aSeed; attribute vec3 aBeam; uniform float uTime; uniform float uPx; uniform float uI; varying float vA;
      void main(){
        float u = fract(aSeed * 0.137 + uTime * (0.012 + 0.014 * fract(aSeed * 3.7)));
        float along = clamp(u, 0.02, 0.98);
        float ang = aSeed * 6.2831 + uTime * 0.05 * (fract(aSeed * 5.3) - 0.5);
        float rr = aBeam.x * along * sqrt(fract(aSeed * 7.31)) * 0.92;
        vec3 p = position + vec3(cos(ang) * rr, -along * aBeam.y, sin(ang) * rr);
        p.x += sin(uTime * 0.3 + aSeed) * 0.05;
        p.z += cos(uTime * 0.27 + aSeed * 1.3) * 0.05;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (2.2 + fract(aSeed * 9.1) * 3.0) * uPx * (3.0 / -mv.z);
        float tw = 0.65 + 0.35 * sin(uTime * 1.7 + aSeed * 11.0);
        vA = smoothstep(0.0, 0.12, along) * smoothstep(1.0, 0.7, along) * tw * uI;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vA * 0.8;
        gl_FragColor = vec4(vec3(1.0, 0.85, 0.62) * a, a);
      }`,
  })
  const pts = new THREE.Points(g, mat)
  pts.frustumCulled = false
  pts.renderOrder = 6
  return pts
}

// ---- scan band injected into PBR materials -------------------------------------
export const scanUniforms = {
  uScanOn: { value: 0 },
  uScanPos: { value: 0 },
  uScanW: { value: 0.03 },
  uScanColor: { value: new THREE.Color(1.0, 0.42, 0.1) },
}
export function patchScan(mat) {
  if (mat.userData.scanPatched) return
  mat.userData.scanPatched = true
  const prev = mat.onBeforeCompile
  mat.onBeforeCompile = (shader, renderer) => {
    prev && prev.call(mat, shader, renderer)
    Object.assign(shader.uniforms, scanUniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vScanW;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vScanW = (modelMatrix * instanceMatrix * vec4(transformed,1.0)).xyz;
        #else
          vScanW = (modelMatrix * vec4(transformed,1.0)).xyz;
        #endif`
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vScanW; uniform float uScanOn; uniform float uScanPos; uniform float uScanW; uniform vec3 uScanColor;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float scD = vScanW.y - uScanPos;
        float scBand = smoothstep(uScanW, 0.0, abs(scD));
        float scTrail = smoothstep(0.55, 0.0, -scD) * step(scD, 0.0);
        float scGrid = 0.5 + 0.5 * sin(vScanW.x * 160.0) * sin(vScanW.z * 160.0 + vScanW.y * 90.0);
        totalEmissiveRadiance += uScanColor * uScanOn * (scBand * 1.5 + scTrail * 0.06 * (0.6 + 0.8 * scGrid));`
      )
  }
  mat.customProgramCacheKey = () => 'scan1'
  mat.needsUpdate = true
}

// ---- post processing --------------------------------------------------------------
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVig: { value: 0.42 },
    uGrain: { value: 0.045 },
    uAberr: { value: 0.0012 },
    uFlash: { value: 0 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uVig; uniform float uGrain; uniform float uAberr; uniform float uFlash;
    varying vec2 vUv;
    float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
    void main(){
      vec2 c = vUv - 0.5;
      float d = dot(c,c);
      vec2 off = c * d * uAberr * 8.0;
      float r = texture2D(tDiffuse, vUv + off).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - off).b;
      vec3 col = vec3(r,g,b);
      col = mix(col, col*col*(3.0-2.0*col), 0.22);
      col *= vec3(1.02,1.0,0.97);
      col *= 1.0 - uVig * smoothstep(0.12, 0.62, d*1.9);
      col += (hash(vUv*vec2(1920.0,1080.0) + fract(uTime)*91.0) - 0.5) * uGrain;
      col += uFlash;
      gl_FragColor = vec4(col, 1.0);
    }`,
}

export function createComposer(renderer, scene, camera, { tier = 2, size }) {
  const rt = new THREE.WebGLRenderTarget(size.w, size.h, { type: THREE.HalfFloatType, samples: tier >= 2 ? 4 : 0 })
  const composer = new EffectComposer(renderer, rt)
  composer.addPass(new RenderPass(scene, camera))
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(size.w, size.h), 0.34, 0.7, 0.88)
  composer.addPass(bloomPass)
  composer.addPass(new OutputPass())
  const grade = new ShaderPass(GradeShader)
  composer.addPass(grade)
  if (tier < 2) composer.addPass(new FXAAPass())
  return { composer, bloomPass, grade }
}
