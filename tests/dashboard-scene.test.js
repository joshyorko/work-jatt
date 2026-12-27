const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const scene = fs.readFileSync(path.join(__dirname, "../scripts/dashboard/scene.js"), "utf8");
const one = {profile:"work", id:"one", port:1234};
const two = {profile:"work", id:"two"};

// Record foreground drawing in CSS pixels. No timers, server or dashboard data.
function fixture() {
  const frames = new Map(), buttons = {}, events = {};
  let serial = 0, resize, intersect, now = 10000;
  let marks = [];
  const motion = {matches:false, addEventListener(_, fn) { events.motion=fn; }};
  const document = {
    hidden:false,
    addEventListener(name, fn) { events[name]=fn; },
    getElementById(id) {
      return buttons[id]={style:{}, setAttribute(name,value) { this[name]=value; }};
    },
    createElement() { return {getContext:()=>background}; }
  };
  const background = new Proxy({}, {get:()=>()=>({addColorStop(){}})});
  const ctx = Object.assign(Object.create(background), {
    drawImage() { marks=[]; },
    translate(x,y) { marks.push({x,y,alpha:this.globalAlpha}); },
    fillRect() { if (this.fillStyle==="#53ffdc") marks.push({connected:true}); }
  });
  const env = vm.createContext({
    document, window:{devicePixelRatio:2}, matchMedia:()=>motion,
    ResizeObserver:class {constructor(fn) { resize=fn; } observe() {}},
    IntersectionObserver:class {constructor(fn) { intersect=fn; } observe() {}},
    requestAnimationFrame(fn) { frames.set(++serial,fn); return serial; },
    cancelAnimationFrame(id) { frames.delete(id); }
  });
  vm.runInContext(scene,env);
  const update=env.landscape({getContext:()=>ctx});
  function step(ms=40) {
    assert.equal(frames.size,1);
    const [[id,callback]]=frames;
    frames.delete(id);
    callback(now+=ms);
  }
  return {
    update, buttons, frames, step,
    size(width=1200,height=200) { resize([{contentRect:{width,height}}]); },
    visible(isIntersecting) { intersect([{isIntersecting}]); },
    hidden(value) { document.hidden=value; events.visibilitychange(); },
    reduce(value) { motion.matches=value; events.motion(); },
    cabins:()=>marks.filter(m=>m.x>300 && m.x<650 && m.y>=170).sort((a,b)=>a.x-b.x),
    rocket:()=>marks.find(m=>m.x>=444 && m.x<560 && m.y<=130),
    connected:()=>marks.some(m=>m.connected)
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

test("only a new workspace arrives, even when the fleet changes order or light",()=>{
  const f=fixture();
  f.size(); f.update(-.5,[one]);
  for (let i=0;i<12;i++) f.step(60);
  const [first]=f.cabins();
  assert.equal(first.alpha,1);
  f.update(-.4,[two,one]);
  const [same,neighbor]=f.cabins();
  assert.deepEqual(same,first);
  assert.equal(neighbor.alpha,0);
  f.update(-.4,[two]); f.step();
  assert.equal(f.cabins()[0].x,neighbor.x);
  f.update(-.4,[{...two,profile:"personal"}]); f.step();
  assert.ok(f.cabins()[0].alpha<.02);
});

test("launch starts at the lake, survives refresh and pause, stops with its job",()=>{
  const f=fixture();
  f.size(); f.update(-.5,[]); f.step();
  f.update(-.5,[],123); f.step(0);
  const start=f.rocket();
  assert.equal(start.y,130);
  for(let i=0;i<20;i++) f.step(50);
  const moving=f.rocket();
  assert.ok(moving.y<start.y);
  f.hidden(true); f.update(-.3,[],123); f.hidden(false); f.step(50000);
  assert.deepEqual(f.rocket(),moving);
  f.update(-.3,[],null); f.step();
  assert.equal(f.rocket(),undefined);
});

test("discoveries time out, toggle independently and remain still under reduced motion",()=>{
  const f=fixture();
  f.size(); f.update(-.5,[one]); f.step();
  const sky=f.buttons["sky-secret"], lake=f.buttons["lake-secret"];
  sky.onclick(); lake.onclick(); sky.onclick();
  assert.equal(sky["aria-pressed"],"false");
  assert.equal(lake["aria-pressed"],"true");
  for(let i=0;i<91;i++) f.step(60);
  assert.equal(lake["aria-pressed"],"false");
  f.reduce(true); sky.onclick(); lake.onclick();
  assert.equal(f.connected(),true);
  f.update(-.5,[one],null,false);
  assert.equal(f.connected(),false);
  assert.equal(sky["aria-pressed"],"true");
  assert.equal(lake["aria-pressed"],"true");
  assert.equal(f.frames.size,0);
  f.reduce(false); f.step();
});
