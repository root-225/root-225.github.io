// Ombres de contact douces (façon ContactShadows) : profondeur des objets flottants rendue
// vers le bas dans une petite texture, floutée, puis plaquée sur le sol.
import * as THREE from 'three'

const BLUR_VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}'
const BLUR_FS = `varying vec2 vUv;uniform sampler2D tMap;uniform vec2 uDir;
void main(){
  float a=0.;
  a+=texture2D(tMap,vUv-uDir*4.).a*0.05;
  a+=texture2D(tMap,vUv-uDir*3.).a*0.09;
  a+=texture2D(tMap,vUv-uDir*2.).a*0.12;
  a+=texture2D(tMap,vUv-uDir).a*0.15;
  a+=texture2D(tMap,vUv).a*0.18;
  a+=texture2D(tMap,vUv+uDir).a*0.15;
  a+=texture2D(tMap,vUv+uDir*2.).a*0.12;
  a+=texture2D(tMap,vUv+uDir*3.).a*0.09;
  a+=texture2D(tMap,vUv+uDir*4.).a*0.05;
  gl_FragColor=vec4(0.,0.,0.,a);
}`

export function createContactShadows({ renderer, scene, root, casters, center, width, depth, height = 5, res = 128, darkness = 0.55, color = 0x0b3a2c, y = 0.004 }) {
  const rw = res
  const rh = Math.max(32, Math.round((res * depth) / width))
  const mk = () => new THREE.WebGLRenderTarget(rw, rh, { type: THREE.UnsignedByteType, depthBuffer: true })
  const rtA = mk()
  const rtB = mk()
  rtA.texture.generateMipmaps = rtB.texture.generateMipmaps = false

  const cam = new THREE.OrthographicCamera(-width / 2, width / 2, depth / 2, -depth / 2, 0, height)
  cam.position.set(center.x, 0, center.z)
  cam.up.set(0, 0, 1)
  cam.lookAt(center.x, 1, center.z)
  cam.layers.set(1)

  const depthMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, blending: THREE.NoBlending })
  depthMat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `gl_FragColor = vec4(0.0, 0.0, 0.0, (1.0 - gl_FragCoord.z) * ${darkness.toFixed(3)});`)
  }
  casters.forEach((c) => c.traverse((o) => o.isMesh && o.layers.enable(1)))

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    vertexShader: BLUR_VS, fragmentShader: BLUR_FS, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    uniforms: { tMap: { value: null }, uDir: { value: new THREE.Vector2() } },
  }))
  const quadScene = new THREE.Scene()
  quadScene.add(quad)
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { tMap: { value: rtA.texture }, uColor: { value: new THREE.Color(color) } },
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 vUv;uniform sampler2D tMap;uniform vec3 uColor;void main(){gl_FragColor=vec4(uColor,texture2D(tMap,vUv).a);}',
    }),
  )
  plane.rotation.x = Math.PI / 2
  plane.position.set(center.x, y, center.z)
  plane.renderOrder = 1
  plane.frustumCulled = false
  root.add(plane)

  const prevColor = new THREE.Color()
  let n = 0
  function update(every = 2) {
    if (n++ % every) return
    const prevRT = renderer.getRenderTarget()
    const prevAuto = renderer.shadowMap.autoUpdate
    const prevOverride = scene.overrideMaterial
    const prevBg = scene.background
    const prevFog = scene.fog
    renderer.getClearColor(prevColor)
    const prevAlpha = renderer.getClearAlpha()
    renderer.shadowMap.autoUpdate = false
    scene.overrideMaterial = depthMat
    scene.background = null
    scene.fog = null
    plane.visible = false
    renderer.setClearColor(0x000000, 0)
    renderer.setRenderTarget(rtA)
    renderer.clear()
    renderer.render(scene, cam)
    scene.overrideMaterial = prevOverride
    scene.background = prevBg
    scene.fog = prevFog
    // flou séparable (H puis V)
    quad.material.uniforms.tMap.value = rtA.texture
    quad.material.uniforms.uDir.value.set(1.6 / rw, 0)
    renderer.setRenderTarget(rtB)
    renderer.render(quadScene, quadCam)
    quad.material.uniforms.tMap.value = rtB.texture
    quad.material.uniforms.uDir.value.set(0, 1.6 / rh)
    renderer.setRenderTarget(rtA)
    renderer.render(quadScene, quadCam)
    renderer.setRenderTarget(prevRT)
    renderer.setClearColor(prevColor, prevAlpha)
    renderer.shadowMap.autoUpdate = prevAuto
    plane.visible = true
  }
  return { plane, update, dispose: () => { rtA.dispose(); rtB.dispose() } }
}
