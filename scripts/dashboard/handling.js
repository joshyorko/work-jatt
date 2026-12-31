import {Vector3, MathUtils} from "./three.module.min.js";

const {clamp, damp, smoothstep}=MathUtils;
const curve=(x=0)=>x*(.33+.67*x*x);
const responseRate=8;

export function handling({heavy},world,start=world.start,heading=0,tuning={}) {
  const pace=heavy?.76:1, response=heavy?.8:1;
  const pos=start.clone(), vel=new Vector3(), before=new Vector3(), target=new Vector3();
  let ground=pos.y, air=false, time=0, yaw=heading, pitch=0, bank=0;
  let brake=0, drive=0, landing=0, throttle=0, turnRate=0, boosting=false;
  let falling=false,heldSprint=false,recovery=0;

  function step(dt,input) {
    const f=curve(input.forward), r=curve(input.right), lift=curve(input.lift);
    // A held sprint belongs to the run-up. Catch with a fresh input, or
    // arrest the drop near the surface. Preserve the velocity at the edge.
    if(!input.boost)heldSprint=false;
    const catching=falling && (lift>0 || input.brake || (input.boost&&!heldSprint) ||
      input.destination || pos.y-ground<2+Math.max(0,-vel.y)*.24);
    if(catching){falling=false;recovery=.45;}
    const flying=air || lift>0;
    const pushing=flying && !falling && f>0 && !input.precision && !input.brake;
    boosting=!!(pushing && input.boost);
    recovery=boosting?Math.max(0,recovery-dt):0;
    const error=(input.yaw??yaw)-yaw;
    const delta=Math.atan2(Math.sin(error),Math.cos(error));
    const turn=clamp(delta*(-Math.expm1(-19*dt*response)),-6.3*dt,6.3*dt);
    yaw+=turn;
    turnRate=damp(turnRate,turn/dt,14,dt);
    const sin=Math.sin(yaw), cos=Math.cos(yaw);
    const speed=vel.length();

    throttle=damp(throttle,pushing?f:0,pushing?1.4*response:6,dt);
    const boost=boosting?tuning.boost??1:0;
    // Cap forward pickup independently of steering and vertical lift. Keep
    // short taps useful at walking speed and retain the boosted fall catch.
    const pickup=12+20.5*throttle+boost*(.5+96*smoothstep(speed,31,189));
    const stepGain=-Math.expm1(-responseRate*dt);
    const limit=recovery?85*pace:Math.max(3.4,speed+pickup*pace*dt/stepGain);
    const run=f>0?Math.min(f*pace*(74+614*boost),limit):8*f*pace;
    const side=7+6*smoothstep(speed,5,25);
    const scale=input.precision?1.65:flying?pace:input.boost?6.6*pace:3.5;
    const slow=input.precision || !flying;
    const path=slow?0:input.pitch??0;
    const forward=slow?f*scale:run*Math.cos(path);
    let strafe=r*scale*(slow?1:side);
    let vertical=slow?scale*lift:scale*lift*10+Math.max(0,run)*Math.sin(path)*(1-Math.abs(lift));
    if(lift<0)vertical=Math.max(vertical,-1.1-1.8*(pos.y-ground));
    if(!slow && lift>0)vertical=Math.min(vertical,Math.max(0,vel.y)+3.75*pace);
    if(!slow && r) {
      const drift=cos*vel.x-sin*vel.z;
      if(drift*r>=0 && Math.abs(strafe)>Math.abs(drift)) {
        strafe=drift+clamp(strafe-drift,-4*pace,4*pace);
      }
    }
    target.set(strafe*cos-forward*sin,vertical,-forward*cos-strafe*sin);
    if(input.destination){
      const {x,y,z}=input.destination;
      const distance=Math.hypot(x-pos.x,z-pos.z);
      const altitude=distance<1?y-.1:world.cruiseHeight;
      const speed=pos.y<world.cruiseHeight-1 && distance>=1?0:Math.min(2,85/Math.max(1,distance));
      target.set((x-pos.x)*speed,clamp((altitude-pos.y)*2,-28,35),(z-pos.z)*speed);
    }
    const coast=flying && input.coast && !boosting && !slow && !input.brake;
    if(coast)target.addScaledVector(vel,.84);
    if(input.brake)target.set(0,0,0);

    const bending=turn/dt*smoothstep(speed,1,16);
    const roll=flying&&!falling&&!input.brake?clamp(.36*bending-(input.precision?.13:.44)*r,-1.04,1.04):0;
    bank=damp(bank,roll,(bank*roll<0?19:12)*response*(tuning.bank??1),dt);
    before.copy(pos);
    const accelerating=target.lengthSq()>vel.lengthSq();
    const released=!f&&!lift&&!r&&!input.destination;
    const glide=!slow && !accelerating && (released||pushing)?smoothstep(speed,28,110):0;
    const rate=input.brake?26:coast?.85:slow?17:accelerating?responseRate:8.5-8.2*glide;
    const drag=rate*response*(input.brake?(tuning.braking??1):accelerating?(tuning.acceleration??1):1);
    const gain=-Math.expm1(-drag*dt);
    if(falling){
      pos.addScaledVector(vel,dt);
      pos.y-=4.905*(tuning.gravity??1)*dt*dt;
      vel.y-=9.81*(tuning.gravity??1)*dt;
    }else{
      pos.addScaledVector(vel,gain/drag).addScaledVector(target,dt-gain/drag);
      vel.lerp(target,gain);
    }
    if(!target.lengthSq() && vel.lengthSq()<1e-6)vel.set(0,0,0);
    const sink=-vel.y;
    ground=world.move(before,pos,vel);
    if(!air && !input.destination && !lift && !input.brake && before.y-ground>1 && vel.y===0){
      falling=true;heldSprint=!!input.boost;
    }
    const touched=air && pos.y<=ground && vel.y<=0;
    air=pos.y>ground || vel.y>0;
    if(!air)falling=false;
    const deceleration=(speed-vel.length())/dt;
    landing=touched?clamp(.26+sink/12,0,1):landing*Math.exp(-8*dt);
    const slowing=glide&&!input.brake?0:deceleration;
    brake=damp(brake,smoothstep(slowing,8,65),slowing>8?22:7,dt);
    const burn=.14+.4*throttle+(boosting?.16+.3*smoothstep(speed,30,470):0);
    const load=Math.min(1,Math.max(burn,.55*Math.abs(lift),.5*brake,.14-deceleration*.004));
    drive=damp(drive,air&&!falling?load:0,9,dt);
    const along=-sin*vel.x-cos*vel.z;
    const angle=Math.atan2(vel.y,Math.max(1,along))*smoothstep(along,0,6);
    pitch=damp(pitch,air?angle:0,12*response,dt);
    time+=dt;
  }

  function advance(seconds,input={},steer) {
    const dt=Number.isFinite(seconds)?clamp(seconds,0,.15):0;
    const count=Math.ceil(dt*240);
    for(let i=0;i<count;i++){
      // Keep contacts closer than the thinnest padded wall even at 2× boost.
      const slices=Math.max(1,Math.ceil(vel.length()*dt/count/1.4));
      const tick=dt/count/slices;
      for(let j=0;j<slices;j++){
        steer?.(tick);
        step(tick,input);
      }
    }
    const sin=Math.sin(yaw),cos=Math.cos(yaw);
    return {pos:pos.clone(),vel:vel.clone(),yaw,pitch,bank,air,ground,turn:turnRate,
      height:pos.y-ground,boost:boosting,falling,
      speed:vel.length(),forward:-sin*vel.x-cos*vel.z,lateral:cos*vel.x-sin*vel.z,
      vertical:vel.y,brake,drive,landing,time};
  }
  return {advance};
}
