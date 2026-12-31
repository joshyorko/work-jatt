const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const read = name => fs.readFileSync(path.join(__dirname, "../scripts/dashboard", name), "utf8");
const scene = read("avatars.js") + read("wardens.js") + read("scene.js");
const one = {profile:"work", id:"one", port:1234};
const two = {profile:"work", id:"two"};

test("verified destinations keep roofs through reordering, arrivals, departures and reloads",()=>{
  const {destinations}=vm.runInNewContext(read("destinations.js")+"\n({destinations})");
  const fleet=Array.from({length:13},(_,i)=>({profile:"work",identity:`key${i}`,id:`demo${i}`,state:"Running"}));
  const saved=rows=>new Map(rows.map(r=>[r.identity,r.pad]));
  const first=destinations([one],new Map());
  assert.equal(first.length,0);
  const single=destinations(fleet.slice(0,1),new Map());
  assert.equal(single[0].pad,1);
  const many=destinations(fleet,saved(single));
  assert.equal(many.length,13);
  assert.equal(new Set(many.map(r=>r.pad)).size,4);
  const previous=saved(many);
  const restored=new Map(Object.entries(JSON.parse(JSON.stringify(Object.fromEntries(previous)))));
  const next=destinations(fleet.slice(1).reverse().concat({...one,identity:"replacement"}),restored);
  for(const row of next)if(previous.has(row.identity))assert.equal(row.pad,previous.get(row.identity));
  assert.equal(next.some(row=>row.identity==="key0"),false);
});

test("roof signals follow verified inventory, jobs, forwards and task outcomes",()=>{
  const signal=vm.runInNewContext(read("destinations.js")+"\nworkspaceSignal");
  const machine={...two,identity:"demo",state:"Running"};
  assert.equal(signal(machine),"Running");
  assert.equal(signal({...machine,t3:1234}),"Connected");
  assert.equal(signal({...machine,port:1234}),"Connected");
  assert.equal(signal(machine,{busy:true,action:"launch",workspace:"two"}),"Launching");
  assert.equal(signal({...machine,tasks:{diagnose:{busy:true}}}),"Task busy");
  assert.equal(signal({...machine,tasks:{diagnose:{error:true}}}),"Failed");
  assert.equal(signal({...machine,state:"Unknown"}),"Unknown");
  assert.equal(signal({...machine,state:"Stopped",port:1234}),"Offline");
  assert.equal(signal(machine,null,true),"Stale");
});

// Record each suit instead of rendering it. No WebGL, timers, server or dashboard data.
function fixture() {
  const frames = new Map(), elements = {}, events = {}, docks = [];
  let serial = 0, resize, intersect, now = 10000, suits = [];
  const motion = {matches:false, addEventListener(_, fn) { events.motion=fn; }};
  const element = () => ({style:{}, setAttribute(name,value) { this[name]=value; },
    append(child) { docks.push(child); }, remove() { docks.splice(docks.indexOf(this),1); }, getContext:()=>paint, addEventListener(){}});
  const document = {
    hidden:false,
    addEventListener(name, fn) { events[name]=fn; },
    getElementById:id=>elements[id]=element(),
    createElement:element
  };
  const paint = new Proxy({}, {get:(target,key)=>key in target ? target[key] : ()=>({addColorStop(){}})});
  const env = vm.createContext({
    document, window:{devicePixelRatio:2}, matchMedia:()=>motion, console,
    ResizeObserver:class {constructor(fn) { resize=fn; } observe() {}},
    IntersectionObserver:class {constructor(fn) { intersect=fn; } observe() {}},
    requestAnimationFrame(fn) { frames.set(++serial,fn); return serial; },
    cancelAnimationFrame(id) { frames.delete(id); },
    record(name,pose) {
      suits.push({name,...pose});
      return {core:{x:pose.x,y:pose.y-pose.size*.2}};
    }, clear:()=>{ suits=[]; }
  });
  vm.runInContext(scene+`
    const original=warders;
    warders=(ctx,redraw)=>({...original(ctx,redraw),warden:record});`,env);
  const update=env.landscape(element());
  paint.save=()=>{};
  paint.drawImage=()=>{ suits=[]; };
  function step(ms=40) {
    assert.equal(frames.size,1);
    const [[id,callback]]=frames;
    frames.delete(id);
    callback(now+=ms);
  }
  function run(ms) { for (let i=0;i<ms/50;i++) step(50); }
  return {
    env, update, elements, docks, frames, step, run,
    size(width=1200,height=200) { resize([{contentRect:{width,height}}]); },
    visible(isIntersecting) { intersect([{isIntersecting}]); },
    hidden(value) { document.hidden=value; events.visibilitychange(); },
    reduce(value) { motion.matches=value; events.motion(); },
    suits:()=>suits
  };
}

test("status before layout, hidden tabs and zero-size canvases never tick unpainted",()=>{
  const f=fixture();
  f.update(.6,[]);
  assert.equal(f.frames.size,0);
  f.size(); f.step();
  f.hidden(true); f.size(0,0); f.hidden(false);
  assert.equal(f.frames.size,0);
  f.size(); f.visible(false);
  assert.equal(f.frames.size,0);
  f.visible(true); f.step();
});

test("machine names choose the suit, 85 is always MK85 and other names stay stable",()=>{
  const {env}=fixture(), pick=id=>({...env.wardenFor(id)});
  const names=/^NAMES = \((.*)\)$/m.exec(fs.readFileSync(path.join(__dirname,"../scripts/jatt-devsy.py"),"utf8"))[1].match(/[a-z]+/g);
  assert.deepEqual([...vm.runInContext("WARDEN_NAMES",env)].sort(),[...names].sort());
  for (const name of names) assert.deepEqual(pick("mark-"+name+"-07"),{name,number:"07"});
  assert.deepEqual(pick("mark-igor-85"),{name:"mk85",number:"85"});
  assert.deepEqual(pick("mark-igor-42"),{name:"mk42",number:"42"});
  assert.deepEqual(pick("two"),pick("two"));
});

test("only a new workspace assembles, even when the fleet changes order or light",()=>{
  const f=fixture();
  f.size(); f.update(-.5,[one]);
  assert.equal(f.suits()[0].apart,1);
  f.run(3000);
  const [first]=f.suits();
  assert.equal(first.apart,0);
  f.update(-.4,[two,one]);
  const [neighbor,same]=f.suits();
  assert.equal(same.x,first.x);
  assert.equal(same.apart,0);
  assert.equal(neighbor.apart,1);
  assert.equal(f.docks.length,2);
  f.update(-.4,[two]); f.step();
  assert.equal(f.suits()[0].x,neighbor.x);
  assert.equal(f.docks.length,1);
  f.update(-.4,[{...two,profile:"personal"}]); f.step();
  assert.ok(f.suits()[0].apart>.98);
});

test("the launching machine flies from the tower, survives refresh and stops with its job",()=>{
  const f=fixture();
  f.size(); f.update(-.5,[]); f.step();
  f.update(-.5,[],123,true,"mark-midas-12"); f.run(500);
  const [start]=f.suits();
  assert.equal(start.name,"midas");
  f.run(1000);
  const [moving]=f.suits();
  assert.ok(moving.x>start.x && moving.y<start.y);
  f.hidden(true); f.update(-.3,[],123,true,"mark-midas-12"); f.hidden(false); f.step(50000);
  assert.deepEqual(f.suits()[0].x,moving.x);
  f.update(-.3,[],null); f.step();
  assert.equal(f.suits().length,0);
});

test("a suit flies out, performs and returns to the same pad",()=>{
  for (const id of ["mark-midas-01","mark-striker-01","mark-silver-01","mark-friday-01","mark-jarvis-01","mark-hulkbuster-01","mark-heartbreaker-01",
    "mark-shotgun-01","mark-gemini-01","mark-redsnapper-01","mark-igor-01","mark-bones-01","mark-bones-85"]) {
    const f=fixture();
    f.size(); f.update(-.5,[{profile:"work",id,port:1}]); f.run(3000);
    const [rest]=f.suits();
    f.docks[0].onclick();
    let farthest=0;
    for (let i=0;i<171;i++) {
      f.step(50);
      for (const suit of f.suits()) {
        for (const key of ["x","y","size","angle"]) assert.ok(Number.isFinite(suit[key]),id+" "+key);
        assert.ok(suit.stance.every(Number.isFinite),id);
        farthest=Math.max(farthest,suit.x-rest.x);
      }
    }
    assert.ok(farthest>200,id);
    f.run(200);
    assert.equal(f.suits()[0].x,rest.x);
    assert.equal(f.elements.tale.textContent,"");
  }
});

test("the tower launches every suit once, then the pads come back",()=>{
  const f=fixture();
  f.size(); f.update(-.5,[one]); f.run(3000);
  f.elements["tower-secret"].onclick();
  assert.match(f.elements.tale.textContent,/hangar is open/);
  f.run(6800);
  assert.equal(new Set(f.suits().map(s=>s.name)).size,13);
  f.run(5600);
  assert.equal(f.suits().length,1);
  f.elements["tower-secret"].onclick();
  f.docks[0].onclick();
  assert.match(f.elements.tale.textContent,/hangar is open/);
});

test("reduced motion shows a still scene until it is dismissed, and power follows the connection",()=>{
  const f=fixture();
  f.size(); f.update(-.5,[one]); f.step();
  f.reduce(true);
  f.update(-.5,[one]);
  assert.ok(f.suits()[0].power>.8);
  f.update(-.5,[one],null,false);
  assert.ok(f.suits()[0].power<.2);
  f.docks[0].onclick();
  assert.equal(f.frames.size,0);
  assert.notEqual(f.elements.tale.textContent,"");
  f.docks[0].onclick();
  assert.equal(f.elements.tale.textContent,"");
  f.docks[0].onclick(); f.update(-.5,[]);
  assert.equal(f.elements.tale.textContent,"");
  f.reduce(false); f.step();
});

test("armory switches suits and rivals, cycles weapons, and cleans up on close",()=>{
  const {env,elements,frames}=fixture();
  const el=id=>elements[id]??={style:{},setAttribute(key,v){this[key]=v;},getAttribute(key){return this[key];}};
  env.document.getElementById=el;
  const ctx=new Proxy({}, {get:()=>()=>{}});
  Object.assign(el("turntable"), {clientWidth:1024,clientHeight:720,getContext:()=>ctx});
  env.document.removeEventListener=()=>{};
  env.ResizeObserver=class {observe(){} disconnect(){}};
  let viewport;
  const gallery={addEventListener(){},removeEventListener(){},insertBefore(c){viewport=c;},classList:{add(){},toggle(){},remove(){},contains(){return false;}},showModal(){this.open=true;}};
  const casts=[];
  const keys=new Set();
  let selected;
  el("stick").firstElementChild={style:{}};
  const armors={ready:true,halo(){},deck(){},fly(name) {
    selected=name;
    return {keys,stick:{},canvas:{remove(){viewport=null;}},
      paint:()=>({air:true,speed:50,pos:{y:34},mode:"Cruise"})};
  },warden(name,options) {
    casts.push({name,...options});
    return {core:{x:12,y:32},hands:[{},{}]};
  }};
  const motion={matches:true,addEventListener(){},removeEventListener(){}};
  env.window.addEventListener=env.window.removeEventListener=()=>{};
  el("turntable").focus=()=>{};
  el("commands").querySelectorAll=el("flight-controls").querySelectorAll=()=>[];
  vm.runInContext(read("combat.js")+read("sparring.js"),env);
  env.openArmory(gallery,armors,motion,()=>{});
  assert.equal(casts.at(-1).name,"mk85");
  for(const code of [0,1,2,-1]) {
    el("loadout").onclick();
    assert.equal(casts.at(-1).weapon.code,code);
  }
  el("armor-next").onclick();
  assert.equal(casts.at(-1).name,"mk42");
  el("flight-mode").onclick();
  assert.equal(selected,"mk42");
  assert.equal(viewport.id,"flight-world");
  assert.equal(el("telemetry").textContent,"180");
  assert.equal(el("altimeter").textContent,"34");
  const key=code=>({code,preventDefault(){}});
  gallery.onkeydown(key("KeyQ"));
  gallery.onkeydown(key("ControlRight"));
  gallery.onkeyup(key("KeyQ"));
  assert.ok(keys.has("ControlLeft"));
  gallery.onkeyup(key("ControlRight"));
  assert.equal(keys.size,0);
  gallery.onkeydown(key("KeyW"));
  assert.ok(keys.has("KeyW"));
  el("flight-mode").onclick();
  assert.equal(keys.size,0);
  assert.equal(el("flight-pane").hidden,true);
  assert.equal(viewport,null);
  assert.equal(frames.size,0);
  el("spar").onclick();
  assert.equal(casts.at(-1).name,"hulkbuster");
  el("armor-prev").onclick();
  assert.equal(casts.at(-1).name,"mk85");
  assert.equal(frames.size,0);
  el("spar").onclick();
  assert.deepEqual(casts.slice(-2).map(p=>p.name),["mk42","mk85"]);
  el("pause-match").onclick();
  assert.equal(frames.size,0);
  motion.matches=false;
  el("spar").onclick();
  assert.equal(frames.size,1);
  gallery.onclose();
  assert.equal(frames.size,0);
  armors.roster=vm.runInContext("crewRoster",env);
  env.openArmory(gallery,armors,motion,()=>{},"mk42");
  assert.equal(casts.at(-1).name,"courier");
  assert.equal(el("loadout").hidden,true);
  el("armor-next").onclick();
  assert.equal(casts.at(-1).name,"survey");
  el("spar").onclick();
  assert.equal(casts.at(-1).name,"courier");
  gallery.onclose();
});

test("public flyouts take off, coast and stop without a connected simulator",async()=>{
  const {flypast,pilot}=await import("../scripts/dashboard/pilot.js");
  const pass=flypast({},"launch");
  assert.ok(pass(.35).now.height>0);
  assert.ok(pass(1).now.forward>0);
  assert.ok(pass(3.6).now.speed<.01);
  assert.equal(pass(3.6).progress,1);
  const engine=pilot({});
  engine.keys.add("Space");engine.advance(.1);
  engine.keys.clear();engine.keys.add("ControlLeft");
  for(let i=0;i<10;i++)engine.advance(.1);
  assert.equal(engine.advance(0).height,0);
});

// Run public input and timing logic without requiring the private simulator.
async function flightFixture(move) {
  const T=await import("../scripts/dashboard/three.core.min.js");
  const env=vm.createContext({T,move,coasting:s=>s.keys.has("KeyL"),reactorStep(s,dt){s.energy-=dt;}});
  vm.runInContext(read("pilot.js").replace(/^import .*$/gm,"").replace(/^export /gm,""),env);
  return env;
}

test("the pilot advances both Ascent steps at 120 Hz and clips long background frames",async()=>{
  const frames=[];
  const {pilot}=await flightFixture((s,dt)=>frames.push({boost:s.hardware.boost,coast:s.coasting,dt}));
  const craft=pilot({heavy:true});
  craft.keys.add("KeyL");
  craft.advance(1/240);
  assert.equal(frames.length,0);
  const sample=craft.advance(1/240);
  assert.equal(frames.length,1);
  assert.equal(frames[0].dt,1/120);
  assert.equal(sample.energy,100-1/120);
  assert.ok(frames[0].coast);
  craft.advance(10);
  assert.equal(frames.length,19);
  pilot("mk85").advance(1/120);
  assert.ok(frames[0].boost<frames.at(-1).boost);
});

test("flyouts use repeatable samples, including after a replay or a seek",async()=>{
  const {flypast}=await flightFixture((s,dt)=>{
    if(s.keys.has("KeyW"))s.pos.z-=50*dt;
    if(s.keys.has("Space"))s.pos.y+=10*dt;
    if(s.keys.has("ControlLeft"))s.pos.y=Math.max(0,s.pos.y-dt*10);
    s.air=s.pos.y>0;
  });
  const pass=flypast("mk42","launch");
  const mid=pass(1);
  assert.ok(mid.progress>0&&mid.progress<1);
  assert.ok(mid.history[0].distance<mid.now.distance);
  assert.equal(pass(3.6).progress,1);
  assert.deepEqual(pass(1),mid);
  const home=flypast("mk42","return");
  assert.equal(home(0).now.air,true);
  assert.equal(home(2.25).now.air,false);
});

test("tap jumps, hold engages the pilot, release hovers and guard descends",()=>{
  const m=bout(()=>{
    let altitude;
    const keys=new Set();
    return {keys,sync(x,y){altitude=y;},
      advance:()=>({height:keys.has("ControlLeft")?0:altitude,x:-16,lateral:0,vertical:0})};
  });
  const [p]=m.actors;
  m.tap("jump");
  m.frames(9);
  assert.ok(p.y>0);
  assert.equal(p.flight,null);
  m.set("jump",true);
  m.frames(14);
  m.set("jump",false);
  assert.ok(p.flight);
  const y=p.y;
  m.frames(6);
  assert.equal(p.y,y);
  m.set("block",true);
  m.frames(1);
  assert.equal(p.y,0);
  assert.equal(p.flight,null);
});

function bout(pilot) {
  const env=vm.createContext({});
  vm.runInContext(read("avatars.js")+read("combat.js"),env);
  const match=env.createMatch("mk85","hulkbuster",2,pilot);
  match.frames=count=>{for(let i=0;i<count;i++)match.advance(1/60);};
  match.tap=key=>{match.set(key,true);match.set(key,false);};
  match.frames(80);
  return match;
}

test("movement, jumping, blocking and cooldowns use simulation time",()=>{
  const m=bout(), [p]=m.actors;
  const x=p.x;
  m.set("right",true); m.frames(10); m.set("right",false);
  assert.ok(p.x>x);
  m.tap("jump");m.frames(8);
  assert.ok(p.y>0);
  m.pause(true);
  const frozen=JSON.stringify(m.actors);
  m.frames(40);
  assert.equal(JSON.stringify(m.actors),frozen);
  m.pause(false);m.frames(50);
  assert.equal(p.y,0);
  m.set("block",true);m.frames(2);
  assert.equal(p.guard,true);
  m.set("block",false);m.frames(2);
  m.tap("pulse");m.frames(16);
  assert.equal(m.shots.length,1);
  assert.ok(p.energy<75);
  m.tap("beam");m.frames(1);
  assert.equal(p.move.key,"pulse");
});

test("attacks reach the opponent, spend energy and respect range",()=>{
  const m=bout(), [p,cpu]=m.actors;
  m.tap("kick");m.frames(16);
  assert.equal(cpu.hp,100);
  const close=bout(), [hero,opponent]=close.actors;
  opponent.x=hero.x+1;
  close.tap("jab");close.frames(8);
  assert.ok(opponent.hp<100);
  assert.equal(hero.chain,1);
  close.tap("jab");close.frames(13);
  assert.equal(hero.move.key,"cross");
  const cannon=bout();
  cannon.tap("beam");cannon.frames(2);
  assert.ok(cannon.actors[0].energy<10);
  assert.equal(cannon.actors[0].move.key,"beam");
  assert.equal(p.chain,0);
});

test("two knockouts finish a match, and a timeout can award the CPU a round",()=>{
  const m=bout();
  for(let i=1;i<=2;i++) {
    const [a,b]=m.actors;
    b.x=a.x+1;b.hp=1;
    m.tap("jab");m.frames(8);
    assert.equal(m.wins[0],i);
    if(i===1){assert.equal(m.phase,"result");m.frames(210);}
  }
  assert.equal(m.phase,"over");
  const t=bout();
  t.actors[0].hp=55;t.timer=.01;t.frames(2);
  assert.equal(t.wins[1],1);
  assert.equal(t.winner,1);
});

test("an unattended opponent attacks and all combat positions stay bounded",()=>{
  const m=bout();
  for(let i=0;i<3600;i++){
    m.frames(1);
    for(const f of m.actors) {
      assert.ok(f.hp>=0 && f.hp<=100 && f.energy>=0 && f.energy<=100);
      assert.ok(Math.abs(f.x)<=4 && f.y>=0 && f.y<2.1);
    }
    if(m.phase==="result")break;
  }
  assert.equal(m.winner,1);
});
