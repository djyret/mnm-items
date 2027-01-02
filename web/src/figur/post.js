// Efterbearbetning: mjuk skugga i skrymslen (AO ur djupbufferten), svagt sken runt ljusa ytor, kontrast och vinjett.
import * as THREE from 'three';

const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
const quad = (fragmentShader, uniforms) => { const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false })); m.frustumCulled = false; s.add(m); return { s, u: uniforms }; };

export function makePost(renderer, { taps = 20 } = {}) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), size = new THREE.Vector2();
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const aoT = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  const pos = 'vec3 P(vec2 c){ vec4 q=inv*vec4(vec3(c,textureLod(d,c,0.).r)*2.-1.,1.); return q.xyz/q.w; }';
  const ao = quad(`varying vec2 v; uniform sampler2D d; uniform mat4 inv,proj; uniform vec2 px; uniform float R; ${pos}
    void main(){ vec3 p=P(v); if(-p.z>8.){ gl_FragColor=vec4(1.); return; }
      vec3 r=P(v+vec2(px.x,0.))-p,l=p-P(v-vec2(px.x,0.)),u=P(v+vec2(0.,px.y))-p,b=p-P(v-vec2(0.,px.y));
      vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(b.z)?u:b));
      float a=6.2832*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))),s=0.,asp=px.y/px.x; float k=R*proj[1][1]*.5/-p.z;
      for(int i=0;i<${taps};i++){ float t=(float(i)+.5)/${taps}.,q=pow(t,1.4)*k; a+=2.39996; vec2 o=vec2(cos(a)/asp,sin(a))*q; vec3 e=P(v+o)-p; float m=length(e)+1e-5; s+=max(0.,dot(n,e)/m-.1)*smoothstep(R*1.6,R*.35,m); }
      gl_FragColor=vec4(vec3(clamp(1.-s*2.3/${taps}.*smoothstep(8.,6.5,-p.z),0.,1.)),1.); }`, { d: { value: rt.depthTexture }, inv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, R: { value: 0.2 } });
  const mix = quad(`varying vec2 v; uniform sampler2D c,d,o; uniform mat4 inv; uniform vec2 px; uniform float styrka,sken; ${pos}
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    vec3 B(float l){ vec2 e=px*exp2(l)*.5; return (textureLod(c,v+e,l).rgb+textureLod(c,v-e,l).rgb+textureLod(c,v+vec2(e.x,-e.y),l).rgb+textureLod(c,v+vec2(-e.x,e.y),l).rgb)*.25; }
    void main(){ float z=P(v).z,s=0.,w=0.; for(int i=-2;i<2;i++)for(int j=-2;j<2;j++){ vec2 q=v+(vec2(float(i),float(j))+.5)*px*2.; float g=exp(-abs(P(q).z-z)*40.)+1e-3; s+=textureLod(o,q,0.).r*g; w+=g; } s/=w;
      vec3 k=texture2D(c,v).rgb; float lum=dot(k,vec3(.3,.6,.1)); s=mix(s,1.,smoothstep(.55,1.1,lum)); s=mix(1.,s,styrka);
      k*=vec3(pow(s,1.15),pow(s,1.4),pow(s,1.45)); k+=max(vec3(0.),(B(3.)+B(4.)+B(5.)+B(6.))*.25-.06)*sken;
      vec2 e=v-.5; k*=1.-dot(e,e)*.75;
      k=mix(k*12.92,1.055*pow(max(k,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,k)); k=clamp(k,0.,1.); k=mix(k,k*k*(3.-2.*k),.22);
      gl_FragColor=vec4(k+(h(gl_FragCoord.xy)-.5)/255.,1.); }`, { c: { value: rt.texture }, d: { value: rt.depthTexture }, o: { value: aoT.texture }, inv: ao.u.inv, px: ao.u.px, styrka: { value: 1 }, sken: { value: 0.3 } });
  return {
    u: { ...ao.u, ...mix.u },
    resize() { renderer.getDrawingBufferSize(size); rt.setSize(size.x, size.y); aoT.setSize(Math.ceil(size.x * 0.6), Math.ceil(size.y * 0.6)); ao.u.px.value.set(1 / size.x, 1 / size.y); },
    render(scene, camera) {
      renderer.setRenderTarget(rt); renderer.render(scene, camera); ao.u.inv.value.copy(camera.projectionMatrixInverse); ao.u.proj.value.copy(camera.projectionMatrix);
      const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(aoT); renderer.render(ao.s, cam); renderer.setRenderTarget(null); renderer.render(mix.s, cam); renderer.shadowMap.autoUpdate = sh;
    },
  };
}
