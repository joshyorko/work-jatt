// The connected schema and its state always come from player.debug().
// Offline flight has its own controller and declares its supported controls.
export function civilianTuning(){
  const fields=Object.entries({acceleration:'Acceleration',boost:'Boost',gravity:'Gravity',
    braking:'Braking',bank:'Bank response',lag:'Follow lag',fov:'Camera FOV'}).map(([id,label])=>({id,label,
      ...id==='fov'?{unit:'°',min:-20,max:25,step:1,default:0}:{unit:'×',min:.25,max:2,step:.05,default:1}}));
  const baseline=Object.fromEntries(fields.map(f=>[f.id,f.default]));
  let values={...baseline},compare=false;
  return command=>{
    if(command){
      validate(command,fields,false);
      const {op,id,value,preset}=command;
      compare=op==='compare'&&value;
      if(op==='set')values={...values,[id]:value};
      if(op==='import')values={...preset.values};
      if(op==='reset'){
        if(id)values={...values,[id]:baseline[id]};
        else values={...baseline};
      }
    }
    return {version:1,fields,baseline,values,compare,effective:compare?baseline:values,
      dirty:fields.some(({id})=>values[id]!==baseline[id]),god:false};
  };
}

function exact(object,keys){
  return !!object&&typeof object==='object'&&!Array.isArray(object)&&
    Object.keys(object).length===keys.length&&keys.every(k=>Object.hasOwn(object,k));
}
export function validate(c,fields,allowGod=true){
  const field=id=>fields.find(f=>f.id===id);
  const valid=(f,n)=>f&&Number.isFinite(n)&&n>=f.min&&n<=f.max;
  if(c?.op==='set'&&exact(c,['op','id','value'])&&valid(field(c.id),c.value))return;
  if(c?.op==='reset'&&(exact(c,['op'])||exact(c,['op','id'])&&field(c.id)))return;
  if((c?.op==='compare'||allowGod&&c?.op==='god')&&exact(c,['op','value'])&&typeof c.value==='boolean')return;
  const p=c?.preset;
  if(c?.op==='import'&&exact(c,['op','preset'])&&exact(p,['version','values'])&&p.version===1&&
    exact(p.values,fields.map(f=>f.id))&&fields.every(f=>valid(f,p.values[f.id])))return;
  throw TypeError('Expected a version 1 preset with exactly seven numbers in range.');
}

export function validView(v){
  return exact(v,['exposure','collisions','interactions'])&&Number.isFinite(v.exposure)&&v.exposure>=.5&&v.exposure<=1.8&&
    typeof v.collisions==='boolean'&&typeof v.interactions==='boolean';
}

// Show the collision solver's actual padded bounds, including conditional
// boxes, separately from contextual interaction radii.
export function overlays(T,world,points,parent){
  const root=new T.Group(),boxes=new T.Group(),rings=new T.Group();root.add(boxes,rings);parent.add(root);
  const geometry=new T.EdgesGeometry(new T.BoxGeometry());
  const wire=new T.LineBasicMaterial({color:0xffae63,depthTest:false,transparent:true,opacity:.72});
  const glow=new T.MeshBasicMaterial({color:0x55f5dc,wireframe:true,transparent:true,opacity:.45,depthTest:false});
  const sphere=new T.SphereGeometry(1,16,8);
  const nearby=world.bounds.filter(b=>b.z1<310&&b.z2>246&&Math.abs(b.x1)<40);
  for(const b of nearby){
    const outline=new T.LineSegments(geometry,wire);boxes.add(outline);
    outline.position.set((b.x1+b.x2)/2,(b.top+b.bottom)/2,(b.z1+b.z2)/2);
    outline.scale.set(b.x2-b.x1,b.top-b.bottom,b.z2-b.z1);outline.renderOrder=90;
  }
  for(const {position,radius} of points){
    const marker=new T.Mesh(sphere,glow);rings.add(marker);marker.position.fromArray(position);
    marker.scale.setScalar(radius);marker.renderOrder=91;
  }
  return {update(view){
    boxes.visible=view.collisions;rings.visible=view.interactions;
    if(boxes.visible)boxes.children.forEach((o,i)=>{
      const b=nearby[i];o.visible=world.enabled(b);o.position.y=(b.top+b.bottom)/2;
    });
  },dispose(){root.removeFromParent();for(const r of [geometry,wire,glow,sphere])r.dispose();}};
}
