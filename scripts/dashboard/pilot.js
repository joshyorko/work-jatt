import * as T from "./three.module.min.js";
import {move,reactorStep,coasting} from "./motion.js";

const {damp,clamp,smoothstep}=T.MathUtils;
const tick=1/120;

export function pilot({heavy:slow},physics={move,reactorStep,coasting}) {
  const state={
    pos:new T.Vector3(),vel:new T.Vector3(),keys:new Set(),air:false,suited:true,
    floor:0,bank:0,yaw:0,pitch:0,entry:0,drive:slow?0:1,
    energy:100,heat:0,thrust:0,overheated:false,
    hardware:{boost:slow?.68:1,braking:slow?8:12,draw:1,heat:1,recharge:1,pulseHeat:1}
  };
  const {vel,pos,keys}=state;
  let carry=0,time=0,brake=0,landing=0;
  function advance(seconds) {
    carry+=Math.min(.15,Math.max(0,seconds));
    while (carry+1e-9>=tick) {
      const wasFlying=state.air, previous=vel.length(), descent=vel.y;
      state.coasting=physics.coasting(state);
      physics.reactorStep(state,tick);
      physics.move(state,tick);
      if(!wasFlying && state.air) landing=0;
      if(wasFlying && !state.air)landing=clamp(-descent/13,0,1);
      const slowing=(previous-vel.length())/tick;
      brake=damp(brake,smoothstep(slowing,8,90),slowing>8?16:4,tick);
      time+=tick;carry-=tick;
    }
    return {
      forward:-vel.z,vertical:vel.y,lateral:vel.x,height:pos.y,bank:state.bank,
      pitch:0,look:state.bank*.32,brake,landing,speed:vel.length(),
      drive:state.thrust/65,air:state.air,time,x:pos.x,distance:-pos.z,
      energy:state.energy,heat:state.heat,overheated:state.overheated,coasting:state.coasting
    };
  }
  function sync(x,height,vx=0,vy=0) {
    pos.set(x,height,0);
    vel.set(vx,vy,0);
    state.air=height>0;
  }
  return {keys,advance,sync};
}

// Feed a real takeoff, coast and braking pass into the launch and preview shots.
export function flypast(profile,track,physics) {
  const craft=pilot(profile,physics),{keys}=craft;
  const launch=track==="launch",back=track==="return";
  if(back)craft.sync(0,4.57);
  const path=[craft.advance(0)];
  for(let i=0;i<(launch?3.6:2.25)/tick;i++) {
    const t=i*tick;
    keys.clear();
    if(!back && t<(launch?.31:.12))keys.add("Space");
    if(t>(back?0:.16) && t<(launch?2.85:1.12))keys.add("KeyW");
    if(t>.45 && t<.74)keys.add(back?"KeyD":"KeyA");
    if(launch && t>1.67 && t<2.05)keys.add("KeyD");
    if(t>(launch?2.85:1.12) && (!back||t<1.24))keys.add("KeyX");
    if(back && t>=1.17)keys.add("ControlLeft");
    path.push(craft.advance(tick));
  }
  return seconds=>{
    const i=clamp(Math.round(seconds/tick),0,path.length-1);
    return {now:path[i],progress:path[i].distance/path.at(-1).distance,
      history:launch?path.slice(Math.max(0,i-44),i+1):null};
  };
}
