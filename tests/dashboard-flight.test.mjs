import {test} from "node:test";
import assert from "node:assert/strict";
import {Vector3} from "../scripts/dashboard/three.module.min.js";
import {harbor} from "../scripts/dashboard/harbor.js";
import {handling} from "../scripts/dashboard/handling.js";
import {chase,circuit,flightSession} from "../scripts/dashboard/free-flight.js";

const city=harbor();
const run=(craft,seconds,keys=[],hz=60)=>{
  craft.keys.clear();
  keys.forEach(key=>craft.keys.add(key));
  const frames=Math.round(seconds*hz);
  let sample;
  for(let i=0;i<frames;i++)sample=craft.advance(seconds/frames);
  return sample;
};

test('level boost builds over several seconds on either Shift; coasting cuts power before speed',()=>{
  for(const hz of [30,60,144])for(const shift of ['ShiftLeft','ShiftRight']){
    const craft=flightSession(city,{}),keys=['KeyW',shift];
    const deck=run(craft,.25,[shift],hz);
    assert.ok(!deck.air&&!deck.boost&&!deck.speed);
    run(craft,.5,['Space'],hz);
    const hover=run(craft,1,[],hz);
    const start=run(craft,1,keys,hz),build=run(craft,3,keys,hz);
    const fast=run(craft,4,keys,hz),held=run(craft,1,keys,hz);
    assert.ok(start.speed>18&&start.speed<26&&build.speed>205&&build.speed<230);
    assert.ok(fast.speed>670&&held.speed>=fast.speed&&held.speed<700);
    assert.ok(hover.drive<start.drive&&start.drive<build.drive&&build.drive<held.drive&&held.drive>.95);
    const release=run(craft,1,[],hz);
    assert.equal(release.mode,'Coast');
    assert.ok(!release.boost&&release.speed>490&&release.speed<540&&release.drive<.22);
    const stop=run(craft,.6,['KeyX'],hz);
    assert.ok(stop.speed<.01&&stop.air);
    const cruise=run(craft,4,['KeyW'],hz);
    assert.ok(cruise.speed>73&&cruise.speed<75&&!cruise.boost&&cruise.drive<.6);
    const resumed=run(craft,.5,keys,hz);
    assert.ok(resumed.boost&&resumed.speed>95&&resumed.speed<115&&resumed.drive>cruise.drive);
  }
});

test('maximum F5 boost still resolves thin contacts during a long frame',()=>{
  let peak=0,hit=false;
  const wall=-2800;
  const world={start:new Vector3(0,0,0),move(before,pos,vel){
    peak=Math.max(peak,vel.length());
    if(pos.z<wall&&pos.z>wall-1.52){hit=true;pos.z=wall;vel.z=0;}
    return 0;
  }};
  const craft=handling({},world,undefined,0,{boost:2,acceleration:2});
  craft.advance(.15,{lift:1});
  for(let i=0;i<40;i++){
    const s=craft.advance(.15,{forward:1,boost:true});
    assert.ok(s.pos.z>=wall);
  }
  assert.ok(hit&&peak>1200);
});

test("sprint off the roof, delay catch, boost, interrupt a bank and brake to hover",()=>{
  for(const heavy of [false,true])for(const hz of [30,120]){
    const craft=flightSession(city,{heavy}),sprint=['KeyW','ShiftLeft'];
    const edge=run(craft,heavy?4.85:3.7,sprint,hz);
    assert.ok(edge.falling && !edge.boost);
    const fall=run(craft,.7,sprint,hz);
    assert.ok(fall.vertical < -6 && fall.pos.y<edge.pos.y-2 && fall.forward>4);
    const caught=run(craft,.25,[...sprint,'Space'],hz);
    assert.ok(!caught.falling && caught.boost && caught.vertical>fall.vertical && caught.forward>30);
    const fast=run(craft,.55,sprint,hz);assert.ok(fast.speed>55);
    const right=run(craft,.4,[...sprint,'ArrowRight'],hz);assert.ok(right.bank<-.5);
    const left=run(craft,.2,[...sprint,'ArrowLeft'],hz);assert.ok(left.bank>0 && left.speed>50);
    const hover=run(craft,.4,['KeyX'],hz);assert.ok(hover.speed<.05 && Math.abs(hover.bank)<.02);
  }
});

test("an unpowered drop arrests before the sea and a new boost catches immediately",()=>{
  const craft=flightSession(city,{});
  run(craft,3.8,['KeyW','ShiftLeft']);
  assert.ok(run(craft,.2,['KeyW']).falling);
  const boost=run(craft,1/60,['KeyW','ShiftLeft']);assert.ok(boost.boost&&!boost.falling);
  craft.reset();run(craft,3.8,['KeyW','ShiftLeft']);
  const safe=run(craft,7);assert.ok(!safe.falling && safe.pos.y>=safe.ground && safe.speed<.05);
});

test("short taps stabilize and precision ignores the camera's dive angle",()=>{
  for(const heavy of [false,true]){
    const craft=flightSession(city,{heavy});
    run(craft,.5,["Space"]);
    const hover=run(craft,1);
    assert.ok(hover.height>2 && hover.height<8);
    assert.ok(hover.speed<.02);
    run(craft,.1,["KeyW"]);
    const normal=run(craft,1);
    craft.steer(0,.9);
    run(craft,.1,["KeyW","KeyC"]);
    const fine=run(craft,1);
    const push=hover.pos.z-normal.pos.z,nudge=normal.pos.z-fine.pos.z;
    assert.ok(nudge>.02&&nudge<.3&&nudge<push&&push<1);
    assert.ok(Math.abs(normal.pos.y-fine.pos.y)<.01);
    const touchdown=run(craft,3,["ControlLeft"]);
    assert.equal(touchdown.air,false);
    assert.equal(touchdown.pos.y,city.start.y);
  }
});

test("slow and fast display cadences follow the same curved flight",()=>{
  function flight(hz){
    const craft=flightSession(city,"mk85");
    run(craft,1,["Space"],hz);
    run(craft,2,["KeyW"],hz);
    const turn=run(craft,1,["ArrowRight","KeyW"],hz);
    assert.ok(turn.bank<-.25 && turn.lateral<0);
    const pass=run(craft,1.5,["KeyW","ShiftLeft"],hz);
    assert.ok(pass.pos.x>70 && pass.speed>60);
    const hover=run(craft,.6,["KeyX"],hz);
    assert.ok(hover.speed<.05);
    // Same braking gain, longer stopping distance at the higher entry speed.
    assert.ok(Math.abs(hover.pos.distanceTo(pass.pos)-pass.speed/26)<.01);
    return hover.pos;
  }
  const initial=flight(120);
  for(const hz of [30,60,144,240])assert.ok(initial.distanceTo(flight(hz))<.25);
});

test("a complete orbit leaves the flight line and the body heading unchanged",()=>{
  const a=flightSession(city,"mk85"),b=flightSession(city,"mk85");
  const camera=chase(city);
  for(const craft of [a,b])run(craft,1,["Space"]);
  let start,side,front,back;
  for(let i=0;i<=4;i++){
    if(i)b.steer(Math.PI/2,0,true);
    const s=run(a,.65,["KeyW"]),t=run(b,.65,["KeyW"]);
    assert.ok(t.pos.distanceTo(s.pos)<1e-8 && Math.abs(s.yaw-t.yaw)<1e-8);
    const position=camera(t,16/9,false).position.clone();
    if(i===0)start=position;
    if(i===1)side=position;
    if(i===2)front=position;
    if(i===4)back=position;
  }
  assert.ok(start.z>2&&front.z< -2&&side.x< -2&&back.z>2);
  b.recenter();
  assert.equal(run(b,.5).orbit,false);
});

test("the pilot can fly under the bridge, land on it and slide along a wall",()=>{
  const {z,h}=city.bridges[0];
  const floor=(y,dz)=>{
    const p=new Vector3(0,y,z);
    return city.move(new Vector3(0,y+.2,z+dz),p,new Vector3(0,-1,-1));
  };
  assert.equal(floor(12,1),0);
  assert.equal(floor(h-.1,0),h);
  const tower=city.pads[0];
  const from=new Vector3(23.9,56,tower.z),p=from.clone().setX(22.9);
  const v=new Vector3(-6,-2,13);
  city.move(from,p,v);
  assert.ok(p.x>23);
  assert.equal(v.x,0);
  assert.equal(v.z,13);
  const clipped=city.clearance(p.clone().setY(57),new Vector3(-4,0,0));
  assert.ok(clipped>0 && clipped<.25);
  assert.equal(city.clearance(p,new Vector3(5,0,0)),1);
});

test("descending onto each pad is repeatable for light and heavy rigs",()=>{
  for(const {x,z,y} of city.pads)for(const heavy of [false,true]){
    const craft=handling({heavy},{...city,start:new Vector3(x,y+6,z)});
    let s;
    for(let i=0;i<210;i++)s=craft.advance(1/60,{lift:-1});
    assert.equal(s.ground,y);
    assert.equal(s.pos.y,y);
    assert.equal(s.air,false);
    assert.equal(s.vertical,0);
  }
});

test("water stays in hover and a clean climb clears the old height ceiling",()=>{
  const pilot=handling("mk85",{...city,start:new Vector3(0,7,10)});
  let s;
  for(let i=0;i<90;i++)s=pilot.advance(.05,{lift:-1});
  assert.equal(s.air,true);
  assert.ok(s.height>0&&s.height<1.1);
  assert.equal(s.vertical,0);
  for(let i=0;i<250;i++)s=pilot.advance(.1,{lift:1});
  assert.ok(s.height>220);
});

test("a gate scores once per forward crossing, including between frames",()=>{
  const lap=circuit(city.start);
  assert.equal(lap(new Vector3(0,109,209)).count,0);
  assert.equal(lap(new Vector3(0,109,162)).count,1);
  assert.equal(lap(new Vector3(0,109,220)).count,1);
  assert.equal(lap(new Vector3(0,109,140)).count,1);
  const miss=circuit(city.start);
  assert.equal(miss(new Vector3(100,109,164)).count,0);
});

test("replaying the seed reproduces the skyline and leaves the Tower and approaches open",()=>{
  assert.deepEqual(harbor(6327).solids,city.solids);
  assert.notDeepEqual(harbor(82).solids,city.solids);
  for(const seed of [1,82,6327,2147483646]){
    const world=harbor(seed);
    assert.deepEqual(world.pads,city.pads);
    for(const [i,pad] of world.pads.entries()){
      if(!i)continue;
      const craft=flightSession(world,{heavy:true});
      craft.travel(i);
      let s=craft.advance(.1);
      assert.ok(s.air);
      for(let n=0;n<350 && s.guided;n++)s=craft.advance(.1);
      assert.equal(s.pad,i);
      assert.ok(s.pos.distanceTo(pad)<1);
      craft.zoom(200);craft.steer(.7,.2,true);
      const before=craft.advance(.1);
      const after=flightSession(world,{heavy:true},before.save).advance(0);
      assert.deepEqual(after.pos,before.pos);
      assert.equal(after.zoom,before.zoom);
      assert.equal(after.orbit,true);
      for(const bad of [{x:8,z:263,y:106},{y:-1},{x:Infinity}]){
        const reset=flightSession(world,{heavy:true},{...before.save,...bad});
        assert.deepEqual(reset.advance(0).pos,world.start);
      }
    }
    const pilot=flightSession(world,"mk85");
    pilot.keys.add("KeyD");
    for(let i=0;i<23;i++)pilot.advance(.1);
    pilot.keys.clear();pilot.keys.add("KeyW");
    for(let i=0;i<50;i++)pilot.advance(.1);
    const stop=pilot.advance(0);
    assert.equal(stop.pad,0);
    assert.ok(stop.pos.z>263.5 && stop.pos.z<265);
    pilot.keys.clear();pilot.keys.add("Space");
    for(let i=0;i<10;i++)pilot.advance(.1);
    assert.ok(pilot.advance(0).pos.y<=111-1.87);
  }
});

test("the whole time trial can be flown using only normal controls",()=>{
  for(const city of [harbor(),harbor(1),harbor(82)])
  for(const heavy of [false,true]){
    const craft=flightSession(city,{heavy}),lap=circuit(city.start);
    let s=craft.advance(0),gate=lap(s.pos),yaw=0,pitch=0;
    const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
    for(let j=0;j<750&&!gate.complete;j++){
      const v=gate.next.clone().sub(s.pos);
      const heading=Math.atan2(-v.x,-v.z);
      const angle=Math.atan2(v.y,Math.hypot(v.x,v.z));
      craft.steer(wrap(yaw-heading),pitch-angle);
      yaw=heading;
      pitch=angle;
      craft.keys.clear();
      if(j<4)craft.keys.add("Space");
      else if(Math.abs(wrap(heading-s.yaw))<.38) {
        craft.keys.add("KeyW");
        if(v.length()>65&&j>13)craft.keys.add("ShiftLeft");
      } else craft.keys.add("KeyX");
      s=craft.advance(.1);
      gate=lap(s.pos);
    }
    assert.ok(gate.complete,`heavy=${heavy} stopped at gate ${gate.count}`);
    assert.equal(gate.count,10);
  }
});

test("coasting preserves forward travel while the brake settles the suit",()=>{
  const craft=flightSession(city,"mk85");
  run(craft,.5,["Space"]);
  const cruise=run(craft,2,["KeyW"]);
  const coast=run(craft,1,["KeyL"]);
  assert.ok(coast.speed>cruise.speed*.75 && coast.speed<cruise.speed);
  assert.ok(run(craft,.5,["KeyX"]).speed<.1);
});

test("reset restores the launch roof, chase view and neutral input",()=>{
  const craft=flightSession(city,"mk42");
  run(craft,2,["Space","KeyW"]);
  craft.steer(.6,.3,true);
  craft.stick.y=1;
  craft.reset();
  const s=craft.advance(.1);
  assert.deepEqual(s.pos,city.start);
  assert.equal(s.speed,0);
  assert.equal(s.viewPitch,0);
  assert.equal(s.viewYaw,0);
  assert.equal(s.orbit,false);
});
