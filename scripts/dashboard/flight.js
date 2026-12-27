// Retarget the original 98-joint Ascent skin in pilot space. Each animation gets
// its own V4 history, while all passes share one set of geometry and textures.
import * as T from "./three.module.min.js";
import {GLTFLoader} from "/ascent/loaders/GLTFLoader.js";
import {performanceRig,fitSkeleton} from "/ascent/performance.js";
import {applyMocap} from "/ascent/mocap.js";
import {detailKit} from "./forge.js";
import {hardware} from "./hardware.js";
import {heroLight} from "/ascent/hero-light.js";

const position = bone => bone.getWorldPosition(new T.Vector3());
const rotation = bone => bone.getWorldQuaternion(new T.Quaternion());
const down = new T.Vector3(0,-1,0);

export async function loadFlight(renderer,assemble,file) {
  const {scene:model} = await new GLTFLoader().loadAsync("/ascent/"+file+".glb");
  const frame=new T.Group(), pivot=new T.Group(), root=new T.Group();
  root.add(pivot);
  pivot.add(frame);
  frame.add(model);
  const bones={}, lights=new Map();
  model.traverse(mesh=>{
    if (!mesh.isSkinnedMesh) return;
    mesh.frustumCulled=false;
    mesh.castShadow=mesh.receiveShadow=true;
    for (const bone of mesh.skeleton.bones)
      bones[bone.name.toLowerCase().replace(/[^a-z0-9]/g,"").replace(/^.*skel/,"")]=bone;
    assemble(mesh.material);
    if (mesh.material.emissiveMap) lights.set(mesh.material,mesh.material.emissiveIntensity);
  });
  heroLight(renderer,model);
  const limbs=["l","r"].map(side=>({
    arm:[bones[side+"upperarm"],bones[side+"forearm"],bones[side+"hand"]],
    leg:[bones[side+"thigh"],bones[side+"calf"],bones[side+"foot"]]
  }));
  const up=position(bones.head).sub(position(bones.pelvis)).normalize();
  const right=position(limbs[1].arm[0]).sub(position(limbs[0].arm[0])).normalize();
  const back=right.clone().cross(up).normalize();
  frame.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right.crossVectors(up,back),up,back)).invert();
  root.updateMatrixWorld(true);
  const bounds=new T.Box3().setFromObject(model,true);
  const scale=1.92/(bounds.max.y-bounds.min.y), hip=position(bones.pelvis);
  frame.scale.setScalar(scale);
  frame.position.set(-hip.x,-bounds.min.y,-hip.z).multiplyScalar(scale);
  root.updateMatrixWorld(true);

  // Preserve the A-pose correction down each chain, as in Ascent flight-rig.js.
  const driver={}, actions=[];
  function drive(bone,name,neutral=new T.Quaternion(),tip) {
    const joint=driver[name]=new T.Object3D(), swing=new T.Quaternion();
    if (tip) {
      const axis=position(tip).sub(position(bone)).applyQuaternion(neutral);
      swing.setFromUnitVectors(axis.normalize(),down);
    }
    const basis=neutral.clone().multiply(rotation(bone.parent)), inverse=basis.clone().invert();
    const rest=swing.clone().multiply(basis).multiply(bone.quaternion);
    actions.push(()=>bone.quaternion.copy(inverse).multiply(joint.quaternion).multiply(rest));
    return swing.multiply(neutral);
  }
  drive(bones.pelvis,"Pelvis");
  drive(bones.spine0,"Torso");
  drive(bones.head,"Head");
  for (const [i,{arm,leg}] of limbs.entries()) {
    const id=i?"R":"L";
    const upper=drive(arm[0],"UpperArm"+id,undefined,arm[1]);
    drive(arm[1],"Forearm"+id,upper,arm[2]);
    const thigh=drive(leg[0],"Thigh"+id,undefined,leg[1]);
    const ankle=drive(leg[1],"Shin"+id,thigh,leg[2]);
    drive(leg[2],"Foot"+id,ankle);
  }
  const fit=fitSkeleton(bones,frame,limbs,false);
  // Capture each fitting in the neutral pose. The two stock skins stay untouched.
  for (const apply of actions) apply();
  root.updateMatrixWorld(true);
  const fittings=new Map();
  const alloy=assemble(new T.MeshPhysicalMaterial({metalness:.74,roughness:.285,clearcoat:.7,
    clearcoatRoughness:.17,vertexColors:true,side:T.DoubleSide}));
  alloy.envMap=model.getObjectByProperty("isSkinnedMesh",true).material.envMap;
  const histories=new Map();
  const neutral=Object.fromEntries(Object.entries(bones).map(([key,b])=>[key,b.matrixWorld.clone()]));
  const masks=new Map();
  const headInverse=neutral.head.clone().invert(), spineInverse=neutral.spine3.clone().invert();
  function pose(name,profile,options) {
    bones.head.matrixWorldAutoUpdate=true;
    const {track,t,stance,yaw,pitch,angle,air,travel,power,surge,deploy,aim,combat}=options;
    if (!masks.has(name)) {
      const equipment=detailKit(name,profile,file==="Mark42",alloy);
      masks.set(name,equipment);
      root.parent.add(equipment.kit);
    }
    for(const [id,details] of masks) details.kit.visible=id===name;
    if (!name.startsWith("mk") && !fittings.has(name)) {
      for (const [key,b] of Object.entries(bones)) b.matrixWorld.copy(neutral[key]);
      const fit=hardware(bones,alloy,profile,name);
      fittings.set(name,fit);
      // The fittings are positioned in world space after the IK pass.
      root.parent.add(fit.kit);
    }
    for (const [id,fit] of fittings) fit.kit.visible=id===name;
    let history=histories.get(track);
    const time=t/1000;
    if (!history || time<history.time || time-history.time>.35) {
      history={perform:performanceRig(applyMocap),time,air,landed:-10,velocity:new T.Vector3()};
      histories.set(track,history);
    }
    const dt=Math.min(.065,Math.max(.001,time-history.time));
    if (history.air && !air) history.landed=time;
    const vel=new T.Vector3(0,travel.vertical,-travel.forward);
    const accel=vel.clone().sub(history.velocity).divideScalar(dt);
    const state={time,vel,accel,air,lab:true,labSkin:true,floor:0,landedAt:history.landed,
      landingLoad:.25,bank:angle*.26,headYaw:yaw*.4,headPitch:pitch,yaw:0,
      pos:new T.Vector3(0,air?travel.height:0,0)};
    history.time=time; history.velocity.copy(vel); history.air=air;
    for (const [id,sign,k] of [["R",1,0],["L",-1,2]]) {
      driver["UpperArm"+id].rotation.set(-.105-.22*(air?1:0),sign*.13,sign*stance[k]);
      driver["Forearm"+id].rotation.set(stance[k+1],0,0);
      driver["Thigh"+id].rotation.set(stance[k+5]*.45,0,sign*stance[k+4]);
      driver["Shin"+id].rotation.set(-stance[k+5],0,0);
      driver["Foot"+id].rotation.set(stance[k+5]*.3,0,0);
    }
    if (aim>0) {
      const id=(yaw>0)!==!!combat?.cross?"L":"R";
      driver["UpperArm"+id].rotation.set(1.39*aim,0,(id==="R"?1:-1)*.14);
      driver["Forearm"+id].rotation.x=.26;
    }
    driver.Torso.rotation.set(-stance[8],stance[9],stance[10]);
    state.headPitch-=stance[11]; state.headYaw+=stance[12];
    // Solve in the lab coordinate system before framing the figure in the header.
    root.rotation.set(0,0,0);
    frame.position.y=-bounds.min.y*scale-1.04;
    const bound=name==="hulkbuster"||name==="igor";
    history.perform(state,dt,pivot,[driver],aim);
    if (bound) {
      // Foot targets are persistent Ascent solver state. Offset only the current sample.
      state.performance.pads=state.performance.pads.map((p,i)=>p.clone().add(
        new T.Vector3(i?.078:-.078,0,0)));
      pivot.position.y-=.035*state.performance.ground;
      driver.UpperArmR.rotation.z+=.145;
      driver.UpperArmL.rotation.z-=.145;
    }
    for (const apply of actions) apply();
    if(combat) {
      const {kick,stride,block,hit,upper,ko}=combat;
      const side=yaw>0?"L":"R";
      state.performance.ground*=1-Math.min(1,Math.abs(stride)*2+kick+ko);
      for(const id of ["L","R"]) {
        const swing=stride*(id==="L"?1:-1);
        driver["Thigh"+id].rotation.x+=swing*.49;
        driver["Shin"+id].rotation.x-=Math.abs(swing)*.43;
        driver["UpperArm"+id].rotation.x+=block?.65:hit?-.26:upper?.58*aim:.28;
      }
      driver["Thigh"+side].rotation.x+=1.58*kick;
      driver["Shin"+side].rotation.x*=1-kick;
      driver.Torso.rotation.x+=kick*.33+(hit?.28:0);
      driver.Torso.rotation.y+=kick*.5+aim*(combat.cross?.37:-.37);
      driver.Head.rotation.x-=kick*.22;
    }
    root.updateMatrixWorld(true);
    fit(state.performance);
    pivot.position.y-=state.pos.y+.96;
    root.rotation.set(pitch,Math.PI+yaw,0);
    for (const [mat,intensity] of lights) mat.emissiveIntensity=intensity*power*(1+surge*2);
    root.updateMatrixWorld(true);
    fittings.get(name)?.update(deploy);
    // Reshape the full weighted helmet around its centre, preserving the original
    // faceplate and its head tracking. In pilot space X is the ear-to-ear axis.
    const helmet=bones.head.matrixWorld.clone().multiply(headInverse);
    if (bound) {
      const k=T.MathUtils.smoothstep(deploy,.3,1), wide=name==="hulkbuster"?1.49:1.38;
      const y=file==="Mark42"?1.784:1.793;
      helmet.multiply(new T.Matrix4().makeTranslation(0,y-.042*k,0))
        .multiply(new T.Matrix4().makeScale(1+(wide-1)*k,1+.13*k,1+.23*k))
        .multiply(new T.Matrix4().makeTranslation(0,-y,0));
      bones.head.matrixWorldAutoUpdate=false;
      bones.head.matrixWorld.multiplyMatrices(helmet,neutral.head);
      bones.head.updateMatrixWorld(true);
    }
    const core=masks.get(name).update(
      helmet,
      bones.spine3.matrixWorld.clone().multiply(spineInverse),options);
    const feet=limbs.map(({leg})=>leg[2].localToWorld(new T.Vector3()).add(new T.Vector3(0,-.085,0)));
    const hands=limbs.map(({arm})=>position(arm[2]));
    const axes=limbs.map(({arm},i)=>{
      const back=position(arm[1]).sub(hands[i]).normalize();
      hands[i].addScaledVector(back,-.086);
      return new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().lookAt(back,new T.Vector3(),new T.Vector3(0,1,0)));
    });
    // Ascent's deposition front is measured outwards from the moving chest.
    const center=new T.Vector3(0,1.456,-.148).applyMatrix4(
      bones.spine3.matrixWorld.clone().multiply(spineInverse));
    const nanoFrame=new T.Matrix4().makeTranslation(-center.x,-center.y,-center.z);
    nanoFrame.premultiply(new T.Matrix4().makeRotationFromQuaternion(root.quaternion.clone().invert()));
    return {feet,core,hands,axes,frame:nanoFrame};
  }
  return {root,pose,hide(){
    for(const fit of fittings.values()) fit.kit.visible=false;
    for(const details of masks.values()) details.kit.visible=false;
  }};
}
