import * as THREE from 'three'
import { rng } from './util.js'

// Shared time uniform for every billboard layer.
export const uTime = { value: 0 }

const VERT_COMMON = /* glsl */ `
attribute vec3 iPos;
attribute float iSize;
attribute vec3 iColor;
attribute float iPhase;
uniform float uTime;
uniform float uDrift;
varying vec2 vUv;
varying vec3 vColor;
varying float vPhase;
varying float vA;
`

function quadGeometry(count, attrs) {
  const base = new THREE.PlaneGeometry(1, 1)
  const g = new THREE.InstancedBufferGeometry()
  g.index = base.index
  g.setAttribute('position', base.attributes.position)
  g.setAttribute('uv', base.attributes.uv)
  g.instanceCount = count
  g.setAttribute('iPos', new THREE.InstancedBufferAttribute(attrs.pos, 3))
  g.setAttribute('iSize', new THREE.InstancedBufferAttribute(attrs.size, 1))
  g.setAttribute('iColor', new THREE.InstancedBufferAttribute(attrs.color, 3))
  g.setAttribute('iPhase', new THREE.InstancedBufferAttribute(attrs.phase, 1))
  return g
}

function makeMesh(geo, mat) {
  const m = new THREE.Mesh(geo, mat)
  m.frustumCulled = false
  m.renderOrder = 10
  return m
}

/** Out-of-focus lights: soft discs with a slightly brighter rim, like a real lens. */
export function makeBokeh({ count, area, size = [0.12, 0.4], opacity = 0.5, ring = 0.9, drift = 0.02, seed = 7 }) {
  const r = rng(seed)
  const pos = new Float32Array(count * 3)
  const sz = new Float32Array(count)
  const col = new Float32Array(count * 3)
  const ph = new Float32Array(count)
  const palette = [
    [1.0, 0.62, 0.25],
    [1.0, 0.78, 0.4],
    [0.95, 0.4, 0.18],
    [1.0, 0.52, 0.3],
  ]
  for (let i = 0; i < count; i++) {
    pos[i * 3] = area.x[0] + r() * (area.x[1] - area.x[0])
    pos[i * 3 + 1] = area.y[0] + r() * (area.y[1] - area.y[0])
    pos[i * 3 + 2] = area.z[0] + r() * (area.z[1] - area.z[0])
    sz[i] = size[0] + Math.pow(r(), 1.6) * (size[1] - size[0])
    const p = palette[Math.floor(r() * palette.length)]
    const k = 0.45 + r() * 0.75
    col[i * 3] = p[0] * k
    col[i * 3 + 1] = p[1] * k
    col[i * 3 + 2] = p[2] * k
    ph[i] = r()
  }
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime, uDrift: { value: drift }, uOpacity: { value: opacity }, uRing: { value: ring } },
    vertexShader:
      VERT_COMMON +
      /* glsl */ `
      void main(){
        vec3 p = iPos;
        p.y += sin(uTime*0.2 + iPhase*6.28)*uDrift;
        p.x += cos(uTime*0.13 + iPhase*9.0)*uDrift;
        vec4 mv = modelViewMatrix * vec4(p,1.0);
        mv.xy += position.xy * iSize;
        gl_Position = projectionMatrix * mv;
        vUv = uv; vColor = iColor; vPhase = iPhase;
        vA = 0.72 + 0.28*sin(uTime*(0.5+iPhase*1.4) + iPhase*40.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity; uniform float uRing;
      varying vec2 vUv; varying vec3 vColor; varying float vA;
      void main(){
        float d = length(vUv-0.5)*2.0;
        float disc = smoothstep(1.0,0.9,d);
        float rim = smoothstep(0.5,0.95,d);
        float a = disc*(0.5 + uRing*rim*0.9);
        gl_FragColor = vec4(vColor, a*uOpacity*vA);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  })
  return makeMesh(quadGeometry(count, { pos, size: sz, color: col, phase: ph }), mat)
}

/** Tiny glinting motes floating in the key light. */
export function makeDust({ count, area, seed = 11, size = [0.0016, 0.0045], opacity = 1 }) {
  const r = rng(seed)
  const pos = new Float32Array(count * 3)
  const sz = new Float32Array(count)
  const col = new Float32Array(count * 3)
  const ph = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    pos[i * 3] = area.x[0] + r() * (area.x[1] - area.x[0])
    pos[i * 3 + 1] = area.y[0] + r() * (area.y[1] - area.y[0])
    pos[i * 3 + 2] = area.z[0] + r() * (area.z[1] - area.z[0])
    sz[i] = size[0] + r() * (size[1] - size[0])
    const k = 0.5 + r() * 1.2
    col[i * 3] = 1.0 * k
    col[i * 3 + 1] = 0.72 * k
    col[i * 3 + 2] = 0.4 * k
    ph[i] = r()
  }
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime, uDrift: { value: 0.06 }, uOpacity: { value: opacity } },
    vertexShader:
      VERT_COMMON +
      /* glsl */ `
      void main(){
        vec3 p = iPos;
        p.y += sin(uTime*0.35 + iPhase*6.28)*uDrift + mod(uTime*0.012*(0.4+iPhase), 0.5);
        p.x += cos(uTime*0.27 + iPhase*9.0)*uDrift;
        p.z += sin(uTime*0.22 + iPhase*13.0)*uDrift;
        vec4 mv = modelViewMatrix * vec4(p,1.0);
        mv.xy += position.xy * iSize;
        gl_Position = projectionMatrix * mv;
        vUv = uv; vColor = iColor;
        vA = pow(0.5 + 0.5*sin(uTime*(1.0+iPhase*2.5) + iPhase*70.0), 3.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec2 vUv; varying vec3 vColor; varying float vA;
      void main(){
        float d = length(vUv-0.5)*2.0;
        float a = smoothstep(1.0,0.0,d); a*=a;
        gl_FragColor = vec4(vColor, a*vA*uOpacity);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  })
  return makeMesh(quadGeometry(count, { pos, size: sz, color: col, phase: ph }), mat)
}

/** Candle flames (teardrop shader) + a soft halo for each one. */
export function makeFlames(points) {
  const n = points.length
  const pos = new Float32Array(n * 3)
  const sz = new Float32Array(n)
  const col = new Float32Array(n * 3)
  const ph = new Float32Array(n)
  points.forEach((p, i) => {
    pos.set([p.x, p.y, p.z], i * 3)
    sz[i] = 0.034
    col.set([1, 0.62, 0.2], i * 3)
    ph[i] = (i * 0.37 + 0.11) % 1
  })
  const flame = new THREE.ShaderMaterial({
    uniforms: { uTime, uDrift: { value: 0 } },
    vertexShader:
      VERT_COMMON +
      /* glsl */ `
      void main(){
        float t = uTime*(5.5+iPhase*3.0) + iPhase*50.0;
        float fl = 0.88 + 0.12*sin(t) + 0.06*sin(t*2.7+1.3);
        vec4 mv = modelViewMatrix * vec4(iPos,1.0);
        vec2 q = position.xy; q.y += 0.5;
        q.x += sin(t*0.8 + q.y*3.0) * 0.08 * q.y;
        mv.xy += vec2(q.x*0.55, q.y*1.25*fl) * iSize;
        gl_Position = projectionMatrix * mv;
        vUv = uv; vColor = iColor; vA = fl;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying float vA; varying vec3 vColor;
      void main(){
        vec2 p = vec2((vUv.x-0.5)*2.0, vUv.y);
        float w = pow(max(1.0-p.y,0.0), 0.75)*0.8*smoothstep(0.0,0.22,p.y+0.05);
        float shape = smoothstep(w, w*0.25, abs(p.x)) * smoothstep(1.0,0.55,p.y);
        vec3 hot = vec3(1.0,0.93,0.72);
        vec3 mid = vec3(1.0,0.55,0.14);
        vec3 col = mix(mid, hot, smoothstep(0.5,0.0,p.y)*(1.0-abs(p.x)));
        col = mix(col, vec3(0.45,0.55,1.0), smoothstep(0.18,0.0,p.y)*0.35);
        gl_FragColor = vec4(col*2.2, shape*vA);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  })
  const halo = new THREE.ShaderMaterial({
    uniforms: { uTime, uDrift: { value: 0 } },
    vertexShader:
      VERT_COMMON +
      /* glsl */ `
      void main(){
        float t = uTime*(4.0+iPhase*3.0) + iPhase*50.0;
        float fl = 0.8 + 0.2*sin(t) + 0.1*sin(t*2.3);
        vec4 mv = modelViewMatrix * vec4(iPos + vec3(0.0,0.012,0.0),1.0);
        mv.xy += position.xy * iSize * 5.5 * fl;
        gl_Position = projectionMatrix * mv;
        vUv = uv; vA = fl;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying float vA;
      void main(){
        float d = length(vUv-0.5)*2.0;
        float a = pow(clamp(1.0-d,0.0,1.0), 2.4);
        gl_FragColor = vec4(vec3(1.0,0.56,0.2), a*0.55*vA);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  })
  const g = new THREE.Group()
  g.add(makeMesh(quadGeometry(n, { pos, size: sz, color: col, phase: ph }), flame))
  g.add(makeMesh(quadGeometry(n, { pos, size: sz, color: col, phase: ph }), halo))
  return g
}

/** Rising steam puffs. */
export function makeSteam({ origin, count = 14, radius = 0.05, rise = 0.28, size = 0.09, seed = 5, opacity = 0.3 }) {
  const r = rng(seed)
  const pos = new Float32Array(count * 3)
  const sz = new Float32Array(count)
  const col = new Float32Array(count * 3)
  const ph = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * radius
    pos.set([origin.x + Math.cos(a) * d, origin.y, origin.z + Math.sin(a) * d], i * 3)
    sz[i] = size * (0.7 + r() * 0.6)
    col.set([1, 0.93, 0.85], i * 3)
    ph[i] = i / count + r() * 0.05
  }
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime, uDrift: { value: 0 }, uRise: { value: rise }, uOpacity: { value: opacity } },
    vertexShader:
      VERT_COMMON +
      /* glsl */ `
      uniform float uRise;
      void main(){
        float life = fract(uTime*0.16 + iPhase);
        vec3 p = iPos;
        p.y += life*uRise;
        p.x += sin(life*5.0 + iPhase*30.0)*0.02*life;
        p.z += cos(life*4.0 + iPhase*21.0)*0.02*life;
        vec4 mv = modelViewMatrix * vec4(p,1.0);
        float s = iSize*(0.5+life*1.8);
        float ang = iPhase*6.28 + life*0.8;
        vec2 q = mat2(cos(ang),-sin(ang),sin(ang),cos(ang))*position.xy;
        mv.xy += q*s;
        gl_Position = projectionMatrix*mv;
        vUv = uv; vColor = iColor; vA = sin(life*3.14159)*(1.0-life*0.4); vPhase = iPhase;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec2 vUv; varying vec3 vColor; varying float vA; varying float vPhase;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec2 c = vUv-0.5;
        float d = length(c)*2.0;
        float fall = smoothstep(1.0,0.2,d);
        float nz = n(vUv*4.0+vPhase*17.0)*0.6 + n(vUv*9.0-vPhase*7.0)*0.4;
        float a = fall*smoothstep(0.25,0.85,nz+fall*0.3);
        gl_FragColor = vec4(vColor*0.8, a*vA*uOpacity);
      }`,
    transparent: true,
    depthWrite: false,
    fog: false,
  })
  return makeMesh(quadGeometry(count, { pos, size: sz, color: col, phase: ph }), mat)
}

/** Soft additive glow at fixed points (pendant bulbs, sconces). */
export function makeGlow(points, { size = 0.3, opacity = 0.7, color = [1.0, 0.62, 0.26] } = {}) {
  const n = points.length
  const pos = new Float32Array(n * 3)
  const sz = new Float32Array(n)
  const col = new Float32Array(n * 3)
  const ph = new Float32Array(n)
  points.forEach((p, i) => {
    pos.set([p.x, p.y, p.z], i * 3)
    sz[i] = size
    col.set(color, i * 3)
    ph[i] = (i * 0.173) % 1
  })
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime, uDrift: { value: 0 }, uOpacity: { value: opacity } },
    vertexShader:
      VERT_COMMON +
      /* glsl */ `
      void main(){
        vec4 mv = modelViewMatrix * vec4(iPos,1.0);
        mv.xy += position.xy * iSize * (0.96 + 0.04*sin(uTime*2.0+iPhase*30.0));
        gl_Position = projectionMatrix * mv;
        vUv = uv; vColor = iColor;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec2 vUv; varying vec3 vColor;
      void main(){
        float d = length(vUv-0.5)*2.0;
        float a = pow(clamp(1.0-d,0.0,1.0), 2.2);
        gl_FragColor = vec4(vColor, a*uOpacity);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  })
  return makeMesh(quadGeometry(n, { pos, size: sz, color: col, phase: ph }), mat)
}
