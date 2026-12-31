// Optional paired keyboard and render checks. Only the clock is stepped;
// keyboard input, worker messages, renderer and readouts belong to the app.
const {chromium}=require('playwright-core');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');

async function check(connected){
  const tag=connected?'connected':'standalone',dir=process.env.JATT_CAPTURE_DIR;
  const server=spawn('python3',['-B',path.join(__dirname,'dashboard_demo.py')],{
    stdio:['ignore','pipe','inherit'],env:{...process.env,JATT_TEST_EMPTY:'1',JATT_SKYPORT_CONTENT:connected?process.env.JATT_SKYPORT_CONTENT:'',
      JATT_TEST_CONNECTED:connected?'1':'',JATT_TEST_CIVILIAN:connected?'':'1'}});
  const actions=[],errors=[],samples=[];
  let browser;
  try{
    const url=String((await once(server.stdout,'data'))[0]).trim()+'/';
    assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/);assert.notEqual(new URL(url).port,'18763');
    server.stdout.on('data',()=>actions.push('server action'));
    browser=await chromium.launch({channel:'chrome',chromiumSandbox:true,args:['--mute-audio',
      ...process.env.JATT_VULKAN?['--enable-gpu','--use-angle=vulkan','--enable-features=Vulkan','--disable-vulkan-surface']:[]]});
    const p=await browser.newPage({viewport:{width:864,height:512}});
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(/shader error|validation failed/i.test(m.text()))errors.push(m.text().slice(0,150));});
    await p.route('**/*',r=>{
      const q=r.request();
      if(q.method()!=='GET'||!q.url().startsWith(url)||q.url().startsWith(url+'connect/')){actions.push(q.method());return r.abort();}
      return r.continue();
    });
    await p.addInitScript(()=>{
      // Tap the signal upstream of Chrome's muted speaker output.
      const connect=AudioNode.prototype.connect;
      AudioNode.prototype.connect=function(node,...rest){
        if(node===this.context.destination){
          const meter=this.context.createAnalyser(),buf=new Float32Array(meter.fftSize);
          connect.call(this,meter);
          window.level=()=>{
            meter.getFloatTimeDomainData(buf);
            return Math.sqrt(buf.reduce((sum,v)=>sum+v*v,0)/buf.length);
          };
        }
        return connect.call(this,node,...rest);
      };
      const send=Worker.prototype.postMessage;
      Worker.prototype.postMessage=function(msg,...rest){
        if(msg.input){window.input=msg.input;window.waiting=true;}
        return send.call(this,msg,...rest);
      };
      document.addEventListener('skyport:player',e=>{window.frameData=e.detail;window.waiting=false;});
      const raf=window.requestAnimationFrame.bind(window);
      let clock=0;
      window.requestAnimationFrame=fn=>raf(t=>{
        if(!window.stepping){clock=t;return fn(t);}
        if(!window.queued)window.queued=[];
        window.queued.push(fn);
      });
      window.stepFlight=async count=>{
        const paint=()=>new Promise(raf);
        const end=performance.now()+30000;
        const wait=()=>{if(performance.now()>end)throw Error('Flight stopped responding');return paint();};
        while(count--){
          while(!window.queued?.length||window.waiting)await wait();
          clock+=50;
          for(const fn of window.queued.splice(0))fn(clock);
          await paint();
          while(window.waiting)await wait();
        }
      };
    });
    await p.goto(url);
    await p.waitForSelector(connected?'#flight-world[data-player]':'#armory.flying #flight-world');
    await p.evaluate(()=>{window.stepping=true;});
    const advance=n=>p.evaluate(n=>window.stepFlight(n),n);
    const shot=async name=>{
      const info=await p.evaluate(()=>{
        const f=window.frameData,rms=window.level?.();
        if(!f)return {rms,mode:document.querySelector('#flight-state').textContent,speed:+document.querySelector('#telemetry').textContent/3.6};
        const {speed,thrust,bridge,mode,roll,clock,boosting}=f;
        return {speed,thrust,bridge,mode,roll,clock,boosting,rms,held:window.input.held,player:document.querySelector('#flight-world').dataset.player};
      });
      if(dir||name==='full'||name==='coast'){
        const png=await p.screenshot({path:dir?path.join(dir,`${tag}-${name}.png`):undefined});
        // Below the boots, clear of the avatar and HUD at this viewport.
        info.brightPixels=await p.evaluate(async data=>{
          const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
          const image=await createImageBitmap(new Blob([bytes],{type:'image/png'}),270,354,242,72);
          const ctx=new OffscreenCanvas(242,72).getContext('2d');
          ctx.drawImage(image,0,0);image.close();
          const pixels=ctx.getImageData(0,0,242,72).data;
          let bright=0;
          for(let i=0;i<pixels.length;i+=4)if(pixels[i+1]>190&&pixels[i+2]>195)bright++;
          return bright;
        },png.toString('base64'));
      }
      samples.push({name,...info});return info;
    };
    const down=k=>p.keyboard.down(k),up=k=>p.keyboard.up(k);
    await advance(3);await down('Space');await advance(10);await up('Space');await advance(20);const hover=await shot('hover');
    await down('w');await down('ShiftLeft');await advance(10);const early=await shot('early');
    await advance(10);const first=await shot('first');
    await down('ShiftRight');await up('ShiftLeft');await advance(40);const building=await shot('building');
    await advance(40);const full=await shot('full');
    if(connected){
      assert.deepEqual(p.workers().map(w=>new URL(w.url()).pathname),['/player-worker.js']);
      assert.ok(early.held.includes('ShiftLeft')&&early.held.includes('KeyW'));
      assert.ok(full.held.includes('ShiftRight')&&!full.held.includes('ShiftLeft'));
      assert.ok(full.boosting&&full.bridge>.8&&full.thrust>.5);
      assert.equal(await p.isVisible('#pilot-hint'),false);
    }else{
      assert.equal(full.mode,'Boost');assert.ok(first.speed<30&&full.speed>310);
    }
    assert.ok(full.rms>.005&&full.rms>hover.rms,`Engine RMS ${hover.rms} → ${full.rms}`);
    assert.ok(first.speed>early.speed&&building.speed>first.speed&&full.speed>=building.speed-.3);
    await down('a');await advance(7);await up('a');await shot('bank');
    await up('ShiftRight');await up('w');await advance(10);const coast=await shot('coast');
    await down('x');await advance(20);await up('x');const stopped=await shot('brake');
    assert.ok(coast.speed<full.speed&&stopped.speed<1);
    assert.ok(full.brightPixels>coast.brightPixels+1000,`Exhaust ${full.brightPixels} → ${coast.brightPixels}`);
    if(!connected)assert.equal(coast.mode,'Coast');
    await p.keyboard.press('m');await advance(12);
    assert.ok(await p.evaluate(()=>window.level()<.001));
    await p.getByRole('button',{name:'Controls / Settings',exact:true}).press('Enter');
    await p.getByRole('button',{name:'Engine sound',exact:true}).press('Enter');
    await p.keyboard.press('b');await p.keyboard.press('m');
    await down('w');await down('ShiftRight');await advance(20);
    assert.ok(await p.evaluate(()=>!document.querySelector('#play-menu').open&&window.level()<.001));
    await up('ShiftRight');await up('w');
    assert.deepEqual(actions,[]);assert.deepEqual(errors,[]);
    console.log(tag,samples.map(({name,speed})=>[name,speed.toFixed(1)]));
    if(dir)fs.writeFileSync(path.join(dir,`${tag}-boost.json`),JSON.stringify({samples,actions,errors},null,2));
  }finally{try{await browser?.close();}finally{server.kill();}}
}
check(!!process.env.JATT_TEST_CONNECTED).catch(e=>{console.error(e);process.exitCode=1;});
