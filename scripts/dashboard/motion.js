// Preview and arena motion use the same metre units and inputs as free flight.
export function coasting(s){return s.air && s.keys.has("KeyL");}

export function reactorStep(s,dt){
  const active=s.keys.has("ShiftLeft") && !s.overheated && s.energy>0;
  s.energy=Math.min(100,Math.max(0,s.energy+dt*(active?-12:8)));
  s.heat=Math.min(100,Math.max(0,s.heat+dt*(active?17:-14)));
  s.overheated=s.heat>=100 || (s.overheated && s.heat>40);
  s.drive=active?1.6:1;
}

export function move(s,dt){
  const {pos,vel,keys}=s;
  const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
  const brake=keys.has("KeyX"),lift=axis("Space","ControlLeft");
  const glide=s.coasting && !brake;
  const gain=-Math.expm1(-(brake?15:glide?1.2:7)*dt);
  const speed=brake?0:24*s.drive;
  vel.x+=(axis("KeyD","KeyA")*speed-vel.x)*gain;
  vel.z+=(axis("KeyS","KeyW")*speed-vel.z)*gain;
  vel.y+=((brake?0:lift*13)-vel.y)*gain;
  pos.addScaledVector(vel,dt);
  if(pos.y<=0){pos.y=0;vel.y=0;}
  s.air=pos.y>0;
  s.bank+=(vel.x/44-s.bank)*gain;
  s.thrust=s.air?Math.min(65,12+vel.length()):0;
}
