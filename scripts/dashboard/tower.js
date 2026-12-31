import * as T from './three.module.min.js';

// Each mechanism owns its phase. Reverse an unfinished motion on its own
// track; only jump between the two identical ends of the work loop.
export function mechanism({open_at:start,loop_until:end,closed_at:stop}){
  let time=0;
  return (dt,open)=>{
    if(open){
      if(time>end)time=Math.max(end,time-dt);
      else if((time+=dt)>end)time=start+(time-end)%(end-start);
    }else if(time<start)time=Math.max(0,time-dt);
    else{
      time=Math.max(end,time)+dt;
      if(time>=stop)time=0;
    }
    return time;
  };
}

export async function readTower(version){
  if(!version)return;
  const read=async(name,json=false)=>{
    const response=await fetch('/scene/tower/'+name,{credentials:'omit'});
    if(!response.ok)throw Error('Missing tower data');
    return json?response.json():response.arrayBuffer();
  };
  const [{GLTFLoader},meta,colliders,near,far]=await Promise.all([
    import('/scene/ascent/GLTFLoader.js'),read('tower.json',true),version==='2.0.0'?read('colliders.json',true):null,
    read('tower_near.glb'),read('tower_far.glb')]);
  const loader=new GLTFLoader();
  const models=await Promise.all([near,far].map(bytes=>loader.parseAsync(bytes,'')));
  const base=new T.Group();base.position.set(0,106,276);
  const machines=meta.machines||{Sight:{clip:'Sight_FullCycle'}};
  const tracks=Object.entries(machines).map(([name,clip])=>({name,clip,advance:mechanism(clip)}));
  const mixers=models.map(({scene,animations})=>{
    base.add(scene);
    scene.traverse(n=>{
      if(n.isSkinnedMesh)n.frustumCulled=false;
      if(n.material?.transparent)n.material.depthWrite=false;
    });
    const mixer=new T.AnimationMixer(scene);
    const actions=tracks.map(({clip})=>{
      const cycle=animations.find(c=>c.name===clip.clip);
      if(cycle)return mixer.clipAction(cycle).play();
    });
    return times=>{actions.forEach((a,i)=>{if(a)a.time=times[i];});mixer.update(0);};
  });
  const lamps=meta.lights.map(l=>{
    const color=new T.Color(...l.colour_linear),power=l.candela*(l.day_scale??l.noon_scale);
    const light=l.type==='spot'?new T.SpotLight(color,power,l.range,T.MathUtils.degToRad(l.half_angle_degrees),l.penumbra):new T.PointLight(color,power,l.range);
    light.position.fromArray(l.at);base.add(light);
    if(light.target){light.target.position.copy(light.position).add(new T.Vector3(...l.aim));base.add(light.target);}
    return light;
  });
  const bounds=new T.Box3(new T.Vector3(-26,-3,250),new T.Vector3(26,133,300));
  const platform=models[0].scene.getObjectByName('Lift_Platform');
  const repeater=models[0].scene.getObjectByName('REPEATER');
  const consolePosition=new T.Vector3(8,107,263);
  let index=0;
  function update(world,camera,frame,dt,down){
    const distance=bounds.distanceToPoint(camera.position);
    if(distance>80)index=1;else if(distance<70)index=0;
    models.forEach(({scene},i)=>scene.visible=index===i);
    if(repeater)repeater.visible=camera.position.distanceTo(consolePosition)<12;
    lamps.forEach((lamp,i)=>lamp.visible=!meta.lights[i].zone||meta.lights[i].zone===(frame.pos[1]<28?'bay':'deck'));
    const near=id=>{
      const [x,y,z]=meta.anchors['ANCHOR_'+id].at;
      return Math.hypot(frame.pos[0]-x,frame.pos[1]-107-y,frame.pos[2]-276-z)<4;
    };
    const times=tracks.map(({name,advance})=>{
      if(!meta.machines)return frame.clock%meta.clips.Sight_FullCycle;
      const time=advance(dt,name==='Lift'?down:name==='Sight'?near('console')||near('sight_view'):near(name.toLowerCase()));
      if(name==='Station')world.setStation(time>0);
      if(name==='Sight')world.setSight(time>0);
      return time;
    });
    if(!meta.machines)world.setSight(times[0]>.05);
    mixers[index](times);
    if(platform&&index===0){
      const level=Math.max(1.6,106+platform.position.y);
      world.setLift(level);return level;
    }
  }
  return {version,base,colliders:meta.colliders||colliders,anchors:meta.anchors,hits:meta.hits,update};
}
