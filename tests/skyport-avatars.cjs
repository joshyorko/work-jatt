// Render each selection to a real canvas in a synthetic dashboard. Only
// fingerprints and the public display names are returned to the caller.
const {chromium}=require("playwright-core");
const {spawn}=require("node:child_process");
const {once}=require("node:events");
const {createHash}=require("node:crypto");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const assert=require("node:assert/strict");

async function roster(page,count){
  await page.click("#sun-secret",{force:true});
  await page.waitForSelector("#flight-mode:enabled");
  await page.waitForFunction(()=>{
    const c=document.querySelector("#turntable"),ctx=c.getContext("2d");
    return ctx.getImageData(Math.floor(c.width*.58)-60,Math.floor(c.height*.4),120,60).data
      .some((v,i)=>i%4===3 && v>240);
  });
  const result={};
  for(let i=0;i<count;i++){
    const name=await page.textContent("#armor-name");
    const frame=async()=>page.evaluate(()=>{
      const canvas=document.querySelector("#turntable"),ctx=canvas.getContext("2d");
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      const colors=new Set();
      for(let i=0;i<pixels.length;i+=28)if(pixels[i+3]>230)colors.add((pixels[i]<<16)+(pixels[i+1]<<8)+pixels[i+2]);
      return {image:canvas.toDataURL(),colors:colors.size};
    });
    const capture=async()=>{
      const {image,colors}=await frame();
      assert.ok(colors>50,`${name} is blank`);
      return createHash("sha256").update(image).digest("hex");
    };
    const views=[await capture()];
    if(count===14){
      for(let n=0;n<4;n++){
        await page.click("#loadout");
        if(n<3)views.push(await capture());
      }
      assert.equal(new Set(views).size,4,`${name} loadouts`);
    }else assert.equal(await page.isVisible("#loadout"),false);
    result[name]=views.join(":");
    await page.click("#armor-next");
  }
  assert.equal(new Set(Object.values(result).map(v=>v.split(":")[0])).size,count);
  assert.equal(await page.textContent("#armor-name"),Object.keys(result)[0]);
  await page.click("#armor-close");
  return result;
}

async function verify(browser,fixture,connected){
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),"jatt-pilots-"));
  const root=path.join(folder,"game");
  const server=spawn("python3",["-B",fixture],{env:{...process.env,JATT_ASCENT_ROOT:root},stdio:["ignore","pipe","inherit"]});
  const page=await browser.newPage({reducedMotion:"reduce",viewport:{width:1152,height:720}});
  const errors=[],privateRequests=[],actions=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("request",r=>{
    const url=new URL(r.url());
    if(url.pathname.startsWith("/ascent/"))privateRequests.push(url.pathname);
    if(r.method()!=="GET" || url.pathname.startsWith("/connect/"))actions.push(url.pathname);
    if(url.protocol.startsWith("http"))assert.equal(url.hostname,"127.0.0.1");
  });
  try{
    const url=String((await once(server.stdout,"data"))[0]).trim();
    assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
    const check=async count=>{
      privateRequests.length=0;
      if(page.url()===url+"/")await page.reload();else await page.goto(url);
      await page.waitForSelector("#observation:visible");
      const rendered=await roster(page,count);
      if(count===2)assert.deepEqual(privateRequests,[]);
      else assert.equal(new Set(privateRequests).size,13);
      console.log("rendered",Object.keys(rendered).join(", "),"private routes",privateRequests.length);
      return rendered;
    };
    const original=await check(2);
    fs.mkdirSync(root);fs.writeFileSync(path.join(root,"flight.js"),"incompatible");
    assert.deepEqual(await check(2),original);
    fs.unlinkSync(path.join(root,"flight.js"));fs.rmdirSync(root);
    if(connected){
      fs.symlinkSync(connected,root,"dir");
      const all=await check(14);
      if(process.env.JATT_BASELINE){
        const prior=spawn("python3",["-B",path.resolve(process.env.JATT_BASELINE,"tests/dashboard_demo.py")],
          {env:{...process.env,JATT_ASCENT_ROOT:root},stdio:["ignore","pipe","inherit"]});
        const comparison=await browser.newPage({reducedMotion:"reduce",viewport:{width:1152,height:720}});
        try{
          const address=String((await once(prior.stdout,"data"))[0]).trim();
          assert.match(address,/^http:\/\/127\.0\.0\.1:\d+$/);
          await comparison.goto(address);await comparison.waitForSelector("#observation:visible");
          const baseline=await roster(comparison,14);
          assert.deepEqual(Object.keys(all),Object.keys(baseline));
          const differences=Object.keys(all).flatMap(name=>all[name].split(":").flatMap((v,i)=>
            v===baseline[name].split(":")[i]?[]:[`${name} (${i})`]));
          assert.deepEqual(differences,[]);
          console.log("all 56 reduced-motion frames matched baseline");
        }finally{await comparison.close();prior.kill();}
      }
      fs.unlinkSync(root);assert.deepEqual(await check(2),original);
      fs.symlinkSync(connected,root,"dir");assert.deepEqual(await check(14),all);
      await page.route("**/ascent/flight.glb",route=>route.fulfill({status:404}));
      await page.reload();await page.waitForSelector("#observation:visible");
      assert.deepEqual(await roster(page,2),original);
      console.log("mid-load failure returned to civilian pilot");
    }
    assert.deepEqual(errors,[]);assert.deepEqual(actions,[]);
  }finally{
    await page.close();server.kill();fs.rmSync(folder,{recursive:true,force:true});
  }
}

async function main(){
  const browser=await chromium.launch({channel:"chrome",chromiumSandbox:true,args:process.env.JATT_VULKAN?
    ["--enable-gpu","--use-angle=vulkan","--enable-features=Vulkan","--disable-vulkan-surface"]:[]});
  try{await verify(browser,path.join(__dirname,"dashboard_demo.py"),process.env.JATT_ASCENT_ROOT);}
  finally{await browser.close();}
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={roster};
