// Showroom floor: polished dark granite + planar mirror reflection + contact shadow
// + headlight pools, all in a single shader so it melts into the background colour.
import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'

const vertex = /* glsl */ `
  uniform mat4 textureMatrix;
  varying vec4 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = textureMatrix * vec4( position, 1.0 );
    vec4 wp = modelMatrix * vec4( position, 1.0 );
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const fragment = /* glsl */ `
  uniform vec3 color;
  uniform sampler2D tDiffuse;
  uniform sampler2D tAlbedo;
  uniform sampler2D tNormal;
  uniform vec3 uBg;
  uniform float uReflect;
  uniform float uHead;
  uniform float uNight;
  uniform float uLevel;
  uniform float uBlur;
  varying vec4 vUv;
  varying vec3 vWorld;

  float sdRoundBox( vec2 p, vec2 b, float r ) {
    vec2 q = abs( p ) - b + r;
    return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - r;
  }

  void main() {
    vec2 xz = vWorld.xz;
    vec2 tuv = xz / 2.3;
    vec3 nrm = texture2D( tNormal, tuv ).xyz * 2.0 - 1.0;
    vec3 alb = texture2D( tAlbedo, tuv ).rgb;

    // reflection with a tiny blur + micro distortion from the stone normal map
    vec4 uvp = vUv;
    uvp.xy += nrm.xy * 0.012 * uvp.w;
    float rad = uBlur * uvp.w;
    vec3 refl = texture2DProj( tDiffuse, uvp ).rgb * 0.28;
    vec2 o[8];
    o[0] = vec2( 1.0, 0.0 ); o[1] = vec2( -1.0, 0.2 ); o[2] = vec2( 0.3, 1.0 ); o[3] = vec2( -0.4, -1.0 );
    o[4] = vec2( 0.8, 0.8 ); o[5] = vec2( -0.8, 0.7 ); o[6] = vec2( 0.7, -0.8 ); o[7] = vec2( -0.9, -0.6 );
    for ( int i = 0; i < 8; i++ ) {
      vec4 q = uvp; q.xy += o[i] * rad;
      refl += texture2DProj( tDiffuse, q ).rgb * 0.09;
    }
    refl *= uReflect;

    vec3 V = normalize( cameraPosition - vWorld );
    float fres = 0.28 + 0.72 * pow( 1.0 - clamp( V.y, 0.0, 1.0 ), 3.0 );

    float dist = length( xz );
    float fadeOut = 1.0 - smoothstep( 4.5, 12.0, dist );

    // contact shadow under the car footprint (car faces +Z, centre ~ z 0.25)
    float sd = sdRoundBox( xz - vec2( 0.0, 0.2 ), vec2( 0.95, 2.05 ), 0.55 );
    float ao = 1.0 - smoothstep( -0.15, 1.05, sd );
    float aoTight = 1.0 - smoothstep( -0.2, 0.28, sd );

    // lit stone: soft pool of light around the car, darker outside
    vec3 stone = alb * alb * 0.9 * color;
    float pool = exp( -dist * dist / 22.0 );
    vec3 lit = stone * ( 0.18 + 1.25 * pool ) * uLevel;
    lit += vec3( 0.55, 0.52, 0.46 ) * 0.03 * pool * uLevel;

    vec3 col = lit * ( 1.0 - 0.55 * ao ) + refl * fres * fadeOut * ( 1.0 - 0.35 * ao );
    col *= 1.0 - 0.65 * aoTight;

    // headlight pools projected on the floor (front = +Z)
    float h = 0.0;
    for ( int k = 0; k < 2; k++ ) {
      float sx = k == 0 ? -0.62 : 0.62;
      vec2 p = xz - vec2( sx, 5.4 );
      p.y *= 0.42;
      h += exp( -dot( p, p ) / 3.1 );
    }
    col += vec3( 1.0, 0.86, 0.62 ) * h * 0.34 * uHead * ( 0.4 + 0.6 * fres ) * ( 0.4 + 0.6 * alb.r * 2.0 );

    col = mix( uBg, col, fadeOut );
    gl_FragColor = vec4( col, 1.0 );
  }
`

export function createFloor({ reflection = true, size = [1024, 1024], bg, maps }) {
  const geometry = new THREE.PlaneGeometry(80, 80)

  const uniforms = {
    color: { value: new THREE.Color(0xffffff) },
    tDiffuse: { value: null },
    textureMatrix: { value: new THREE.Matrix4() },
    tAlbedo: { value: maps.albedo },
    tNormal: { value: maps.normal },
    uBg: { value: bg.clone() },
    uReflect: { value: reflection ? 1 : 0 },
    uHead: { value: 0 },
    uNight: { value: 0 },
    uLevel: { value: 1 },
    uBlur: { value: 0.0035 },
  }

  let mesh
  if (reflection) {
    mesh = new Reflector(geometry, {
      color: 0xffffff,
      textureWidth: size[0],
      textureHeight: size[1],
      clipBias: 0.0015,
      multisample: 0,
      shader: { name: 'ShowroomFloor', uniforms, vertexShader: vertex, fragmentShader: fragment },
    })
    // Reflector clones the uniforms; re-expose the clones
    Object.assign(uniforms, mesh.material.uniforms)
    mesh.material.uniforms.tAlbedo.value = maps.albedo
    mesh.material.uniforms.tNormal.value = maps.normal
  } else {
    const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
    blank.needsUpdate = true
    uniforms.tDiffuse.value = blank
    mesh = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment }),
    )
  }
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0
  mesh.name = 'floor'
  mesh.userData.uniforms = mesh.material.uniforms
  return mesh
}
