// Fittings use the Ascent pilot's metre-scale neutral pose. Each socket inherits
// the bone's change from bind space, never its imported scale or axis convention.
import * as T from "./three.module.min.js";
import {fitDrive} from "/ascent/propulsion.js";
import {fitShell} from "/ascent/shell.js";
import {fitEmitters} from "/ascent/emitter.js";

const TAU=2*Math.PI;
const {smoothstep,lerp}=T.MathUtils;
const steel=[.19,.235,.29], titanium=[.53,.55,.57], carbon=[.017,.021,.027];
const brass=[.74,.38,.105];

// Batch curved panels, seals and machined parts by moving joint.
function tooling(parent,material) {
  const p=[],c=[],indices=[];
  function patch(columns,rows,color,point) {
    const offset=p.length/3;
    for(let j=0;j<=rows;j++) for(let i=0;i<=columns;i++) {
      p.push(...point(i/columns,j/rows));c.push(...color);
      if(!i||!j)continue;
      const k=offset+j*(columns+1)+i,a=k-columns-1;
      indices.push(a-1,a,k,k,k-1,a-1);
    }
  }
  // Cross sections are [height, lateral radius, fore-aft radius, offset X, offset Z].
  // Split the circumference into individually bevelled, overlapping leaves.
  function casing(color,sections,{arc=Math.PI,axis=0,count=1,lip=0,cut=0,gap=.026}={}) {
    const curve=new T.CatmullRomCurve3(sections.map(([y,rx,rz])=>new T.Vector3(rx,y,rz)));
    const centers=new T.CatmullRomCurve3(sections.map(([y,,,x=0,z=0])=>new T.Vector3(x,y,z)));
    const steps=Math.max(8,sections.length*3);
    const radii=curve.getPoints(steps),path=centers.getPoints(steps);
    for(let n=0;n<count;n++){
      const width=arc*2/count;
      patch(Math.max(8,Math.ceil(11*width)),steps,color,(u,v)=>{
        const angle=axis-arc+(n+u)*width+gap*(.5-u);
        const r=radii[Math.round(v*steps)],center=path[Math.round(v*steps)];
        const bevel=lip*Math.min(1,12*u,12*(1-u),steps*v,steps*(1-v));
        return [center.x+(r.x+bevel)*Math.sin(angle),
          center.y+cut*Math.abs(u*2-1)**2*(1-v),
          center.z-(r.z+bevel)*Math.cos(angle)];
      });
    }
  }
  function cylinder(color,start,end,radius,tip=radius,segments=16) {
    const a=new T.Vector3(...start),b=new T.Vector3(...end);
    const axis=b.clone().sub(a).normalize();
    const tangent=new T.Vector3().crossVectors(axis,Math.abs(axis.y)<.95?new T.Vector3(0,1,0):new T.Vector3(1,0,0)).normalize();
    const normal=new T.Vector3().crossVectors(axis,tangent);
    const rings=[[0,.001],[0,.88],[.05,1],[.95,1],[1,.88],[1,.001]];
    patch(segments,5,color,(u,v)=>{
      const [t,k]=rings[Math.round(v*5)],r=lerp(radius,tip,t)*k;
      return a.clone().lerp(b,t).addScaledVector(tangent,r*Math.cos(TAU*u))
        .addScaledVector(normal,r*Math.sin(TAU*u)).toArray();
    });
  }
  function hinge(x,y,z,r,sign) {
    for (const [start,end,radius,color] of [[-.4,0,1,carbon],[0,.16,.91,titanium],[.16,.21,.76,steel],[.21,.26,.56,carbon],[.26,.31,.32,brass]]) {
      cylinder(color,[x+sign*r*start,y,z],[x+sign*r*end,y,z],r*radius,r*radius,24);
    }
  }
  function finish() {
    if (!p.length)return;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(p,3));
    geometry.setAttribute("color",new T.Float32BufferAttribute(c,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,material);
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
  }
  return {patch,casing,cylinder,hinge,finish};
}

const airframes={
  silver:[3,.59,.92], gemini:[2,.42,.44], shotgun:[2,.69,.34],
  jarvis:[3,.33,.63], friday:[1,.39,1.08]
};

// Keep the Ascent palm axes, hinges, charge timing and retract order. The
// machined leaves share one indexed mesh per weapon, including the pivot pin.
export function fitProjector(scene,preset,code) {
  const mount=new T.Group();
  scene.add(mount);
  const drive=preset(mount,code);
  const metal=new T.MeshStandardMaterial({metalness:.79,roughness:.29,vertexColors:true,side:T.DoubleSide});
  const parts=new T.Group(),{patch,cylinder,finish}=tooling(parts,metal);
  const prism=code===1,nova=code===2;
  const spine=(u,v,depth)=>{
    const waist=.05+.064*Math.sin(Math.PI*v**.74)+.048*(1-v);
    const width=waist*(prism?1-.93*v**3:nova?1.12:.87);
    const edge=Math.min(1,Math.min(u,1-u)*7,12*v,12*(1-v));
    const camber=.027*Math.sin(Math.PI*u)+.015*edge;
    const curve=prism?.105*v*v:nova?-.125*v*v:.08*Math.sin(Math.PI*v);
    return [(u*2-1)*width,v,curve+depth*(.027+camber)];
  };
  for(const face of [-1,1]) {
    patch(12,24,nova?brass:steel,(u,v)=>spine(u,v,face));
    for(const x of [.05,.8])patch(4,18,titanium,(u,v)=>spine(x+.15*u,.06+v*.9,1.04*face));
    patch(4,16,carbon,(u,v)=>spine(.33+.34*u,.1+.82*v,1.07*face));
    for(let i=0;i<4;i++)patch(4,2,steel,(u,v)=>spine(.26+.48*u,.17+i*.068+v*.033,1.12*face));
  }
  for(const u of [0,1])patch(4,24,carbon,(d,v)=>spine(u,v,d*2-1));
  for(const v of [0,1])patch(12,2,steel,(u,d)=>spine(u,v,d*2-1));
  cylinder(carbon,[-.133,.065,0],[.133,.065,0],.06);
  for(const s of [-1,1])cylinder(brass,[.127*s,.065,0],[.144*s,.065,0],.041);
  finish();
  const arms=mount.children[0].children;
  // A hollow collar carries the pins. Its inside stays clear of the glove.
  const hub=nova?.135:prism?.064:.109,offset=nova?0:prism?.22:.23;
  const sleeve=new T.Group(),collar=tooling(sleeve,metal);
  const lip=hub+.007;
  const cross=[[.058,-.067],[lip,-.028],[lip+.006,-.021],[lip+.006,.021],[lip,.028],
    [.066,.056],[.053,.047],[.053,-.061],[.058,-.067]];
  for(let i=1;i<cross.length;i++) {
    const [r1,z1]=cross[i-1],[r2,z2]=cross[i];
    collar.patch(48,2,[steel,carbon,titanium,steel,brass,carbon,steel,carbon][i-1],(u,v)=>{
      const r=lerp(r1,r2,v);
      return [r*Math.sin(u*TAU),r*Math.cos(u*TAU),offset+lerp(z1,z2,v)];
    });
  }
  collar.finish();
  for(const arm of arms)arm.add(sleeve.clone());
  mount.traverse(wing=>{
    if(wing.name!=="Vane")return;
    const lamp=wing.children[1].material;
    wing.clear();
    wing.add(parts.children[0].clone());
    const trace=tooling(wing,lamp);
    for(const face of [-1,1])trace.patch(3,14,titanium,(u,v)=>spine(.42+.16*u,.47+.39*v,face*1.13));
    trace.finish();
  });
  return (state,open,hands,axes)=>{
    drive(state,open,hands,axes);
    if(open)for(const arm of arms) {
      arm.scale.multiplyScalar(nova?.79:prism?.86:.76);
      arm.translateZ(-(nova?.097:prism?.018:.055)*open);
    }
  };
}

export function hardware(bones,neutral,material,profile,name) {
  const kit=new T.Group(),mounts=[],actuators=[];
  const {plate,trim,light}=profile;
  const heavy=name==="hulkbuster"||name==="igor", driver=name==="striker";
  const rig={getObjectByName:key=>rig[key]};
  function socket(key,id,offset=[0,0,0]) {
    const bind=neutral[key],anchor=new T.Group(),group=new T.Group();
    group.position.setFromMatrixPosition(bind).add(new T.Vector3(...offset));
    group.name=id;
    anchor.add(group);kit.add(anchor);
    anchor.matrixAutoUpdate=false;
    mounts.push({anchor,bone:bones[key],inverse:bind.clone().invert()});
    rig[id]=group;
    return group;
  }
  function joint(parent,at,build) {
    const group=new T.Group();
    group.position.set(...at);
    const tools=tooling(group,material);
    build(tools);
    tools.finish();
    parent.add(group);
    return group;
  }
  const torso=socket("spine3","Torso",[0,-.16,-.012]);
  const mid=socket("pelvis","Waist");
  const shoulderSet=driver||name==="bones"?2:["jarvis","friday"].includes(name)?1:0;
  const driveSet=["striker","gemini","shotgun","igor"].includes(name)?1:2;
  const cuffSet=["midas","heartbreaker"].includes(name)?2:airframes[name]?1:0;
  const shell=tooling(torso,material);
  for(const [prefix,key,s] of [["l","L",-1],["r","R",1]]) {
    const arm=socket(prefix+"upperarm","UpperArm"+key);
    const forearm=socket(prefix+"forearm","Forearm"+key);
    const hand=socket(prefix+"hand","Hand"+key);
    const calf=socket(prefix+"calf","Shin"+key);
    const shoulder=tooling(arm,material);
    const bracer=tooling(forearm,material);
    const leg=tooling(calf,material);
    // Wrap the elbow instead of replacing the glove. Leave room at the inner
    // crease so the original skinned hand can turn and close.
    const width=heavy?.123:driver?.097:.073;
    const shift=heavy?s*.073:0;
    const cover=[
      [-.26,width*.61,width*.69,shift*.3,0],[-.21,width*.8,width*.84,shift*.6,0],
      [-.118,width,width*1.14,shift,0],[-.038,width*.95,width,shift,.013],[.004,width*.75,width*.8,shift,.019]
    ];
    if(driver||name==="redsnapper") {
      bracer.casing(carbon,cover);
      bracer.casing(plate,cover,{count:5,lip:.012,cut:.034,axis:s*.27,gap:.055});
      bracer.hinge(s*(width+.011)+shift,-.105,.003,.039,s);
      for(const z of [-1,1]) {
        const a=[shift+s*.055,-.068,z*width*.84],b=[shift*.38+s*.051,-.237,z*width*.52];
        const m=a.map((v,i)=>lerp(v,b[i],.59));
        bracer.cylinder(steel,a,m,.016);
        bracer.cylinder(titanium,m,b,.009);
        bracer.cylinder(brass,m,m.map((v,i)=>lerp(v,b[i],.075)),.017);
      }
      for(let i=0;i<4;i++) {
        const y=-.12+i*.019;
        bracer.casing(steel,[[y,.127,width*1.19,shift,0],[y+.012,.129,width*1.22,shift,0]],{arc:.32,lip:.003});
      }
    }
    if (heavy) {
      bracer.casing(plate,cover,{arc:1.21,axis:s*1.44,count:3,lip:.012,cut:.056});
      bracer.hinge(shift+s*.133,-.068,0,.043,s);
      for(const z of [-.045,.045]) {
        const x=shift+s*.082;
        bracer.cylinder(carbon,[x,-.042,z],[x,-.229,z],.024);
        bracer.cylinder(steel,[x+s*.011,-.054,z],[x+s*.011,-.179,z],.018);
        bracer.cylinder(trim,[x+s*.014,-.126,z],[x+s*.014,-.156,z],.021);
      }
    }
    if (driver||heavy) {
      // Sliding impact sleeve and radial return springs follow the punch.
      const piston=joint(forearm,[shift,-.095,-width*.81],({cylinder})=>{
        for(const [y0,y1,r,color] of [[.06,-.12,.039,carbon],[.059,.037,.044,trim],[-.09,-.155,.032,titanium],[-.151,-.172,.038,steel]]) {
          cylinder(color,[0,y0,0],[0,y1,0],r,r,28);
        }
        for(let i=0;i<6;i++)cylinder(brass,[0,-i*.014,0],[0,-i*.014-.004,0],.041);
      });
      actuators.push(({punch})=>{piston.position.y=-.095-.071*punch;});
    }
    if(name==="redsnapper") {
      // Each pincer has a base hinge and a counter-rotating distal phalanx.
      for(const side of [-1,1]) {
        const grip=joint(hand,[side*.064,.037,0],({hinge,cylinder})=>{
          hinge(0,0,0,.034,side);
          cylinder(plate,[0,0,0],[side*.052,-.153,-.024],.031,.023);
          cylinder(steel,[0,.009,-.028],[side*.049,-.15,-.05],.008);
        });
        const tip=joint(grip,[side*.052,-.153,-.024],({cylinder,hinge})=>{
          hinge(0,0,0,.023,side);
          cylinder(trim,[0,0,0],[-side*.075,-.13,-.023],.021,.005);
        });
        actuators.push(({open,punch})=>{
          grip.rotation.z=side*(.3*open-.22*punch);
          tip.rotation.z=side*(.43*open-.24-.37*punch);
        });
      }
    }
    if (airframes[name]) {
      // Airfoil vanes pivot around machined roots. An inboard track carries
      // the cooling line, and a second axis feathers the tip under braking.
      const [count,length,sweep]=airframes[name];
      for(let i=0;i<count;i++) {
        const l=length*(1-i*.155);
        const vane=joint(torso,[s*.153,.266-i*.058,.171+i*.022],({patch,hinge,cylinder})=>{
          hinge(0,0,0,.04,s);
          cylinder(steel,[0,0,0],[0,l*.78,.068],.024,.006);
          const surface=(u,v,h)=>{
            const chord=(.017+.088*Math.sin(Math.PI*v**.64)**.85)*(1-.66*v);
            const camber=.015*Math.sin(Math.PI*u)*Math.sin(Math.PI*v)**.45;
            return [(u-.5)*chord,l*v,.02+v*v*.142+camber*h];
          };
          for(const side of [1,-1])patch(8,24,plate,(u,v)=>surface(u,v,side));
          for(const [start,color] of [[.08,trim],[.16,light],[.84,steel]]) {
            patch(2,24,color,(u,v)=>surface(start+u*.045,v,1.13));
          }
        });
        actuators.push(({open,brake,turn})=>{
          vane.rotation.z=-s*lerp(2.93-i*.13,sweep+i*.42,open);
          vane.rotation.x=.14+.38*brake+.12*s*turn;
          vane.rotation.y=s*(.21+.66*brake);
        });
      }
    }
    if (heavy) {
      // The upper rim stays open at the neck. The outer plates telescope
      // independently above the deltoid as the shoulder lifts.
      const x=s*.07;
      shoulder.hinge(x+s*.147,-.023,.018,.063,s);
      shoulder.casing(carbon,[[-.083,.137,.126,x,0],[-.045,.153,.151,x,0],[.041,.136,.136,x,0],
        [.083,.103,.112,x,0],[.111,.042,.061,x,0],[.112,.004,.004,x,0]]);
      for(let i=0;i<2;i++) {
        const panel=joint(arm,[x,.012-i*.045,0],({casing,patch,cylinder})=>{
          const r=.17-i*.012;
          casing(i===1?steel:plate,[[-.072,r*.95,r*.97],[-.064,r,r],[-.012,r,r*.99],[.066,r*.76,r*.85],[.111,r*.39,r*.5],[.118,.043,.06]],
            {axis:s*1.22,arc:1.54,lip:.008,cut:.046});
          const slash=(u,v,k)=>[s*(.026+.083*u),.008+.023*u+.007*v+.015*k,-.16+.006*k+.051*u**2];
          for(let k=0;k<4;k++)patch(8,2,i===0?carbon:trim,(u,v)=>slash(u,v,k));
          for(let k=0;k<5;k++) {
            const angle=.11+k*.36;
            const end=[s*.171*Math.sin(angle),-.051,-.171*Math.cos(angle)];
            cylinder(titanium,end,[end[0]*1.044,end[1],end[2]*1.044],.004);
          }
        });
        actuators.push(({open,punch,deploy})=>{
          panel.rotation.z=-s*((.12+.08*i)*open+.12*punch);
          panel.position.x=x+s*(.01*open+.022*(1-deploy));
          panel.position.y=.012-i*.045+.014*open;
        });
      }
      // A knuckle rail follows the actual glove, staying separate from the
      // wrist sleeve as the palm rotates to aim the projector.
      joint(hand,[s*.072,-.026,.012],({casing,hinge})=>{
        casing(plate,[[-.085,.067,.069],[-.041,.073,.085],[.006,.071,.083],[.034,.062,.057]],
          {axis:s*1.55,arc:1.38,count:3,lip:.007,cut:.021});
        hinge(s*.064,-.008,0,.026,s);
      });
      const shin=s*.033;
      leg.hinge(shin+s*.08,-.016,0,.049,s);
      leg.casing(trim,[[-.135,.018,.109,shin,0],[-.07,.074,.122,shin,0],[.008,.077,.111,shin,0],[.038,.067,.093,shin,0]],
        {arc:1.03,lip:.009,cut:.059});
      leg.casing(steel,[[-.279,.066,.091,shin,0],[-.161,.091,.116,shin,0],[-.053,.074,.098,shin,0]],
        {axis:s*1.53,arc:1.03,lip:.006,cut:.046});
      // Two anchors on different bones drive an extensible strut. Its barrel
      // and rod pivot independently, keeping the joint attached through a kick.
      const foot=socket(prefix+"foot","Ankle"+key);
      const a=[s*.119,-.124,.038],b=[s*.093,.014,-.032];
      leg.cylinder(steel,[s*.042,a[1],a[2]],a,.028,.024);
      leg.hinge(...a,.025,s);
      const barrel=joint(calf,a,({cylinder})=>{
        cylinder(carbon,[0,0,0],[0,-.129,0],.017);
        cylinder(steel,[0,-.024,0],[0,-.114,0],.018);
        cylinder(brass,[0,-.113,0],[0,-.126,0],.019);
      });
      joint(foot,[0,0,0],({cylinder,hinge})=>{
        cylinder(plate,[s*.026,b[1],b[2]],b,.038,.022);
        hinge(...b,.023,s);
      });
      const ram=joint(foot,b,({cylinder})=>cylinder(titanium,[0,0,0],[0,1,0],.009));
      const down=new T.Vector3(0,-1,0), up=new T.Vector3(0,1,0), target=new T.Vector3();
      actuators.push(()=>{
        calf.worldToLocal(ram.getWorldPosition(target)).sub(barrel.position);
        const length=target.length();
        if (length<.001)return;
        barrel.quaternion.setFromUnitVectors(down,target.normalize());
        foot.worldToLocal(barrel.getWorldPosition(target)).sub(ram.position);
        ram.quaternion.setFromUnitVectors(up,target.normalize());
        ram.scale.y=Math.max(.01,length-.103);
      });
      const thigh=socket(prefix+"thigh","Thigh"+key);
      joint(thigh,[shin,0,0],({casing})=>{
        casing(plate,[[-.336,.09,.125],[-.269,.131,.146],[-.163,.154,.167],[-.087,.149,.152]],
          {axis:s*1.4,arc:.81,count:2,cut:.082,lip:.009});
      });
    }
    shoulder.finish();bracer.finish();leg.finish();
  }
  if (heavy) {
    const waist=tooling(mid,material);
    waist.casing(steel,[[-.018,.192,.151],[.002,.203,.16],[.044,.203,.16],[.063,.183,.14]],
      {count:10,cut:.013,lip:.007});
    waist.finish();
  }
  if(heavy||name==="heartbreaker"||name==="bones"||name==="midas") {
    const depth=name==="igor"?.271:heavy?.228:.157;
    for(const side of [-1,1]) {
      const seams=name==="bones"?5:3;
      // Articulated vents fan around the sternum, with feathered outer seals.
      for(let i=0;i<seams;i++) {
        const y=.322-i*.027;
        const leaf=joint(torso,[side*(heavy?.116:.083),y,-(heavy?.171:.122)],({patch})=>{
          const length=heavy?.164:.127;
          const point=(u,v,d)=>[side*length*u, .044*u-.014*u*u+v*.031,
            d+.119*u*u-.029-.021*Math.sin(v*Math.PI)+.009*i];
          patch(16,6,i===0?trim:plate,(u,v)=>point(u,v,0));
          patch(16,2,steel,(u,v)=>point(u,.11+v*.083,-.002));
          patch(16,2,light,(u,v)=>point(u*.8,.3+v*.057,-.002));
        });
        actuators.push(({open,charge})=>{
          leaf.rotation.x=-.22-.52*open-i*.11*charge;
          leaf.rotation.z=side*(.14*open+.13*charge);
          leaf.position.z=-(heavy?.171:.122)-.018*charge;
        });
      }
    }
    if (heavy||name==="heartbreaker") {
      const outer=heavy?.121:.092, y=name==="igor"?.288:heavy?.25:.275;
      for (const [start,end,r1,r2,color] of [[.07,.024,1.31,1.16,plate],[.024,.01,1.16,1.11,steel],
        [.01,.002,1.11,1.084,trim],[.002,-.012,1.084,.99,carbon],[-.012,-.018,.99,.928,titanium]]) {
        shell.cylinder(color,[0,y,-depth+start],[0,y,-depth+end],outer*r1,outer*r2,48);
      }
      for(let i=0;i<12;i++) {
        const a=i*TAU/12;
        const x=Math.cos(a)*outer,v=Math.sin(a)*outer;
        shell.cylinder(steel,[x*1.18,y+v*1.18,-depth+.025],[x*.99,y+v*.99,-depth-.011],.009,.005);
      }
    }
  }
  shell.finish();

  // Use the actual turbine, split air brake, shoulder laminate and radial
  // gauntlet meshes from the private pilot's Ascent loadout.
  const drive=fitDrive(rig), laminate=fitShell(rig), emitter=fitEmitters(rig);
  const jets=["L","R"].map(id=>torso.getObjectByName("Drive"+id));
  for (const jet of jets) {
    jet.position.y=.29;
    jet.position.z=heavy?.26:.187;
    jet.scale.multiplyScalar(heavy?1.62:1.27);
  }
  for (const id of ["L","R"]) {
    const shoulder=rig["UpperArm"+id].getObjectByName("Shoulder shell");
    shoulder.scale.multiplyScalar(heavy?1.24:.94);
    rig["Forearm"+id].getObjectByName("Emitter"+id).scale.multiplyScalar(heavy?1.5:.93);
  }
  function update({deploy,t,air,aim,thrust=0,combat,surge,weapon,travel,inspection,apart}) {
    kit.visible=deploy>.1 && apart<.45;
    if(!kit.visible)return;
    const punch=Math.max(aim,combat?.block?.5:0);
    const charge=Math.min(1,Math.max(surge,weapon?.open||0));
    const brake=travel.brake||0;
    const open=deploy*Math.max(air?.88:.14,brake,charge,inspection||0);
    const load={deploy,open,punch,charge,brake,turn:travel.bank||0};
    for(const {anchor,bone,inverse} of mounts)anchor.matrix.multiplyMatrices(bone.matrixWorld,inverse);
    kit.updateMatrixWorld(true);
    for(const step of actuators)step(load);
    drive(deploy>.6?driveSet:-1,thrust*100,Math.max(brake,open*.56),t*.001);
    laminate(deploy>.65?shoulderSet:0,charge>.4,t*.001);
    emitter(deploy>.57&&!heavy?(weapon?.open?weapon.code:cuffSet):-1);
  }
  return {kit,update};
}
