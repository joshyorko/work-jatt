// Optional local Chrome check. The server has no Devsy client or live inventory.
const assert = require("node:assert/strict");
const {spawn} = require("node:child_process");
const {once} = require("node:events");
const path = require("node:path");
const {chromium} = require("playwright-core");

async function inventoryChecks(browser,url,missing){
  const page=await browser.newPage({reducedMotion:"reduce"});
  const requests=[];
  page.on("request",request=>{
    if(request.method()==="POST" || request.url().includes("/connect/"))requests.push(request.url());
  });
  if(missing)await page.route("**/skyport.json",route=>route.fulfill({json:{ascent:false}}));
  else await page.addInitScript(()=>{window.WebGL2RenderingContext=undefined;});
  await page.goto(url);
  await page.waitForSelector(missing?"#observation:visible":"#flight-status:visible");
  await page.click("#destinations");
  assert.equal(await page.inputValue("#bay-seed"),"6327");
  await page.click("#bay-random");
  const seed=await page.inputValue("#bay-seed");
  assert.notEqual(seed,"6327");
  await page.reload();
  await page.click("#destinations");
  assert.equal(await page.inputValue("#bay-seed"),seed);
  await page.click("#bay-default");
  await page.click("button:text-is('Inspect')");
  assert.equal(await page.inputValue("#directory select"),"vscode");
  await page.evaluate(()=>{
    window.original=structuredClone(state);
    window.publish=(machines,errors=[])=>stream.onmessage({data:JSON.stringify({...original,machines,errors})});
    window.oldButton=document.querySelector('#directory .task button');
    window.oldLink=document.querySelector('#directory a');
    stream.onerror();
  });
  assert.match(await page.textContent("#directory-heading"),/Stale/);
  assert.equal(await page.locator("#directory a,#directory .task button").count(),0);
  await page.evaluate(()=>publish(original.machines.map(m=>({...m,t3:null,port:null}))));
  assert.equal(await page.locator("#directory a").count(),0);
  assert.match(await page.textContent("#directory"),/T3 disconnected/);
  await page.evaluate(()=>publish(original.machines));
  await page.focus("#directory select");
  await page.evaluate(()=>publish(original.machines.map(m=>({...m,tasks:{}}))));
  assert.equal(await page.locator("#directory select:focus").count(),1);
  await page.evaluate(()=>publish(original.machines.map(m=>({...m,identity:"0".repeat(64)}))));
  await page.waitForSelector("#directory",{state:"hidden"});
  await page.evaluate(()=>publish(original.machines));
  await page.click("#destinations");await page.click("button:text-is('Inspect')");
  await page.evaluate(()=>{
    const field=document.querySelector('[value=personal]');
    field.checked=true;field.dispatchEvent(new Event('change',{bubbles:true}));
    oldButton.click();oldLink.click();
  });
  await page.waitForSelector("#directory",{state:"hidden"});
  await page.click("#destinations");await page.click("button:text-is('Inspect')");
  assert.match(await page.textContent("#bay-profile"),/Personal/);
  assert.equal(await page.inputValue("#directory select"),"vscode-insiders");
  await page.click("#bay-back");
  for(const [state,signal] of [["Stopped","Offline"],["Unknown","Unknown"]]){
    await page.evaluate(state=>publish(original.machines.map(m=>({...m,state,t3:null,port:null,tasks:{}}))),state);
    assert.equal(await page.textContent("#machines .machine .row small"),state);
    assert.ok((await page.textContent("#bay-entries .destination small")).endsWith(signal));
  }
  const assignments=()=>page.evaluate(()=>localStorage.getItem("jatt.bay.personal.places"));
  const saved=await assignments();
  assert.equal(Object.keys(JSON.parse(saved)).length,1);
  await page.evaluate(()=>publish([],["personal"]));
  assert.match(await page.textContent("#machines"),/Couldn’t check machines/);
  assert.match(await page.textContent("#bay-entries"),/Stale inventory/);
  assert.equal(await assignments(),saved);
  await page.evaluate(()=>publish(original.machines));
  await page.click("button:text-is('Inspect')");
  await page.evaluate(()=>publish([]));
  await page.waitForSelector("#directory",{state:"hidden"});
  assert.equal(await page.locator("#machines .machine").count(),0);
  await page.click("#destinations");
  assert.equal(await page.locator("#bay-entries .destination").count(),0);
  assert.match(await page.textContent("#bay-entries"),/No verified Personal/);
  assert.deepEqual(requests,[]);
  console.log(missing?"Missing Ascent":"No WebGL 2","inventory and profile changes",requests);
  await page.close();
}

async function trip(browser,url,touch){
  const dir=process.env.JATT_CAPTURE_DIR;
  const viewport=touch?{width:390,height:844}:{width:1280,height:800};
  const context=await browser.newContext({viewport,hasTouch:touch,reducedMotion:touch?"reduce":"no-preference",
    recordVideo:dir?{dir,size:viewport}:undefined});
  const page=await context.newPage(),log=[],errors=[];
  const click=selector=>page.locator(selector)[touch?"tap":"click"]();
  const wait=selector=>page.waitForSelector(selector,{timeout:35000});
  const still=async name=>{
    if(!dir)return;
    await page.waitForTimeout(750);
    await page.screenshot({path:path.join(dir,(touch?"touch-":"desktop-")+name+".png")});
  };
  context.on("request",request=>{
    const route=new URL(request.url()).pathname;
    if(route==="/action")log.push(request.postDataJSON());
    if(route.startsWith("/connect/"))log.push(route.split("/")[3]);
  });
  page.on("pageerror",error=>errors.push(error.message));
  try{
    await page.goto(url);
    await page.getByRole("button",{name:"Enter Skyport",exact:true})[touch?"tap":"click"]();
    await wait("#flight-world");
    await still("tower");
    if(touch)await click("#bay-list");
    else await page.keyboard.press("f");
    await still("list");
    await click(touch?"button:text-is('Visit')":"button:text-is('Fly to')");
    if(!touch){
      await page.waitForTimeout(6500);
      await still("approach");
      await wait("#bay-interact:visible");
      await still("roof");
      await page.keyboard.press("f");
    }
    await wait("#directory .machine");
    assert.equal(await page.textContent("#directory .machine strong"),"mark-demo-01");
    assert.match(await page.textContent("#directory-heading"),/West roof · Failed/);
    assert.doesNotMatch(await page.innerText("#directory"),/Delete|pairing|Install/);
    assert.deepEqual(log,[]);
    console.log("Gameplay through inspection",log);
    await still("inspection");
    for(const service of ["T3","Webtop"]){
      const [tab]=await Promise.all([page.waitForEvent("popup"),click(`#directory a:text-is('Open ${service}')`)]);
      assert.equal(await tab.innerText("body"),`Simulated ${service.toLowerCase()}`);
      await tab.close();
    }
    for(const ide of ["vscode","vscode-insiders"]){
      await page.locator("#directory select").selectOption(ide);
      await Promise.all([page.waitForResponse(url+"/status"),click("#directory button:text-is('Open')")]);
    }
    const identity=await page.evaluate(()=>state.machines[0].identity);
    const expected=["t3","webtop",...["vscode","vscode-insiders"].map(ide=>(
      {action:"open-ide",profile:"work",id:"mark-demo-01",identity,ide}))];
    assert.deepEqual(log,expected);
    await click("#bay-close");
    await wait("#turntable:focus");
    assert.equal(await page.textContent("#altimeter"),"226");
    for(const box of await page.locator("#bay-tools button:visible,.flight-tools button").evaluateAll(
      buttons=>buttons.map(button=>button.getBoundingClientRect().toJSON())))assert.ok(box.x>=0 && box.right<=viewport.width);
    await still("return");
    await page.reload();
    await click("#observation");
    await wait("#bay-interact:visible");
    assert.equal(await page.textContent("#altimeter"),"226");
    await click("#flight-home");
    await wait("#altimeter:text-is('106')");
    await still("home");
    if(!touch && !dir){
      await click("#bay-list");
      await click("button:text-is('Fly to')");
      await page.waitForFunction(()=>+document.querySelector('#altimeter').textContent>120);
      await page.evaluate(()=>stream.onmessage({data:JSON.stringify({...state,machines:[]})}));
      await page.keyboard.press("f");
      await wait("#directory[open]");
      assert.match(await page.textContent("#directory"),/No verified Work/);
      await page.keyboard.press("Escape");
      await click("#fly-route");
      await wait("#fly-route:text-is('End course')");
      await click("#fly-route");
      await wait("#fly-route:text-is('Start course')");
      await click("#flight-mode");
      await click("#spar");await click("#spar");
      await page.keyboard.press("j");await page.keyboard.press("k");
      await click("#armor-close");
    }
    assert.deepEqual(log,expected);
    assert.deepEqual(errors,[]);
    console.log(touch?"Touch":"Desktop",log.map(item=>item.ide || item));
  }finally{
    if(errors.length)console.error(errors);
    await context.close();
    if(dir)await page.video().saveAs(path.join(dir,touch?"touch.webm":"trip.webm"));
  }
}

async function main(){
  const server=spawn("python3",["-B",path.join(__dirname,"dashboard_demo.py")],{stdio:["ignore","pipe","inherit"]});
  try{
    const url=String((await once(server.stdout,"data"))[0]).trim();
    assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
    const browser=await chromium.launch({channel:"chrome",chromiumSandbox:true,
      args:process.env.JATT_VULKAN?["--enable-gpu","--use-angle=vulkan","--enable-features=Vulkan","--disable-vulkan-surface"]:[]});
    try{
      for(const missing of [true,false])await inventoryChecks(browser,url,missing);
      if(!process.env.JATT_DASHBOARD_ONLY)for(const touch of [false,true])await trip(browser,url,touch);
    }finally{await browser.close();}
  }finally{server.kill();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
