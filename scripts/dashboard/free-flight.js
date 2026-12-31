import * as T from "./three.module.min.js";
import {harbor} from "./harbor.js";
import {handling} from "./handling.js";
import {waterfront} from "./waterfront.js";
import {westPlace} from "./places.js";
import {overlays} from './debug-state.js';

const {clamp,damp,smoothstep}=T.MathUtils;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

export function flightSession(world,profile,saved,tuning={}) {
  const keys=new Set();
  const spawn=(point,yaw)=>handling(profile,world,point,yaw,tuning);
  let player=spawn();
  let yaw=0,pitch=0,aim=0,angle=0,orbit=0,tilt=0,look=0,high=0;
  let parked=false,zoom=1;
  let destination=null;
  const stick={x:0,y:0};
  const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
  function steer(dx,dy,free=false){
    if(!free)destination=null;
    if(free){
      parked=true;
      orbit=wrap(orbit-dx);
      tilt=clamp(tilt-dy,-1.35,1.35);
    } else {
      recenter(false);
      aim-=dx;
      angle=clamp(angle-dy,-1.31,1.31);
    }
  }
  function recenter(level=true) {
    parked=false;
    orbit=tilt=0;
    if(level)angle=0;
  }
  function reset(index=0){
    keys.clear();
    destination=null;
    player=spawn(new T.Vector3().copy(world.pads[index]));
    stick.x=stick.y=0;
    aim=yaw=pitch=look=high=0;zoom=1;
    recenter();
  }
  function travel(index){
    reset();
    destination=world.pads[index];
    aim=yaw=Math.atan2(-destination.x,world.start.z-destination.z);
  }
  function station(){
    reset();
    player=spawn(new T.Vector3(world.fitting.x,world.start.y,world.fitting.z+2));
  }
  if(saved && [saved.x,saved.y,saved.z,saved.yaw,saved.pitch,saved.zoom,saved.orbit,saved.tilt].every(Number.isFinite)
     && world.canStand(saved)){
    player=spawn(new T.Vector3().copy(saved),saved.yaw);
    yaw=aim=saved.yaw;
    pitch=angle=clamp(saved.pitch,-1.31,1.31);
    zoom=clamp(saved.zoom,.75,1.82);
    orbit=look=wrap(saved.orbit);
    tilt=high=clamp(saved.tilt,-1.35,1.35);
    parked=!!saved.parked;
  }
  function advance(seconds){
    const precision=keys.has("KeyC");
    const horizontal=axis("ArrowRight","ArrowLeft"),vertical=axis("ArrowDown","ArrowUp");
    const brake=keys.has("KeyX"),coast=keys.has("KeyL");
    const input={forward:clamp(axis("KeyW","KeyS")+stick.y,-1,1),
      right:clamp(axis("KeyD","KeyA")+stick.x,-1,1),lift:axis("Space","ControlLeft"),
      yaw,pitch,precision,boost:keys.has("ShiftLeft")||keys.has("ShiftRight"),brake,coast};
    if(keys.size || stick.x || stick.y)destination=null;
    input.destination=destination;
    const s=player.advance(seconds,input,dt=>{
      const change=dt*(precision?.53:1.83);
      if(horizontal || vertical)steer(horizontal*change,vertical*change*.76,keys.has("KeyO")||parked);
      look+=wrap(orbit-look)*(-Math.expm1(-15*dt));
      high=damp(high,tilt,15,dt);
      input.yaw=yaw=damp(yaw,aim,22,dt);
      input.pitch=pitch=damp(pitch,angle,14,dt);
    });
    s.look=wrap(yaw-s.yaw)+.65*Math.sin(look);
    s.zoom=zoom;
    s.viewYaw=yaw+look;
    s.viewPitch=clamp(pitch+high,-1.35,1.36);
    s.orbit=parked;
    s.pad=s.air?-1:world.landed(s.pos);
    if(destination && world.pads[s.pad]===destination)destination=null;
    s.guided=!!destination;
    if(s.pad>=0)s.save={...s.pos,yaw,pitch,zoom,orbit,tilt,parked};
    const gliding=s.speed>28&&!destination&&!input.forward&&!input.lift&&!input.right;
    s.mode=s.falling?"Free fall":brake?"Braking":precision?"Precision":!s.air?"On deck":s.boost?"Boost":coast||gliding?"Coast":
      s.ground===0 && s.height<1.1?"Skimming":
      s.forward>7?"Cruise":s.vertical>1?"Climb":s.vertical<-1?"Descent":"Hover";
    return s;
  }
  return {keys,stick,steer,recenter,reset,travel,station,advance,isOrbiting:()=>parked,
    cancel(){destination=null;},
    zoom(delta){zoom=clamp(zoom*Math.exp(delta*.001),.75,1.82);}};
}

export function chase(world,tuning={}) {
  const camera=new T.PerspectiveCamera(53,1,.1,12000);
  let last=-1,range=3.74,roll=0,boom=1;
  const target=new T.Vector3(),ray=new T.Vector3(),origin=new T.Vector3();
  return (s,aspect,reduced)=>{
    const dt=s.time<last||last<0?1:Math.min(.1,s.time-last);
    last=s.time;
    const rush=smoothstep(s.speed,8,83),glide=smoothstep(s.forward,4,24);
    const portrait=1-smoothstep(aspect,.45,.97);
    const distance=(3.85-.54*glide+.58*rush-.24*s.brake)*s.zoom*(1+.45*portrait);
    const lag=tuning.lag??1;
    range=damp(range,distance,5.3/lag,dt);
    roll=damp(roll,reduced||s.orbit?0:s.bank*.18,5/lag,dt);
    camera.aspect=aspect;
    camera.fov=damp(camera.fov,51+(tuning.fov??0)+(reduced?0:8*glide+10*rush),6/lag,dt);
    const incline=clamp(s.viewPitch-.19-.128*glide,-1.46,1.4);
    camera.rotation.set(incline,s.viewYaw-.052*s.turn*(s.orbit?0:glide),roll,"YXZ");
    const shoulder=(.57-.29*glide)*Math.min(1,aspect)*(1-.71*portrait);
    target.set(0,.39-.05*glide-.53*portrait,0);
    ray.set(shoulder,0,range).applyQuaternion(camera.quaternion);
    origin.copy(s.pos).add(target);
    origin.y+=.96;
    if(ray.y<0) {
      const minY=.23-s.height-1.35;
      if(ray.y<minY){
        const clipped=Math.asin(minY/range);
        camera.rotation.x=clipped;
        ray.set(shoulder,0,range).applyQuaternion(camera.quaternion);
      }
    }
    const fraction=world.clearance(origin,ray);
    boom=Math.min(fraction,damp(boom,fraction,8,dt));
    camera.position.copy(target).addScaledVector(ray,boom);
    if(boom*range<1.85) {
      const slide=1-smoothstep(boom*range,.1,1.85);
      const above=new T.Vector3(0,2.45*slide,0);
      const eye=camera.position.clone().sub(target).add(origin);
      camera.position.addScaledVector(above,world.clearance(eye,above));
      camera.lookAt(target);
    }
    camera.updateProjectionMatrix();
    return camera;
  };
}

function exhaust(root){
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    uniforms:{tint:{value:new T.Color()},time:{value:0},power:{value:0}},
    vertexShader:`
      varying vec2 point;
      void main(){
        point=uv*vec2(2.,1.)-vec2(1.,0.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 point;
      uniform vec3 tint;
      uniform float time,power;
      void main(){
        float t=point.y;
        float ripple=sin(40.*t-22.*time)*.05;
        float band=pow(.5+.5*cos(41.*t-4.*time),4.);
        float core=exp(-abs(point.x)*6./max(.06,.87-.79*t+ripple+.36*power));
        float edge=exp(-abs(point.x)*7.);
        float fade=smoothstep(.0,.07,t)*(1.-t)*(1.-t)*(1.-smoothstep(.52,.98,abs(point.x)));
        vec3 plume=tint*(edge*.31+core*(1.8+band)) + vec3(1.)*core*core*1.8;
        gl_FragColor=vec4(plume,fade*(.72+.65*power));
        #include <colorspace_fragment>
      }`
  });
  const geometry=new T.PlaneGeometry(1,1).translate(0,.5,0);
  const radiance=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:material.uniforms,
    vertexShader:material.vertexShader,fragmentShader:`
      varying vec2 point;
      uniform vec3 tint;
      void main(){
        float r=length(vec2(point.x,point.y*2.-1.));
        gl_FragColor=vec4(tint+vec3(1.7)*exp(-90.*r*r),exp(-5.*r)+.57*exp(-51.*r*r));
        #include <colorspace_fragment>
      }`
  });
  const disc=new T.PlaneGeometry(1,1);
  const outlets=Array.from({length:4},()=>{
    const mesh=new T.Mesh(geometry,material),glow=new T.Mesh(disc,radiance);
    root.add(mesh,glow);
    return {mesh,glow};
  });
  const axis=new T.Vector3(),right=new T.Vector3(),normal=new T.Vector3(),basis=new T.Matrix4();
  const shadow=new T.Mesh(new T.PlaneGeometry(25,25).rotateX(-Math.PI*.5),new T.ShadowMaterial({opacity:.49}));
  shadow.receiveShadow=true;
  root.add(shadow);
  return (s,camera,pose,color)=>{
    shadow.visible=s.height<2.8 && s.ground>0;
    shadow.position.y=-.918-s.height;
    material.uniforms.time.value=s.time;
    material.uniforms.power.value=s.drive;
    material.uniforms.tint.value.setRGB(...color);
    outlets.forEach(({mesh,glow},i)=>{
      mesh.visible=glow.visible=s.air&&!s.falling;
      if(!mesh.visible)return;
      const {sole,palm,tip}=i<2?pose.feet[i]:pose.palms[i-2];
      const center=sole||palm;
      axis.subVectors(tip,center).normalize();
      right.subVectors(camera.position,center).cross(axis).normalize();
      normal.crossVectors(right,axis);
      mesh.quaternion.setFromRotationMatrix(basis.makeBasis(right,axis,normal));
      const jet=(i<2?1:.58)*(.52+s.drive+.15*s.brake);
      mesh.scale.set((.265+.14*s.drive)*jet,(.74+.82*s.drive)*jet,1);
      mesh.position.copy(center);
      glow.position.copy(center).addScaledVector(axis,.042);
      glow.quaternion.copy(camera.quaternion);
      glow.scale.setScalar((.44+.18*s.drive)*jet);
    });
  };
}

const route=[
  [0,109,182],[-11,84,52],[0,58,-114],[39,45,-278],[24,23,-416],[-46,18,-345],
  [-37,16,-117],[-43,33,67],[2,96,191],[0,116,276]
].map(v=>new T.Vector3(...v));

export function circuit(start){
  const before=start.clone(),delta=new T.Vector3(),point=new T.Vector3();
  let index=0;
  return pos=>{
    const center=route[index];
    if(!center)return {complete:true,count:index};
    const normal=delta.subVectors(center,route[index-1]||start).normalize();
    const a=point.subVectors(before,center).dot(normal);
    const b=point.subVectors(pos,center).dot(normal);
    const crossedGate=a<0 && b>=0 && point.lerpVectors(before,pos,-a/(b-a)).distanceTo(center)<12;
    if(crossedGate)index++;
    before.copy(pos);
    return {count:index,total:route.length,complete:index===route.length,
      next:route[index],from:route[index-1]||start};
  };
}

export function freeFlight(renderer,scene,sky,seed) {
  const world=harbor(seed);
  const {root,city,reflect,lights,dispose}=waterfront(world,sky);
  const engines=exhaust(root);
  const gates=[0,1].map(i=>{
    const group=new T.Group();
    for(let part=0;part<8;part++){
      const segment=new T.Mesh(new T.TorusGeometry(12,i?.075:.16,6,20,.71),
        new T.MeshBasicMaterial({color:i?0x738ea5:part%2?0x94ffff:0xffd17f,toneMapped:false}));
      segment.rotation.z=part*Math.PI/4;
      group.add(segment);
    }
    city.add(group);
    return group;
  });
  function launch(profile,saved){
    const tuning={},craft=flightSession(world,profile,saved,tuning),follow=chase(world,tuning);
    let lines,view={exposure:1};
    function tune(values,options){
      Object.assign(tuning,values);view=options;
      if(view.collisions||view.interactions)lines??=overlays(T,world,[
        {position:[5,106,266],radius:2.55},{position:[8,106,263],radius:3.8}],city);
      lines?.update(view);
    }
    const west=westPlace(city,world.pads[1],renderer);
    let lap=null,elapsed=0,started=null;
    function home(course=false){
      west.clear();
      craft.reset();elapsed=0;started=null;
      lap=course?circuit(world.start):null;
    }
    function draw(dt,pose,color,width,height,reduced){
      renderer.setScissorTest(false);
      if(renderer.domElement.width!==width||renderer.domElement.height!==height)
        renderer.setSize(width,height,false);
      if(west.inside){
        renderer.setViewport(0,0,width,height);
        return west.draw(dt,craft,width,height);
      }
      const s=craft.advance(dt);
      if(lap){
        s.course=lap(s.pos);
        if(s.air)started??=s.time;
        if(!s.course.complete && started!==null)elapsed=s.time-started;
        s.course.elapsed=elapsed;
      }
      gates.forEach((g,i)=>{
        const index=i+(s.course?.count??0);
        g.visible=!!lap && index<route.length;
        if(!g.visible)return;
        g.position.copy(route[index]);
        g.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),
          new T.Vector3().subVectors(route[index],route[index-1]||world.start).normalize());
      });
      const camera=follow(s,width/height,reduced);
      s.fov=camera.fov;
      const joints=pose(s);
      engines(s,camera,joints,color);
      west.update(s);
      scene.add(root);
      const exposure=renderer.toneMappingExposure;
      try{
        renderer.toneMappingExposure=exposure*view.exposure;
        reflect(renderer,scene,camera,s,width,height);
        renderer.setViewport(0,0,width,height);
        renderer.render(scene,camera);
      }finally{
        renderer.toneMappingExposure=exposure;
        scene.remove(root);
      }
      if(s.course?.next){
        const target=s.course.next.clone().sub(s.pos);
        target.y-=.96;
        s.course.distance=target.length();
        s.course.aim=target.applyMatrix4(camera.matrixWorldInverse);
      }
      if(!lap){
        const desk=world.consoleDesk;
        s.atInfinity=s.pad===0&&Math.hypot(s.pos.x-world.fitting.x,s.pos.z-world.fitting.z)<2.55;
        s.atConsole=s.pad===0 && Math.hypot(s.pos.x-desk.x,s.pos.z-desk.z)<3.8;
        s.markers=world.pads.map((p,i)=>{
          const target=new T.Vector3().copy(i?p:desk);
          target.y=i?p.y+4:desk.top+.5;
          target.sub(s.pos);target.y-=.96;
          const distance=target.length();
          target.applyMatrix4(camera.matrixWorldInverse);
          if(target.z>=0)return null;
          return {point:target.applyMatrix4(camera.projectionMatrix),distance};
        });
      }
      return s;
    }
    return {...craft,home,draw,west,tune,clearDebug:()=>lines?.dispose(),lights(pads){
      lights(pads);
      west.available(pads[1].items.some(item=>item.signal!=="Stale"));
    },get racing(){return !!lap;}};
  }
  return {launch,seed,dispose};
}
