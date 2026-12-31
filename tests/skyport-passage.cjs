// Optional local acceptance test. Only the synthetic backend is launched.
const {chromium}=require('playwright-core');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const assert=require('node:assert/strict');
const path=require('node:path');

async function route(browser,url,mode){
  const dir=process.env.JATT_CAPTURE_DIR,viewport={width:1280,height:800};
  const context=await browser.newContext({viewport,recordVideo:dir?{dir,size:viewport}:undefined});
  const page=await context.newPage(),errors=[],actions=[],requests=[];
  const cdp=await context.newCDPSession(page);
  context.on('request',r=>{
    const u=new URL(r.url());
    if(r.method()!=='GET'||u.pathname.startsWith('/connect/'))actions.push(u.pathname);
    if(u.pathname.startsWith('/scene/'))requests.push(u.pathname);
    if(u.protocol.startsWith('http')&&u.hostname!=='127.0.0.1')errors.push('off-host request');
  });
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/Passage unavailable|Shader Error/.test(m.text()))console.error(m.text().slice(0,220));});
  await page.addInitScript(()=>{
    window.forms=new Set();
    document.addEventListener('skyport:voyage',e=>{
      window.sample=e.detail;
      if(sample.cast)forms.add(sample.cast);
    });
  });
  page.setDefaultTimeout(45000);
  const click=selector=>page.click(selector);
  const choose=text=>click(`#voyage button:text-is('${text}')`);
  const wait=selector=>page.waitForSelector(selector);
  const phase=value=>wait(`#voyage-world[data-phase=${value}]`);
  const until=async selector=>{
    await page.keyboard.down('w');
    try{await wait(selector);}finally{await page.keyboard.up('w');}
  };
  const shot=async label=>{
    if(dir){await page.waitForTimeout(420);await page.screenshot({path:path.join(dir,label+'.png')});}
    console.log(label,await page.evaluate(()=>window.sample));
  };
  const open=async()=>{await click('#observation');await wait('#flight-world');await click('#passage');};
  const close=async()=>{await click('#voyage-close');await wait('#passage');};
  const enter=async()=>{
    await until('button:text-is("Equip 85")');await choose('Equip 85');
    await wait('button:text-is("Arc Fabricator")');
  };
  const memory=async i=>{
    await cdp.send('HeapProfiler.collectGarbage');
    console.log('return',i,await cdp.send('Runtime.getHeapUsage'),await cdp.send('Memory.getDOMCounters'),await page.evaluate(()=>sample));
  };
  try{
    await page.goto(url);await wait('#observation:visible');
    assert.deepEqual(requests,[]);
    if(mode==='legacy'||mode==='standalone'){
      await click('#observation');await wait('#flight-world');assert.equal(await page.isVisible('#passage'),false);
      assert.deepEqual(requests,[]);return;
    }
    await open();
    if(mode==='bad'){
      await wait('#voyage button:text-is("Retry")');await close();return;
    }
    await phase('tower');await shot('vault');
    if(mode==='cycle'){
      await page.waitForFunction(()=>['infinity','helmet','gauntlet','Longwing','greave','Nautilus'].every(n=>forms.has(n)),null,{timeout:110000});
      console.log('idle',await page.evaluate(()=>[...forms]));
      await until('button:text-is("Equip 85")');await choose('Equip 85');
      await page.waitForFunction(()=>sample.clad>.15);await choose('Reverse fitting');
      await page.waitForFunction(()=>sample.clad===0);await close();return;
    }
    if(mode==='interrupt'){
      await close();await click('#passage');await click('#voyage-close');await wait('#passage');
      await click('#passage');await phase('tower');await enter();
      await choose('Form Longwing');await phase('forming');await choose('Reverse formation');await phase('tower');
      await page.evaluate(()=>{const p=document.querySelector('[value=personal]');p.checked=true;p.dispatchEvent(new Event('change',{bubbles:true}));});
      await page.waitForSelector('#armory',{state:'hidden'});await open();await phase('tower');
      assert.equal(await page.evaluate(()=>sample.clad),0);
      await page.evaluate(()=>stream.onmessage({data:JSON.stringify({...state,machines:state.machines.map(m=>({...m,identity:'a'.repeat(64)}))})}));
      await page.waitForSelector('#voyage-world',{state:'detached'});return;
    }
    await enter();await shot('equipped');
    if(mode==='partial'){
      assert.equal(await page.isVisible('button:text-is("Form Nautilus")'),false);
      await choose('Form Longwing');await phase('formed');await choose('Enter cockpit');await phase('outbound');return;
    }
    await choose('Arc Fabricator');await choose('Next finish');await shot('adaptive');
    await choose('Next finish');await shot('champagne');await choose('Fabricate paired vanes');
    await page.waitForFunction(()=>sample.linked);await shot('fitted');await choose('Done');
    if(mode==='workshop'){
      await close();await page.reload();await open();await phase('tower');await shot('restored');
      assert.match(await page.textContent('#voyage-title'),/Champagne gold/);
      assert.ok(await page.evaluate(()=>sample.linked));return;
    }
    const n=Number(process.env.JATT_LOOPS||1);
    for(let i=0;i<n;i++){
      const sea=mode==='sub'||mode==='loops'&&i%2===1;
      const craft=sea?'Nautilus':'Longwing';
      await choose('Form '+craft);await page.waitForFunction(()=>sample.form>.42);await shot('forming');
      await phase('formed');await shot('formed');await choose(sea?'Take helm':'Enter cockpit');
      await phase('outbound');await shot('helm');
      await choose('Walk cabin');await page.keyboard.down('s');await page.waitForTimeout(760);await page.keyboard.up('s');
      assert.ok(await page.evaluate(()=>sample.walk));await shot('cabin');await choose('Take helm');
      await choose('Engage drive');await wait('button:text-is("Dock")');await shot('approach');
      await choose('Dock');await phase('station');await shot('station');
      await until('button:text-is("Inspect workspace")');
      if(i===0&&mode!=='loops'){
        await page.reload();await open();await phase('station');await shot('reload');
        assert.ok(await page.evaluate(()=>sample.linked));
      }
      await choose('Inspect workspace');await wait('#directory .machine');
      assert.match(await page.textContent('#directory-heading'),sea?/Submerged workspace/:/Orbital workspace/);
      assert.equal(await page.textContent('#directory .machine strong'),'mark-demo-01');await shot('inspection');
      await click('#bay-close');await choose('Reboard '+craft);await phase('inbound');await choose('Engage drive');
      await phase('folding');await phase('tower');await shot('return');
      assert.match(await page.textContent('#voyage-title'),/Champagne gold/);
      assert.ok(await page.evaluate(()=>sample.linked&&sample.clad===1));
      if(n>1)await memory(i);
    }
    await close();assert.deepEqual(actions,[]);
    assert.equal(await page.locator('#voyage-world').count(),0);
    console.log('ended',mode,'private route count',new Set(requests).size,'actions',actions);
  }finally{
    await context.close();
    if(dir)await page.video().saveAs(path.join(dir,mode+'.webm'));
    assert.deepEqual(errors,[]);assert.deepEqual(actions,[]);
  }
}
async function main(){
  const server=spawn('python3',['-B',path.join(__dirname,'dashboard_demo.py')],{stdio:['ignore','pipe','inherit']});
  try{
    const url=String((await once(server.stdout,'data'))[0]).trim();assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
    const browser=await chromium.launch({channel:'chrome',chromiumSandbox:true,args:process.env.JATT_VULKAN?
      ['--enable-gpu','--use-angle=vulkan','--enable-features=Vulkan','--disable-vulkan-surface']:[]});
    try{for(const mode of process.argv.slice(2))await route(browser,url,mode);}
    finally{await browser.close();}
  }finally{server.kill();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
