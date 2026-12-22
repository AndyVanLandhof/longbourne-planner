// Hybrid diffuse path tracing for the library. Rasterise primary visibility,
// trace secondary rays against the furnished room and composite over the
// original HDR pass, retaining its reflections and views through the glass.
import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { MeshBVH, MeshBVHUniformStruct, FloatVertexAttributeTexture, BVHShaderGLSL } from 'three-mesh-bvh'

const vertexShader = `
varying vec2 at;
void main(){ at=uv; gl_Position=vec4(position.xy,0.,1.); }
`
const surfaceVertex = `
varying vec3 N, world;
varying vec2 coord;
uniform mat3 transformMap;
void main(){
  coord=(transformMap*vec3(uv,1.)).xy;
  N=normalMatrix*normal;
  world=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`
const surfaceFragment = `
varying vec3 N, world;
varying vec2 coord;
uniform vec3 tint;
uniform bool textured;
uniform sampler2D pattern;
layout(location=1) out vec4 base;
void main(){
  vec3 n=normalize(N*mat3(viewMatrix));
  gl_FragColor=vec4(gl_FrontFacing?n:-n,distance(world,cameraPosition));
  base=vec4(tint*(textured?texture2D(pattern,coord).rgb:vec3(1.)),1.);
}`

const trace = `
precision highp usampler2D;
${BVHShaderGLSL.common_functions}
${BVHShaderGLSL.bvh_struct_definitions}
${BVHShaderGLSL.bvh_ray_functions}
uniform BVH room;
uniform sampler2D pigment, surfaces;
uniform vec3 eye;
uniform mat4 unproject;
uniform float passIndex, weight;
varying vec2 at;

uint state;
float random1(){
  state=state*1664525u+1013904223u;
  uint bits=(state^(state>>16u))*2246822519u;
  return float(bits^(bits>>13u))/4294967296.;
}
bool hit(vec3 p,vec3 d,out float t,out vec3 n,out vec3 color){
  uvec4 face=uvec4(0); vec3 bary=vec3(0.); float side=0.;
  t=1e10;
  bool found=bvhIntersectFirstHit(room,p,d,face,n,bary,side,t);
  color=texelFetch1D(pigment,face.x).rgb;
  return found;
}
vec3 cosineRay(vec3 n){
  float phi=6.2831853*random1(),r=random1();
  vec3 b=normalize(cross(n,abs(n.y)>.94?vec3(1,0,0):vec3(0,1,0)));
  return sqrt(r)*(cos(phi)*b+sin(phi)*cross(n,b))+sqrt(1.-r)*n;
}
// Sample the west doors and the north window as luminous apertures.
vec3 aperture(vec3 p,vec3 n){
  bool west=random1()<.62;
  vec3 target=west?vec3(-.78+3.36*random1(),.1+2.25*random1(),-10.18)
                  :vec3(4.93,.1+1.93*random1(),-6.35+2.05*random1());
  vec3 d=target-p;
  float r=length(d);
  d/=r;
  float f=max(0.,dot(n,d))*(west?max(0.,-d.z):max(0.,d.x));
  if(f<.001)return vec3(0.);
  float t; vec3 next, color;
  if(hit(p,d,t,next,color)&&t<r-.01)return vec3(0.);
  vec3 flux=west?vec3(16.,12.7,9.8):vec3(7.8,8.6,9.4);
  return flux*min(.64,f*(west?3.88:3.31)/(r*r+.95));
}
void main(){
  vec4 s=texture2D(surfaces,at);
  if(s.w<=.01){gl_FragColor=vec4(0.,0.,0.,weight);return;}
  state=uint(gl_FragCoord.x)+uint(gl_FragCoord.y)*65537u+uint(passIndex+1.)*2654435761u;
  vec4 farPoint=unproject*vec4(at*2.-1.,1.,1.);
  vec3 n=normalize(s.xyz);
  vec3 p=eye+s.w*normalize(farPoint.xyz)+.006*n;
  vec3 irradiance=aperture(p,n);
  vec3 throughput=vec3(1.);
  for(int depth=0;depth<2;depth++){
    vec3 d=cosineRay(n),next,color;
    float t;
    if(!hit(p,d,t,next,color)){
      // Soft environmental fill outside the explicit window lights.
      irradiance+=throughput*vec3(.43,.45,.48);
      break;
    }
    throughput*=clamp(color,vec3(.018),vec3(.84));
    p+=t*d+.005*next;
    n=next;
    irradiance+=throughput*(aperture(p,n)+vec3(.11,.08,.057));
  }
  gl_FragColor=vec4(min(irradiance,vec3(7.)),weight);
}`

// Filter illumination, never the underlying fabric, grain or print. Depth
// and normal weights prevent the bright walls bleeding into dark shelving.
const resolve = `
uniform sampler2D original, surfaces, baseColor, lightMap, sceneDepth;
uniform vec2 stepSize;
uniform mat4 inverseLens;
uniform float progress;
varying vec2 at;
void main(){
  vec3 rgb=texture2D(original,at).rgb;
  vec4 s=texture2D(surfaces,at);
  vec4 cameraHit=inverseLens*vec4(at*2.-1.,texture2D(sceneDepth,at).r*2.-1.,1.);
  if(s.w>.01 && abs(length(cameraHit.xyz)/cameraHit.w-s.w)<.012){
    vec3 sum=vec3(0.);
    float total=0.;
    for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++){
      vec2 d=vec2(float(x),float(y));
      vec2 uv=at+stepSize*d;
      vec4 other=texture2D(surfaces,uv);
      float w=exp(-.34*dot(d,d)-17.*abs(s.w-other.w))*pow(max(0.,dot(s.xyz,other.xyz)),10.);
      sum+=w*texture2D(lightMap,uv).rgb;
      total+=w;
    }
    vec3 indirect=sum/max(.001,total);
    vec3 base=texture2D(baseColor,at).rgb;
    vec3 lit=rgb*.68+base*(indirect*vec3(.29,.33,.37)+vec3(.018,.016,.014));
    rgb=mix(rgb,lit,progress*smoothstep(.1,1.8,total));
  }
  gl_FragColor=vec4(rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function libraryTracer(renderer, scene, model) {
  const surfaces = new T.Scene()
  const positions = [],
    colors = []
  const wall = new T.Box3(new T.Vector3(-3.3, 0, -10.5), new T.Vector3(5.1, 4, -2.9))
  model.updateMatrixWorld(true)
  model.traverseVisible((node) => {
    if (!node.isMesh || node.isInstancedMesh || node.material.transparent || node.material.isMeshBasicMaterial)
      return
    const room = node.parent.name
    let owner = node
    while (owner && !owner.userData.type) owner = owner.parent
    const interior =
      room === 'Library details' ||
      room === 'Sitting room' ||
      room === 'Study' ||
      (room === 'Glazed link' && !node.material.userData.linkFinish)
    if (!interior && owner?.userData.type !== 'Wall') return
    if (!wall.intersectsBox(new T.Box3().setFromObject(node))) return
    const { geometry, material: m } = node
    const { map, color } = m
    map?.updateMatrix()
    const mat = new T.ShaderMaterial({
      vertexShader: surfaceVertex,
      fragmentShader: surfaceFragment,
      side: m.side,
      uniforms: {
        tint: { value: color },
        pattern: { value: map },
        textured: { value: !!map },
        transformMap: { value: map?.matrix || new T.Matrix3() }
      }
    })
    const copy = new T.Mesh(geometry, mat)
    copy.matrixAutoUpdate = false
    copy.matrix.copy(node.matrixWorld)
    surfaces.add(copy)
    const {
      index,
      attributes: { position }
    } = geometry
    const p = new T.Vector3()
    for (let i = 0; i < (index?.count ?? position.count); i++) {
      p.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(node.matrixWorld)
      positions.push(p.x, p.y, p.z)
      colors.push(color.r, color.g, color.b)
    }
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  const room = new MeshBVHUniformStruct()
  room.updateFrom(new MeshBVH(geometry, { maxLeafTris: 6, maxDepth: 36 }))
  const pigment = new FloatVertexAttributeTexture()
  pigment.updateFrom(new T.Float32BufferAttribute(colors, 3))
  geometry.dispose()
  const opts = { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter }
  const original = new T.WebGLRenderTarget(1, 1, { ...opts, depthTexture: new T.DepthTexture(1, 1) })
  const attributes = new T.WebGLRenderTarget(1, 1, { ...opts, count: 2 })
  const lightMap = new T.WebGLRenderTarget(1, 1, { ...opts, depthBuffer: false })
  const uniforms = {
    room: { value: room },
    pigment: { value: pigment },
    original: { value: original.texture },
    surfaces: { value: attributes.textures[0] },
    baseColor: { value: attributes.textures[1] },
    lightMap: { value: lightMap.texture },
    sceneDepth: { value: original.depthTexture },
    eye: { value: new T.Vector3() },
    unproject: { value: new T.Matrix4() },
    inverseLens: { value: new T.Matrix4() },
    stepSize: { value: new T.Vector2() },
    passIndex: { value: 0 },
    weight: { value: 1 },
    progress: { value: 0 }
  }
  const material = (fragmentShader, transparent = false) =>
    new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent,
      depthTest: false,
      depthWrite: false
    })
  const gather = material(trace, true),
    show = material(resolve)
  const quad = new FullScreenQuad(gather)
  // Strip boundaries are in the low-resolution light map, never in the
  // full-resolution view. One GPU fence per strip bounds queued work.
  function sample(camera, i, strip = 0, strips = 1) {
    const target = renderer.getRenderTarget(),
      auto = renderer.autoClear
    const onShaderError = renderer.debug?.onShaderError
    let shaderFailed = false
    if (renderer.debug)
      renderer.debug.onShaderError = (...args) => {
        shaderFailed = true
        onShaderError?.(...args)
      }
    try {
      if (i === 0 && strip === 0) {
        const { x, y } = renderer.getDrawingBufferSize(new T.Vector2())
        const scale = Math.min(1, Math.sqrt(1600000 / (x * y)))
        const w = Math.round(x * scale),
          h = Math.round(y * scale)
        original.setSize(w, h)
        attributes.setSize(w, h)
        const ratio = Math.min(1, Math.sqrt(210000 / (w * h)))
        lightMap.setSize(Math.round(w * ratio), Math.round(h * ratio))
        uniforms.stepSize.value.set(1 / lightMap.width, 1 / lightMap.height)
        uniforms.eye.value.copy(camera.position)
        uniforms.inverseLens.value.copy(camera.projectionMatrixInverse)
        uniforms.unproject.value.extractRotation(camera.matrixWorld).multiply(camera.projectionMatrixInverse)
        renderer.setRenderTarget(original)
        renderer.render(scene, camera)
        renderer.setRenderTarget(attributes)
        renderer.render(surfaces, camera)
      }
      // Scissor the output without altering the projection or random seeds.
      const bottom = Math.floor((lightMap.height * strip) / strips)
      lightMap.scissor.set(0, bottom, lightMap.width, Math.floor((lightMap.height * (strip + 1)) / strips) - bottom)
      lightMap.scissorTest = strips > 1
      renderer.autoClear = i === 0
      uniforms.passIndex.value = i
      uniforms.weight.value = 1 / (i + 1)
      renderer.setRenderTarget(lightMap)
      quad.material = gather
      quad.render(renderer)
      if (strip === strips - 1 && [3, 7, 15, 31, 47, 63].includes(i)) {
        uniforms.progress.value = Math.min(1, (i + 1) / 12)
        renderer.setRenderTarget(null)
        quad.material = show
        quad.render(renderer)
      }
      if (shaderFailed) throw new Error('Library shader unavailable on this GPU')
    } finally {
      if (renderer.debug) renderer.debug.onShaderError = onShaderError
      renderer.setRenderTarget(target)
      renderer.autoClear = auto
    }
  }
  return {
    sample,
    count: 64,
    dispose() {
      for (const node of surfaces.children) node.material.dispose()
      for (const item of [quad, gather, show, room, pigment, original, attributes, lightMap]) item.dispose()
    }
  }
}
