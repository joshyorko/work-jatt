// Metres, floor at y=0. The roof lift is directly behind the arriving visitor.
export const entrance={x:0,z:4.65,yaw:0};
export const exit={x:0,z:6.45};

const limit=6.5, radius=.28;
const bound=v=>Math.max(-limit,Math.min(limit,v));
const inside=(b,x,z)=>b.left<x && x<b.right && b.back<z && z<b.front;

function walk(blocks,x,z,dx,dz) {
  x=bound(x);z=bound(z);
  // A layout switch can put a desk around the visitor. Find the closest clear
  // edge, including adjoining seats, before applying even a zero-length step.
  if(blocks.some(b=>inside(b,x,z))){
    let best=Infinity, point;
    for(const b of blocks)for(const [u,v] of [[b.left,z],[b.right,z],[x,b.back],[x,b.front]]){
      const d=Math.abs(u-x)+Math.abs(v-z);
      if(d<best && Math.abs(u)<=limit && Math.abs(v)<=limit && !blocks.some(a=>inside(a,u,v))){
        best=d;point=[u,v];
      }
    }
    [x,z]=point;
  }
  // Sweep the whole segment against the padded footprints. After contact only
  // one axis remains free, so a second sweep suffices to slide into a corner.
  for(let pass=0;pass<2;pass++){
    const wallX=Math.sign(dx)*limit,wallZ=Math.sign(dz)*limit;
    const stopX=dx?(wallX-x)/dx:Infinity,stopZ=dz?(wallZ-z)/dz:Infinity;
    let hitX=stopX<stopZ,edge=hitX?wallX:wallZ,time=Math.min(1,stopX,stopZ);
    for(const b of blocks){
      if((!dx && (x<=b.left||x>=b.right)) || (!dz && (z<=b.back||z>=b.front)))continue;
      const nearX=dx>0?b.left:b.right,nearZ=dz>0?b.back:b.front;
      const tx=dx?(nearX-x)/dx:-Infinity,tz=dz?(nearZ-z)/dz:-Infinity;
      const endX=dx?((dx>0?b.right:b.left)-x)/dx:Infinity;
      const endZ=dz?((dz>0?b.front:b.back)-z)/dz:Infinity;
      const start=Math.max(tx,tz);
      if(start>=0 && start<Math.min(time,endX,endZ)){
        time=start;hitX=tx>tz;edge=hitX?nearX:nearZ;
      }
    }
    if(time===1)return {x:bound(x+dx),z:bound(z+dz)};
    x=hitX?edge:x+dx*time;
    z=hitX?z+dz*time:edge;
    dx=hitX?0:dx*(1-time);
    dz=hitX?dz*(1-time):0;
  }
  return {x:bound(x),z:bound(z)};
}

const ink=0x152131,slate=0x304459,steel=0x718299,oak=0xc27b50,brass=0xe1a559;
const ice=0x75ebff,cream=0xffe2ac,mint=0x71ffcc,amber=0xffad54;
const sides=[-1,1];

// Batch by shape and finish. All instance matrices and colours are immutable;
// switching layouts only changes visibility and the active floor plan.
export function createInterior(T,layout) {
  const root=new T.Group(),owned=new Set();
  function own(resource){owned.add(resource);return resource;}
  const cube=own(new T.BoxGeometry()),drum=own(new T.CylinderGeometry(1,1,1,32));
  const leaf=own(new T.SphereGeometry(1,7,5)),ring=own(new T.TorusGeometry(1,.025,6,48));
  const finish=own(new T.MeshLambertMaterial());
  const light=own(new T.MeshBasicMaterial({toneMapped:false}));
  const sun=own(new T.DirectionalLight(0xffd09a,2.1));
  sun.position.set(4,5,-7);
  root.add(sun,own(new T.HemisphereLight(0xe1f3ff,0xb69aa1,2.25)));

  function build(name,furnish){
    const group=new T.Group(),batches=[],blocks=[];
    group.name=name;
    function block(x,z,w,d){
      blocks.push({left:x-w/2-radius,right:x+w/2+radius,back:z-d/2-radius,front:z+d/2+radius});
    }
    function shape(geometry,material){
      const parts=[];
      batches.push({parts,geometry,material});
      return (color,x,y,z,w,h,d,rz=0,rx=0,ry=0)=>{
        const matrix=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,"YXZ"));
        matrix.scale(new T.Vector3(w,h,d)).setPosition(x,y,z);
        parts.push({matrix,color});
      };
    }
    furnish({block,box:shape(cube,finish),glow:shape(cube,light),disc:shape(drum,finish),
      bulb:shape(drum,light),hoop:shape(ring,light),frond:shape(leaf,finish)});
    for(const {parts,geometry,material} of batches){
      if(!parts.length)continue;
      const mesh=own(new T.InstancedMesh(geometry,material,parts.length));
      parts.forEach(({matrix,color},i)=>{
        mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(color));
      });
      group.add(mesh);
    }
    root.add(group);
    return {group,blocks};
  }

  // A vertex-coloured sky encloses the wraparound windows, independent of the
  // host scene's background. Leave room for the dome (camera far >= 50 m).
  const sky=own(new T.SphereGeometry(38,40,48)),colors=[];
  const p=sky.attributes.position,peach=new T.Color(0xffad79),dusk=new T.Color(0x945e91),blue=new T.Color(0x172959);
  for(let i=0;i<p.count;i++){
    const h=Math.abs(p.getY(i));
    const color=peach.clone().lerp(dusk,Math.min(1,h/7)).lerp(blue,Math.min(1,h/19));
    colors.push(color.r,color.g,color.b);
  }
  sky.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  const dome=new T.Mesh(sky,own(new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,toneMapped:false})));
  dome.position.y=1;root.add(dome);

  const room=build("West",pavilion);
  const desks=build("studio",studio),table=build("briefing",briefing);
  let blocks;
  function setLayout(next){
    table.group.visible=next==="briefing";
    desks.group.visible=!table.group.visible;
    blocks=room.blocks.concat((table.group.visible?table:desks).blocks);
  }
  setLayout(layout);
  function dispose(){
    root.removeFromParent();root.clear();
    for(const item of owned)item.dispose();
    owned.clear();
  }
  return {root,move:(x,z,dx,dz)=>walk(blocks,x,z,dx,dz),setLayout,dispose};
}

function panorama({glow,bulb}){
  bulb(0xffefb3,2.5,4.6,-33,2.1,.1,2.1,0,Math.PI/2);
  glow(0x364969,0,-10,0,62,.2,62);
  // Two depths of stepped towers give the windows parallax along the walk.
  for(const far of [true,false])for(let i=-22;i<=22;i++){
    const angle=i*.105+(far?.05:0),r=(far?27:16)+Math.cos(i*7)*1.3;
    const x=Math.sin(angle)*r,z=-Math.cos(angle)*r;
    const top=.5+Math.sin(3.7*i+r)*2.5-(far?0:2)-(Math.abs(i)<3?2:0);
    const w=(far?2.4:1.3)+.5*Math.cos(i*2.4),wall=far?0x925d75:0x293853;
    glow(wall,x,(top-10)/2,z,w,10+top,w);
    glow(wall,x,top+.23,z,w*.65,.48,w*.65);
    if(far)continue;
    glow(0xff906c,x,top+.55,z,.09,.13,.09);
    for(let k=0;k<5;k++)glow(k%3?0x536482:0xe7a06b,x,top-.4-k*.76,z,w+.02,.07,w+.02);
  }
}

function pavilion(parts){
  const {box,glow,disc,frond,block}=parts;
  panorama(parts);
  box(ink,0,-.11,0,14.2,.2,14.2);
  for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)box(0x455467,i*2,-.05,j*2,1.985,.1,1.985);
  box(ink,0,4.3,0,14.2,.2,14.2);
  for(let i=-10;i<=10;i++)box(0x704533,i*.44,4.12,0,.22,.16,13.9);
  for(const s of sides){
    box(slate,s*5.8,4,0,2.4,.4,14);
    glow(cream,s*4.62,3.79,0,.075,.035,13.8);
    box(ink,s*7,.25,0,.22,.5,14);
    box(brass,s*6.96,.52,0,.28,.04,14);
    for(let i=-2;i<=2;i++)box(ink,s*6.95,2,i*2.7,.17,4,.11);
    for(const x of [2.55,5.25,6.92])box(ink,s*x,2,-6.95,.13,4,.24);
    // Fan palms in brass-banded planters.
    const x=s*5.7,z=-5.6;
    block(x,z,1.6,1.6);
    disc(ink,x,.012,z,.56,.024,.56);
    disc(ink,x,.43,z,.46,.86,.46);
    disc(brass,x,.78,z,.47,.06,.47);
    for(let i=0;i<11;i++){
      const a=2.4*i,r=.16+.038*i;
      frond([0x308b78,0x447962,0x6ba77a][i%3],x-r*Math.cos(a),1.63-r*.6,z+r*Math.sin(a),
        .16,1.05-r*.31,.075,r*1.54,0,a);
    }
  }
  box(ink,0,.25,-7,14,.5,.24);
  box(brass,0,.52,-6.96,14,.04,.31);
  box(slate,0,4,-7,14,.42,.46);
  glow(cream,0,3.79,-6.78,13.7,.04,.06);

  // Reading bench to the east, low library and vertical fins to the west.
  block(6.23,0,1.28,4.7);
  box(ink,6.23,.21,0,1.2,.4,4.68);
  box(0x157477,6.67,.85,0,.28,1.08,4.64);
  for(let i=-1;i<=1;i++)box(0x25938a,6.15,.49,i*1.54,1.02,.23,1.51);
  for(const s of sides)box(0xe38348,6.35,.88,s*1.66,.23,.62,.66,-.29);
  block(-6.4,0,1,5);
  box(ink,-6.54,1.93,0,.62,3.86,5);
  for(let i=-12;i<=12;i++)box(oak,-6.19,2,i*.2,.12,3.5,.074);
  for(const y of [.24,1.07,1.9,2.73]){
    box(oak,-6.15,y,0,.6,.072,5);
    glow(cream,-5.87,y-.042,0,.028,.015,4.94);
    if(y===2.73)continue;
    for(let i=0;i<26;i++){
      if(Math.sin(i*.4+y*6)>.36)continue;
      const h=.48+.12*Math.sin(i*7);
      box([slate,0xc75f43,brass,0x477e80,0xddd1ba][i%5],-6,y+.04+h/2,i*.18-2.26,.26,h,.158);
    }
  }
  // WEST in brass light above the shelves, facing +X.
  box(ink,-6.1,3.27,0,.12,.88,3.36);
  const stroke=(u,v,w,h,a=0)=>glow(cream,-6,3.27+v,-u,.04,h,w,0,a);
  for(let i=0;i<4;i++)stroke(-1.34+i*.19,0,.071,.56,i%2?-.34:.34);
  stroke(-.48,0,.067,.53);
  for(const y of [-.24,0,.24]){
    stroke(-.3,y,.4,.061);stroke(.34,y,.44,.061);
  }
  for(const s of sides)stroke(.34-s*.185,s*.12,.07,.26);
  stroke(1.08,0,.07,.54);stroke(1.08,.24,.56,.061);
  lift(parts);
}

function lift({box,glow}){
  box(slate,0,2.1,7.1,14.2,4.2,.2);
  box(ink,0,1.69,6.95,3.2,3.38,.2);
  for(const s of sides){
    for(let i=0;i<17;i++)box(oak,s*(2.4+i*.27),2.1,6.95,.17,4.2,.18);
    box(0x336263,s*.65,1.3,6.83,1.27,2.6,.1);
    glow(mint,s*1.36,1.36,6.77,.09,2.72,.08);
    glow(mint,s*1.36,.015,5.97,.055,.03,1.62);
    for(const k of sides)glow(mint,s*2,1.65+k*.14,6.83,.41,.08,.05,s*k*.8);
  }
  glow(mint,0,2.68,6.77,2.8,.08,.08);
  // Draw EXIT on the lift in visitor coordinates (screen right is world -X).
  const stroke=(x,y,w,h,a=0)=>glow(mint,-x,1.65+y,6.72,w,h,.024,a);
  stroke(-.84,0,.073,.54);
  for(const y of [-.235,0,.235])stroke(-.68,y,.35,.07);
  for(const s of sides)stroke(-.18,0,.08,.62,s*.6);
  stroke(.24,0,.079,.54);stroke(.66,0,.076,.54);stroke(.66,.235,.45,.07);
}

function chair({box,disc,block},x,z,color,side=0){
  block(x,z,.79,.79);
  disc(ink,x,.037,z,.39,.025,.39);
  disc(slate,x,.09,z,.33,.09,.33);
  disc(steel,x,.28,z,.082,.44,.082);
  box(color,x,.52,z,.73,.16,.73);
  box(color,x+side*.32,.87,z+(side?0:.32),side?.13:.73,.82,side?.73:.13);
}

function studio(parts){
  const {box,glow,block}=parts;
  for(const s of sides){
    const x=s*2.24;
    block(x,-.62,3,1.16);
    box(0x203747,x,.012,-.24,3.26,.024,2.96);
    box(oak,x,.83,-.62,3,.12,1.16);
    for(const k of sides){
      box(ink,x+k*1.23,.4,-.62,.21,.8,.99);
      box(ink,x+k*1.16,3.55,-.62,.03,1.14,.03);
    }
    box(ink,x,3,-.62,2.95,.12,.22);
    glow(ice,x,2.94,-.62,2.88,.045,.23);
    box(steel,x,1.11,-.95,.16,.44,.12);
    box(ink,x,1.66,-.93,2.46,1.12,.115);
    glow(0x0d3142,x,1.66,-.866,2.36,1.02,.018);
    glow(ice,x,2.08,-.85,2.18,.026,.016);
    for(let i=0;i<20;i++){
      const h=.12+.44*Math.abs(Math.sin(i*.43+s)*Math.cos(i*.19));
      glow(i%5?ice:cream,x-1.04+i*.062,1.31+h/2,-.85,.038,h,.016);
    }
    for(let i=0;i<8;i++){
      const w=.48+.25*Math.sin(i*3.7);
      glow(i%3?0x68abba:amber,x+.32+w/2,1.98-i*.09,-.85,w,.036,.016);
    }
    box(ink,x,.92,-.32,.92,.055,.31);
    for(let i=0;i<4;i++)box(steel,x,.952,-.41+i*.06,.78,.012,.032);
    chair(parts,x,.53,0x227c86);
  }
}

function briefing(parts){
  const {box,glow,disc,bulb,hoop,block}=parts;
  block(0,0,2.56,4.5);
  box(0x423441,0,.012,0,4.98,.024,4.98);
  box(ink,0,.42,0,1.38,.84,3.35);
  box(oak,0,.85,0,2.56,.15,3.6);
  for(const s of sides){
    disc(oak,0,.85,s*1.8,1.28,.15,.45);
    glow(amber,s*1.28,.84,0,.017,.032,3.59);
    for(const z of [-1.4,0,1.4]){
      chair(parts,s*1.8,z,0xb75136,s);
      box(ink,s*1.04,.944,z,.32,.036,.48);
      glow(cream,s*1.04,.965,z,.23,.011,.36);
    }
    box(brass,s*1.45,3.58,0,.026,1.1,.026);
    box(brass,0,3.69,s*1.18,.026,.94,.026);
  }
  hoop(cream,0,3.05,0,1.45,1.45,1.45,0,Math.PI/2);
  hoop(amber,0,3.24,0,1.18,1.18,1.18,0,Math.PI/2);
  // Illuminated scale model: two embankments and a central landmark.
  disc(ink,0,.98,0,.86,.11,1.56);
  bulb(0x10546a,0,1.04,0,.82,.023,1.51);
  for(let i=-3;i<=3;i++)for(const s of sides){
    const x=s*(.42+.1*Math.sin(i*2)),z=i*.34,h=.22+.54*Math.abs(Math.sin(5*i+s));
    glow(0x278cb0,x,1.05+h/2,z,.19,h,.23);
    glow(ice,x,1.06+h,z,.19,.03,.23);
  }
  for(let i=0;i<4;i++){
    const w=.32-i*.065;
    glow(ice,0,1.2+i*.28,0,w,.31,w);
    glow(0xfffcda,0,1.32+i*.28,0,w+.02,.038,w+.02);
  }
}
