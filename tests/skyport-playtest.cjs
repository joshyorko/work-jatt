// Optional end-to-end check. Always creates its own port and browser profile.
const {chromium}=require('playwright-core');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path');
const assert=require('node:assert/strict');

async function run(connected){
  const server=spawn('python3',['-B',path.join(__dirname,'dashboard_demo.py')],{
    stdio:['ignore','pipe','inherit'],env:{...process.env,JATT_TEST_EMPTY:'1',JATT_TEST_CIVILIAN:connected?'':'1'}});
  let browser;
  try{
    const [first]=await once(server.stdout,'data'),url=String(first).trim()+'/';
    assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/);assert.notEqual(new URL(url).port,'18763');
    const actions=[],errors=[],privateRequests=[];
    server.stdout.on('data',()=>actions.push('unexpected server action'));
    browser=await chromium.launch({channel:'chrome',chromiumSandbox:true,args:process.env.JATT_VULKAN?
      ['--enable-gpu','--use-angle=vulkan','--enable-features=Vulkan','--disable-vulkan-surface']:[]});
    const p=await browser.newPage({viewport:{width:1152,height:760},hasTouch:true});
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    await p.route('**/*',route=>{
      const q=route.request(),name=new URL(q.url()).pathname;
      if(!q.url().startsWith(url)||q.method()!=='GET'||name.startsWith('/connect/')){actions.push(name);return route.abort();}
      if(/^\/(ascent|scene)\//.test(name))privateRequests.push(name);
      return route.continue();
    });
    await p.addInitScript(()=>{
      window.visit=performance.timeOrigin;window.pad=Array.from({length:17},()=>({pressed:false,value:0}));
      navigator.getGamepads=()=>[{axes:[0,0,0,0],buttons:pad}];
      document.addEventListener('skyport:player',e=>window.frameData=e.detail);
    });
    p.setDefaultTimeout(30000);
    const key=k=>p.keyboard.press(k),click=s=>p.click(s),wait=s=>p.waitForSelector(s),until=fn=>p.waitForFunction(fn);
    const pick=name=>p.getByRole('button',{name,exact:true}).click();
    const pad=async i=>{await p.evaluate(i=>pad[i].pressed=true,i);await p.waitForTimeout(160);await p.evaluate(i=>pad[i].pressed=false,i);await p.waitForTimeout(100);};
    const shot=async name=>{if(process.env.JATT_CAPTURE_DIR)await p.screenshot({path:path.join(process.env.JATT_CAPTURE_DIR,(connected?'connected-':'civilian-')+name+'.png')});};
    const progress=()=>p.evaluate(()=>[localStorage,sessionStorage].map(store=>Object.fromEntries(Object.entries(store).filter(([key])=>key.startsWith('jatt.bay.')))));
    if(connected&&process.env.JATT_TEST_MISSING){
      await p.route('**/scene/ascent/flight.glb',route=>route.fulfill({status:404,body:''}));
      await p.goto(url);await wait('#pilot-panels:has-text("Ascent unavailable")');
      assert.equal(await p.isVisible('#pause-flight'),false);
      await pick('Use Skyport controls');await wait('#armory.compatibility.flying');
      await click('#bay-list');await wait('[data-place=sub]');
      const legacy=await p.evaluate(()=>fetch('/skyport.json').then(r=>r.json()).then(info=>!!info.passage));
      assert.equal(await p.locator('[data-place=sub] button').first().isDisabled(),!legacy);
      assert.deepEqual(actions,[]);assert.deepEqual(errors,[]);
      console.log('Missing player resource: explicit fallback, no actions');return;
    }
    await p.goto(url);await wait(connected?'#flight-world[data-player]':'#armory.flying #flight-world');
    if(connected&&process.env.JATT_TEST_HELM){
      const hold=async(k,condition)=>{
        await p.keyboard.down(k);
        try{await until(condition);}finally{await p.keyboard.up(k);}
      };
      const suit=()=>until(()=>!frameData.inner&&!frameData.walking&&!frameData.requested&&frameData.form===0);
      await p.setViewportSize({width:864,height:600});
      await key('2');await wait('#pilot-hint:has-text("lift first")');
      await click('#map-open');await click('[data-place=sub] button:last-of-type');
      await wait('#context-use:has-text("Board Nautilus")');await click('#context-use');
      await until(()=>frameData.inner&&frameData.form>.9);await wait('#return-suit');
      await click('#context-use');await until(()=>frameData.walking);
      await hold('s',()=>frameData.eye[2]>.1);
      await click('#context-use');await until(()=>!frameData.walking&&frameData.next==='Take helm');
      await hold('ArrowRight',()=>frameData.next==='Guide me'&&frameData.yaw<-.1);
      assert.ok(await p.evaluate(()=>Math.abs(frameData.pan)<.01));
      await hold('ArrowDown',()=>frameData.velocity[1]<-5);
      await hold('x',()=>frameData.speed<.5);await shot('helm');
      assert.ok(await p.evaluate(()=>{
        const rect=id=>document.getElementById(id).getBoundingClientRect();
        return rect('pilot-status').bottom<rect('route-bar').top&&rect('pilot-actions').bottom<rect('pilot-hint').top;
      }));
      await click('#return-suit');await until(()=>!frameData.requested&&frameData.form>0);
      await key('f');await wait('#pilot-hint:has-text("Returning to suit")');await shot('folding');
      assert.ok(await p.isHidden('#context-use')&&await p.isHidden('#return-suit'));
      await suit();assert.equal(await p.evaluate(()=>frameData.next),'Guide me');
      await click('#return-home');await pick('End journey');await until(()=>frameData.trip.phase==='tower');
      await hold('Space',()=>frameData.pos[1]>122);await key('1');
      await wait('#context-use:has-text("Board Longwing")');await key('c');
      await until(()=>frameData.inner&&frameData.form>.9);await key('e');await until(()=>frameData.walking);
      await key('f');await suit();
      assert.deepEqual(actions,[]);assert.deepEqual(errors,[]);
      console.log('Guided Nautilus and manual Longwing: cabin, steering, brake and return to suit passed');return;
    }
    const epoch=await p.evaluate(()=>visit);
    await key('m');await wait('#play-menu[open]');await shot('menu');await pick('Controls / Settings');await key('b');await pick('Resume');
    await pad(9);await wait('#play-menu[open]');await pad(13);await pad(0);await wait('#directory[open]');
    await pad(1);await wait('#play-menu[open]');await pad(1);await until(()=>!document.querySelector('#play-menu').open);
    await p.setViewportSize({width:390,height:844});
    await p.tap(connected?'#menu-open':'#pause-flight');await p.getByRole('button',{name:'Debug',exact:true}).tap();
    await wait('#tune-boost');await shot('debug-touch');await key('Escape');await wait('#play-menu[open]');await key('Escape');
    await p.setViewportSize({width:1152,height:760});
    await p.tap(connected?'#menu-open':'#pause-flight');await pick('Places');await wait('[data-place=sub]');
    assert.equal(await p.locator('.destination').count(),0);await shot('places');
    if(connected){
      const pack=await p.evaluate(()=>frameData.pack);
      await p.tap('[data-place=sub] button:last-of-type');await until(()=>frameData.form>.25);
      await key('m');await wait('#play-menu[open]');await p.waitForTimeout(300);const time=await p.evaluate(()=>frameData.clock);
      await p.waitForTimeout(350);assert.equal(await p.evaluate(()=>frameData.clock),time);
      await pick('Radio');await wait('#pilot-panels input');await key('Escape');await wait('#play-menu[open]');
      await key('t');await wait('#pilot-panels input');await pad(1);await wait('#play-menu[open]');await key('Escape');
      await p.waitForFunction(t=>frameData.clock>t,time);
      assert.deepEqual(await p.evaluate(()=>frameData.pack),pack);
      if(process.env.JATT_TEST_VOYAGE){
        p.setDefaultTimeout(90000);
        await key('c');await until(()=>frameData.inner);await until(()=>frameData.pos[1]<-5);
        await pick('Dock');await until(()=>frameData.trip.phase==='station');
        await p.keyboard.down('d');await until(()=>frameData.pos[0]>6);await p.keyboard.up('d');await shot('gallery');
        await pick('Reboard Nautilus');await pick('Land at Tower');
      }else{await click('#return-home');await pick('End journey');}
      await until(()=>frameData.trip.phase==='tower');assert.deepEqual(await p.evaluate(()=>frameData.pack),pack);
    }else{
      assert.ok(await p.locator('[data-place=sub] button').first().isDisabled());await key('Escape');await key('Escape');
    }
    await p.keyboard.down('w');await p.waitForTimeout(180);await p.keyboard.down('F5');await p.keyboard.down('F5');await p.keyboard.up('F5');await p.keyboard.up('w');
    await wait('#flight-debug[open]');await wait('#tune-fov');assert.equal(await p.evaluate(()=>visit),epoch);
    assert.ok(await p.isHidden('#test-flag'));await p.waitForTimeout(1200);
    const readFov=()=>p.evaluate(()=>Number(document.querySelector('.measurement').textContent.match(/FOV ([\d.]+)/)[1]));
    const before=await readFov(),saves=await progress();
    await p.locator('#tune-fov').press('End');await p.waitForTimeout(1250);const tuned=await readFov();assert.ok(tuned>before+10,`${before} → ${tuned}`);
    await p.check('#collisions');await p.check('#interactions');await shot('debug');
    await pick('A · Baseline');await p.waitForTimeout(1250);assert.ok(Math.abs(await readFov()-before)<2);await pick('B · Live');
    await click('#tuning summary');await p.fill('#flight-debug textarea','{"version":1,"values":{"boost":99},"god":true}');await click('#import-tuning');
    assert.match(await p.textContent('#flight-debug [role=status]'),/Invalid/);assert.equal(await p.inputValue('#tune-fov'),'25');
    await p.fill('#preset-name','Practice');await key('w');await key('m');await key('F5');
    assert.equal(await p.inputValue('#preset-name'),'Practicewm');await click('#save-tuning');await click('#mark-feedback');
    const [download]=await Promise.all([p.waitForEvent('download'),click('#export-trace')]);
    const trace=JSON.parse(require('fs').readFileSync(await download.path()));assert.equal(trace.markers.length,1);assert.ok(trace.steps.length>0);
    assert.doesNotMatch(JSON.stringify(trace),/workspace|token|machineId|account|identity/i);
    if(connected){await p.check('.god input');await until(()=>document.getElementById('test-flag').textContent.includes('GOD'));}
    await pick('Revert all');await until(()=>document.getElementById('tune-fov').value==='0');await key('Escape');
    await p.waitForTimeout(320);assert.deepEqual(await progress(),saves);assert.equal(await p.evaluate(()=>visit),epoch);
    if(connected)assert.ok(await p.evaluate(()=>frameData.speed<.1));
    await key('m');await pick('Back to Machines');await wait('#observation');await p.waitForSelector('#flight-debug',{state:'detached'});
    assert.ok(await p.evaluate(()=>['KeyM','F5'].every(code=>document.body.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true})))));
    await click('#observation');await wait(connected?'#flight-world[data-player]':'#armory.flying #flight-world');
    await key('F5');await wait('#tune-fov');assert.equal(await p.inputValue('#tune-fov'),'0');assert.ok(await p.isHidden('#test-flag'));
    await key('Escape');await key('m');await pick('Back to Machines');
    assert.deepEqual(actions,[]);assert.deepEqual(errors,[]);if(!connected)assert.deepEqual(privateRequests,[]);
    console.log({connected,before,tuned,actions,markers:trace.markers.length,build:trace.build});
  }finally{try{await browser?.close();}finally{server.kill();}}
}
run(!!process.env.JATT_TEST_CONNECTED).catch(e=>{console.error(e);process.exitCode=1;});
