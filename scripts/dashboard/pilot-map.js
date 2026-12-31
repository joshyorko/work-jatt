// World geometry uses feet at the floor. The connected controller resolves
// the pelvis and integrates gravity and contacts on its own fixed substeps.
export function pilotMap(world,tower){
  const rack=[5,106,268],consolePoint=tower?.anchors.ANCHOR_console_operator.at||[8,0,-11.9];
  const landmarks=[{id:'rack',kind:'armory',position:rack,radius:2.1},
    {id:'console',kind:'infinity',position:[consolePoint[0],106,276+consolePoint[2]],radius:1.7}];
  const feet=p=>({x:p.x,y:p.y-1.015,z:p.z});
  let room;
  return {spawn:world.start.toArray(),rack,landmarks,bed:()=>-790,
    inside(value){room=value;},
    floor(x,z,y){return room?room.level:world.floorAt(x,z,y);},
    move(before,p,v){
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
