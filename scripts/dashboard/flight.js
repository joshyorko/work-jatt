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
const {clamp,damp,lerp,smoothstep}=T.MathUtils;

function harborPose(history,s,state,pivot,body,dt) {
  const {time,air,performance}=state;
  const rise=clamp(s.vertical/9,-1,1);
  const speed=smoothstep(s.forward,2.6,22), rush=smoothstep(s.forward,24,65);
  const lift=air?Math.sin(Math.PI*clamp((time-history.liftoff)/.48,0,1)):0;
  const approach=smoothstep(-s.vertical,.6,3)*(1-smoothstep(s.height,.14,2.7));
  const load=1-performance.ground;
  const slip=clamp(s.lateral/11,-1,1);
  const turn=clamp(s.turn*.38,-1,1);
  const breath=Math.sin(time*2.16);
  history.flare=damp(history.flare,air?s.brake:0,s.brake>history.flare?13:6,dt);
  history.glide=damp(history.glide,air?speed*(1-.85*history.flare):0,9,dt);
  history.trail=damp(history.trail,history.glide,6,dt);
  const {flare,glide,trail}=history, bank=s.bank;
  const lean=lerp(-.045-.11*rise-.16*lift,-1.36-.105*rush+s.pitch,glide);
  history.tilt=damp(history.tilt,lean+.34*flare+.16*approach,13,dt);
  history.hips=damp(history.hips??0,bank,6,dt);
  pivot.rotation.x=lerp(pivot.rotation.x,history.tilt,load);
  pivot.rotation.z=lerp(pivot.rotation.z,history.hips*.86-.085*slip,load);
  pivot.position.y+=load*(.032*breath*(1-glide)-.076*lift);

  function bend(joint,x,y,z) {
    const r=joint.rotation;
    r.set(lerp(r.x,x,load),lerp(r.y,y,load),lerp(r.z,z,load));
  }
  bend(body.Torso,.175*glide-.19*flare-.13*lift,.16*(1-glide)+.23*turn+.046*breath,
    .32*(bank-history.hips)+.15*bank+.09*slip+.035*(1-glide));
  bend(body.Head,.11+glide*.96-.29*flare+.10*rise,
    clamp(s.look*.56+.31*turn-.11*(1-glide),-.89,.89),-.42*bank);

  for(const [id,sign] of [["L",-1],["R",1]]) {
    const inside=-sign*bank, swing=sign*(1-trail);
    const spread=.435-.12*glide-.14*rush+.39*lift+.68*flare+.38*Math.abs(bank);
    bend(body["UpperArm"+id],-.32-.10*glide+.51*flare-.18*swing+.44*inside+.09*sign*glide,
      sign*(.14+.22*glide),sign*(spread-.31*inside-.16*sign*slip+.086*breath*(1-glide)));
    bend(body["Forearm"+id],.42-.19*glide+.35*flare+.09*swing+.16*inside,0,0);
    bend(body["Hand"+id],-.22+.45*flare,0,sign*(1.17+.17*glide-.61*flare-.15*lift));
    const sweep=id==="L"?smoothstep(trail,.28,.96):smoothstep(trail,.04,.68);
    const knee=lerp(id==="L"?1.09:.21,id==="L"?.35:.12,sweep)+.19*Math.abs(bank)-.115*inside;
    bend(body["Thigh"+id],knee*.67-.09-.14*sweep+.51*flare+.24*approach-.21*inside+.62*(glide-trail),
      sign*.07,sign*(.09-.045*trail+.11*flare+.04*inside));
    bend(body["Shin"+id],-knee-.24*lift-.21*approach-.23*flare,0,0);
    bend(body["Foot"+id],.42*knee+.13*trail+.20*approach,0,0);
  }
}

// Expand the supplied textured panels in the neutral skeleton, retaining their
// original seams, UVs and bone weights. This is computed once per Ascent mesh.
function heavyGeometry(mesh) {
  const geometry=mesh.geometry;
  const {position,skinIndex,skinWeight}=geometry.attributes;
  const expanded=position.clone();
  const skin=new T.Matrix4(), boneMatrix=new T.Matrix4();
  const p=new T.Vector3(), off=new T.Vector3(), local=new T.Vector3();
  const transforms=mesh.skeleton.bones.map((bone,i)=>
    new T.Matrix4().multiplyMatrices(bone.matrixWorld,mesh.skeleton.boneInverses[i]).multiply(mesh.bindMatrix));
  const parts=mesh.skeleton.bones.map(bone=>{
    const side=bone.name.includes("_R_")?1:bone.name.includes("_L_")?-1:0;
    if (/Head|Neck|Facial/i.test(bone.name)) return null;
    if (/Hand|Finger/i.test(bone.name)) return [side,.21,.049,1.73,1.71,.077];
    if (/Forearm|Elbow/i.test(bone.name)) return [side,.21,.049,1.72,1.72,.077];
    if (/UpperArm|Clavicle/i.test(bone.name)) return [side,.21,.049,1.42,1.49,.072];
    if (/Thigh|Calf|Foot|Toe|Knee/i.test(bone.name)) return [side,.10,0,1.40,1.36,.039];
    return [0,0,0,1.35,1.49,0];
  });
  for(let i=0;i<position.count;i++) {
    skin.elements.fill(0);
    for(let j=0;j<4;j++){
      const weight=skinWeight.getComponent(i,j);
      if(!weight)continue;
      const source=transforms[skinIndex.getComponent(i,j)].elements;
      for(let k=0;k<16;k++)skin.elements[k]+=source[k]*weight;
    }
    local.fromBufferAttribute(position,i);
    p.copy(local).applyMatrix4(skin);
    off.set(0,0,0);
    for(let j=0;j<4;j++){
      const part=parts[skinIndex.getComponent(i,j)], weight=skinWeight.getComponent(i,j);
      if(!part||!weight)continue;
      const [side,x,z,wide,deep,shift]=part;
      off.x+=weight*((p.x-side*x)*(wide-1)+side*shift);
      off.z+=weight*(p.z-z)*(deep-1);
    }
    p.add(off).applyMatrix4(boneMatrix.copy(skin).invert());
    expanded.setXYZ(i,p.x,p.y,p.z);
  }
  const result=new T.BufferGeometry();
  for(const [key,attribute] of Object.entries(geometry.attributes))
    result.setAttribute(key,key==="position"?expanded:attribute);
  result.setIndex(geometry.index);
  return result;
}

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
    const forearm=drive(arm[1],"Forearm"+id,upper,arm[2]);
    drive(arm[2],"Hand"+id,forearm);
    const thigh=drive(leg[0],"Thigh"+id,undefined,leg[1]);
    const ankle=drive(leg[1],"Shin"+id,thigh,leg[2]);
    drive(leg[2],"Foot"+id,ankle);
  }
  const fit=fitSkeleton(bones,frame,limbs,false);
  // Capture each fitting in the neutral pose. The two stock skins stay untouched.
  for (const apply of actions) apply();
  root.updateMatrixWorld(true);
  const skins=[];
  model.traverse(mesh=>{
    if(mesh.isSkinnedMesh)skins.push({mesh,standard:mesh.geometry,heavy:heavyGeometry(mesh)});
  });
  const fittings=new Map();
  const alloy=new T.MeshPhysicalMaterial({metalness:.76,roughness:.34,clearcoat:.56,
    clearcoatRoughness:.19,vertexColors:true,side:T.DoubleSide});
  // Sample fine brushed wear in local space so it stays attached under rotation.
  alloy.onBeforeCompile=shader=>{
    shader.vertexShader="varying vec3 panel;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>","#include <begin_vertex>\npanel=position;");
    shader.fragmentShader="varying vec3 panel;\n"+shader.fragmentShader.replace(
      "#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
      vec3 grid=floor(panel*vec3(420.,2400.,800.));
      float brush=fract(dot(fract(grid*.1031),fract(grid.zyx*.0973)+23.17));
      float micro=1.-smoothstep(.003,.009,length(fwidth(panel)));
      roughnessFactor+=micro*(brush-.3)*.17;
      diffuseColor.rgb*=.91+.09*brush*micro;
      `);
  };
  alloy.envMap=model.getObjectByProperty("isSkinnedMesh",true).material.envMap;
  const histories=new Map();
  const neutral=Object.fromEntries(Object.entries(bones).map(([key,b])=>[key,b.matrixWorld.clone()]));
  const shoes=["lfoot","rfoot"].map(key=>{
    const center=new T.Vector3().setFromMatrixPosition(neutral[key]);
    center.y=.009;
    center.z-=.032;
    return {bone:bones[key],center,inverse:neutral[key].clone().invert()};
  });
  const masks=new Map();
  const headInverse=neutral.head.clone().invert(), spineInverse=neutral.spine3.clone().invert();
  function pose(name,profile,options) {
    bones.head.matrixWorldAutoUpdate=true;
    const bound=name==="hulkbuster"||name==="igor";
    for (const skin of skins) skin.mesh.geometry=bound?skin.heavy:skin.standard;
    const {track,t,stance,yaw,pitch,angle,air,travel,power,surge,deploy,aim,combat}=options;
    if (!masks.has(name)) {
      const equipment=detailKit(name,profile,file==="Mark42",alloy);
      masks.set(name,equipment);
      root.parent.add(equipment.kit);
    }
    for(const [id,details] of masks) details.kit.visible=id===name;
    if (!name.startsWith("mk") && !fittings.has(name)) {
      const fit=hardware(bones,neutral,alloy,profile,name);
      fittings.set(name,fit);
      // The fittings are positioned in world space after the IK pass.
      root.parent.add(fit.kit);
    }
    for (const [id,fit] of fittings) fit.kit.visible=id===name;
    let history=histories.get(track);
    const time=t/1000;
    if (!history || time<history.time || time-history.time>.35) {
      history={perform:performanceRig(applyMocap),time,air,landed:-10,liftoff:-10,
        velocity:new T.Vector3(),glide:0,trail:0,flare:0,tilt:0,step:0};
      histories.set(track,history);
    }
    const dt=Math.min(.065,Math.max(.001,time-history.time));
    if (history.air && !air) history.landed=time;
    if (!history.air && air) history.liftoff=time;
    const harbor=track==="harbor";
    const vel=harbor?travel.vel:new T.Vector3(travel.lateral||0,travel.vertical,-travel.forward);
    const accel=vel.clone().sub(history.velocity).divideScalar(dt);
    // Keep foot targets at the boot plane when a rooftop replaces the water below.
    const state={time,vel,accel,air,lab:true,labSkin:true,floor:harbor?-travel.height:0,landedAt:history.landed,
      landingLoad:travel.landing??.25,bank:travel.bank??angle*.26,
      headYaw:travel.look??yaw*.4,headPitch:travel.pitch??pitch,yaw:harbor?travel.yaw:0,
      pos:harbor?travel.pos.clone().setY(0):new T.Vector3(travel.x||0,air?travel.height:0,-(travel.distance||0))};
    if(harbor&&!air)history.step+=Math.hypot(vel.x,vel.z)*dt*4.6;
    history.time=time; history.velocity.copy(vel); history.air=air;
    for (const [id,sign,k] of [["R",1,0],["L",-1,2]]) {
      driver["UpperArm"+id].rotation.set(air&&!harbor?-.325:-.105,sign*.13,sign*stance[k]);
      driver["Forearm"+id].rotation.set(stance[k+1],0,0);
      driver["Hand"+id].rotation.set(0,0,0);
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
    history.perform(state,dt,pivot,[driver],aim,history.step);
    if(options.inspection && !air) {
      // Expose the palm-side mechanism, keeping both wrists on their hinges.
      const open=options.inspection;
      driver.ForearmR.rotation.x+=.97*open;
      driver.ForearmL.rotation.x+=.57*open;
      driver.UpperArmR.rotation.z+=.13*open;
      driver.UpperArmL.rotation.z-=.14*open;
      driver.Torso.rotation.y-=.17*open;
    }
    if(harbor) {
      harborPose(history,travel,state,pivot,driver,dt);
    } else if(travel.speed!==undefined && air) {
      const dive=T.MathUtils.smoothstep(travel.forward,6,50)*(1-.8*travel.brake);
      pivot.rotation.x+=(-.42+Math.atan2(vel.y,Math.max(1,travel.forward)))*dive;
      driver.Head.rotation.x+=.46*dive;
      for (const [i,id] of ["L","R"].entries()) {
        const arm=driver["UpperArm"+id].rotation;
        arm.x-=.42*dive;
        arm.z+=(i?1:-1)*(.64*travel.brake+.22*Math.abs(travel.bank));
        driver["Forearm"+id].rotation.x+=.25*travel.brake;
        driver["Foot"+id].rotation.x+=.64*travel.brake;
      }
    }
    if (bound) {
      // Foot targets are persistent Ascent solver state. Offset only the current sample.
      state.performance.pads=state.performance.pads.map((p,i)=>p.clone().add(
        new T.Vector3(i?.078:-.078,0,0).applyAxisAngle(T.Object3D.DEFAULT_UP,state.performance.bodyYaw)));
      pivot.position.y-=.035*state.performance.ground;
      driver.UpperArmR.rotation.z+=.145;
      driver.UpperArmL.rotation.z-=.145;
    }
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
    for (const apply of actions) apply();
    root.updateMatrixWorld(true);
    fit(state.performance);
    pivot.position.sub(state.pos);
    pivot.position.y-=.96;
    if(!harbor)root.rotation.set(pitch,Math.PI+yaw,0);
    for (const [mat,intensity] of lights) mat.emissiveIntensity=intensity*power*(1+surge*2);
    root.updateMatrixWorld(true);
    fittings.get(name)?.update(options);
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
    // Project both the boot outlet and its thrust axis. A jet points aft in
    // cruise and down in a hover, even in a side view or during a bank.
    const feet=shoes.map(({bone,center,inverse},i)=>{
      const transform=bone.matrixWorld.clone().multiply(inverse);
      const sole=center.clone();
      if(bound)sole.x+=i?.039:-.039;
      sole.applyMatrix4(transform);
      const direction=new T.Vector3(0,-1,0).transformDirection(transform);
      return {sole,tip:sole.clone().addScaledVector(direction,.55)};
    });
    const hands=limbs.map(({arm},i)=>{
      const wrist=position(arm[2]);
      if(bound){
        const id=i?"rhand":"lhand";
        const offset=new T.Vector3(i?.077:-.077,0,0);
        const transform=bones[id].matrixWorld.clone().multiply(neutral[id].clone().invert());
        wrist.add(offset.transformDirection(transform).multiplyScalar(.077));
      }
      return wrist;
    });
    const palms=harbor?limbs.map(({arm},i)=>{
      const key=i?"rfinger":"lfinger";
      const along=position(bones[key+"20"]).sub(position(arm[2]));
      const across=position(bones[key+"40"]).sub(position(bones[key+"10"]));
      const normal=new T.Vector3().crossVectors(along,across).normalize().multiplyScalar(i?1:-1);
      const palm=hands[i].clone().addScaledVector(along,.57).addScaledVector(normal,.021);
      return {palm,tip:palm.clone().addScaledVector(normal,.55)};
    }):null;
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
    return {feet,palms,core,hands,axes,frame:nanoFrame};
  }
  return {root,pose,hide(){
    for(const fit of fittings.values()) fit.kit.visible=false;
    for(const details of masks.values()) details.kit.visible=false;
  }};
}
