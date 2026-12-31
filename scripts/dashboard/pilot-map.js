// World geometry uses feet at the floor. The connected controller resolves
// the pelvis and integrates gravity and contacts on its own fixed substeps.
export function pilotMap(world,tower){
  const point=([x,y,z])=>[x,106+y,276+z];
  const anchor=id=>point(tower.anchors[id].at);
  const rack=world.hall?anchor('ANCHOR_station_stand'):[5,106,268];
  const landmarks=world.hall?Object.entries(tower.hits).map(([name,hit])=>{
    const id=name==='HIT_station'?'rack':name.slice(4);
    const kind=id==='rack'||id==='fabricator'||id.startsWith('display_')?'armory':'infinity';
    return {id,kind,position:anchor(hit.stand),radius:id==='lift'?2.2:id==='rack'?1.1:1.5};
  }):[{id:'rack',kind:'armory',position:rack,radius:2.1},
    {id:'console',kind:'infinity',position:point(tower?.anchors.ANCHOR_console_operator.at||[8,0,-11.9]),radius:1.7}];
  if(world.hall)landmarks.push({id:'lift',kind:'infinity',position:anchor('ANCHOR_lift_bottom'),radius:2.2});
  const feet=p=>({x:p.x,y:p.y-1.015,z:p.z});
  let room,ride;
  return {spawn:world.start.toArray(),rack,landmarks,bed:()=>-790,anchor,
    ride(level){ride=level;},
    inside(value){room=value;},
    floor(x,z,y){
      // Keep each physics substep within the native controller's step height.
      if(ride!=null)return y+Math.max(-.35,Math.min(.35,ride-y));
      return room?room.level:world.floorAt(x,z,y);
    },
    move(before,p,v){
      if(ride!=null){p.x=before.x;p.z=before.z;v.x=v.y=v.z=0;return;}
      if(room){
        const next=room.move(before.x,before.z,p.x-before.x,p.z-before.z);
        p.x=next.x;p.z=next.z;return;
      }
      const q=feet(p);world.move(feet(before),q,v,true);
      p.x=q.x;p.y=q.y+1.015;p.z=q.z;
    },
    camera(eye,p){
      if(room||p.y<1)return;
      const ray={x:eye.x-p.x,y:eye.y-p.y,z:eye.z-p.z};
      const fraction=world.clearance(p,ray);
      if(fraction<1)for(const axis of ['x','y','z'])eye[axis]=p[axis]+ray[axis]*fraction;
    }};
}
