// The illuminated threshold is open on both sides so a pilot can walk through it.
export function landing(T,anchor){
  const root=new T.Group();
  root.position.copy(anchor);
  const box=new T.BoxGeometry(),materials=[0x12273c,0x67fae3,0xffbd62,0x38526c].map(color=>
    new T.MeshBasicMaterial({color,toneMapped:false}));
  const beam=(x,y,z,w,h,d,index,rotation=0)=>{
    const part=new T.Mesh(box,materials[index]);
    part.position.set(x,y,z);part.scale.set(w,h,d);part.rotation.z=rotation;
    root.add(part);
  };
  for(const side of [-1,1]){
    beam(side*2,1.65,0,.3,3.3,.72,0);
    beam(side*1.82,1.65,.29,.06,3.3,.12,1);
    beam(side*2,.35,0,.55,.7,.88,3);
    for(let i=0;i<4;i++)beam(side*1.7,.035,i*1.2,.09,.04,.8,1);
    for(const x of [.18,.52])beam(side*x,3.5,.42,.105,.57,.06,2,side*(x>.3?-.42:.42));
  }
  beam(0,3.5,0,4.7,.82,.8,0);
  beam(0,3.06,0,4.2,.06,.74,1);
  beam(0,.03,0,3.5,.04,.28,2);
  return {root,dispose(){root.removeFromParent();box.dispose();materials.forEach(m=>m.dispose());}};
}
