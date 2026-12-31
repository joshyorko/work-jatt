import {test} from "node:test";
import assert from "node:assert/strict";
import * as T from "../scripts/dashboard/three.module.min.js";
import {createPilot} from "../scripts/dashboard/civilian.js";

const courier={plate:[.9,.84,.74],trim:[.04,.21,.26],light:[.3,1,.86]};
const survey={plate:[.12,.25,.42],trim:[.9,.46,.1],light:[1,.65,.28]};
const near=(value,target)=>assert.ok(Math.abs(value-target)<1e-6,`${value} != ${target}`);
const pose=(rig,options)=>rig.pose("courier",courier,options);
const harbor=(rig,t,travel)=>pose(rig,{track:"harbor",t,air:travel.air,travel:{yaw:0,...travel}});

test("pilot fits the turntable and releases its local geometry and shared materials",()=>{
  const rig=createPilot(T), scene=new T.Scene();
  assert.ok(rig.root.isGroup);
  scene.add(rig.root);
  pose(rig,{});
  const bounds=new T.Box3().setFromObject(rig.root,true);
  near(bounds.min.y,-.96);
  assert.ok(bounds.max.y>.91 && bounds.max.y<1.02);
  const resources=new Set();
  let meshes=0,triangles=0;
  rig.root.traverse(node=>{
    if(!node.isMesh)return;
    meshes++;
    const {geometry,material}=node;
    resources.add(geometry).add(material);
    assert.equal(material.map,null);
    triangles+=geometry.index.count/3;
    for(const attribute of Object.values(geometry.attributes))assert.ok(attribute.array.every(Number.isFinite));
  });
  assert.ok(meshes>0 && meshes<=24 && triangles<10000);
  rig.hide();
  assert.equal(rig.root.visible,false);
  pose(rig,{});
  assert.equal(rig.root.visible,true);
  for(const resource of resources)resource.addEventListener("dispose",()=>resources.delete(resource));
  rig.dispose();
  assert.equal(resources.size,0);
  assert.equal(scene.children.length,0);
});

test("successive actors recolor the shell, fabric and lights in linear space",()=>{
  const rig=createPilot(T);
  const helmet=rig.root.getObjectByName("Helmet").geometry.attributes.color;
  const jacket=rig.root.getObjectByName("Jacket").geometry.attributes.color;
  const lamp=rig.root.getObjectByName("Beacon").material;
  for(const [name,profile] of [["courier",courier],["survey",survey],["courier",courier]]) {
    const {core}=rig.pose(name,profile,{track:name,power:1,surge:.5});
    for(const [colors,rgb] of [[helmet,profile.plate],[jacket,profile.trim]]) {
      rgb.forEach((value,i)=>near(colors.getComponent(0,i),value));
    }
    assert.deepEqual(lamp.emissive.toArray(),profile.light);
    assert.ok(core.intensity>1 && lamp.emissiveIntensity>0);
    const version=helmet.version;
    assert.equal(rig.pose(name,profile,{power:0}).core.intensity,0);
    assert.equal(helmet.version,version);
  }
});

test("projecting a frame in place leaves the next pose intact",()=>{
  const rig=createPilot(T), options={yaw:.28,t:0,track:"gallery-courier"};
  const first=pose(rig,options);
  assert.equal(first.palms,null);
  assert.ok(first.hands[0].x>first.hands[1].x);
  near(first.core.center.clone().applyMatrix4(first.frame).length(),0);
  for(const axis of first.axes)near(axis.length(),1);
  const camera=new T.PerspectiveCamera(20,1,1,20);
  camera.position.z=1.45/Math.tan(Math.PI/18);
  camera.updateMatrixWorld();
  const center=first.core.center.clone(), hand=first.hands[0].clone();
  for(const p of [first.core.center,...first.hands,...first.feet.flatMap(f=>[f.sole,f.tip])]) {
    p.project(camera);
    assert.ok(p.toArray().every(Number.isFinite));
  }
  const second=pose(rig,options);
  near(second.core.center.distanceTo(center),0);
  near(second.hands[0].distanceTo(hand),0);
  assert.ok(pose(rig,{...options,t:250}).core.center.distanceTo(center)>.001);
  assert.ok(pose(rig,{...options,inspection:1}).hands[1].y>hand.y+.1);
});

test("walking alternates planted feet, including when side-stepping or reversing",()=>{
  const rig=createPilot(T);
  for(const [forward,lateral] of [[3.5,0],[-2,0],[0,3.5],[2,-2]]) {
    const lifted=[false,false];
    for(let t=0;t<=800;t+=20) {
      const {feet}=harbor(rig,t,{forward,lateral});
      near(Math.min(...feet.map(f=>f.sole.y)),-.96);
      assert.ok(feet[0].sole.distanceTo(feet[1].sole)>.2);
      feet.forEach(({sole},i)=>{if(sole.y>-.85)lifted[i]=true;});
    }
    assert.deepEqual(lifted,[true,true]);
  }
});

test("lift spreads the arms, cruise points exhaust aft, braking and landing restore stance",()=>{
  const rig=createPilot(T), idle=harbor(rig,0,{air:false});
  harbor(rig,80,{air:true,vertical:1});
  const lift=harbor(rig,330,{air:true,vertical:6});
  assert.ok(lift.hands[1].x>idle.hands[1].x+.2);
  assert.ok(lift.core.intensity>idle.core.intensity);
  const hover=harbor(rig,650,{air:true});
  const cruise=harbor(rig,800,{air:true,forward:40});
  for(const [key,origin] of [["feet","sole"],["palms","palm"]]) {
    assert.equal(cruise[key].length,2);
    for(const outlet of cruise[key]) {
      near(outlet.tip.distanceTo(outlet[origin]),.55);
      assert.ok(outlet.tip.z-outlet[origin].z>.5);
    }
    for(const outlet of hover[key])assert.ok(outlet.tip.y<outlet[origin].y-.45);
  }
  const bank=harbor(rig,870,{air:true,forward:40,yaw:Math.PI/2,bank:.7});
  assert.ok(bank.feet.every(({sole,tip})=>tip.x>sole.x+.45));
  assert.ok(Math.abs(bank.hands[0].y-bank.hands[1].y)>.15);
  const brake=harbor(rig,980,{air:true,forward:40,brake:1});
  assert.ok(brake.core.center.y>cruise.core.center.y+.3);
  const impact=harbor(rig,1100,{air:false,landing:.9});
  assert.ok(impact.core.center.y<idle.core.center.y-.1);
  for(const foot of impact.feet)near(foot.sole.y,-.96);
  harbor(rig,1300,{air:false});
  assert.ok(harbor(rig,1500,{air:false}).core.center.y>impact.core.center.y+.1);
});

test("flyouts, gallery and sparring tracks keep separate transition histories",()=>{
  const rig=createPilot(T);
  const flight=pose(rig,{track:"launch",t:100,thrust:1,travel:{forward:52,vertical:3},yaw:1.38,
    stance:[.2,.16,.12,.3,.03,.12,.04,.34,.2,.14,.03,-.5,-.1]});
  assert.ok(flight.feet.every(({sole,tip})=>tip.x<sole.x-.45));
  const idle=pose(rig,{track:"gallery",t:120});
  const landed=pose(rig,{track:"launch",t:120});
  assert.ok(idle.core.center.y>landed.core.center.y+.08);
  for(const face of [-1,1]) {
    const options={track:`match-${face}`,t:130,yaw:face*1.26,
      stance:[.27,1.28,.31,1.51,.12,.22,.22,.24,.09,.18,.04,.03,-.21]};
    const lead=face>0?0:1;
    for(const cross of [false,true]) {
      const {hands}=pose(rig,{...options,aim:1,combat:{cross}});
      assert.ok(hands[cross?1-lead:lead].x*face>.7);
    }
    const {feet}=pose(rig,{...options,combat:{kick:1}});
    assert.ok(feet[lead].sole.x*face>.8);
    near(feet[1-lead].sole.y,-.96);
  }
});
