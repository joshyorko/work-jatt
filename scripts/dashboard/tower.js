import * as T from './three.module.min.js';

export async function readTower(version){
  if(!version)return;
  const read=async(name,json=false)=>{
    const response=await fetch('/scene/tower/'+name,{credentials:'omit'});
    if(!response.ok)throw Error('Missing tower data');
    return json?response.json():response.arrayBuffer();
  };
  const [{GLTFLoader},meta,colliders,near,far]=await Promise.all([
    import('/scene/ascent/GLTFLoader.js'),read('tower.json',true),read('colliders.json',true),
    read('tower_near.glb'),read('tower_far.glb')]);
  const loader=new GLTFLoader();
  const models=await Promise.all([near,far].map(bytes=>loader.parseAsync(bytes,'')));
  const base=new T.Group();base.position.set(0,106,276);
  const mixers=models.map(({scene,animations})=>{
    base.add(scene);
    scene.traverse(n=>{if(n.isSkinnedMesh)n.frustumCulled=false;});
    const mixer=new T.AnimationMixer(scene),cycle=animations.find(c=>c.name==='Sight_FullCycle');
    if(cycle)mixer.clipAction(cycle).play();
    return mixer;
  });
  for(const l of meta.lights){
    const color=new T.Color(...l.colour_linear),power=l.candela*l.noon_scale;
    const light=l.type==='spot'?new T.SpotLight(color,power,l.range,T.MathUtils.degToRad(l.half_angle_degrees),l.penumbra):new T.PointLight(color,power,l.range);
    light.position.fromArray(l.at);base.add(light);
    if(light.target){light.target.position.copy(light.position).add(new T.Vector3(...l.aim));base.add(light.target);}
  }
  return {version,base,colliders,anchors:meta.anchors,update(world,camera,time){
    const index=camera.position.distanceTo(base.position)>160?1:0;
    models.forEach(({scene},i)=>scene.visible=index===i);
    mixers[index].setTime(time);world.setSight(time%meta.clips.Sight_FullCycle>.05);
  }};
}
