import {test} from "node:test";
import assert from "node:assert/strict";
import * as T from "../scripts/dashboard/three.module.min.js";
import {approaching,westPlace} from "../scripts/dashboard/places.js";
import {harbor} from "../scripts/dashboard/harbor.js";
import {flightSession} from "../scripts/dashboard/free-flight.js";
import {landing} from "../scripts/dashboard/west-landing.js";

const pad=harbor().pads[1];
function sample(z,speed=0){
  return {pos:new T.Vector3(pad.x,pad.y,pad.z+z),vel:new T.Vector3(0,0,-speed),speed:Math.abs(speed),pad:1,viewYaw:0};
}
function fixture(loadLanding,loadRoom){
  const city=new T.Group(),events=[],domElement=new EventTarget();
  domElement.addEventListener("skyport:stream",e=>events.push(e.detail.event));
  const west=westPlace(city,pad,{info:{memory:{}},domElement,render(){}},loadLanding,loadRoom);
  return {west,city,events};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test("closing speed extends the West approach without retaining flybys",()=>{
  assert.ok(approaching(sample(250,85),pad,false));
  assert.ok(!approaching(sample(250,20),pad,false));
  assert.ok(!approaching(sample(250,-85),pad,true));
  assert.ok(approaching(sample(80,-5),pad,true));
  assert.ok(!approaching(sample(80,-5),pad,false));
  const world=harbor(),craft=flightSession(world,"mk85");
  craft.travel(1);
  let approach=0,retained=false,s;
  for(let i=0;i<1200;i++){
    s=craft.advance(1/60);
    const active=approaching(s,pad,retained);
    if(!retained && active){assert.ok(s.air);approach++;}
    retained=active;
    if(s.pad===1)break;
  }
  assert.equal(approach,1);assert.equal(s.pad,1);
});

test("loading needs inventory, obsolete results cannot install a landing or room",async()=>{
  let finishLanding,finishRoom;
  const {west,city,events}=fixture(()=>new Promise(done=>finishLanding=done),()=>new Promise(done=>finishRoom=done));
  west.update(sample(-5));assert.deepEqual(events,[]);
  west.available(true);west.update(sample(240,80));west.update(sample(240,-80));
  finishLanding({landing});await settle();
  assert.deepEqual(events,["approach","approach-cancel","approach-discard"]);
  west.update(sample(0));finishLanding({landing});await settle();
  assert.equal(city.children.length,1);assert.ok(!west.near);
  await west.enter("studio");assert.equal(finishRoom,undefined);
  west.update(sample(-5));const entry=west.enter("studio");
  west.available(false);finishRoom({createInterior(){assert.fail("obsolete scene");}});await entry;
  assert.equal(city.children.length,0);assert.equal(events.at(-1),"entry-discard");
  assert.ok(!west.inside && !west.pending);
});

test("room failures leave the roof usable; cancelled re-entry cannot replace the latest layout",async()=>{
  const pending=[];
  const {west,city,events}=fixture(async()=>({landing}),()=>new Promise((resolve,reject)=>pending.push({resolve,reject})));
  west.available(true);west.update(sample(-5));
  const failed=west.enter("studio");pending.shift().reject(Error());await failed;
  assert.ok(west.failed && !west.inside && west.near);assert.equal(city.children.length,1);
  const first=west.enter("studio");west.leave();const second=west.enter("briefing");
  let disposed=0,layout;
  pending[1].resolve({createInterior(_,mode){layout=mode;return {root:new T.Group(),dispose(){disposed++;},setLayout(value){layout=value;}};}});
  await second;pending[0].resolve({});await first;
  assert.equal(layout,"briefing");assert.ok(west.inside);
  assert.equal(west.toggle(),"studio");assert.equal(layout,"studio");
  west.leave();west.clear();west.clear();
  assert.equal(disposed,1);assert.equal(city.children.length,0);
  assert.equal(events.filter(e=>e==="interior-create").length,1);
});
