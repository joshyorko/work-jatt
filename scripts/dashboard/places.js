import * as T from "./three.module.min.js";

// At cruise speed allow about three seconds of approach. Keep the nearby
// threshold through turns, but release a missed approach outside the roof.
export function approaching({pos,vel,speed},pad,retained){
  const x=pad.x-pos.x,y=pad.y-pos.y,z=pad.z-pos.z;
  const distance=Math.hypot(x,y,z);
  if(distance<(retained?95:65))return true;
  const closing=(x*vel.x+y*vel.y+z*vel.z)/distance;
  return closing>speed*(retained?.25:.65) && distance<Math.min(320,75+3*speed);
}

function moduleLoader(path){
  let request,failures=0;
  return ()=>request??=import(path+(failures?`?retry=${failures}`:"")).catch(error=>{
    request=null;failures++;throw error;
  });
}
const landingModule=moduleLoader("./west-landing.js");
const roomModule=moduleLoader("./west-interior.js");

export function westPlace(city,pad,renderer,loadLanding=landingModule,loadRoom=roomModule){
  const anchor=new T.Vector3(pad.x-1.5,pad.y,pad.z-5);
  let approach,detail,entry,room,failed=false,near=false,occupied=false;
  function trace(event){
    let objects=0;
    for(const node of [detail?.root,room?.root])node?.traverse(()=>objects++);
    renderer.domElement.dispatchEvent(new CustomEvent("skyport:stream",{bubbles:true,
      detail:{event,objects,...renderer.info.memory}}));
  }
  function leave(){
    if(entry && !room)trace("entry-cancel");
    entry=null;
    if(room){
      room.root.removeFromParent();room.dispose();room=null;
      trace("interior-dispose");
    }
  }
  function clear(){
    leave();near=failed=false;
    if(approach && !detail)trace("approach-cancel");
    approach=null;
    if(detail){detail.dispose();detail=null;trace("landing-dispose");}
  }
  function update(s){
    if(!occupied || s.course || !approaching(s,pad,!!approach)){
      if(approach || entry)clear();
      return;
    }
    if(!approach){
      const ticket=approach={};
      trace("approach");
      loadLanding().then(module=>{
        if(approach!==ticket){trace("approach-discard");return;}
        detail=module.landing(T,anchor);
        city.add(detail.root);trace("landing-create");
      }).catch(()=>{if(approach===ticket)trace("landing-error");});
    }
    s.threshold=s.pos.distanceTo(anchor);
    const heading=Math.atan2(s.pos.x-anchor.x,s.pos.z-anchor.z)-s.viewYaw;
    s.direction=Math.cos(heading)>.8?"↑":Math.cos(heading)<-.8?"↓":Math.sin(heading)>0?"←":"→";
    near=s.pad===1 && s.threshold<3 && !s.guided;
    if(!near){leave();failed=false;}
  }
  async function enter(layout){
    if(!near || entry)return;
    const ticket=entry={};failed=false;
    trace("entry");
    try{
      const module=await loadRoom();
      if(entry!==ticket){trace("entry-discard");return;}
      const scene=new T.Scene(),camera=new T.PerspectiveCamera(70,1,.04,100);
      scene.background=new T.Color(0x122238);
      room={...module.createInterior(T,layout),layout,scene,camera,...module.entrance,pitch:0,exit:module.exit};
      scene.add(room.root);trace("interior-create");
    }catch{
      if(entry===ticket){leave();failed=true;trace("interior-error");}
    }
  }
  function steer(dx,dy){
    if(!room)return;
    room.yaw-=dx;room.pitch=T.MathUtils.clamp(room.pitch-dy,-1.15,1.15);
  }
  function draw(dt,craft,width,height){
    const {keys,stick}=craft;
    const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
    steer(axis("ArrowRight","ArrowLeft")*dt*1.8,axis("ArrowDown","ArrowUp")*dt*1.4);
    const forward=axis("KeyW","KeyS")+stick.y,right=axis("KeyD","KeyA")+stick.x;
    const step=3*dt/Math.max(1,Math.hypot(forward,right));
    const {camera,scene,yaw,pitch}=room,sin=Math.sin(yaw),cos=Math.cos(yaw);
    const {x,z}=room.move(room.x,room.z,step*(right*cos-forward*sin),-step*(forward*cos+right*sin));
    room.x=x;room.z=z;
    camera.position.set(x,1.65,z);camera.rotation.set(pitch,yaw,0,"YXZ");
    camera.aspect=width/height;camera.updateProjectionMatrix();
    renderer.render(scene,camera);
    if(!room.rendered){room.rendered=true;trace("interior-ready");}
    return {inside:true,layout:room.layout,exitDistance:Math.hypot(x-room.exit.x,z-room.exit.z)};
  }
  return {update,enter,leave,clear,draw,steer,
    available(value){occupied=value;if(!value)clear();},
    get inside(){return !!room;},get pending(){return !!entry && !room;},
    get near(){return near;},get failed(){return failed;},
    get lit(){return !!detail;},
    toggle(){
      if(!room)return;
      room.layout=room.layout==="studio"?"briefing":"studio";
      room.setLayout(room.layout);trace("layout");return room.layout;
    }};
}
