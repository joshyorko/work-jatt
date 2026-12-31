// Optional loopback check. Only the synthetic dashboard is launched.
const assert=require("node:assert/strict");
const {spawn}=require("node:child_process");
const {once}=require("node:events");
const path=require("node:path");
const {chromium}=require("playwright-core");

async function session(browser,url,{touch=false,record=false}={}){
  const viewport=touch?{width:390,height:844}:{width:1280,height:800};
  const dir=record && process.env.JATT_CAPTURE_DIR;
  const context=await browser.newContext({viewport,hasTouch:touch,reducedMotion:touch?"reduce":"no-preference",
    recordVideo:dir?{dir,size:viewport}:undefined});
  const page=await context.newPage(),actions=[],errors=[],requests=[],events=[];
  const cdp=await context.newCDPSession(page);
  page.on("request",r=>{
    const u=new URL(r.url());
    if(r.method()!=="GET" || u.pathname.startsWith("/connect/"))actions.push(u.pathname);
    if(process.env.JATT_STANDALONE && (u.pathname.startsWith("/ascent/") || u.hostname && u.hostname!=="127.0.0.1"))
      errors.push("Unexpected dependency: "+u.pathname);
    if(u.pathname.startsWith("/west-"))requests.push(u.pathname+u.search);
  });
  page.on("pageerror",e=>errors.push(e.message));
  await page.addInitScript(()=>{
    window.changes=[];window.frames=[];
    document.addEventListener("skyport:stream",e=>changes.push({ms:Math.round(performance.now()),...e.detail}));
    let previous;
    function sample(){const now=performance.now();if(previous)frames.push(now-previous);previous=now;requestAnimationFrame(sample);}
    requestAnimationFrame(sample);
  });
  const click=selector=>page.locator(selector)[touch?"tap":"click"]();
  const wait=(selector,options)=>page.waitForSelector(selector,{timeout:30000,...options});
  const still=async name=>{
    if(!dir)return;
    await page.waitForTimeout(650);
    await page.screenshot({path:path.join(dir,name+".png")});
  };
  const collect=async()=>events.push(...await page.evaluate(()=>changes.splice(0)));
  const start=async()=>{await page.goto(url);await click("#observation");await wait("#flight-world");};
  async function roof(guided){
    await click("#bay-list");
    await page.evaluate(()=>{frames.length=0;});
    await click(guided?"button:text-is('Fly to')":"button:text-is('Visit')");
    if(!guided){await click("#bay-close");await wait("#turntable:focus");}
    await wait("#bay-interact:visible");
    assert.equal(await page.textContent("#altimeter"),"226");
  }
  async function walk(){
    if(touch){
      const {x,y,width,height}=await page.locator("#stick").boundingBox();
      await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:x+width/2,y:y+height/2-38}]});
      await wait("#west-enter:visible");
      await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    }else{
      await page.keyboard.down("w");await wait("#west-enter:visible");await page.keyboard.up("w");
    }
    await wait("#telemetry:text-is('0')");
  }
  async function enter(){
    await click("#west-enter");await wait("#west-layout:visible");
  }
  async function exit(){
    await click("#west-exit");await wait("#west-enter:visible");
  }
  async function finish(){
    await collect();
    assert.deepEqual(actions,[]);assert.deepEqual(errors,[]);
    console.log(JSON.stringify({requests,actions,events}));
    await context.close();
    if(dir)await page.video().saveAs(path.join(dir,"west.webm"));
  }
  return {page,cdp,requests,events,collect,click,wait,start,roof,walk,enter,exit,still,finish};
}

async function trip(browser,url,touch){
  const s=await session(browser,url,{touch,record:!touch});
  const {page,click,still,wait}=s;
  await s.start();await still("tower");assert.deepEqual(s.requests,[]);
  await s.roof(!touch);await still("west");
  await s.walk();await still("arch");assert.deepEqual(s.requests,["/west-landing.js"]);
  await s.enter();await still("studio");
  if(!touch){
    await page.keyboard.down("w");await page.waitForTimeout(720);await page.keyboard.up("w");
    await page.keyboard.down("ArrowLeft");await page.waitForTimeout(320);await page.keyboard.up("ArrowLeft");
  }
  await click("#west-layout");await wait("#west-status:text-matches('Briefing')");await still("briefing");
  if(touch)await s.exit();else await page.keyboard.press("Escape");
  await wait("#west-enter:visible");await still("outside");
  await s.enter();await wait("#west-status:text-matches('Briefing')");await still("return");
  assert.deepEqual(s.requests,["/west-landing.js","/west-interior.js"]);
  await s.exit();await s.collect();await page.reload();await click("#observation");
  await wait("#west-enter:visible");await s.enter();await wait("#west-status:text-matches('Briefing')");
  await still("reload");await s.exit();await click("#flight-home");await wait("#altimeter:text-is('106')");await still("home");
  await s.finish();
}

async function interruption(browser,url){
  const s=await session(browser,url),{page,click,wait}=s;
  let resume;
  const delayed=new Promise(done=>resume=done);
  await page.route("**/west-landing.js",async route=>{await delayed;await route.continue();});
  await s.start();await click("#bay-list");await click("button:text-is('Fly to')");
  await page.waitForFunction(()=>changes.some(e=>e.event==="approach"));
  await page.keyboard.down("x");await page.keyboard.down("s");
  await page.waitForFunction(()=>changes.some(e=>e.event==="approach-cancel"));
  await page.keyboard.up("x");await page.keyboard.up("s");resume();
  await page.waitForFunction(()=>changes.some(e=>e.event==="approach-discard"));
  await s.collect();assert.ok(!s.events.some(e=>e.event==="landing-create"));
  await click("#flight-home");await s.roof(false);await s.walk();
  await page.route("**/west-interior.js",route=>route.fulfill({status:503}),{times:1});
  await click("#west-enter");await wait("#west-enter:text-is('Retry West')");
  assert.equal(await page.textContent("#altimeter"),"226");
  let deliver;
  const pending=new Promise(done=>deliver=done);
  await page.route("**/west-interior.js?retry=1",async route=>{await pending;await route.continue();});
  await click("#west-enter");await wait("#west-enter:text-is('Cancel entry')");
  await click("#west-enter");await click("#west-enter");deliver();
  await wait("#west-layout:visible");await click("#west-layout");
  await page.evaluate(()=>{
    const input=document.querySelector('[value=personal]');
    input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));
  });
  await wait("#armory:not([open])",{state:"attached"});
  await click("#observation");await s.roof(false);await s.walk();await s.enter();
  assert.match(await page.textContent("#west-status"),/Personal.*Studio/);
  await page.evaluate(()=>stream.onmessage({data:JSON.stringify({...state,machines:state.machines.map(m=>({...m,identity:"a".repeat(64)}))})}));
  await page.waitForSelector("#west-layout",{state:"hidden"});
  await s.collect();assert.equal(s.events.filter(e=>e.event==="interior-create").length,2);
  assert.equal(s.events.filter(e=>e.event==="interior-dispose").length,2);
  await s.finish();
}

async function main(){
  const env=process.env.JATT_STANDALONE?{...process.env,JATT_ASCENT_ROOT:"/dev/null"}:process.env;
  const demo=spawn("python3",["-B",path.join(__dirname,"dashboard_demo.py")],{env,stdio:["ignore","pipe","inherit"]});
  try{
    const url=String((await once(demo.stdout,"data"))[0]).trim();
    assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
    const browser=await chromium.launch({channel:"chrome",chromiumSandbox:true,
      args:process.env.JATT_VULKAN?["--enable-gpu","--use-angle=vulkan","--enable-features=Vulkan","--disable-vulkan-surface"]:[]});
    try{
      await trip(browser,url,false);
      if(!process.env.JATT_CAPTURE_DIR){await trip(browser,url,true);await interruption(browser,url);}
    }finally{await browser.close();}
  }finally{demo.kill();}
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={session,interruption};
