import * as T from './three.module.min.js';
import {randomSource} from './harbor.js';

// The descent and the window galleries share a seabed and moving schools.
// Batch repeated habitat parts; the two destinations load independently.
export function habitat(route,[cx,level,cz]){
  const sea=route==='sub',random=randomSource(sea?395:74);
  const root=new T.Group(),hall=new T.Group(),outside=new T.Group();root.add(hall,outside);
  const cube=new T.BoxGeometry(),stone=new T.IcosahedronGeometry(1,1),stem=new T.CylinderGeometry(.42,1,1,6);
  const paint=new T.MeshStandardMaterial({roughness:.63,metalness:.22});
  const light=new T.MeshBasicMaterial({toneMapped:false});
  const parts=new Map(),dummy=new T.Object3D();
  function part(parent,shape,mat,color,x,y,z,w,h,d,rz=0,ry=0){
    const key=[parent.id,shape.id,mat.id].join(':');
    if(!parts.has(key))parts.set(key,{parent,shape,mat,items:[]});
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,ry,rz);dummy.updateMatrix();
    parts.get(key).items.push([dummy.matrix.clone(),new T.Color(color)]);
  }
  const beam=(color,x,y,z,w,h,d,glow=false,angle=0)=>part(hall,cube,glow?light:paint,color,x,y,z,w,h,d,angle);
  const accent=sea?0x76ffe4:0xffc680;
  for(let i=-6;i<=6;i++){
    const x=i*2;
    beam(i%2?0x405567:0x465d6f,x,-.15,0,1.98,.3,10);
    beam(0x1c3249,x,5.4,0,1.98,.45,10);
    for(const z of [-4.85,4.85]){
      beam(0x25415a,x,.3,z,2,.6,.3);beam(accent,x,.61,z,1.91,.022,.34,true);
      beam(0x98c1cd,x,1.04,z,2,.067,.1);
      beam(0x9cdfff,x,5.155,z*.54,1.78,.08,.13,true);
      beam(accent,x,.009,z*.68,1.88,.014,.045,true);
    }
  }
  for(let i=-3;i<=3;i++)for(const side of [-1,1]){
    const x=i*4,z=side*4.79;
    beam(0x142a41,x,2.6,z,.24,5.3,.45);
    beam(0x63889c,x,4.85,z,.95,.78,.65);beam(accent,x,4.74,z-side*.34,.72,.04,.04,true);
    beam(0x45647d,x+1.72,4.7,z,.16,1.26,.4,.0,-.69);
  }
  for(const side of [-1,1]){
    beam(0x263c52,side*12.8,.38,0,.36,.76,10);
    beam(accent,side*12.8,.8,0,.4,.04,10,true);
    for(const z of [-2,2])beam(0x273648,side*12.8,2.55,z,.28,5.1,.24);
    // Boarding hatch and inset pressure strips.
    beam(0x102538,side*1.58,1.96,4.6,.36,3.92,.64);
    beam(accent,side*1.36,1.9,4.46,.06,3.8,.36,true);
  }
  beam(0x2b455d,0,3.9,4.55,3.64,.54,.7);
  const glazing=new T.MeshPhysicalMaterial({color:sea?0x59ddeb:0x8aa9ee,transparent:true,opacity:.09,depthWrite:false,roughness:.19});
  for(const s of [-1,1]){
    part(hall,cube,glazing,0xffffff,0,2.75,s*4.98,26,5,.04);
    part(hall,cube,glazing,0xffffff,s*13,2.75,0,.04,5,10);
  }
  let fish;
  if(sea){
    for(let i=0;i<810;i++){
      const x=(random()-.5)*190,z=(random()-.5)*160;
      const h=4+random()*12+Math.max(0,Math.abs(x)-26)*.24;
      part(outside,stone,paint,i%2?0x286077:0x20435a,x,-19,z,4+random()*6,h,6,random()-.5);
    }
    for(let i=0;i<125;i++){
      const x=random()*62-31,z=(random()>.45?1:-1)*(9+random()*26),h=2+random()*7;
      part(outside,stone,paint,0x155165,x,-8,z,3,h,3);
      for(let j=-3;j<=3;j++){
        const angle=j*.27,shift=-Math.sin(angle),a=h-8+random();
        part(outside,stem,paint,i%2?0xea6358:0x419f98,x+shift,a,z, .27,2.5,.27,angle);
        part(outside,stone,light,i%2?0xff9879:0x60f4ce,x+shift*2.2,a+1.2*Math.cos(angle),z,.1,.13,.1);
      }
    }
    fish=new T.Group();outside.add(fish);
    for(let i=0;i<125;i++){
      const x=random()*54-27,y=2+Math.sin(x*.28)*1.5+random()*4,z=-8-random()*14;
      const l=.21+random()*.33;
      part(fish,stone,paint,i%6?0x96e7f9:0xffba68,x,y,z,l,l*.36,l*.23);
      part(fish,stem,paint,0x63aabe,x-l,y,z,l*.45,l*.56,l*.15,-Math.PI/2);
    }
  }else{
    for(let i=0;i<48;i++){
      const t=i*.13;
      part(outside,cube,paint,0x456fa3,Math.sin(t)*65,14,Math.cos(t)*65,7,.47,15,0,t);
      part(outside,cube,light,accent,Math.sin(t)*56,14,Math.cos(t)*56,6,.16,.42,0,t);
    }
  }
  for(const {parent,shape,mat,items} of parts.values()){
    const mesh=new T.InstancedMesh(shape,mat,items.length);
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});parent.add(mesh);
  }
  const points=new Float32Array((sea?2600:5500)*3);
  for(let i=0;i<points.length;i++)points[i]=(random()-.5)*(sea?105:4500);
  const drift=new T.Points(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(points,3)),
    new T.PointsMaterial({color:sea?0x88eeff:0xffffff,size:sea?.04:2.3,transparent:true,opacity:sea?.52:.9}));
  root.add(drift);
  hall.position.set(cx,level,cz);outside.position.set(cx,level,cz);
  return {root,level,move:(x,z,dx,dz)=>({x:T.MathUtils.clamp(x+dx,-12,12),z:T.MathUtils.clamp(z+dz,cz-4,cz+4)}),
    update(frame){
      const [x,y,z]=frame.pos;
      drift.position.set(x,y+(sea?frame.clock%10:0),z);
      if(fish){fish.position.x=Math.sin(frame.clock*.21)*11;fish.position.y=Math.sin(frame.clock*.55)*.65;}
    }};
}
