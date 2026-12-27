// Neutral pilot coordinates, in metres. Build one set of indexed surfaces per
// finish, then link it to the moving head or thorax after the IK solve.
import * as T from "./three.module.min.js";

const black=[.009,.014,.023], steel=[.19,.23,.28], silver=[.64,.69,.74];
const tau=Math.PI*2;
const {smoothstep,lerp}=T.MathUtils;

function panels() {
  const positions=[],colors=[],indices=[];
  function surface(uSteps,vSteps,point,color) {
    const base=positions.length/3, stride=uSteps+1;
    for (let j=0;j<=vSteps;j++) for (let i=0;i<=uSteps;i++) {
      positions.push(...point(i/uSteps,j/vSteps));
      colors.push(...color);
      if (!i||!j) continue;
      const k=base+j*stride+i;
      indices.push(k-stride-1,k-stride,k,k-stride-1,k,k-1);
    }
  }
  function mesh(material) {
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return new T.Mesh(geometry,material);
  }
  return {surface,mesh};
}

// Keep the imported helmet and its moving face completely visible. All offsets
// are relative to the two Ascent head meshes in the neutral pose.
function helmet(name,{plate,trim,light},mark42,metal,glow) {
  const hull=panels(),lamps=panels();
  const heavy=name==="hulkbuster"||name==="igor", sideWidth=heavy?.107:.09;
  const y0=mark42?1.784:1.793;
  for(const side of [-1,1]) {
    const ear=(r,depth,color,part=hull)=>{
      part.surface(32,5,(u,v)=>{
        const a=tau*u, radius=v*r;
        return [side*(sideWidth+depth-.006*v**7),y0+radius*Math.cos(a),.021+radius*Math.sin(a)];
      },color);
    };
    const r=heavy?.058:name==="gemini"?.05:.037;
    ear(r,0,black); ear(r*.91,.004,trim); ear(r*.81,.008,steel);
    ear(r*.7,.011,plate); ear(r*.35,.012,black); ear(r*.19,.014,light,lamps);

    // Low-profile metal strips following the crown and jaw. A recessed
    // centre crease separates each guard from the stock enamel underneath.
    function strip(points,width,color,part=hull) {
      const end=points.length-1;
      part.surface(8,end*4,(u,v)=>{
        const k=Math.min(Math.floor(v*end),end-1), t=v*end-k;
        const [x,y,z]=points[k].map((a,i)=>lerp(a,points[k+1][i],t));
        const bevel=Math.min(1,u*7,(1-u)*7)*Math.sin(Math.PI*v)**.26;
        return [side*(x+.006*bevel),y+(u-.5)*width*bevel,z];
      },color);
    }
    const cheek=[[.09,1.79,.014],[.078,1.747,-.033],[.061,1.714,-.054],[.038,1.696,-.059]];
    const brow=[[.04,1.893,-.054],[.068,1.872,-.049],[.083,1.829,-.04],[.09,1.806,.019]];
    const rear=[[.091,1.787,.015],[.088,1.819,.087],[.049,1.852,.13]];
    const crown=[[.03,1.875,-.078],[.041,1.899,-.04],[.045,1.904,.026],[.066,1.864,.073]];
    switch(name) {
      case "hulkbuster":
        strip(cheek,.064,trim);strip(brow,.059,plate);strip(rear,.079,plate);
        strip([[.116,1.773,.077],[.125,1.721,-.005],[.1,1.679,-.082],[.037,1.658,-.128]],.069,plate);
        break;
      case "igor":
        strip(cheek,.05,steel);strip(rear,.09,plate);strip(crown,.035,trim);
        strip([[.114,1.724,-.047],[.122,1.791,.012],[.103,1.879,.069],[.075,1.921,.064]],.053,plate);
        break;
      case "silver": strip(brow,.017,silver);strip(rear,.031,trim);break;
      case "gemini": strip(cheek,.036,plate);strip(rear,.074,plate);strip(brow,.031,trim);break;
      case "striker": strip(brow,.043,trim);strip(cheek,.049,plate);break;
      case "bones": strip(crown,.019,trim);strip(cheek,.013,silver);strip(rear,.018,steel);break;
      case "midas": strip(crown,.034,plate);strip(brow,.021,plate);break;
      case "shotgun": strip(rear,.029,plate);strip(crown,.014,steel);break;
      case "redsnapper": strip(cheek,.047,plate);strip(rear,.026,trim);break;
      case "heartbreaker": strip(cheek,.03,trim);strip(crown,.028,plate);break;
      case "friday": strip(brow,.015,trim);strip(rear,.038,plate);break;
      case "jarvis": strip(crown,.012,silver);strip(rear,.023,plate);break;
    }
  }
  const group=new T.Group();
  group.add(hull.mesh(metal),lamps.mesh(glow));
  return group;
}

// The two breastplates have different slopes and cutouts. Recess a lens
// behind a segmented bezel, then mount that assembly on the actual spine.
function reactor(name,profile,mark42,metal,glow) {
  const heavy=name==="hulkbuster"||name==="igor", cannon=name==="heartbreaker";
  const tri=!mark42 && !heavy && !cannon && !["bones","friday"].includes(name);
  const radius=heavy?.094:cannon?.08:tri?.056:.056;
  const group=new T.Group(), housing=panels(), energy=panels();
  const c=profile.light, trim=profile.trim||[.78,.48,.18];
  const segments=tri?12:cannon?18:heavy?10:16;
  function channel(inner,outer,z,color,lamp=false,steps=1,margin=0) {
    for (let j=0;j<steps;j++) {
      (lamp?energy:housing).surface(steps===1?96:8,4,(u,v)=>{
        const a=tau*(j+margin+u*(1-2*margin))/steps;
        const k=tri?1+.195*Math.sin(3*a)-.028*Math.cos(6*a):1;
        const r=radius*lerp(inner,outer,v)*k;
        const lip=Math.sin(Math.PI*v)*(lamp?.0006:.002);
        return [Math.cos(a)*r,Math.sin(a)*r,z-lip];
      },color);
    }
  }
  channel(0,1.08,0,black);
  channel(.935,1.06,-.002,steel);
  channel(.80,.94,-.004,trim,false,tri?3:8,.023);
  channel(.73,.78,-.005,c,true);
  channel(.49,.69,-.005,steel,false,segments,.11);
  channel(.52,.63,-.008,c,true,segments,.23);
  channel(.34,.475,-.008,black);
  channel(.32,.4,-.010,c,true);
  channel(0,.30,-.012,[1,1,1],true);
  group.add(housing.mesh(metal),energy.mesh(glow));
  group.position.set(0,name==="igor"?1.488:heavy?1.427:cannon?1.451:mark42?1.491:1.456,
    name==="igor"?-.28:heavy?-.237:cannon?-.177:mark42?-.177:-.148);
  group.rotation.x=heavy||cannon?.06:mark42?.258:.39;
  return group;
}

export function detailKit(name,profile,mark42,metal) {
  const glow=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
  const mask=name.startsWith("mk")?null:helmet(name,profile,mark42,metal,glow);
  const core=reactor(name,profile,mark42,metal,glow);
  const carrier=new T.Group();
  carrier.add(core);
  const kit=new T.Group();
  kit.add(carrier);
  if (mask) kit.add(mask);
  const direction=new T.Vector3();
  function update(head,spine,{power:level,surge,t,deploy,apart}) {
    if (mask) {
      head.decompose(mask.position,mask.quaternion,mask.scale);
      mask.visible=deploy>.22 && apart<.45;
      mask.position.y+=(1-smoothstep(deploy,.22,1))*.016;
    }
    spine.decompose(carrier.position,carrier.quaternion,carrier.scale);
    const load=level*(1+.08*Math.sin(t*.005)+surge*1.8);
    glow.visible=apart<.66;
    glow.color.setScalar(.22+load*.95);
    const shell=name==="hulkbuster"||name==="igor"||name==="heartbreaker";
    if(shell)core.position.z=lerp(mark42?-.177:-.148,name==="heartbreaker"?-.177:mark42?-.28:-.237,smoothstep(deploy,0,.62));
    carrier.updateMatrixWorld(true);
    const center=new T.Vector3(0,0,-.012).applyMatrix4(core.matrixWorld);
    direction.set(0,0,-1).transformDirection(core.matrixWorld);
    return {center,intensity:load*smoothstep(direction.z,.04,.62)*(1-smoothstep(apart,.12,.34))};
  }
  return {kit,update};
}
