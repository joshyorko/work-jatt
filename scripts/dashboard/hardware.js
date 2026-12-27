// Accessories live in the neutral pilot frame, in metres. Bake their triangles
// into each bone's local coordinates once, then let the flight skeleton drive them.
import * as T from "./three.module.min.js";

const steel=[.14,.17,.21], carbon=[.018,.023,.035];
const smooth=T.MathUtils.smoothstep;
const polar=(a,r)=>Math.sign(a)*Math.pow(Math.abs(a),r);

function shell(target) {
  const positions=[], colors=[], indices=[];
  // A loft through chamfered sections. The optional rake pushes the leading
  // edge down, while the offset sweeps fairings back from the airflow.
  function loft(x,y,z,w,h,d,color,{tilt=0,sweep=0,rake=0,top=.76,foot=.65,shape=.64}={}) {
    // Closely spaced edge loops keep the hard panel creases between rolled edges.
    const rings=[[.5,.001],[.5,top*.86],[.494,top*.92],[.46,top],[.262,.993],
      [.23,1],[.20,.994],[-.27,foot+.09],[-.30,foot+.08],[-.46,foot],[-.493,foot*.88],[-.5,foot*.81],[-.5,.001]];
    const segments=w>.09?32:16, start=positions.length/3;
    for (const [j,[v,r]] of rings.entries()) {
      for (let i=0;i<segments;i++) {
        const a=i*Math.PI*2/segments, u=polar(Math.cos(a),shape), f=polar(Math.sin(a),shape);
        const dx=w*r*u, dy=v*h+rake*Math.min(0,f)*r;
        positions.push(x+dx*Math.cos(tilt)-dy*Math.sin(tilt),y+dy*Math.cos(tilt)+dx*Math.sin(tilt),z+d*r*f+sweep*v);
        colors.push(...color);
        if (j) {
          const k=start+j*segments+i, n=start+j*segments+(i+1)%segments;
          indices.push(k-segments,n-segments,n,k-segments,n,k);
        }
      }
    }
  }
  function finish(material,bone,launch) {
    if (!positions.length) return;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,material);
    mesh.castShadow=mesh.receiveShadow=true;
    target.add(mesh);
    return {mesh,bone,bind:bone.matrixWorld.clone().invert(),launch};
  }
  return {loft,finish};
}

export function hardware(bones,material,profile,name) {
  const kit=new T.Group(), mounts=[];
  const {plate,trim,light}=profile;
  const heavy=name==="hulkbuster" || name==="igor";
  function mount(bone,offset,build) {
    const group=shell(kit);
    build(group.loft);
    const link=group.finish(material,bone,offset);
    if (link) mounts.push(link);
  }
  const chest=bones.spine3, origin=new T.Vector3().setFromMatrixPosition(chest.matrixWorld);
  mount(chest,[0,1.4,.8],add=>{
    const y=origin.y+.064;
    for (const side of [-1,1]) {
      const x=side*.145;
      if (heavy) {
        add(x,y,.02,.185,.46,.245,carbon,{foot:.62});
        add(x,y+.075,-.06,.175,.31,.225,plate,{tilt:-side*.17,rake:.055});
        add(x,y+.132,-.115,.165,.115,.18,trim,{tilt:-side*.2});
        add(x,y+.072,-.263,.104,.045,.03,steel,{tilt:-side*.22});
        add(x,y+.075,-.288,.074,.012,.009,light,{tilt:-side*.22});
        add(side*.19,y+.16,.14,.136,.35,.15,steel,{sweep:.095});
        for(let i=0;i<3;i++) add(side*.096,y-.118-i*.061,-.032,.108,.096,.17,i===1?trim:plate,{tilt:-side*.25});
      }
      if (["gemini","friday","shotgun","silver","jarvis"].includes(name)) {
        const span={gemini:.54,friday:.39,shotgun:.73,silver:.86,jarvis:.46}[name];
        const tilt={gemini:.2,friday:1,shotgun:.41,silver:.88,jarvis:.52}[name];
        const w=name==="gemini"?.105:.054;
        add(x,y,.14,.075,.34,.095,carbon);
        for (let j=0;j<(name==="silver"?3:2);j++) {
          const length=span*(1-j*.17), a=tilt+j*.48;
          const cx=side*(.14+Math.sin(a)*length*.47),cy=y+Math.cos(a)*length*.47;
          add(cx,cy,.18+j*.026,w,length,.061,j?trim:plate,{tilt:-side*a,sweep:.27,top:.18});
          add(cx,cy,.125+j*.026,w*.24,length*.76,.022,light,{tilt:-side*a,sweep:.21});
        }
      }
      if (name==="heartbreaker" || name==="midas" || name==="bones") {
        const count=name==="bones"?5:3;
        for(let j=0;j<count;j++) {
          const dx=side*(.157-j*.009), dy=y+.072-j*.065;
          add(dx,dy,-.052,.096,.085,.132,j%2?trim:plate,{tilt:-side*.41,rake:.027});
        }
      }
    }
    if (heavy || name==="heartbreaker") {
      // Support the emitter behind the lens, leaving the aperture clear.
      add(0,y+.014,heavy?-.216:-.135,.114,.214,.077,steel,{shape:1});
    }
  });
  if (heavy) mount(bones.pelvis,[0,-.33,.53],add=>{
    add(0,1.064,.01,.216,.337,.175,carbon);
    add(0,1.042,-.043,.223,.087,.174,steel,{foot:.89,top:.95});
    add(0,1.055,-.202,.072,.072,.028,trim);
    for (const side of [-1,1]) {
      for(let j=0;j<3;j++) {
        add(side*.093,1.199-j*.046,-.072,.104,.061,.133,j===1?steel:plate,{tilt:-side*.22});
      }
      add(side*.118,.981,-.068,.108,.128,.127,plate,{tilt:side*.24});
      add(side*.14,1.062,-.17,.04,.042,.028,carbon);
    }
  });
  for (const side of [-1,1]) {
    const key=side===1?"r":"l";
    const shoulder=bones[key+"upperarm"], elbow=bones[key+"forearm"], knee=bones[key+"calf"];
    const at=new T.Vector3().setFromMatrixPosition(shoulder.matrixWorld);
    const hammer=name==="striker", claw=name==="redsnapper";
    mount(shoulder,[side*1.18,.74,.25],add=>{
      const w=heavy?.205:hammer?.125:.096;
      const x=at.x+side*(heavy?.118:.031), y=at.y;
      if (heavy) {
        add(x,y-.095,0,w*.85,.43,.166,carbon);
        add(x,y-.206,0,w*.78,.18,.171,steel);
        for(const k of [-1,1]) add(x+side*.072*k,y-.18,-.146,.033,.22,.034,trim);
        add(x,y-.21,-.145,.051,.236,.033,plate);
      }
      add(x,y+.02,0,w,w*1.62,w*1.12,plate,{tilt:side*.29,rake:.037,top:.57,foot:.91});
      add(x+side*w*.18,y-w*.51,0,w*.9,w*.28,w,trim,{tilt:side*.29});
      if (heavy) {
        for(let j=0;j<3;j++) add(x+side*.035,y+.049-j*.032,-.208,.078,.021,.018,carbon);
        add(x+side*.008,y+.134,-.005,.138,.082,.15,plate,{tilt:side*.24});
        add(x+side*.146,y+.014,.005,.052,.187,.135,carbon,{tilt:side*.18});
        add(x+side*.161,y+.016,.004,.056,.145,.097,plate,{tilt:side*.18});
        add(x+side*.13,y+.012,-.082,.044,.135,.11,trim,{tilt:side*.21});
      }
    });
    const arm=new T.Vector3().setFromMatrixPosition(elbow.matrixWorld);
    mount(elbow,[side*1.2,-.37,-.8],add=>{
      const w=heavy?.167:hammer?.131:claw?.089:.072;
      const x=arm.x+side*(heavy?.075:.026), y=arm.y-.13;
      add(x,y,0,w,.31,w*1.07,plate,{top:.91,foot:.74,rake:.025});
      add(x,y+.107,0,w*1.025,.045,w*1.09,trim,{foot:1,top:1});
      add(x,y-.124,0,w*.85,.053,w*.95,steel);
      add(x,y,-w,w*.31,.15,.022,carbon);
      add(x,y,-w-.013,w*.12,.114,.016,light);
      if (hammer || heavy) {
        add(x,y-.22,-.025,w*.89,.212,w*.99,steel);
        for(let i=-1;i<=1;i++) add(x+i*w*.48,y-.245,-w*.92,w*.25,.137,.066,plate);
        for(let i of [-1,1]) add(x+i*w*.8,y,-.074,.033,.3,.045,trim);
      }
      if (claw) for (const dir of [-1,1]) {
        add(x+dir*.082,y-.222,0,.038,.29,.043,trim,{tilt:dir*.19});
        add(x+dir*.082,y-.41,0,.022,.174,.035,plate,{tilt:-dir*.42,foot:.16});
      }
    });
    const leg=new T.Vector3().setFromMatrixPosition(knee.matrixWorld);
    mount(knee,[side*.58,-1.14,.4],add=>{
      const x=leg.x+side*(heavy?.042:.01),y=leg.y-.182,w=heavy?.138:.078;
      if (heavy) {
        add(x,y,0,w,.45,.152,steel);
        add(x,y,-.051,w*.98,.416,.144,plate,{rake:.036});
        add(x,y+.173,-.115,.108,.19,.093,trim,{foot:.34});
        add(x,y-.014,-.17,.049,.307,.031,trim,{foot:.21});
        add(x+side*.073,y,-.114,.034,.303,.036,steel);
        add(x,y-.133,-.024,.138,.066,.15,carbon);
        for (const k of [-1,1]) add(x+k*.103,y,.068,.021,.319,.044,trim);
      } else {
        add(x+side*.05,y,.035,w*.54,.33,w,plate,{top:.68,foot:.36,sweep:.097});
        add(x+side*.054,y-.085,.028,.029,.11,.05,trim);
      }
    });
    if (heavy) {
      const boot=bones[key+"foot"], sole=new T.Vector3().setFromMatrixPosition(boot.matrixWorld);
      mount(boot,[side*.15,-.78,-.66],add=>{
        const x=sole.x+side*.037;
        add(x,.042,-.056,.135,.095,.209,steel,{foot:.98,top:.84});
        add(x,.111,-.058,.134,.142,.194,plate,{top:.74,foot:1});
        add(x,.082,-.191,.124,.084,.097,plate,{top:.9,foot:.93});
        add(x,.13,-.185,.094,.025,.057,trim);
      });
      const hip=bones[key+"thigh"], thigh=new T.Vector3().setFromMatrixPosition(hip.matrixWorld);
      mount(hip,[side*.94,.25,.88],add=>{
        const x=thigh.x+side*.043,y=thigh.y-.17;
        add(x,y,0,.15,.4,.168,steel);
        add(x+side*.04,y,-.032,.13,.33,.16,plate,{tilt:side*-.18});
        add(x+side*.068,y,-.174,.043,.23,.025,trim);
        add(x-side*.056,y-.043,-.146,.048,.2,.029,plate);
        add(x,y-.166,-.023,.127,.081,.151,carbon);
      });
    }
  }
  const matrix=new T.Matrix4(),offset=new T.Vector3();
  function update(deploy) {
    for (const {mesh,bone,bind,launch} of mounts) {
      matrix.multiplyMatrices(bone.matrixWorld,bind);
      matrix.decompose(mesh.position,mesh.quaternion,mesh.scale);
      const travel=1-smooth(deploy,Math.abs(launch[1])*.26,Math.abs(launch[1])*.26+.61);
      mesh.position.addScaledVector(offset.fromArray(launch),travel*travel);
      mesh.rotateY(launch[0]*travel*.6);
    }
  }
  return {kit,update};
}
