// Private Ascent is the flight simulation. This module owns the input mapping,
// course boundaries and camera for the short run above Yorko Tower.
import * as T from "./three.module.min.js";
import {move,reactorStep,coasting} from "/ascent/physics.js";

const {damp,clamp,smoothstep}=T.MathUtils;
const tick=1/120;
const heavy=name=>name==="hulkbuster"||name==="igor";

export function pilot(name) {
  const slow=heavy(name);
  const state={
    pos:new T.Vector3(),vel:new T.Vector3(),keys:new Set(),air:false,suited:true,
    floor:0,bank:0,yaw:0,pitch:0,entry:0,drive:slow?0:1,
    energy:100,heat:0,thrust:0,overheated:false,
    hardware:{boost:slow?.68:1,braking:slow?8:12,draw:1,heat:1,recharge:1,pulseHeat:1}
  };
  const {vel,pos,keys}=state;
  let carry=0,time=0,brake=0,landing=0,next=0,cleared=0,streak=0;
  let crossing=-1,success=false,heading=0,elevation=0;
  function steer(horizontal,vertical) {
    heading-=horizontal;
    elevation=clamp(elevation-vertical,-.72,.72);
  }
  function align() {
    heading=state.yaw+Math.atan2(-Math.sin(state.yaw),Math.cos(state.yaw));
    elevation=0;
  }
  function advance(seconds) {
    carry+=Math.min(.15,Math.max(0,seconds));
    while (carry+1e-9>=tick) {
      const wasFlying=state.air, previous=vel.length(), descent=vel.y;
      const input=Number(keys.has("ArrowUp"))-Number(keys.has("ArrowDown"));
      steer((Number(keys.has("ArrowRight"))-Number(keys.has("ArrowLeft")))*tick*1.84,0);
      state.yaw=damp(state.yaw,heading,10,tick);
      state.pitch=damp(state.pitch,clamp(elevation+input*.52,-.82,.82),6,tick);
      const z=-pos.z,x=pos.x,y=pos.y;
      state.coasting=coasting(state);
      reactorStep(state,tick);
      move(state,tick);
      if(!wasFlying && state.air) landing=0;
      if(wasFlying && !state.air)landing=clamp(-descent/13,0,1);
      const slowing=(previous-vel.length())/tick;
      brake=damp(brake,smoothstep(slowing,8,90),slowing>8?16:4,tick);
      // The towers flank a clear 96-metre air lane. Arrest just the outward
      // component on contact so forward thrust and altitude are preserved.
      if(Math.abs(pos.x)>48) {pos.x=clamp(pos.x,-48,48);vel.x=0;}
      if(pos.y>190) {pos.y=190;vel.y=0;}
      // Score once at the gate plane, even when a boost crosses it mid-frame.
      if(-pos.z>=90+175*next) {
        const gate=waypoint(next++);
        const u=(gate.distance-z)/(-pos.z-z);
        success=state.air && Math.hypot(x+(pos.x-x)*u-gate.x,y+(pos.y-y)*u-gate.y)<gate.radius;
        if(success)cleared++;
        streak=success?streak+1:0;
        crossing=time;
      }
      time+=tick;carry-=tick;
    }
    const {yaw}=state,sin=Math.sin(yaw),cos=Math.cos(yaw);
    return {
      forward:-vel.z*cos-vel.x*sin,vertical:vel.y,lateral:vel.x*cos-vel.z*sin,height:pos.y,bank:state.bank,
      yaw,pitch:state.pitch,look:clamp(heading-yaw,-.52,.52)+state.bank*.32,brake,landing,speed:vel.length(),
      drive:state.thrust/65,air:state.air,time,x:pos.x,distance:-pos.z,
      energy:state.energy,heat:state.heat,overheated:state.overheated,coasting:state.coasting,
      next,cleared,streak,crossing,success
    };
  }
  function sync(x,height,vx=0,vy=0) {
    pos.set(x,height,0);
    vel.set(vx,vy,0);
    state.air=height>0;
  }
  return {keys,advance,sync,steer,align};
}

function waypoint(n) {
  return {x:21*Math.sin(n*1.41),y:17+7*Math.sin(n*1.16),distance:90+n*175,radius:12};
}

// Feed a real takeoff, coast and braking pass into the launch and preview shots.
export function flypast(name,track) {
  const craft=pilot(name),{keys}=craft;
  const launch=track==="launch",back=track==="return";
  if(back)craft.sync(0,4.57);
  const path=[craft.advance(0)];
  for(let i=0;i<(launch?3.6:2.25)/tick;i++) {
    const t=i*tick;
    keys.clear();
    if(!back && t<(launch?.31:.12))keys.add("Space");
    if(t>(back?0:.16) && t<(launch?2.85:1.12))keys.add("KeyW");
    if(t>.45 && t<.74)keys.add(back?"KeyD":"KeyA");
    if(launch && t>1.67 && t<2.05)keys.add("KeyD");
    if(t>(launch?2.85:1.12) && (!back||t<1.24))keys.add("KeyX");
    if(back && t>=1.17)keys.add("ControlLeft");
    path.push(craft.advance(tick));
  }
  return seconds=>{
    const i=clamp(Math.round(seconds/tick),0,path.length-1);
    return {now:path[i],progress:path[i].distance/path.at(-1).distance,
      history:launch?path.slice(Math.max(0,i-44),i+1):null};
  };
}

// One repeated, instanced waterfront district. No remote scenery requests.
export function route(renderer,city) {
  const world=new T.Scene(),camera=new T.PerspectiveCamera(62,1,.15,3800);
  const image=new T.Texture(city);
  image.colorSpace=T.SRGBColorSpace;
  image.mapping=T.EquirectangularReflectionMapping;
  image.needsUpdate=true;
  world.background=image;
  world.backgroundIntensity=.63;
  world.backgroundRotation.y=1.12;
  world.fog=new T.FogExp2(0x343555,.00105);
  let seed=741;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const rows=19,pitch=122, loop=rows*pitch;
  const towers=[],round=[],lights=[],blocks=[],posts=[],guides=[];
  function add(batch,x,y,z,w,h,d) {
    const matrix=new T.Matrix4().makeScale(w,h,d);
    matrix.setPosition(x,y,z);batch.push(matrix);
  }
  for(let i=0;i<rows;i++) {
    const z=-i*pitch;
    for(const side of [-1,1]) {
      for(let k=0;k<4;k++) {
        const x=(113+110*k+random()*28)*side, w=46+random()*54, d=52+random()*42;
        const h=32+random()*random()*245, y=-38;
        if((k+i)%5===1) {
          add(round,x,y+h/2,z,w,h,d);
          add(round,x,y+h+6,z,w*.75,12,d*.75);
          add(posts,x,y+h+23,z,.87,22,.87);
          add(lights,x,y+h+34,z,1.7,1.7,1.7);
          continue;
        }
        add(towers,x,y+h/2,z,w,h,d);
        add(blocks,x,y+h+2,z,w*1.04,4,d*1.04);
        add(lights,x,y+h,z,w*1.06,.74,d*1.06);
        if(i%2===k%2) {
          add(towers,x,y+h+12,z,w*.71,20,d*.71);
          add(posts,x,y+h+28,z,.69,27,.69);
          add(lights,x,y+h+42,z,1.5,1.5,1.5);
        }
      }
      add(blocks,side*51,-4.8,z,6,10,pitch);
      add(guides,side*47.91,.2,z,.32,.16,pitch-.6);
      for(let k=0;k<10;k++) {
        add(posts,side*48,.81,z-k*pitch/10+pitch/2,.23,1.62,.23);
        add(guides,side*48,1.6,z-k*pitch/10+pitch/2,.39,.48,.39);
      }
    }
  }
  const glass=new T.ShaderMaterial({
    vertexShader:`
      varying vec3 wall;varying vec2 pane;varying float block;
      void main(){
        vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
        pane=vec2(uv.x*length(instanceMatrix[0].xyz),p.y);
        block=instanceMatrix[3].y;
        wall=(modelMatrix*vec4(p,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(wall,1.);
      }`,
    fragmentShader:`
      varying vec3 wall;varying vec2 pane;varying float block;
      float hash(vec2 v){return fract(52.982*fract(dot(v,vec2(.06711,.00583))));}
      void main(){
        vec2 p=pane/vec2(2.2,3.73);
        float floorLight=hash(floor(p/vec2(4.,1.))+block);
        vec2 uv=fract(p);
        vec2 edge=smoothstep(vec2(.030,.13),vec2(.08,.22),min(uv,1.-uv));
        float brightness=step(.62,floorLight)*(.12+.55*hash(floor(p)))*edge.x*edge.y;
        vec3 c=mix(vec3(.015,.025,.054),vec3(.044,.062,.097),hash(vec2(block)));
        c*=.28+.46*edge.y;
        c+=vec3(.045,.104,.16)*smoothstep(.91,.967,fract(p.x*.09+block));
        c+=brightness*mix(vec3(.18,.51,.84),vec3(1.,.58,.20),step(.76,floorLight));
        float dist=length(wall-cameraPosition);
        gl_FragColor=vec4(mix(c,vec3(.061,.067,.127),1.-exp(-dist*.0019)),1.);
        #include <colorspace_fragment>
      }`
  });
  const cityscape=new T.Group();
  const cube=new T.BoxGeometry();
  function batch(list,material,geometry=cube){
    const mesh=new T.InstancedMesh(geometry,material,list.length);
    list.forEach((row,i)=>mesh.setMatrixAt(i,row));
    cityscape.add(mesh);
  }
  batch(towers,glass);
  batch(round,glass,new T.CylinderGeometry(.39,.55,1,30));
  batch(blocks,new T.MeshBasicMaterial({color:0x212b40}));
  batch(posts,new T.MeshBasicMaterial({color:0x5a6484}));
  batch(lights,new T.MeshBasicMaterial({color:0xffb478}));
  batch(guides,new T.MeshBasicMaterial({color:0x72dfff}));
  const tiles=[cityscape,cityscape.clone(),cityscape.clone()];
  world.add(...tiles);
  const deck=new T.Mesh(new T.PlaneGeometry(98,5900),new T.ShaderMaterial({
    uniforms:{scroll:{value:0},panorama:{value:image}},
    vertexShader:`varying vec3 p;void main(){vec4 v=modelMatrix*vec4(position,1.);p=v.xyz;gl_Position=projectionMatrix*viewMatrix*v;}`,
    fragmentShader:`
      uniform float scroll; uniform sampler2D panorama; varying vec3 p;
      void main() {
        vec2 xy=vec2(p.x,p.z-scroll);
        float dist=distance(cameraPosition,p);
        vec2 a=abs(fract(xy/vec2(4.,7.))-.5);
        float line=1.-smoothstep(.0,.005,min(a.x,a.y));
        vec3 ray=reflect(normalize(p-cameraPosition),vec3(0.,1.,0.));
        float ripple=sin(xy.y*42.+sin(xy.x*11.))*sin(xy.y*17.-xy.x);
        vec2 uv=vec2(atan(ray.z,ray.x)*.15915+.775,.493+.142*ray.y+.0017*ripple);
        vec3 reflected=texture2D(panorama,vec2(fract(uv.x),uv.y)).rgb;
        vec3 col=(vec3(.012,.018,.032)+reflected*(.29-.24*ray.y))*(1.-.6*line);
        float lane=abs(abs(xy.x)-7.);
        col+=vec3(.22,.64,1.)*(exp(-lane*3.)*.2+exp(-lane*14.))*step(.5,fract(xy.y/9.));
        col+=vec3(.25,.31,.42)*(1.-smoothstep(.016,.08,abs(xy.x)))*step(.32,fract(xy.y/4.));
        col+=vec3(.94,.45,.13)*exp(-abs(abs(xy.x)-43.)*2.);
        col+=vec3(.12,.18,.24)*(1.-smoothstep(.0,.15,abs(mod(xy.y,150.)-75.)));
        col*=.91+.09*ripple;
        gl_FragColor=vec4(mix(col,vec3(.055,.064,.12),smoothstep(25.,460.,dist)),1.);
        #include <colorspace_fragment>
      }`
  }));
  deck.rotation.x=-Math.PI/2;
  world.add(deck);
  const rings=[];
  const arch=new T.TorusGeometry(waypoint(0).radius,.135,8,80);
  for(let i=0;i<10;i++) {
    const marker=new T.Mesh(arch,new T.MeshBasicMaterial({color:0x9fedff}));
    rings.push(marker);world.add(marker);
  }
  return (w,h,s)=>{
    const advance=T.MathUtils.euclideanModulo(s.distance,loop);
    tiles.forEach((tile,i)=>{tile.position.z=advance+(i-1)*loop;});
    deck.material.uniforms.scroll.value=s.distance%4200;
    rings.forEach((ring,i)=>{
      const gate=waypoint(s.next+i);
      ring.position.set(gate.x,gate.y,s.distance-gate.distance);
      ring.material.color.setHex(i?0x8198ac:0x7df3ff);
    });
    camera.aspect=w/h;
    const sin=Math.sin(s.yaw),cos=Math.cos(s.yaw),drift=clamp(s.lateral*.074,-2.2,2.2);
    camera.position.set(s.x+7.5*sin-drift*cos,3.05+s.height,7.5*cos+drift*sin);
    camera.rotation.set(-.085+s.pitch*.66,s.yaw,s.bank*.09,"YXZ");
    camera.fov=58+16*smoothstep(s.speed,30,250);
    camera.updateProjectionMatrix();
    renderer.setScissorTest(false);
    renderer.setViewport(0,0,w,h);
    renderer.render(world,camera);
  };
}
