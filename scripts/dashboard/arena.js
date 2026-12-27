import * as T from "./three.module.min.js";

// A short stretch of Yorko Tower's flight deck. The backdrop is a local,
// equirectangular photograph. All foreground fixtures are in camera space.
export function flightDeck(renderer,image) {
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1,.05,100);
  const map=new T.Texture(image);
  map.colorSpace=T.SRGBColorSpace;
  map.needsUpdate=true;
  map.anisotropy=4;
  const uniforms={city:{value:map},clock:{value:0},pan:{value:0},impact:{value:0}};
  const vertexShader=`
    varying vec3 vWorld;
    varying vec2 vUv;
    void main() {
      vUv=uv;
      vec4 p=modelMatrix*vec4(position,1.);
      vWorld=p.xyz;
      gl_Position=projectionMatrix*viewMatrix*p;
    }`;
  function plane(geo,fragment) {
    const mesh=new T.Mesh(geo,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader:`
      uniform sampler2D city;
      uniform float clock,pan,impact;
      varying vec3 vWorld;
      varying vec2 vUv;
      float hash(vec2 p){return fract(53.17*fract(dot(p,vec2(.06711056,.00583715))));}
      void main(){
        ${fragment}
        #include <colorspace_fragment>
      }`}));
    scene.add(mesh);
    return mesh;
  }
  const horizon=plane(new T.PlaneGeometry(115,44),`
    vec3 ray=normalize(vWorld-cameraPosition);
    float u=.562+atan(ray.x,-ray.z)*.206+pan*.006;
    float v=.52+asin(ray.y)*.30;
    vec3 c=texture2D(city,vec2(u,max(.502,v))).rgb;
    c*=vec3(.47,.55,.81)*(.84-.31*smoothstep(.25,.51,abs(vUv.x-.5)));
    c+=vec3(.032,.062,.097)*exp(-abs(v-.522)*55.);
    gl_FragColor=vec4(c,1.);
  `);
  horizon.position.set(0,2,-39);
  const deck=plane(new T.PlaneGeometry(42,14),`
    vec2 p=vWorld.xz;
    vec2 f=fract(p*vec2(.93,1.6));
    vec2 seam=min(f,1.-f);
    float edge=1.-smoothstep(.002,.009,min(seam.x,seam.y));
    float scratch=hash(floor(p*vec2(25.,620.)));
    float grain=hash(floor(p*380.));
    float s=.14+.13*scratch+.12*grain;
    vec3 col=vec3(.033,.057,.095)*(1.+s);
    vec3 refl=reflect(normalize(vWorld-cameraPosition),vec3(0,1,0));
    float q=.562+.22*atan(refl.x,-refl.z)+.003*scratch+.001*grain+pan*.006;
    vec3 env=texture2D(city,vec2(q,.509+.1*abs(refl.y)),2.).rgb;
    col+=min(vec3(.36),env)*s*.95;
    float ring=abs(length(p)-3.95);
    float stripe=1.-smoothstep(.006,.027,ring);
    col+=vec3(.29,.39,.44)*stripe;
    col+=vec3(.19,.54,.72)*(1.-smoothstep(.01,.026,abs(ring-.067)))*step(.4,fract(atan(p.x,p.y)*16.));
    col+=vec3(.15,.45,.83)*exp(-abs(p.x+3.2)*1.7)*.5;
    col+=vec3(.75,.21,.06)*exp(-abs(p.x-3.2)*1.7)*.5;
    col+=impact*vec3(.4,.6,.9)*exp(-abs(p.x)*.82);
    gl_FragColor=vec4(col*(1.-.64*edge),1.);
  `);
  deck.rotation.x=-Math.PI/2;
  deck.position.z=-.4;
  // Batch the railing, safety lamps, equipment cabinets and gantries by material.
  const batches=new Map();
  const body=new T.MeshStandardMaterial({color:0x25364b,metalness:.56,roughness:.4});
  const silver=new T.MeshStandardMaterial({color:0x8798af,metalness:.68,roughness:.28});
  const lamp=color=>new T.MeshBasicMaterial({color,toneMapped:false});
  const cyan=lamp(0x64dcff),red=lamp(0xff7842),white=lamp(0xd0e9ff);
  function box(material,x,y,z,w,h,d,angle=0) {
    if(!batches.has(material))batches.set(material,[]);
    const matrix=new T.Matrix4().makeRotationZ(angle);
    matrix.scale(new T.Vector3(w,h,d));matrix.setPosition(x,y,z);
    batches.get(material).push(matrix);
  }
  box(body,0,.13,-6,38,.26,.65);
  box(silver,0,.37,-6,38,.048,.06);
  for(let i=-12;i<=12;i++) {
    const x=i*1.45, tint=i<0?cyan:red;
    box(body,x,.25,-6,.09,.55,.15);
    box(tint,x,.54,-6,.065,.06,.091);
    box(tint,x,.19,-5.64,1.37,.017,.01);
    box(silver,x,.04,-4.5,.065,.018,.86);
    box(white,x,.042,-4.15,.059,.021,.12);
  }
  for(const sign of [-1,1]) {
    const x=sign*7.85;
    for(let i=0;i<4;i++){
      box(body,x+i*sign*.93,.62,-5,.89,1.24,.96);
      box(silver,x+i*sign*.93,1.26,-5,.9,.07,.9);
      for(let j=0;j<8;j++)box(silver,x+i*sign*.93,.25+j*.068,-4.514,.64,.014,.018);
    }
    for(let i=0;i<2;i++) {
      const a=x+i*sign*2;
      box(body,a,2,-5.6,.23,4,.31);
      box(silver,a,2.4,-5.42,.058,3.1,.044);
      box(sign===1?red:cyan,a+sign*.06,2,-5.42,.025,2.8,.05);
      box(white,a,4.14,-5.5,.86,.09,.39);
      box(body,a+sign*.85,4.57,-5.6,.165,2.11,.27,-sign*1.03);
    }
  }
  const cube=new T.BoxGeometry();
  for(const [material,matrices] of batches) {
    const mesh=new T.InstancedMesh(cube,material,matrices.length);
    matrices.forEach((matrix,index)=>mesh.setMatrixAt(index,matrix));
    scene.add(mesh);
  }
  scene.add(new T.HemisphereLight(0xd0ebff,0x8c5153,2.6));
  const spot=new T.DirectionalLight(0xffdda0,2.8);
  spot.position.set(2,6,2);
  scene.add(spot);
  return (width,height,time,pan,impact)=>{
    uniforms.clock.value=time;uniforms.pan.value=pan;uniforms.impact.value=impact;
    camera.aspect=width/height;
    camera.position.set(pan*.38,1.38,8.8);
    camera.lookAt(pan*.52,1.67,0);
    camera.updateProjectionMatrix();
    renderer.setScissorTest(false);
    renderer.setViewport(0,0,width,height);
    renderer.render(scene,camera);
  };
}
