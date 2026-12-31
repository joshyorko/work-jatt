// +Y up. The mounting flange is centred on the origin; +Z faces the pilot.
export function beacon(T){
  const root=new T.Group();
  const graphite=new T.MeshStandardMaterial({color:0x27374a,metalness:.48,roughness:.43});
  const satin=new T.MeshStandardMaterial({color:0xe3e6de,metalness:.35,roughness:.38});
  const signal=new T.MeshStandardMaterial({color:0xff8124,metalness:.2,roughness:.45});
  const lens=new T.MeshBasicMaterial({color:0x72fff0,toneMapped:false});
  function turned(material,section){
    const points=section.map(([r,y])=>new T.Vector2(r,y));
    root.add(new T.Mesh(new T.LatheGeometry(points,32),material));
  }
  turned(graphite,[[0,0],[.29,0],[.3,.012],[.3,.06],[.28,.08],[.205,.08],[.18,.12],[.18,.55],[0,.55]]);
  turned(satin,[[.18,.13],[.195,.15],[.195,.26],[.183,.28],[.183,.37],[.195,.39],[.195,.43],[.18,.45]]);
  turned(signal,[[.185,.285],[.19,.29],[.19,.36],[.185,.365]]);
  turned(lens,[[.16,.55],[.16,.77],[.13,.79],[0,.79]]);
  turned(graphite,[[0,.765],[.215,.765],[.215,.80],[.18,.82],[0,.82]]);
  turned(signal,[[.18,.82],[.17,.84],[.08,.84],[.08,.835],[0,.835]]);
  const guard=new T.InstancedMesh(new T.BoxGeometry(.035,.25,.04),graphite,6);
  const bolts=new T.InstancedMesh(new T.CylinderGeometry(.022,.022,.024,6),satin,6);
  for(let i=0;i<6;i++){
    const a=(i+.5)*Math.PI/3;
    for(const [mesh,r,y] of [[guard,.184,.652],[bolts,.251,.091]]){
      mesh.setMatrixAt(i,new T.Matrix4().makeRotationY(a).setPosition(r*Math.sin(a),y,r*Math.cos(a)));
    }
  }
  root.add(guard,bolts);
  return root;
}
