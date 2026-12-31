import {test} from "node:test";
import assert from "node:assert/strict";
import * as T from "../scripts/dashboard/three.module.min.js";
import {createInterior,entrance,exit} from "../scripts/dashboard/west-interior.js";

function visit(t,layout){
  const room=createInterior(T,layout);
  t.after(room.dispose);
  return room;
}

// Raycast the visible draw list: Three's Raycaster also hits hidden groups if
// handed the entire scene, unlike the renderer.
function view(root){
  const camera=new T.PerspectiveCamera(53,16/9,.1,60);
  camera.position.set(entrance.x,1.65,entrance.z);
  camera.rotation.y=entrance.yaw;
  camera.updateMatrixWorld();root.updateMatrixWorld();
  const meshes=[],ray=new T.Raycaster();
  let triangles=0,lights=0;
  root.traverseVisible(o=>{
    if(o.isLight)lights++;
    if(!o.isMesh)return;
    meshes.push(o);
    triangles+=(o.geometry.index??o.geometry.attributes.position).count/3*(o.isInstancedMesh?o.count:1);
  });
  assert.ok(lights>0);
  assert.ok(meshes.length<=12 && triangles<20000,`${meshes.length} draws, ${triangles} triangles`);
  return (x,y)=>{
    ray.setFromCamera({x,y},camera);
    return ray.intersectObjects(meshes,false)[0];
  };
}

test("the entrance frames two studio screens or the briefing model on a restored or changed layout",t=>{
  const room=visit(t,"studio"),restored=visit(t,"briefing");
  assert.ok(room.root.isGroup);
  const studio=view(room.root);
  assert.ok(studio(0,0).distance>12);
  for(const x of [-.47,.47])assert.equal(studio(x,0).object.parent.name,"studio");
  room.setLayout("briefing");
  const center=view(room.root)(0,0);
  assert.equal(center.object.parent.name,"briefing");
  assert.ok(center.distance<6);
  assert.equal(center.distance,view(restored.root)(0,0).distance);
  room.setLayout("studio");
  assert.equal(view(room.root)(.47,0).object,studio(.47,0).object);
});

for(const layout of ["studio","briefing"])test(`${layout}: both aisles reach the windows and return to the lift`,t=>{
  const {move}=visit(t,layout);
  for(const side of [-1,1]){
    const x=4.4*side;
    const aisle=move(entrance.x,entrance.z,x,0);
    assert.deepEqual(aisle,{x,z:entrance.z});
    const window=move(aisle.x,aisle.z,0,-100);
    assert.ok(window.z< -6 && window.z> -7);
    const opposite=move(window.x,window.z,-2*x,0);
    assert.equal(opposite.x,-x);
    const back=move(opposite.x,opposite.z,0,100);
    assert.ok(back.z>6 && back.z<7);
    assert.deepEqual(move(back.x,back.z,exit.x-back.x,exit.z-back.z),exit);
    const wall=move(0,4,side*100,0);
    assert.ok(wall.x*side>6 && wall.x*side<7);
    const slide=move(0,4,side*100,-6);
    assert.ok(slide.z>2 && slide.z<3,"wall slide stops at side furniture");
    assert.deepEqual(move(slide.x,slide.z,0,0),slide);
  }
});

test("collision follows the furniture, including a layout change around the visitor",t=>{
  const {move,setLayout}=visit(t,"studio");
  const aisle=move(entrance.x,entrance.z,0,-entrance.z);
  assert.deepEqual(aisle,{x:0,z:0});
  for(const side of [-1,1]){
    const seat=move(side*2.24,entrance.z,0,-20);
    assert.ok(seat.z>1 && seat.z<1.5);
    const desk=move(0,-.62,side*20,0);
    assert.ok(desk.x*side>0 && desk.x*side<.74);
  }
  setLayout("briefing");
  const clear=move(aisle.x,aisle.z,0,0);
  assert.ok(Math.hypot(clear.x,clear.z)>2);
  assert.deepEqual(move(clear.x,clear.z,0,0),clear);
  const hit=move(entrance.x,entrance.z,0,-50);
  assert.ok(hit.z>2.25 && hit.z<3);
  assert.deepEqual(move(0,hit.z,1,-1),{x:1,z:hit.z});
  const diagonal=move(-4,4,8,-8);
  assert.ok(diagonal.x<0 && diagonal.z>0,"cannot tunnel diagonally through the table");
  setLayout("studio");
  assert.ok(move(0,hit.z,0,-50).z< -6);
});

test("disposal releases shared and hidden resources once and leaves caller assets alone",()=>{
  const room=createInterior(T,"studio"),scene=new T.Scene();
  scene.add(room.root);
  const counts=new Map();
  function track(resource){
    if(counts.has(resource))return;
    counts.set(resource,0);
    resource.addEventListener("dispose",()=>counts.set(resource,counts.get(resource)+1));
  }
  room.root.traverse(o=>{
    if(o.isInstancedMesh)track(o);
    if(o.isMesh){track(o.geometry);track(o.material);}
  });
  const foreign=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial({map:new T.Texture()}));
  const borrowed=[foreign.geometry,foreign.material,foreign.material.map];
  borrowed.forEach(track);
  room.root.add(foreign);
  for(let i=0;i<10;i++)room.setLayout(i%2?"studio":"briefing");
  room.dispose();room.dispose();
  assert.equal(room.root.parent,null);
  assert.equal(room.root.children.length,0);
  for(const [resource,count] of counts)assert.equal(count,borrowed.includes(resource)?0:1,resource.type);
  borrowed.forEach(resource=>resource.dispose());
});
