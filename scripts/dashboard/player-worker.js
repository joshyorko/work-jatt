import {createPlayer,radioSource,THREE as T} from '/scene/ascent/player.js';
import {harbor} from '/scene/map/harbor.js';
import {waterfront} from '/scene/map/waterfront.js';
import {pilotMap} from '/scene/map/pilot-map.js';
import {readTower} from '/scene/map/tower.js';
import {overlays,validate,validView} from '/scene/map/debug-state.js';

const bytes=async path=>{
  const r=await fetch('/scene/'+path,{credentials:'omit'});
  if(!r.ok)throw Error('Content missing');return r.arrayBuffer();
};
const hull=route=>route==='sub'?'Nautilus':'Longwing';
const berth=route=>route==='sub'?[0,-84,-815]:[0,8840,-2180];
const active=phase=>['station','outbound','inbound'].includes(phase);
const validRoute=id=>['wing','sub'].includes(id);
const empty=()=>({phase:'tower'});
const idle=()=>({pressed:[],held:[]});

async function launch({surface,profiles,loadout,seed,tower:version,trip:saved}){
  const renderer=new T.WebGLRenderer({canvas:surface,antialias:true});
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.14;
  const camera=new T.PerspectiveCamera(61,1,.045,35000),scene=new T.Scene();
  const sky=new T.HemisphereLight(0xeaf7ff,0x9faac4,1.87),sun=new T.DirectionalLight(0xffe0ba,2.7);
  sun.position.set(2.6,6,4);scene.add(sky,sun);
  const [tower,images,assets]=await Promise.all([
    readTower(version).catch(()=>null),
    Promise.all(['sunset','coast','asphalt'].map(async name=>{
      const data=await bytes(`map/${name}.webp`);
      return ['/'+name+'.webp',await createImageBitmap(new Blob([data]),{imageOrientation:'flipY'})];
    })).then(Object.fromEntries),
    Promise.all(['flight.glb','crew.glb','mark42.glb','survival.bin'].map(async name=>[name,await bytes('ascent/'+name)])).then(Object.fromEntries)
  ]);
  const world=harbor(seed,tower?.colliders),map=pilotMap(world,tower);
  const bay=waterfront(world,images['/sunset.webp'],images);scene.add(bay.root);
  if(tower){
    bay.city.add(tower.base);
    const panorama=new T.Texture(images['/sunset.webp']);
    panorama.mapping=T.EquirectangularReflectionMapping;panorama.colorSpace=T.SRGBColorSpace;panorama.needsUpdate=true;
    tower.base.traverse(o=>{if(o.material?.isMeshStandardMaterial)o.material.envMap=panorama;});
  }
  const initial=loadout&&(!loadout.profile||profiles.some(p=>p.id===loadout.profile))?loadout:{profile:'mk85',ready:true};
  const player=await createPlayer({scene,camera,renderer,assets,map,profiles,environment:true,loadout:initial});
  const inventory=player.inventory(),habitats=new Map();
  let tuning=player.debug?.(),lines,view;
  if(tuning)postMessage({tuning});
  inventory.radio={tape:radioSource('tape'),online:radioSource('online')};
  const fog=new T.FogExp2(0x005371,.023),deep=new T.Color(0x005371),space=new T.Color(0x030619);
  let trip=empty(),guide=false,frame=player.snapshot(),room,west,portal,pad,layout,notice='',until=0,approach;
  let riding=false,down=false,fromBay=false;
  const onQuay=()=>world.hall&&!west&&!room&&frame.mode==='foot'&&frame.pos[1]<4&&
    Math.abs(frame.pos[0])<21&&Math.abs(frame.pos[2]-276)<18;
  const say=message=>{notice=message;until=frame.clock+4;};
  if(!tower)say('Using the Skyport deck · local tower unavailable');
  const place=(point,yaw)=>{player.place(point,yaw);frame=player.snapshot();};
  async function environment(route){
    if(!habitats.has(route)){
      const {habitat}=await import('/scene/map/stations.js');
      const place=habitat(route,berth(route));scene.add(place.root);habitats.set(route,place);
    }
    return habitats.get(route);
  }
  function leave(){
    riding=down=fromBay=false;map.ride(null);
    room=null;map.inside(null);west?.dispose();west=null;guide=false;approach=null;player.route(null);
  }
  function home(point=map.spawn){leave();pad=null;trip=empty();place(point);}
  async function dock(route,direct=false){
    const station=await environment(route);
    leave();trip={route,phase:'station',direct};room=station;map.inside(room);place([0,room.level,berth(route)[2]-.2]);
  }
  async function travel(route,phase='outbound'){
    if(!tuning?.god&&!frame.pack.modules.includes(route)){
      home(map.rack);say(`Fit ${hull(route)} in Infinity, then choose Travel again`);return;
    }
    await environment(route);
    if(phase==='outbound'){
      if(route==='sub'&&onQuay()){
        const [x,,z]=map.anchor('ANCHOR_bay_launch');leave();place([x,1.6,z]);fromBay=true;
      }else if(frame.mode==='air'&&!active(trip.phase)&&!frame.requested&&frame.pos[1]>120){leave();pad=null;}
      else home();
    }else{
      // The hatch faces +Z. Form on the water/space side of the windows.
      const [x,y,z]=berth(route);leave();place([x,y,z+28],Math.PI);
    }
    player.route(phase==='outbound'?berth(route):[0,140,276],40);
    trip={route,phase};guide=true;
  }
  async function destination(id,mode){
    notice='';pad=null;
    if(mode==='resume'){
      if(trip.phase==='station')return;
      if(active(trip.phase))guide=true;
    }else if(id==='tower'||id==='infinity')home(id==='tower'?map.spawn:map.rack);
    else if(validRoute(id)){
      if(mode==='visit')await dock(id,true);else await travel(id);
    }
  }
  if(validRoute(saved?.route)&&active(saved.phase)){
    if(saved.phase==='station')await dock(saved.route,saved.direct===true);
    else await travel(saved.route,saved.phase);
  }
  function reached(){
    return frame.route?.range<48;
  }
  // Guidance drives the manufacturer's normal controls. Any steering input
  // hands back the helm immediately. Only a confirmed dock moves the pilot.
  function control(input){
    if(riding)return {...idle(),dx:input.dx,dy:input.dy};
    if(room){
      const walking=code=>!['Space','KeyG','KeyR'].includes(code);
      return {...input,held:input.held.filter(walking),pressed:input.pressed.filter(walking),pad:null};
    }
    if(!active(trip.phase)&&!approach)return input;
    if(input.held.some(k=>['KeyW','KeyS','KeyA','KeyD','Space','KeyX','KeyN','ControlLeft','ControlRight'].includes(k))||
       input.pressed.some(k=>['KeyF','KeyG','KeyR','Digit1','Digit2','Digit3'].includes(k))){
      guide=false;if(approach){approach=null;player.route(null);}
    }
    if(!guide||frame.walking||frame.shop.open)return input;
    const {route,phase}=trip,[,y,z]=frame.pos,sub=route==='sub',out=phase==='outbound';
    const press=k=>input.pressed.push(k),hold=(...keys)=>input.held.push(...keys);
    if(approach){
      const roof=world.pads[pad];
      if(approach==='climb'){
        if(y<world.cruiseHeight+6){hold('Space');if(frame.mode==='foot')press('Space');return input;}
        approach='cruise';player.route([roof.x,world.cruiseHeight+15,roof.z],8);
      }else if(approach==='cruise'&&frame.route?.range<19){
        approach='land';player.route([roof.x,roof.y+2,roof.z],4);
      }else if(approach==='land'&&(frame.route?.range<15||frame.mode==='foot'&&Math.hypot(frame.pos[0]-roof.x,z-roof.z)<18)){
        place([roof.x,roof.y,roof.z]);player.route(null);approach=null;guide=false;return input;
      }
      if(frame.mode!=='air'){hold('Space');press('Space');}else hold('KeyH','KeyW');return input;
    }
    if(frame.mode==='foot'){press('Space');hold('Space');return input;}
    if(!frame.requested||frame.choice&&frame.choice!==route)press(sub?'Digit2':'Digit1');
    if(out&&sub&&!fromBay&&z>198&&Math.abs(frame.yaw)<.35){
      if(y<118)hold('Space');else hold('KeyW','ShiftLeft');
    }else if(frame.form<.97||reached())hold('KeyX');
    else hold('KeyH','KeyW','ShiftLeft');
    return input;
  }
  async function command(id){
    if(id==='west'){
      const p=world.pads[1];
      if(west){leave();place([p.x,p.y,p.z]);return;}
      if(pad!==1||frame.mode!=='foot'||Math.hypot(frame.pos[0]-p.x,frame.pos[2]-p.z+5)>3)return;
      const {createInterior,entrance}=await import('/scene/map/west-interior.js');
      west=createInterior(T,layout);scene.add(west.root);room={level:0,move:west.move};map.inside(room);
      place([entrance.x,0,entrance.z]);return;
    }
    if(id==='layout'&&west){layout=layout==='studio'?'briefing':'studio';west.setLayout(layout);return;}
    if(id!=='next'||!active(trip.phase))return;
    if(trip.phase==='station'){
      if(trip.direct)home();else await travel(trip.route,'inbound');
    }else if(reached()&&frame.form>.9){
      if(trip.phase==='inbound')home();else await dock(trip.route);
    }else guide=!guide;
  }
  function hud(){
    const {near,mode,pos:[x,y,z],inner,walking,shop}=frame;
    const boosting=mode==='air'&&!inner&&frame.bridge>.6&&frame.thrust>.35&&frame.brake<.1;
    let hint=mode==='foot'?'WASD · Walk   /   Follow the cyan trail to Infinity   /   Space · Lift':
      boosting?'':'W + Shift · Boost   /   X · Brake   /   V · Visor   /   M · Menu';
    let context=near?.id,prompt=near?.id==='rack'?'E · Open Infinity':'E · Destinations',routeLabel,next;
    if(west){context='west';prompt='E · Leave West';hint='Explore West · Walk with WASD';}
    else if(approach)hint=`Flying to ${world.pads[pad].label} · X to take over`;
    else if(pad&&mode==='foot'&&Math.hypot(x-world.pads[pad].x,z-world.pads[pad].z)<17){
      const p=world.pads[pad],entry=pad===1&&Math.hypot(x-p.x,z-p.z+5)<=3;
      context=entry?'west':'workspace';prompt=entry?'E · Enter West':'E · Inspect workspace';hint=pad===1?'Walk to the lit arch to enter West':'M · Menu';
    }
    if(context==='rack')hint='Infinity · Fit a suit, finish or travel module';
    if(world.hall&&!room&&mode==='foot'){
      if(context==='fabricator'||context?.startsWith('display_')){
        prompt=context==='fabricator'?'E · Configure gear':'E · View equipment';
        hint='Equipment hall · Fit modules or change finish';
      }else if(riding){
        context=null;hint=down?'Descending to the marine bay':'Rising to the flight deck';
      }else if(context==='lift'){
        prompt=onQuay()?'E · Ride to flight deck':'E · Ride to marine bay';hint='Yorko Tower · Vehicle lift';
      }else if(onQuay()){
        hint='Marine bay · Choose Underwater to board Nautilus, or walk back to the lift';
        if(context==='bay_post')prompt='E · Plan a trip';
      }else if(!context&&Math.hypot(x,z-276)<20)hint='WASD · Walk   /   Lift on left   /   Cyan trail to Infinity   /   Destinations · Underwater & Orbit';
    }
    if(active(trip.phase)){
      const sub=trip.route==='sub',vehicle=hull(trip.route);
      if(trip.phase==='station'){
        routeLabel=sub?'Submerged Station · Reef galleries':'Orbital Station · Observatory';
        next=trip.direct?'Return to Tower':`Reboard ${vehicle}`;
        hint='WASD · Walk to either gallery   /   Drag or arrows · Look around';
      }else{
        const arrived=reached()&&frame.form>.9;
        routeLabel=vehicle+' · '+(trip.phase==='inbound'?'Returning':sub?'Dive to 84 m':'Climb to orbit')+` · ${Math.round(frame.route?.range||0)} m`;
        next=arrived?trip.phase==='inbound'?'Land at Tower':'Dock':guide?'Take helm':'Guide me';
        hint=!frame.requested&&!guide?`Press ${sub?'2':'1'} to form ${vehicle} or choose Guide me`:frame.form<.9?'Forming '+vehicle+' · C to board when ready':inner?(walking?'E · Sit   /   K · Workbench at the counter':'E · Walk cabin   /   C · Outside'):'C · Enter cabin   /   Space · Climb   /   N · Dive   /   Shift · Boost';
        if(arrived)hint='Approach complete · Dock to continue on foot';
      }
    }
    if(inner&&!walking&&frame.form>.9){context='seat';prompt='E · Walk cabin';}
    if(!inner&&frame.form>.238){context='hull';prompt='C · Board '+(frame.hydro>.5?'Nautilus':'Longwing');}
    if(frame.counter&&!shop.fit){context='counter';prompt='K · Workbench';}
    if(shop.fit&&inner&&!walking&&frame.hydro>.95){context='counter';prompt='K · Deploy fan';}
    if(shop.open){context='tool';prompt=shop.fit?'Fan fitted':shop.blade===1?'E · Fit fan':shop.printing?'E · Reverse':'E · Cut';hint='Workbench · Escape to close';}
    return {context,prompt,boosting,hint:notice&&frame.clock<until?notice:hint,routeLabel,next,cancel:active(trip.phase)&&!trip.direct};
  }
  async function draw(dt,input,width,height){
    const scale=Math.min(1,1728/Math.max(width,height)),w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
    if(surface.width!==w||surface.height!==h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
    const level=tower?.update(world,camera,frame,dt,down);
    if(riding)map.ride(level);
    frame=player.step(dt,control(input));
    const interact=frame.events.find(e=>e.type==='interact')?.value;
    if(riding&&Math.abs(frame.pos[1]-1.015-(down?1.6:106))<.0001){
      riding=false;map.ride(null);
      place(map.anchor(down?'ANCHOR_lift_bottom':'ANCHOR_lift_top'));
    }else if(interact==='lift'&&!riding){
      // Face the glazed side during transit. Use the native camera throughout.
      down=!onQuay();riding=true;map.ride(level);
      place(map.anchor(down?'ANCHOR_lift_top':'ANCHOR_lift_bottom'),Math.PI/2);
    }
    if(!riding&&down&&!onQuay())down=false;
    const [x,y,z]=frame.pos,biome=west?null:y<0?'sub':y>3500?'wing':null;
    bay.root.visible=!biome&&!west;
    if(biome)await environment(biome);
    for(const [id,area] of habitats){area.root.visible=id===biome;if(area.root.visible)area.update(frame);}
    scene.fog=biome==='sub'?fog:null;scene.background=biome==='sub'?deep:biome?space:null;
    if(bay.root.visible){
      const p=world.pads[1],distance=Math.hypot(x-p.x,y-p.y,z-p.z);
      if(!portal&&distance<90&&pad===1){
        const {landing}=await import('/scene/map/west-landing.js');
        portal=landing(T,new T.Vector3(p.x,p.y,p.z-5));bay.city.add(portal.root);
      }else if(portal&&(distance>130||pad!==1)){portal.dispose();portal=null;}
      lines?.update(view);bay.reflect(renderer,scene,camera,{time:frame.clock},w,h);
    }
    renderer.render(scene,camera);
    postMessage({...frame,...hud(),inventory,trip,interact,riding,tower:tower?.version||'Skyport',west:!!west,layout:west?layout:null});
  }
  return async message=>{
    if(Object.hasOwn(message,'debug')){
      if(!tuning||Object.keys(message).length!==1)return;
      try{
        validate(message.debug,tuning.fields);tuning=player.debug(message.debug);postMessage({tuning});
      }catch{postMessage({tuning,rejected:true});}
      return;
    }
    if(Object.hasOwn(message,'view')){
      if(Object.keys(message).length!==1||!validView(message.view))return;
      view=message.view;renderer.toneMappingExposure=1.14*view.exposure;
      if(view.collisions||view.interactions)lines??=overlays(T,world,map.landmarks,bay.city);
      return;
    }
    if(message.lights){bay.lights(message.lights);if(!message.surface)return;}
    if(message.place)await destination(message.place,message.mode);
    else if(message.cancelVisit)home();
    else if(Number.isInteger(message.pad)&&world.pads[message.pad]){
      const p=world.pads[message.pad];home(message.guided?map.spawn:[p.x,p.y,p.z]);pad=message.pad;layout=message.layout;
      if(message.guided){approach='climb';guide=true;}
    }else if(message.fit){if(!player.fit(message.fit))say('Move closer to Infinity and finish the current action.');}
    else if(message.command)await command(message.command);
    else await draw(message.dt||0,message.input||idle(),message.width,message.height);
  };
}

let run,queue=Promise.resolve();
self.onmessage=({data})=>{
  queue=queue.then(async()=>{
    if(data.surface)run=await launch(data);
    await run(data);
  }).catch(error=>{console.error(error);postMessage({error:'Could not render this location'});});
};
