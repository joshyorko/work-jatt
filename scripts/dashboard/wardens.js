// Hardware and light profiles for the Ascent flight rigs.
// Colors are linear: plate, trim and light.
const WARDENS = {
  midas:        {plate:[.86,.62,.24], trim:[.13,.12,.13], light:[1,.80,.42], move:"gild"},
  striker:      {plate:[.88,.42,.10], trim:[.20,.22,.25], light:[1,.66,.32], bulk:1.2, move:"slam"},
  silver:       {plate:[.84,.87,.92], trim:[.13,.20,.36], light:[.50,.78,1], move:"sweep"},
  friday:       {plate:[.034,.105,.205], trim:[.81,.83,.87], light:[1,.72,.44], bulk:.9, move:"scan"},
  jarvis:       {plate:[.12,.28,.62], trim:[.72,.80,.88], light:[.42,.88,1], bulk:.94, move:"dissolve"},
  hulkbuster:   {plate:[.58,.025,.012], trim:[.89,.5,.13], light:[.59,.92,1], bulk:1.5, tall:1.14, move:"slam"},
  heartbreaker: {plate:[.57,.025,.018], trim:[.81,.67,.32], light:[1,.46,.74], bulk:1.1, move:"pillar"},
  shotgun:      {plate:[.095,.11,.14], trim:[.32,.35,.38], light:[1,.88,.62], move:"boom"},
  gemini:       {plate:[.90,.89,.86], trim:[.36,.28,.58], light:[.74,.62,1], move:"orbit"},
  redsnapper:   {plate:[.80,.32,.24], trim:[.12,.34,.38], light:[.42,1,.88], move:"fish"},
  igor:         {plate:[.24,.40,.58], trim:[.52,.44,.34], light:[.58,.92,1], bulk:1.42, tall:1.08, move:"heave"},
  bones:        {plate:[.82,.78,.68], trim:[.08,.08,.09], light:[.50,1,.66], bulk:.84, move:"scatter"}
};
const WARDEN_NAMES = Object.keys(WARDENS);
// Any machine numbered 85 wears the mk85.
WARDENS.mk85 = {light:[.36,.92,1], move:"forge"};
WARDENS.mk42 = {light:[.95,.86,.68], move:"sweep"};
function wardenFor(id) {
  const [,name,number] = /^mark-([a-z]+)-(\d+)$/.exec(id) || [];
  if (number==="42") return {name:"mk42",number};
  if (number==="85") return {name:"mk85", number};
  if (WARDENS[name]) return {name, number};
  const sum = [...id].reduce((total,c) => total+c.charCodeAt(0),0);
  return {name:WARDEN_NAMES[sum%WARDEN_NAMES.length], number:String(sum%99+1).padStart(2,"0")};
}
// Left arm, elbow, right arm, elbow, left leg, knee, right leg, knee.
// Arms and legs open outward. Elbows and knees bend forward and back.
// Then the torso's lean, twist and tilt, and the head's nod and turn.
const STANCES = {
  stand:  [.13,.34,.2,.2,.05,.05,.16,.16,  -.03,.13,.035,.06,-.2],
  hover:  [.5,.62,.34,.8,.1,.3,.05,.95,    -.1,.2,.06,.14,-.22],
  fly:    [.2,.16,.12,.3,.03,.12,.04,.34,  .2,.14,.03,-.5,-.1],
  raise:  [.55,.9,2.2,.35,.12,.25,.06,.85, -.16,-.3,-.12,-.24,.2],
  strike: [1.05,.5,.7,1.5,.5,1.3,.22,.7,   .42,.42,.1,-.3,-.3],
  brace:  [.55,.95,.7,.7,.3,.42,.26,.3,    .16,.24,.04,.02,-.22],
  spread: [1.35,.3,1.45,.22,.14,.2,.06,.7, -.2,.06,.05,-.16,-.06],
  lift:   [2.5,.5,2.5,.5,.24,.4,.2,.32,    -.12,.05,.03,-.24,-.04],
  reach:  [.45,.9,.28,1.35,.1,.42,.05,.9,  .2,-.26,-.05,.12,.16]
};
const blend = (a,b,t) => STANCES[a].map((v,i) => v+(STANCES[b][i]-v)*t);


// Drawn with Three.js off screen, then composited into the landscape.
function warders(surface,redraw=()=>{}) {
  const rgba=(c,a)=>"rgba("+c.map(Math.round).join(",")+","+Math.max(0,a)+")";
  function halo(color,x,y,r,strength,ctx=surface) {
    if (strength<=0) return;
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,rgba(color,strength));g.addColorStop(.3,rgba(color,strength*.38));g.addColorStop(1,rgba(color,0));
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  let world, studio, failed=!window.WebGL2RenderingContext;
  const status=document.getElementById("flight-status");
  const report=message=>{status.hidden=!message;status.textContent=message;};
  if (failed) report("Skyport off · Enable graphics acceleration and restart Chrome");
  if (window.WebGL2RenderingContext) stage(redraw,report).then(ready=>{
    studio=ready;
    if (world) studio.light(world);
    redraw();
  }).catch(error=>{ failed=true; report(/webgl/i.test(error.message)?"Skyport off · Restart Chrome, then check chrome://gpu":"Skyport off · Check local Ascent files and restart JATT"); console.warn("Ascent unavailable",error); redraw(); });
  // x,y is the middle of the body and size its height, both in CSS pixels.
  function warden(name,{ctx=surface,x,y,size,stance=STANCES.stand,angle=0,yaw=.35,pitch=0,t=0,power=1,apart=0,opacity=1,surge=0,staff=0,thrust=0,detail=1.5,combat=null,aim=0,weapon=null,deploy=1,track=name,air=thrust>0,travel=null,inspection=0}) {
    const w=WARDENS[name], tall=size*(w.tall||1), light=w.light.map(v=>v*255);
    if (opacity<=0 || apart>=1) return;
    ctx.save();
    ctx.globalAlpha*=opacity;
    ctx.translate(x,y-(tall-size)/2);ctx.rotate(angle);
    if (!studio?.ready()) {
      halo(light,0,-size*.1,size*.4,.5*power,ctx);
      if (!failed) {
        ctx.strokeStyle=rgba(light,.78);
        ctx.lineWidth=1.5;
        ctx.beginPath();ctx.arc(0,0,size*.12,t*.003,t*.003+4.5);ctx.stroke();
      }
      ctx.restore();
      return;
    }
    // The view is 2.9 units tall. The suit stands two units high.
    const span=tall*1.45, ratio=Math.min(2,window.devicePixelRatio||1)*detail, px=Math.max(8,Math.min(1200,Math.round(span*ratio)));
    const {source,feet,core,hands}=studio.render(name,{combat,aim,weapon,thrust,inspection,deploy,track,stance,yaw,pitch,angle,power,apart,surge,staff,px,t,air,
      travel:travel||{height:air?1.5:0,vertical:thrust*2,forward:Math.abs(angle)*11},shadow:tall>110});

    function exhaust({sole,tip},i) {
      const dx=tip.x-sole.x,dy=tip.y-sole.y;
      const width=tall*.049*(.84+.25*thrust);
      const length=(span*.5*Math.hypot(dx,dy)+width)*thrust*(.94+.06*Math.sin(t*.06+i));
      ctx.save();ctx.translate(sole.x*span*.5,-sole.y*span*.5);
      ctx.rotate(Math.atan2(-dx,-dy));
      ctx.globalCompositeOperation="lighter";
      halo(light,0,0,width*2.2,.54*thrust,ctx);
      for(const [offset,radius,len,alpha] of [[.29,1,.79,.42],[.16,.61,.52,.71],[.04,.43,.25,1],[.48,.23,.13,.68],[.72,.16,.1,.36]]) {
        ctx.save();
        ctx.translate(0,offset*length);
        ctx.scale(1,Math.max(.05,length*len/(width*radius)));
        halo(offset<.1?[255,255,255]:light,0,0,width*radius,alpha,ctx);
        ctx.restore();
      }
      ctx.restore();
    }
    if (thrust>0)feet.forEach(exhaust);
    ctx.imageSmoothingQuality="high";
    // Leave out the border so neighboring pixels never bleed in.
    const trim=span/px*2;
    ctx.drawImage(source,2,source.height-px+2,px-4,px-4,-span/2+trim,-span/2+trim,span-2*trim,span-2*trim);
    const cx=core.center.x*span*.5, cy=-core.center.y*span*.5;
    ctx.globalCompositeOperation="lighter";
    halo(light,cx,cy,tall*.127,core.intensity*.18,ctx);
    halo(light,cx,cy,tall*.044,core.intensity*.32,ctx);
    ctx.restore();
    const screen=(dx,dy)=>({x:x+dx*Math.cos(angle)-dy*Math.sin(angle),
      y:y-(tall-size)/2+dx*Math.sin(angle)+dy*Math.cos(angle)});
    return {core:screen(cx,cy),hands:hands.map(p=>screen(p.x*span*.5,-p.y*span*.5))};
  }
  return {warden,halo,deck:(...args)=>studio.deck(...args),pilot:name=>studio.pilot(name),fly:(...args)=>studio.fly(...args),sample:(...args)=>studio?.sample(...args),get ready(){return studio?.ready()},get failed(){return failed},light(next) { world=next; studio?.light(next); }};
}
async function stage(redraw,report) {
  const [T,{loadFlight},{coat},{preset},{flightDeck},{pilot,flypast},{fitProjector},{freeFlight}]=await Promise.all([
    import("/three.module.min.js"),import("/flight.js"),import("/ascent/assembly.js"),import("/ascent/arsenal.js"),import("/arena.js"),import("/pilot.js"),import("/hardware.js"),import("/free-flight.js")
  ]);
  const canvas=document.createElement("canvas");
  const context=canvas.getContext("webgl2",{alpha:true,antialias:true}) ||
    canvas.getContext("webgl2",{alpha:true,antialias:false});
  if (!context) throw Error("WebGL 2 unavailable");
  const renderer=new T.WebGLRenderer({canvas,context});
  renderer.setPixelRatio(1);
  renderer.setClearColor(0,0);
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  let side=0, lost=false;
  const city=new Image(),sunset=new Image();
  city.src="/bund.webp";
  sunset.src="/sunset.webp";
  const [,sky]=await Promise.all([city.decode(),sunset.decode().then(()=>sunset,()=>city)]);
  const renderDeck=flightDeck(renderer,city);
  let harbor;
  const flights=new Map();
  function sample(track,name,time) {
    if(flights.get(track)?.name!==name) flights.set(track,{name,run:flypast(name,track)});
    return flights.get(track).run(time);
  }
  function deck(ctx,w,h,time,pan,impact) {
    const scale=Math.min(1.4,window.devicePixelRatio,1440/Math.max(w,h));
    const width=Math.round(w*scale),height=Math.round(h*scale);
    if(side<Math.max(width,height)){
      side=Math.max(width,height);
      renderer.setSize(side,side,false);
    }
    renderDeck(width,height,time,pan,impact);
    ctx.drawImage(renderer.domElement,0,side-height,width,height,0,0,w,h);
  }
  renderer.domElement.addEventListener("webglcontextlost",()=>{lost=true;report("Restoring graphics…");});
  renderer.domElement.addEventListener("webglcontextrestored",()=>{lost=false;report("");lit=null;if (skyLight) light(skyLight);redraw();});
  const scene=new T.Scene();
  const build={coat:{value:new T.Color()},trim:{value:new T.Color()},finish:{value:0}};
  const nano={nanoBoot:{value:1},nanoFrame:{value:new T.Matrix4()}};
  const weapons=[0,1,2].map(code=>fitProjector(scene,preset,code));
  const prepared=new WeakSet();
  function assembles(material) {
    if (prepared.has(material)) return material;
    prepared.add(material);
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,build);
      if (material.map && !material.emissiveMap) {
        shader.fragmentShader="uniform vec3 coat,trim;uniform float finish;\n"+shader.fragmentShader.replace(
          "#include <map_fragment>",`#include <map_fragment>
          float sat=clamp((diffuseColor.r-diffuseColor.g)/max(.001,diffuseColor.r),0.,1.);
          float lacquer=smoothstep(.26,.67,sat);
          float value=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
          diffuseColor.rgb*=1.+lacquer*vec3(3.55,1.85,1.3);
          vec3 rim=mix(trim,coat,smoothstep(.20,.73,sat));
          float boost=mix(1.05,4.2,lacquer);
          diffuseColor.rgb=mix(diffuseColor.rgb,rim*value*boost,finish*smoothstep(.006,.045,value));`);
      }
    };
    coat(material,false,nano);
    return material;
  }
  const [mk85,mk42]=await Promise.all(["flight","Mark42"].map(file=>loadFlight(renderer,assembles,file)));
  scene.add(mk85.root,mk42.root);
  const camera=new T.PerspectiveCamera(20,1,1,20);
  camera.position.z=1.45/Math.tan(Math.PI/18);
  const key=new T.DirectionalLight(), rim=new T.DirectionalLight(), fill=new T.DirectionalLight();
  key.shadow.mapSize.set(512,512);
  Object.assign(key.shadow.camera,{left:-1.5,right:1.5,top:1.5,bottom:-1.5,near:.5,far:9});
  key.shadow.normalBias=.012;key.shadow.radius=3;
  scene.add(key,key.target,rim,fill);
  const maker=new T.PMREMGenerator(renderer);
  let environment, lit, skyLight;
  function light({sun,sunC,sky,low}) {
    const signature=JSON.stringify([sun,sunC,sky,low]);
    if (lit===signature) return;
    lit=signature;skyLight={sun,sunC,sky,low};
    // A small room of colored panels stands in for the lake, horizon and sun.
    const room=new T.Scene(), dome=new T.SphereGeometry(6,48,32), colors=[], at=dome.attributes.position;
    const c=new T.Color(), up=new T.Color(...sky), flat=new T.Color(...low), dark=new T.Color(...low).multiplyScalar(.12);
    for (let i=0;i<at.count;i++) {
      const h=at.getY(i)/6;
      c.copy(flat).lerp(h>0 ? up : dark,Math.min(1,h>0 ? h*1.7 : -h*5));
      colors.push(c.r,c.g,c.b);
    }
    dome.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    room.add(new T.Mesh(dome,new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide})));
    const panel=(color,strength,w,h,x,y,z)=>{
      const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(...color).multiplyScalar(strength),side:T.DoubleSide}));
      mesh.position.set(x,y,z);mesh.lookAt(0,0,0);room.add(mesh);
    };
    panel(sunC,7,2.2,2.2,sun[0]*7,sun[1]*6,1);
    panel(sunC,2.6,.7,5,4.6,.5,-2.4);
    panel([.75,.88,1],1.2,1,5.4,-4.2,1,2.6);
    panel([.8,.9,1],1.1,4,.7,0,4.6,2.4);
    environment?.dispose();
    environment=maker.fromScene(room,.025);
    room.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
    scene.environment=environment.texture;
    key.color.setRGB(...sunC);key.intensity=2.5;key.position.set(sun[0]*4,sun[1]*5,3.4);
    rim.color.setRGB(...sunC);rim.intensity=2.4;rim.position.set(2.6,1.6,-3);
    fill.color.setRGB(.55,.7,1);fill.intensity=.82;fill.position.set(-3,.6,2.5);
  }
  function prepare(name,options) {
    const {shadow,apart}=options;
    const rig=["mk42","midas","striker","gemini","igor","silver"].includes(name) ? mk42 : mk85;
    (rig===mk85?mk42:mk85).hide();
    mk85.root.visible=rig===mk85;
    mk42.root.visible=rig===mk42;
    const joints=rig.pose(name,WARDENS[name],options);
    const {hands,axes,frame}=joints;
    nano.nanoBoot.value=1-apart;
    nano.nanoFrame.value.copy(frame);
    const weapon=options.weapon;
    weapons.forEach((show,i)=>show({novaCharge:options.surge,pulse:options.surge},
      i===weapon?.code?weapon.open:0,hands,axes));
    build.finish.value=name.startsWith("mk")?0:.88;
    build.trim.value.setRGB(...(WARDENS[name].trim||[1,1,1]));
    build.coat.value.setRGB(...(WARDENS[name].plate||[1,1,1]));
    key.castShadow=shadow;
    return joints;
  }
  function fly(name,seed,saved) {
    if(!harbor || harbor.seed!==seed){
      harbor?.dispose();
      harbor=freeFlight(renderer,scene,sky,seed);
    }
    const craft=harbor.launch(name,saved);
    const pose=s=>prepare(name,{track:"harbor",stance:STANCES.stand,t:s.time*1000,
      yaw:s.yaw-Math.PI,pitch:0,angle:0,air:s.air,travel:s,power:1,deploy:1,aim:0,
      thrust:s.air?s.drive:0,inspection:0,surge:s.boost?.3:0,apart:0,shadow:true});
    return {...craft,canvas,get racing(){return craft.racing;},paint(dt,w,h,reduced){
      side=0;
      const scale=Math.min(window.devicePixelRatio||1,1920/Math.max(w,h),1.5);
      return craft.draw(dt,pose,WARDENS[name].light,Math.round(w*scale),Math.round(h*scale),reduced);
    }};
  }
  function render(name,options) {
    const {px}=options;
    if (side<px) {side=px;renderer.setSize(px,px,false);}
    const {feet,core,hands}=prepare(name,options);
    renderer.setViewport(0,0,px,px);
    renderer.setScissor(0,0,px,px);
    renderer.setScissorTest(true);
    renderer.render(scene,camera);
    core.center.project(camera);
    for(const foot of feet) {
      foot.sole.project(camera);
      foot.tip.project(camera);
    }
    return {source:renderer.domElement,core,hands:hands.map(p=>p.project(camera)),feet};
  }
  return {render,light,deck,pilot,fly,sample,ready:()=>!lost && !!environment};
}

// A private, local turntable. It shares the landscape renderer and has no job controls.
function openArmory(dialog,armors,reduced,resume,initial="mk85",bay) {
  const el=id=>document.getElementById(id);
  const canvas=el("turntable"),ctx=canvas.getContext("2d");
  const roster=[
    ["mk85","Mark 85","Ascent / Nanotech"],
    ["mk42","Mark 42","Ascent / Magnetic"],
    ["hulkbuster","Hulkbuster","Heavy / Impact"],
    ["silver","Silver","Interceptor / Blade array"],
    ["midas","Midas","Gold / Solar"],
    ["striker","Striker","Siege / Impact drivers"],
    ["gemini","Gemini","Orbital / Twin boosters"],
    ["heartbreaker","Heartbreaker","Artillery / Amplifier"],
    ["redsnapper","Red Snapper","Recovery / Pincers"],
    ["shotgun","Shotgun","Pursuit / Supersonic"],
    ["igor","Igor","Heavy / Load lifter"],
    ["bones","Bones","Modular / Scatter"],
    ["friday","Friday","Recon / Wideband"],
    ["jarvis","Jarvis","Projection / Phase shift"]
  ];
  let index=Math.max(0,roster.findIndex(row=>row[0]===initial)), yaw=0, start=0, clock=0, last, frame, pointer, moved=false;
  const spar=el("spar"), loadout=el("loadout");
  const weapons=["Deploy","Pulse","Prism","Nova"];
  let preset=0, equip=0;
  let duel=false, choosing=false, rival=index===2?0:2;
  const fly=el("flight-mode");
  let craft=null,previousFlight,destination,position;
  const flightKeys={KeyQ:"ControlLeft",KeyE:"Space",ShiftRight:"ShiftLeft",ControlRight:"ControlLeft"};
  const held=new Set();
  const inputs=[...el("flight-controls").querySelectorAll("button")];
  function thrust(code,active) {
    if(!craft)return;
    const key=flightKeys[code]||code;
    if(active)held.add(code);else held.delete(code);
    const down=[...held].some(other=>(flightKeys[other]||other)===key);
    if(down)craft.keys.add(key);else craft.keys.delete(key);
    for(const b of inputs)if(b.dataset.key===key)b.classList.toggle("held",down);
  }
  function release(){
    if(!craft)return;
    held.clear();craft.keys.clear();previousFlight=pointer=undefined;
    restStick();
    for(const b of inputs)b.classList.remove("held");
  }
  for(const b of inputs) {
    b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);thrust(b.dataset.key,true);};
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>thrust(b.dataset.key,false);
  }
  const stick=el("stick");
  function restStick(){
    craft.stick.x=craft.stick.y=0;
    stick.firstElementChild.style.transform="";
  }
  function moveStick(e){
    if(!craft||!stick.hasPointerCapture(e.pointerId))return;
    const r=stick.getBoundingClientRect();
    const x=e.clientX-r.left-r.width*.5,y=e.clientY-r.top-r.height*.5;
    const k=Math.max(32,Math.hypot(x,y));
    craft.stick.x=x/k;
    craft.stick.y=-y/k;
    stick.firstElementChild.style.transform="translate("+32*x/k+"px,"+32*y/k+"px)";
  }
  stick.onpointerdown=e=>{stick.setPointerCapture(e.pointerId);moveStick(e);};
  stick.onpointermove=moveStick;
  stick.onpointerup=stick.onlostpointercapture=stick.onpointercancel=()=>{if(craft)restStick();};
  function recenter(){
    craft.recenter();
  }
  el("flight-orbit").onclick=()=>{
    if(craft.isOrbiting())recenter();
    else craft.steer(0,0,true);
    canvas.focus();
  };
  function launchPad(timed){
    release();recenter();
    destination=null;
    craft.home(timed);
    el("fly-route").textContent=timed?"End course":"Start course";
    canvas.focus();
  }
  el("flight-home").onclick=()=>launchPad(false);
  el("fly-route").onclick=()=>launchPad(!craft.racing);
  function visit(row,guided){
    release();
    craft.west.leave();
    destination=row.identity;
    if(guided)craft.travel(row.pad);
    else if(position.pad!==row.pad)craft.reset(row.pad);
    paint();
  }
  function inspect(identity){
    release();
    craft.west.leave();
    bay.open(identity);
  }
  function leaveWest(){
    release();craft.west.leave();canvas.focus();paint();
  }
  el("west-enter").onclick=()=>{
    if(craft.west.pending)return leaveWest();
    const row=bay.find(destination);
    if(!craft.west.near || row?.pad!==1 || row.signal==="Stale")return;
    release();canvas.focus();
    bay.save({...position.save,name:roster[index][0],pad:1,identity:destination});
    craft.west.enter(bay.layout(destination));
  };
  let unsaved=false;
  el("west-layout").onclick=()=>{
    if(!craft.west.inside)return;
    unsaved=!bay.layout(destination,craft.west.toggle());
    canvas.focus();
  };
  el("west-exit").onclick=leaveWest;
  function indoor(active){
    dialog.classList.toggle("inside",active);
    for(const id of ["west-status","west-layout","west-exit"])el(id).hidden=!active;
    el("bay-list").hidden=active;
    el("west-enter").hidden=el("bay-interact").hidden=true;
    canvas.setAttribute("aria-label",active?"West workspace. Walk with WASD, drag or use arrows to look, Escape to exit.":flightLabel);
    if(!active)unsaved=false;
    release();
  }
  el("bay-list").onclick=()=>inspect();
  el("bay-interact").onclick=()=>{
    if(!position || position.air || position.course)return;
    const row=bay.find(destination);
    inspect(row?.pad===position.pad?row.identity:undefined);
  };
  function navigation(s,w,h,show){
    position=s;
    el("bay-tools").hidden=!!s.course;
    if(s.course)return;
    const here=bay.pads[s.pad]?.items || [];
    if(!s.guided && s.pad>=0 && !here.some(r=>r.identity===destination))destination=here.length===1?here[0].identity:null;
    const row=bay.find(destination);
    const interact=el("bay-interact");
    const west=craft.west,door=el("west-enter");
    door.hidden=!west.near || row?.pad!==1 || row.signal==="Stale";
    if(!door.hidden)show("west-enter",west.pending?"Cancel entry":west.failed?"Retry West":"Enter West");
    interact.hidden=!s.atConsole && !here.length;
    show("bay-list",`${bay.label} · Destinations`);
    if(!interact.hidden)show("bay-interact",s.atConsole?"Use console":row?`Inspect ${row.id}`:`${roofs[s.pad]} roof · ${here.length} workspaces`);
    if(s.guided && row)show("flight-hint",`${roofs[row.pad]} · ${row.id} · Brake to cancel`);
    else if(s.atConsole)show("flight-hint","Console · Back out to the deck");
    else if(s.pad===0)show("flight-hint",w<720?"Stick to walk · Hold Lift to fly":"WASD to walk · Space to fly · F for destinations");
    else if(here.length && row)show("flight-hint",`${roofs[s.pad]} roof · ${row.signal} · ${w<720?"Tap Inspect":"F to inspect"}`);
    if(s.pad===1 && row && s.threshold!==undefined){
      show("flight-hint",west.pending?"Opening West…":west.failed?"Room unavailable · Safe on the roof":
        west.near?"West · Enter here (G)":`${s.direction} Walk to ${west.lit?"the arch":"West entry"} · ${Math.ceil(s.threshold)} m`);
    }
    if(!s.air && s.pad>=0 && !s.guided && s.speed<.05){
      const point={...s.save,name:roster[index][0],pad:s.pad,identity:destination};
      const next=JSON.stringify(point);
      if(next!==lastPoint){lastPoint=next;bay.save(point);}
    }
    ctx.save();
    ctx.font="600 12px system-ui";ctx.textAlign="center";
    const used=[];
    s.markers.forEach((marker,pad)=>{
      if(!marker || marker.distance<4 || (pad===0 && marker.distance>45))return;
      const {items,lead,name}=bay.pads[pad];
      if(pad && (!items.length || pad===s.pad))return;
      const {x,y}=marker.point;
      if((s.pad!==0 && Math.abs(x)>1) || Math.abs(y)>1)return;
      const markerRow=row?.pad===pad?row:lead;
      const text=pad?`${name} · ${markerRow.id}${items.length>1?" +"+(items.length-1):""}`:"Workspace console";
      const title=x<-1?"‹ "+text:x>1?text+" ›":text;
      const status=(pad?markerRow.signal+" · ":"")+Math.round(marker.distance)+" m";
      const width=Math.min(w-24,Math.max(ctx.measureText(title).width,ctx.measureText(status).width)+24);
      const left=Math.min(w-width-10,Math.max(10,(x+1)*w/2-width/2));
      let top=Math.max(w<720?165:116,(1-y)*h/2-55);
      for(const rect of used)if(left<rect.right && left+width>rect.left && Math.abs(top-rect.top)<50)top=rect.top+50;
      if(top>h-85)return;
      used.push({left,right:left+width,top});
      ctx.fillStyle="#06192adb";ctx.fillRect(left,top,width,44);
      ctx.fillStyle="#fff";ctx.fillText(title,left+width/2,top+17,width-10);
      ctx.fillStyle=signalLight[markerRow?.signal] || "#80f7f2";
      ctx.fillText(status,left+width/2,top+34);
      ctx.fillRect(left,top+42,width,2);
    });
    ctx.restore();
  }
  let lastPoint;
  el("show-controls").onclick=()=>{
    const help=el("flight-help");
    help.hidden=!help.hidden;
    el("show-controls").setAttribute("aria-expanded",String(!help.hidden));
    canvas.focus();
  };
  function readout(sample,w,h){
    const show=(id,value)=>{
      const text=String(value);
      if(el(id).textContent!==text)el(id).textContent=text;
    };
    if(el("flight-orbit").getAttribute("aria-pressed")!==String(sample.orbit))
      el("flight-orbit").setAttribute("aria-pressed",String(sample.orbit));
    show("telemetry",Math.round(sample.speed*3.6));
    show("altimeter",Math.round(sample.pos.y));
    show("flight-state",sample.mode);
    const lap=sample.course;
    const touch=w<720||window.matchMedia?.("(pointer:coarse)").matches;
    show("flight-hint",sample.orbit?(touch?"Orbit · Tap Orbit to follow":"Orbit · Double-click to follow"):
      sample.air?"":touch?"Hold Lift to take off":"Hold Space to lift   ·   Drag to steer   ·   C for precision");
    show("gate-score",lap?(lap.complete?"Course complete":lap.count+" / "+lap.total+" gates")+
      "   ·   "+lap.elapsed.toFixed(1)+" s":"");
    if(bay)navigation(sample,w,h,show);
    if(!lap?.aim)return;
    const {x,y,z}=lap.aim;
    if(z<0 && Math.abs(x)<-z*.54 && Math.abs(y)<-z*.4)return;
    const a=Math.atan2(-y,x||.00001);
    ctx.save();
    ctx.translate(w*.5+Math.cos(a)*w*.35,h*.5+Math.sin(a)*h*.27);
    ctx.fillStyle="#fff";ctx.shadowColor="#041124";ctx.shadowBlur=5;
    ctx.textAlign="center";ctx.font="600 12px system-ui";
    ctx.fillText(Math.round(lap.distance)+" m",0,25);
    ctx.rotate(a);
    ctx.beginPath();ctx.moveTo(12,0);ctx.lineTo(-7,8);ctx.lineTo(-3,0);ctx.lineTo(-7,-8);
    ctx.closePath();ctx.fill();ctx.restore();
  }
  const flightLabel="Flight. Space to lift, WASD to move, arrows or drag to steer, right drag for orbit, C for precision, R to recenter, Q to descend, Shift to boost, L to coast, X to brake";
  function leaveCourse(){
    release();
    craft?.west?.clear();
    if(bay)indoor(false);
    bay?.attach(null);
    canvas.setAttribute("aria-label","Drag to rotate the armor, or use the up and down arrows");
    craft?.canvas.remove();
    craft=null;
    dialog.classList.remove("flying");
    el("flight-pane").hidden=true;
    fly.textContent="Fly";
    window.removeEventListener("blur",release);
  }
  fly.onclick=()=>{
    if (craft) {leaveCourse();select(0);return;}
    if(!armors.ready)return;
    const saved=bay?.restore();
    destination=saved?.identity;
    craft=armors.fly(roster[index][0],bay?.seed,saved);
    if(bay)craft.lights(bay.pads);
    bay?.attach({visit,exit(){craft.west.clear();dialog.close();},resume(){release();canvas.focus();paint();},
      refresh(){
        craft.lights(bay.pads);
        if(destination && !bay.find(destination)){
          craft.west.clear();release();
          destination=null;
          craft.cancel();
        }
      }});
    craft.canvas.id="flight-world";
    dialog.insertBefore(craft.canvas,canvas);
    el("flight-orbit").setAttribute("aria-pressed","false");
    el("fly-route").textContent="Start course";
    el("flight-help").hidden=true;
    el("show-controls").setAttribute("aria-expanded","false");
    el("flight-suit").textContent=roster[index][1];
    canvas.setAttribute("aria-label",flightLabel);
    dialog.classList.add("flying");
    el("flight-pane").hidden=false;
    fly.textContent="Armory";
    window.addEventListener("blur",release);
    canvas.focus();
    paint();
  };
  function select(delta) {
    if (choosing) {
      do {rival=(rival+delta+roster.length)%roster.length;} while (rival===index && delta);
      if (rival===index) rival=(index+1)%roster.length;
    } else {
      index=(index+delta+roster.length)%roster.length;
    }
    loadout.hidden=duel||choosing;
    fly.hidden=duel||choosing;
    loadout.textContent=weapons[preset];

    yaw=.28; start=clock; moved=false;
    el("armor-name").textContent=roster[choosing?rival:index][1];
    el("armor-spec").textContent=choosing?"Opponent · vs "+roster[index][1]:roster[index][2];
    el("armor-index").textContent=String((choosing?rival:index)+1).padStart(2,"0")+" / "+roster.length;
    paint();
  }
  function paint(now) {
    cancelAnimationFrame(frame);
    if (!dialog.open || document.hidden) return;
    if (now!==undefined) {
      if (last!==undefined) clock+=Math.min(64,now-last);
      last=now;
    }
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,window.devicePixelRatio);
    if (!w || !h) return;
    if (canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)) {
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,w,h);
    const small=w<690, x=w*(small?.5:.58), y=h*(small?.545:.465);
    const name=roster[choosing?rival:index][0], light=WARDENS[name].light.map(v=>255*v);
    const size=Math.min(h*(small?.62:.765),w*(small?.78:.56));
    const age=reduced.matches?3:(clock-start)/1000;
    const angle=yaw+(moved||reduced.matches?0:.31*Math.sin(age*.74));
    spar.disabled=!armors.ready;
    loadout.disabled=fly.disabled=!armors.ready;
    if (craft && armors.ready) {
      const dt=previousFlight===undefined || bay?.inspecting?0:(clock-previousFlight)/1000;
      previousFlight=clock;
      const sample=craft.paint(dt,w,h,reduced.matches);
      if(bay && !!sample.inside!==dialog.classList.contains("inside"))indoor(!!sample.inside);
      if(sample.inside){
        const row=bay.find(destination);
        const label=sample.layout==="studio"?"Studio":"Briefing";
        const text=`West · ${bay.label} · ${row.id} · ${label}${unsaved?" (unsaved)":""}`;
        if(el("west-status").textContent!==text){
          el("west-status").textContent=text;
          el("west-layout").textContent=sample.layout==="studio"?"Switch to briefing":"Switch to studio";
        }
        const hint=sample.exitDistance<2?"West exit · G or Escape":`Walk · Drag to look · Exit ${Math.ceil(sample.exitDistance)} m`;
        if(el("flight-hint").textContent!==hint)el("flight-hint").textContent=hint;
      }else readout(sample,w,h);
      if(!bay?.inspecting)frame=requestAnimationFrame(paint);
      return;
    }
    if (duel && armors.ready) {
      if (controls.paint(ctx,armors,w,h,clock,reduced.matches)) frame=requestAnimationFrame(paint);
      return;
    }
    const deck=y+size*.49;
    ctx.save();ctx.translate(x,deck);ctx.scale(1,.21);
    const r=size*.42;
    armors.halo(light,0,0,r*1.5,.22,ctx);
    ctx.lineWidth=2;
    for (const factor of [.83,.97,1]) {
      ctx.strokeStyle=factor===.97?"#c1edffa0":"#94cffc40";
      ctx.beginPath();ctx.arc(0,0,r*factor,0,2*Math.PI);ctx.stroke();
    }
    ctx.rotate(-angle);
    for(let i=0;i<72;i++){
      ctx.fillStyle=i%6?"#acc6df60":"#cdf8ffeb";
      ctx.fillRect(r*.89,0,r*(i%6?.018:.055),2);
      ctx.rotate(Math.PI/36);
    }
    ctx.restore();
    if (armors.ready) {
      const fit=size/(WARDENS[name].tall||1);
      const equipPhase=reduced.matches?1:Math.min(1,(clock-equip)/470);
      const formation=reduced.matches?1:Math.min(1,age/1.18);
      const open=preset&&!choosing?Math.min(equipPhase,formation):0;
      armors.warden(name,{ctx,x,y:y+(size-fit)*.5,size:fit,yaw:angle,t:reduced.matches?0:clock,
        track:"gallery-"+name,stance:blend("stand","hover",open*.72),
        inspection:open,deploy:Math.min(1,age/1.12),apart:name==="mk85"?1-formation:0,
        weapon:{code:preset-1,open},surge:open*(.44+.35*Math.sin(age*2.8)),detail:1.25});
    }
    el("armor-hint").textContent=armors.failed?"Ascent unavailable":
      !armors.ready?"Loading Ascent…":choosing?"Choose opponent":"Drag to rotate";
    if (!armors.failed && (!reduced.matches || !armors.ready)) frame=requestAnimationFrame(paint);
  }
  const refresh=()=>{last=undefined;paint();};
  const controls=matchControls(dialog,canvas,refresh,armors.pilot);
  const visibility=()=>{if(document.hidden){controls.blur();release();}else refresh();};
  canvas.onpointerdown=e=>{
    if (duel||pointer) return;
    canvas.setPointerCapture(e.pointerId);
    pointer={x:e.clientX,y:e.clientY,id:e.pointerId,orbit:e.button===2||e.altKey||craft?.isOrbiting()};
  };
  canvas.oncontextmenu=e=>{if(craft)e.preventDefault();};
  canvas.onwheel=e=>{
    if(!craft||craft.west?.inside||e.ctrlKey)return;
    e.preventDefault();
    craft.zoom(e.deltaY*(e.deltaMode?16:1));
  };
  canvas.ondblclick=()=>{if(craft && !craft.west?.inside)recenter();};

  loadout.onclick=()=>{
    preset=(preset+1)%weapons.length;
    loadout.textContent=weapons[preset];
    equip=clock;
    paint();
  };
  spar.onclick=()=>{
    if (duel) {
      duel=choosing=false;
      controls.stop();
    } else if (choosing) {
      duel=true;
    } else {
      choosing=true;
      if (rival===index) rival=index===2?0:2;
    }
    dialog.classList.toggle("duel",duel);
    spar.textContent=duel?"Armory":choosing?"Start fight":"Fight";
    for (const dir of ["prev","next"]) el("armor-"+dir).setAttribute("aria-label",
      (dir==="prev"?"Previous ":"Next ")+(choosing?"opponent":"armor"));
    if (duel) controls.start(roster[index],roster[rival],preset);
    else select(0);
  };
  canvas.onpointermove=e=>{
    if (e.pointerId!==pointer?.id) return;
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
    pointer.x=e.clientX;pointer.y=e.clientY;
    if(craft) {
      const gain=craft.keys.has("KeyC")?.00125:e.pointerType==="touch"?.006:.0036;
      if(craft.west?.inside)craft.west.steer(dx*gain,dy*gain*.82);
      else craft.steer(dx*gain,dy*gain*.82,pointer.orbit||craft.keys.has("KeyO"));
    }
    else {yaw+=dx*.012;moved=true;paint();}
  };
  canvas.onlostpointercapture=()=>{pointer=undefined;};
  el("armor-close").onclick=()=>dialog.close();
  el("armor-prev").onclick=()=>select(-1);
  el("armor-next").onclick=()=>select(1);
  dialog.onkeydown=e=>{
    if (craft) {
      if(bay && e.code==="KeyG" && !e.repeat){
        e.preventDefault();
        if(craft.west.inside)leaveWest();
        else if(!el("west-enter").hidden)el("west-enter").click();
        return;
      }
      if((craft.west?.inside || craft.west?.pending) && e.code==="Escape"){
        e.preventDefault();leaveWest();return;
      }
      if(craft.west?.inside && ["KeyF","KeyR","KeyH","Home"].includes(e.code))return;
      if(e.code==="KeyF" && !e.repeat && bay && !position?.course){
        e.preventDefault();
        el(el("bay-interact").hidden?"bay-list":"bay-interact").click();return;
      }
      if(e.code==="KeyR"){e.preventDefault();recenter();return;}
      if(e.code==="KeyH"&&!e.repeat){e.preventDefault();el("show-controls").click();return;}
      if(e.code==="Home"&&!e.repeat){e.preventDefault();el("flight-home").click();return;}
      if (["KeyW","KeyS","KeyD","KeyA","Space","ControlLeft","ShiftLeft","KeyX","KeyL","KeyC","KeyO","ArrowLeft","ArrowRight","ArrowUp","ArrowDown",...Object.keys(flightKeys)].includes(e.code)) {
        e.preventDefault();thrust(e.code,true);
      }
      return;
    }
    if (duel) return controls.key(e,true);
    else if (e.key==="ArrowRight"||e.key==="ArrowLeft") select(e.key==="ArrowRight"?1:-1);
    else if (e.key==="ArrowUp"||e.key==="ArrowDown") {
      moved=true;yaw+=e.key==="ArrowUp"?.25:-.25;paint();
    } else return;
    e.preventDefault();
  };
  dialog.onkeyup=e=>{if(craft)thrust(e.code,false);else if(duel)controls.key(e,false);};
  const observer=new ResizeObserver(refresh);
  dialog.onclose=()=>{
    observer.disconnect();cancelAnimationFrame(frame);
    leaveCourse();fly.hidden=false;
    controls.stop();
    dialog.classList.remove("duel");spar.textContent="Fight";
    el("armor-prev").setAttribute("aria-label","Previous armor");
    el("armor-next").setAttribute("aria-label","Next armor");
    reduced.removeEventListener("change",refresh);
    document.removeEventListener("visibilitychange",visibility);
    resume();
  };
  dialog.showModal();
  resume();
  observer.observe(canvas);
  reduced.addEventListener("change",refresh);
  document.addEventListener("visibilitychange",visibility);
  select(0);
}
