import {MathUtils,Vector3} from "./three.module.min.js";

export function randomSource(seed) {
  return ()=> (seed=seed*16807%2147483647)/2147483647;
}

function terrain(x,z) {
  const r=Math.hypot(x,z);
  if(r<1070 || r>3260)return 0;
  const edge=MathUtils.smoothstep(r,1070,1680)*(1-MathUtils.smoothstep(r,2560,3260));
  const peak=Math.sin(x*.0033+Math.sin(z*.004))*Math.cos(z*.0031-x*.002);
  const ridge=Math.pow(Math.abs(peak),1.7);
  const fold=Math.sin(x*.012+z*.015+Math.sin(z*.014)*1.5);
  const outcrop=42+265*ridge+18*fold+16*Math.sin(z*.043+x*.013)+6*Math.cos(z*.083-x*.175);
  return Math.max(0,edge*outcrop-24);
}

function coastline() {
  const width=6600,segments=360,stride=segments+1,step=width/segments;
  const heights=new Float32Array(stride*stride);
  for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++){
    const v=terrain(i*step-width/2,j*step-width/2);
    heights[j*stride+i]=v>0?v:-5;
  }
  // Match the two triangles in each rendered cell, including near the shore.
  function height(x,z){
    const u=(x+width/2)/step,v=(z+width/2)/step;
    if(u<0||v<0||u>=segments||v>=segments)return 0;
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*stride+i;
    const p=heights[k],q=heights[k+1],r=heights[k+stride],s=heights[k+stride+1];
    return Math.max(0,a+b<1?p+a*(q-p)+b*(r-p):s+(1-a)*(r-s)+(1-b)*(q-s));
  }
  return {heights,width,segments,height};
}

export function harbor(seed=6327,colliders) {
  const random=randomSource(seed),coast=coastline();
  const solids=[],lots=[],bridges=[],pads=[],cells=new Map(),bounds=[];
  const cell=x=>Math.floor(x/72);
  function add(x,z,w,d,bottom,top,kind,style=0,conditional=false) {
    const shape={x,z,w,d,bottom,top,kind,style};
    if(kind!=='collision')solids.push(shape);
    const box={x1:x-w/2-.76,x2:x+w/2+.76,z1:z-d/2-.76,z2:z+d/2+.76,bottom,top,conditional};
    bounds.push(box);
    for(let i=cell(box.x1-10);i<=cell(box.x2+10);i++)for(let j=cell(box.z1-10);j<=cell(box.z2+10);j++){
      const id=i+10000*j;
      if(!cells.has(id))cells.set(id,[]);
      cells.get(id).push(box);
    }
    return shape;
  }
  const start=new Vector3(0,106,276);
  function tower(x,z,w,d,top,signature=false) {
    const style=random();
    const steps=signature?3:top>110?2:1;
    let base=3;
    for(let i=0;i<steps;i++){
      const y=i===steps-1?top:top*(i===0?.71:.88);
      add(x,z,w,d,base,y,"glass",style);
      base=y;w*=.79;d*=.8;
    }
    if(!signature && top>48 && random()>.26) {
      add(x-w*.14,z,w*.44,d*.52,top,top+3+random()*5,"roof",style);
    }
  }
  function lot(x,z,w,d,theme) {
    lots.push(add(x,z,w,d,-6,3,"land",theme));
  }
  const hall=!!colliders?.COL_STATION;
  if(!hall){lot(0,286,112,126,4);add(0,276,67,58,3,21,"glass",.2);}
  let sight=false,station=false,consoleDesk,lift,fitting;
  if(colliders){
    if(!hall)add(0,276,41,35,21,72,'glass',.02);
    for(const [id,{center:[x,y,z],half:[w,h,d],when}] of Object.entries(colliders)){
      const shape=add(x,276+z,w*2,d*2,106+y-h,106+y+h,'collision',0,when.split(' ')[0]);
      if(id.toLowerCase()==='col_console')consoleDesk=shape;
      if(id==='COL_STATION')fitting=shape;
      if(id==='COL_FLOOR_lift')lift=bounds.at(-1);
    }
  }else{
    add(0,276,46,40,21,103,"glass",.02);
    add(0,276,52,46,103,106,"deck");
    consoleDesk=add(8,263,4,1,106,107.3,"console");
    add(8,265,11,10,111,111.5,"lounge");
    for(const x of [2.7,13.3])add(x,265,.4,10,106,111,"lounge");
    add(8,260.2,11,.4,106,107,"lounge");
  }
  pads.push({x:0,z:276,y:106,label:"YORKO",radius:22});
  fitting??=add(5,266,1.64,.58,106,108.55,'collision');
  function enabled(box){
    return box.conditional==='sight'?sight:box.conditional==='station'?station:true;
  }

  const landmarks=[[-302,-234,226,"WEST"],[318,-528,195,"NORTH"],[512,473,128,"EAST"],[-386,614,166,"SOUTH"]];
  for(const [x,z,h,label] of landmarks){
    lot(x,z,107,103,2);
    tower(x,z,58,58,h,true);
    pads.push({x,z,y:h,label,radius:17});
  }
  for(let i=-8;i<=8;i++)for(let j=-9;j<=8;j++) {
    const x=i*117,z=j*117;
    const bank=112+Math.sin(j*.59+i*.12)*46;
    const round=Math.hypot(x/1050,z/1110);
    if(Math.abs(x)<bank+40||round>1+random()*.09||j===-1||j===5)continue;
    if(landmarks.some(([lx,lz])=>Math.abs(x-lx)<112 && Math.abs(z-lz)<112))continue;
    if(i===-5&&j>0 || j===-6&&i<0 || i===4&&j<-3)continue;
    const park=random()<.085;
    lot(x,z,117,117,park?3:1);
    if(park)continue;
    const center=Math.max(0,1-Math.hypot(Math.abs(x)-385,z+249)/710);
    const height=24+center*center*172+random()*28;
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const w=23+random()*17,d=23+random()*16;
      const top=Math.round((11+height*(.15+.85*random()**2))/3.6)*3.6;
      tower(x+sx*25,z+sz*25,w,d,top);
    }
  }
  for(const z of [-117,585]) {
    const high=z<0;
    const h=high?36:24;
    const span=high?350:280;
    bridges.push({z,h,span,high});
    add(0,z,1290,16,h-3,h,"bridge");
    for(const x of [-span/2,span/2]){
      for(const side of [-1,1])add(x,z+side*9,7,4,-2,h+72,"pylon");
      add(x,z,7,16,h+62,h+65,"pylon");
      add(x,z,8,17,-2,h,"pylon");
    }
    for(const side of [-1,1])for(let i=0;i<5;i++){
      const x=side*(span/2+80+i*93);
      add(x,z,5,12,-3,h,"pylon");
    }
  }

  const empty=[];
  const vicinity=p=>cells.get(cell(p.x)+10000*cell(p.z))||empty;
  function floorAt(x,z,feet){
    let level=coast.height(x,z)||null;
    for(const b of vicinity({x,z})){
      if(!enabled(b))continue;
      if(x>b.x1&&x<b.x2&&z>b.z1&&z<b.z2&&feet>=b.top-.001)level=Math.max(level??-Infinity,b.top);
    }
    return level;
  }
  function move(before,p,v,native=false) {
    let floor=coast.height(p.x,p.z);
    for(const b of vicinity(p)){
      if(!enabled(b))continue;
      if(p.x<=b.x1||p.x>=b.x2||p.z<=b.z1||p.z>=b.z2)continue;
      if(before.y>=b.top-.001){
        floor=Math.max(floor,b.top);
        continue;
      }
      if(before.y+1.87<=b.bottom+.001){
        if(p.y+1.87>b.bottom){p.y=b.bottom-1.87;v.y=Math.min(0,v.y);}
        continue;
      }
      if(before.x<=b.x1||before.x>=b.x2) {
        p.x=before.x<=b.x1?b.x1:b.x2;
        v.x=0;
      } else if(before.z<=b.z1||before.z>=b.z2) {
        p.z=before.z<=b.z1?b.z1:b.z2;
        v.z=0;
      }
    }
    const surface=floor===0?.93:floor;
    if(!native && p.y<surface){p.y=surface;v.y=Math.max(0,v.y);}
    return floor;
  }
  function clearance(origin,ray) {
    let fraction=ray.y<0?Math.min(1,(.25-origin.y)/ray.y):1;
    for(const b of vicinity(origin)){
      if(!enabled(b))continue;
      let near=0,far=fraction;
      for(const axis of ["x","y","z"]){
        const min=axis==="y"?b.bottom-.16:b[axis+1]+.31;
        const max=axis==="y"?b.top+.16:b[axis+2]-.31;
        if(Math.abs(ray[axis])<1e-7){
          if(origin[axis]<min||origin[axis]>max){far=-1;break;}
        }else{
          const t1=(min-origin[axis])/ray[axis],t2=(max-origin[axis])/ray[axis];
          near=Math.max(near,Math.min(t1,t2));
          far=Math.min(far,Math.max(t1,t2));
        }
      }
      if(far>=near && near>0)fraction=near;
    }
    for(let i=1;i<=8;i++){
      const t=i*fraction/8;
      if(origin.y+t*ray.y<.21+coast.height(origin.x+ray.x*t,origin.z+ray.z*t)){
        fraction=(i-1)*fraction/8;
        break;
      }
    }
    return Math.max(0,fraction);
  }
  function landed(pos){
    return pads.findIndex(p=>p.y===pos.y && Math.abs(p.x-pos.x)<=p.radius && Math.abs(p.z-pos.z)<=p.radius);
  }
  function canStand(pos){
    return landed(pos)>=0 && !vicinity(pos).some(b=>enabled(b) && pos.x>b.x1 && pos.x<b.x2 && pos.z>b.z1 && pos.z<b.z2 &&
      pos.y<b.top && pos.y+1.87>b.bottom);
  }
  const cruiseHeight=Math.max(...solids.map(s=>s.top))+8;
  return {start,move,clearance,coast,solids,lots,bridges,pads,consoleDesk,fitting,landed,canStand,cruiseHeight,
    floorAt,bounds,enabled,hall,customTower:!!colliders,setSight(active){sight=active;},
    setStation(active){station=active;},setLift(y){lift.bottom=y-.6;lift.top=y;}};
}
