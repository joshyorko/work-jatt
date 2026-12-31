// The worker has its own WebGL context and a scene-only CSP. Exiting the
// hangar terminates it, including the module cache and pending requests.
import * as T from '/scene/three.module.min.js';
import {tripState} from '/scene/voyage.js';

// Canvas textures in the verified renderer use the browser canvas factory.
self.document={createElement(tag){
  if(tag!=='canvas')throw Error('Unsupported surface');
  return new OffscreenCanvas(1,1);
}};
const {clamp,smoothstep,damp}=T.MathUtils;
const noop=()=>{};
function group(parent){const g=new T.Group();parent.add(g);return g;}
function box(parent,color,x,y,z,w,h,d,lit=false){
  const material=lit?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.46,metalness:.32});
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);
  mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}

function stationTrim(station){
  const ocean=group(station),orbit=group(station);
  for(const side of [-1,1]){
    box(station,0x85fbff,side*1.26,.004,.54,.028,.012,7,true);
    box(station,0xe2e7da,side*2.96,3.28,.12,.49,.13,8.5);
    box(station,0xffbd6e,side*2.68,3.22,.12,.057,.06,8.5,true);
    box(station,0x182835,side*1.18,.72,-2.86,.13,1.54,.5);
    for(const z of [-4,0,4]){
      box(orbit,0xc5d2d7,side*3.48,1.6,z,.18,3.36,.24);
      box(orbit,0xc5d2d7,side*3.03,2.94,z,1.5,.23,.24).rotation.z=-side*.79;
      box(orbit,0x4579da,side*6,1.07,z-8,2.3,.08,3.85).rotation.z=side*.55;
    }
    for(let j=0;j<6;j++){
      const x=side*(3+j*.83),y=.3+Math.sin(j*3.9);
      const spar=new T.Mesh(new T.CylinderGeometry(.11,.62,8,7),new T.MeshStandardMaterial({color:0x278079}));
      spar.position.set(x,y-2,-8-j);spar.rotation.z=side*.13;ocean.add(spar);
      const tip=new T.Mesh(new T.SphereGeometry(.31,12,8),new T.MeshBasicMaterial({color:j%2?0x50e3ce:0xfaa260}));
      tip.position.set(x-side*.52,y+2,-8-j);ocean.add(tip);
    }
  }
  for(const z of [-4,-1.3,1.3,4]){
    const arch=new T.Mesh(new T.TorusGeometry(3.53,.138,8,40),new T.MeshStandardMaterial({color:0xb5874c,metalness:.4}));
    arch.position.set(0,1.62,z);arch.scale.y=.5;ocean.add(arch);
  }
  return wet=>{ocean.visible=wet;orbit.visible=!wet;};
}

function surroundings(scene){
  const deck=group(scene),station=group(scene),outside=group(scene);
  box(deck,0x283445,0,-.09,0,32,.18,30);
  for(const side of [-1,1]){
    box(deck,0x75fff0,side*1.98,.002,4,.025,.01,7,true);
    box(deck,0x283344,side*4.8,2,-1.2,.62,4,.64);
    box(deck,0xe5bf86,side*4.8,2,-.86,.054,3.5,.04,true);
    box(station,0x2e485e,side*3.6,1.6,0,.16,3.2,.25);
    box(station,0xc0faff,side*3.48,1.6,0,.04,3.2,.12,true);
    box(station,0x283449,side*3.7,.36,.25,.2,.72,9.5);
  }
  box(deck,0x112436,0,2.2,-1.8,10,4.4,.24);
  box(deck,0x94ecff,0,4,-1.62,9,.04,.06,true);
  box(station,0x273e53,0,-.13,.25,7.6,.26,9.6);
  box(station,0x314256,0,3.45,.25,7.6,.26,9.6);
  box(station,0x25354c,0,.55,-2.92,2.72,1.1,.64);
  box(station,0x8affeb,0,1.1,-2.92,2.74,.04,.65,true);
  box(station,0x052b3c,0,1.58,-3.1,2.24,.92,.07);
  for(let i=0;i<21;i++){
    const h=.1+.41*Math.abs(Math.sin(i*.39));
    box(station,0x65efe3,i*.09-.9,1.26+h/2,-3.05,.045,h,.01,true);
  }
  const dots=new Float32Array(3600);
  for(let i=0;i<dots.length;i++)dots[i]=T.MathUtils.seededRandom(i+17)*120-60;
  const particles=new T.Points(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(dots,3)),
    new T.PointsMaterial({size:.094,color:0xbfeaff}));outside.add(particles);
  const planet=new T.Mesh(new T.SphereGeometry(92,64,32),new T.MeshStandardMaterial({color:0x327cc4,roughness:.88}));
  planet.position.set(-40,-68,-141);outside.add(planet);
  const horizon=new T.Mesh(new T.TorusGeometry(92.6,.63,5,128),new T.MeshBasicMaterial({color:0x98faff}));
  planet.add(horizon);
  const sea=group(outside);
  box(sea,0x164455,0,-6,0,180,.4,190);
  for(let i=0;i<36;i++){
    const x=(i%2?1:-1)*(6+i%7*2),h=3+3*Math.sin(i*1.62);
    box(sea,0x276076,x,h/2-6,18-i*2,2.8,h,2.2);
    box(sea,0x43ffd8,x,h-6,18-i*2,1.8,.09,1.4,true);
  }
  const port=group(outside);
  for(let i=0;i<3;i++){
    const rim=new T.Mesh(new T.TorusGeometry(6,.095,6,48),new T.MeshBasicMaterial({color:i?0x59dce5:0xffab54}));
    rim.position.z=-i*2;port.add(rim);
  }
  let trim;
  const surface=new T.Color(0x5084aa),depth=new T.Color(0x052941),space=new T.Color(0x02081c);
  return (v,inside)=>{
    const wet=v.route==='sub';
    deck.visible=v.phase==='tower';station.visible=v.phase==='station';
    if(station.visible){trim??=stationTrim(station);trim(wet);}
    outside.visible=!deck.visible;
    planet.visible=!wet;sea.visible=wet;
    const progress=v.phase==='inbound'?1-v.distance:v.distance;
    port.visible=inside;port.position.z=-9-90*(1-progress);
    particles.position.z=progress*52;sea.position.z=progress*36;
    if(deck.visible)scene.background.setHex(0x385068);
    else scene.background.copy(surface).lerp(wet?depth:space,smoothstep(v.distance,0,.7));
    planet.position.y=-174+106*smoothstep(v.distance,0,.76);
    horizon.lookAt(0,0,0);
    scene.fog.density=outside.visible&&wet?.024:.002;
  };
}

async function create({surface,width,height,reduced,saved,destination,place,mode}){
  self.innerWidth=width;
  const features=await (await fetch('/scene/features.json')).json();
  if(!features.suit)throw Error('Incompatible');
  features.destination=destination;
  const trip=tripState(saved,features),{v}=trip;
  trip.start(place,mode);
  const [{pilot},motion,systems,forms]=await Promise.all([
    import('/scene/suit.js'),import('/scene/motion.js'),import('/scene/systems.js'),import('/scene/forms.js')]);
  const renderer=new T.WebGLRenderer({canvas:surface,antialias:true});
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,1,.035,500);
  scene.background=new T.Color();scene.fog=new T.FogExp2(0x145572,.002);
  const sun=new T.DirectionalLight(0xffecda,3.4);sun.position.set(3,5,3);
  const rim=new T.DirectionalLight(0x8ee9ff,2.3);rim.position.set(-2,3,-4);
  const lamp=new T.PointLight(0xffdcad,0,9),fill=new T.HemisphereLight(0xe6f5ff,0x9ba8ca,1.84);
  scene.add(sun,rim,lamp,fill);
  const world=surroundings(scene),rig=group(scene),display=group(scene);
  const s=motion.home({suit:85,finish:v.finish,ready:v.equipped});
  const suit=await pilot(rig);
  s.sunlit=1;s.dim=reduced;
  let forge,vault,room,instruments,lab,readings,workshop=false,warning='',cast='';
  let previous=performance.now(),angle=0,proximity=0;
  const accent=group(rig);
  for(const sign of [-1,1]){
    const foil=box(accent,0xffac32,sign*1.57,.01,1.55,1.1,.07,.47);
    foil.rotation.z=sign*.23;
    box(accent,0x66ffea,sign*2.08,.14,1.55,.07,.09,.51,true);
  }
  if(features.vault||features.wing||features.sub){
    try{
      const {forge:assemble}=await import('/scene/ship.js');
      const ship=forms.craft(rig);
      forge=assemble(rig,ship,suit.shape,lamp);forge.hide();
      if(features.vault){
        const {infinityVault}=await import('/scene/cabinet.js');
        vault=infinityVault(display,suit.pattern,suit.shape,ship.hull,forge.surface);
      }
    }catch{
      features.vault=false;display.clear();
      if(!forge){features.wing=features.sub=false;v.phase='tower';}
    }
  }
  async function cabin(){
    if(room)return;
    const {finishCabin}=await import('/scene/helm.js');
    const cabin=forms.cabin(scene);instruments=finishCabin(cabin,lamp);room=cabin;
  }
  async function refit(restore=false){
    lab??=await import('/scene/fabrication.js');
    readings??=await (await fetch('/scene/readings.json')).json();
    const w=s.lab;
    lab.select(w,lab.blueprint(readings,'arm'));
    for(const op of ['shrink','pair'])lab.sketch(w,readings,{op},lab.ticket(w));
    lab.testPart(w,lab.ticket(w));lab.remember(w);
    lab.allocate(s,lab.ticket(w),'vanes-'+w.sequence);
    if(restore){
      for(let i=0;i<50 && w.job;i++)lab.prepare(s,.1,noop);
      if(!w.installed)throw Error('Refit rejected');
    }
  }
  if(v.paired){try{await refit(true);}catch{v.paired=false;features.workshop=false;}}
  if(['outbound','inbound'].includes(v.phase)){
    try{await cabin();}catch{features.wing=features.sub=false;v.phase='tower';}
  }
  function undress(){s.armoured=s.dressing=v.equipped=false;s.unwinding=true;}
  async function command(id){
    warning='';
    if(id==='equip'&&trip.near()&&!s.unwinding){s.dressing=s.armoured=true;}
    if(id==='reverse'&&v.phase==='tower'){
      if(s.unwinding&&trip.near()){s.unwinding=false;s.dressing=s.armoured=true;}
      else undress();
    }
    if(id==='remove'){undress();v.z=3.3;}
    if(id==='shop')workshop=true;
    if(id==='done')workshop=false;
    if(id==='finish')s.pack.finish=v.finish=(v.finish+1)%3;
    if(id==='build'){
      try{await refit();}catch{features.workshop=false;warning='Refit unavailable · Finish control remains available';}
    }
    if(id==='cancel'&&s.lab.job&&!s.lab.job.reverse)lab.reroute(s);
    if(id==='board'||id==='return'){
      try{await cabin();}catch{warning='Cabin unavailable · Exit to deck';return;}
    }
    trip.command(id);
  }
  function draw(input){
    const now=performance.now(),dt=input.resuming?0:Math.min(.1,(now-previous)/1000);previous=now;
    const {width:w,height:h,dx=0,dy=0,turn=0,pitch=0}=input;
    const scale=Math.min(1,1440/Math.max(w,h));
    if(surface.width!==Math.floor(w*scale)||surface.height!==Math.floor(h*scale))renderer.setSize(w*scale,h*scale,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    s.clock+=dt;
    trip.advance(dt,workshop?{}:input);
    const tower=v.phase==='tower',station=v.phase==='station',sea=v.route==='sub';
    const inside=['outbound','inbound'].includes(v.phase);
    if(tower&&s.dressing&&!trip.near())undress();
    if(s.dressing||s.unwinding){systems.dress(s,dt,noop);v.equipped=s.clad===1;}
    if(s.lab.job){lab.prepare(s,dt,noop);v.paired=!!s.lab.installed;}
    Object.assign(s,{inner:inside,walking:v.walk,form:tower?0:trip.form,hydro:!tower&&sea?1:0,
      wet:!tower&&sea?1:0,mode:tower?'foot':'air',requested:!tower&&v.phase!=='folding',
      helm:trip.form,thrust:trip.speed,speed:trip.speed*(sea?93:61000),choice:tower?null:v.route});
    s.p.y=tower?301:sea?-740*v.distance:380000*v.distance;
    world(v,inside);if(room)room.visible=inside;
    display.visible=tower;rig.visible=!inside&&!station&&(!tower||s.armoured||s.unwinding||v.equipped);
    const ax=dx+turn*dt*1.4,ay=dy+pitch*dt*1.2;
    if(inside){
      Object.assign(s.eye,{x:v.eyeX,z:v.eyeZ});s.pan=v.pan;s.nod=v.nod;
      motion.cabin(s,{...motion.neutral,forward:input.forward||0,steer:-(input.right||0),dx:-ax,dy:-ay},dt,noop);
      v.eyeX=s.eye.x;v.eyeZ=s.eye.z;v.pan=Math.atan2(Math.sin(s.pan),Math.cos(s.pan));v.nod=s.nod;
      instruments(s,null,dt);camera.position.copy(s.eye);camera.rotation.set(v.nod,v.pan,0,'YXZ');
    }else if(station){
      v.pan-=ax;v.nod=clamp(v.nod-ay,-1.2,1.2);
      camera.position.set(v.stationX,1.65,v.stationZ);camera.rotation.set(v.nod,v.pan,0,'YXZ');
    }else{
      angle-=ax;
      const dressed=rig.visible&&tower;
      // The supplied IK solver measures joints in the local fitting frame.
      rig.position.setScalar(0);rig.quaternion.identity();rig.updateMatrixWorld(true);
      if(rig.visible)suit.pose(s);
      rig.position.set(dressed?1.62:0,tower?1.015:0,dressed?2.1:0);
      rig.rotation.y=tower?Math.PI+angle:0;
      if(tower){
        forge?.hide();proximity=damp(proximity,1-smoothstep(Math.hypot(v.x,v.z),2.1,4.8),4,dt);
        cast=vault?.(s,dt,proximity,0,1-s.clad);
        if(dressed){camera.position.set(1.98,1.46,5.08);camera.lookAt(1.38,1.11,2.08);}
        else{camera.position.set(v.x,1.65,v.z+1.15);camera.lookAt(0,1.88,0);}
      }else{
        forge(s);forge.light();
        const radius=(4.3+trip.form*11)/Math.min(1,camera.aspect);
        camera.position.set(Math.sin(2.42+angle)*radius,radius*.37,Math.cos(2.42+angle)*radius);camera.lookAt(0,0,-.6);
      }
    }
    accent.visible=sea&&v.paired&&s.form>.84;
    renderer.render(scene,camera);
    const status=trip.hud({vault:cast,clad:s.clad,building:s.lab.job,workshop,warning});
    const {calls,triangles}=renderer.info.render;
    postMessage({...status,save:v,stats:{...renderer.info.memory,calls,triangles,cast,form:s.form,clad:s.clad,
      linked:!!s.lab.installed,phase:v.phase,walk:v.walk,distance:v.distance}});
  }
  draw({width,height});
  return {draw,command};
}

let active,queue=Promise.resolve();
self.onmessage=({data})=>{
  queue=queue.then(async()=>{
    if(data.surface)active=await create(data);
    else if(data.command)await active.command(data.command);
    else active.draw(data);
  }).catch(error=>{console.warn('Passage unavailable',error.message);postMessage({error:true});});
};
