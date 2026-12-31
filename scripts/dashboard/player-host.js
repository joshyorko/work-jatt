"use strict";

// A single rendering worker owns the player for the lifetime of the visit.
// This side alone handles DOM, local storage, audio and workspace identities.
function launchPlayer({dialog,bay,armors,roster,release}){
  const abort=new AbortController(),root=document.createElement('section');
  root.id='shared-flight';
  root.innerHTML=`<canvas id="flight-world" tabindex="0" aria-label="Skyport flight"></canvas>
    <nav><button id="menu-open">Menu · M</button><button id="map-open">Destinations</button><button id="return-home">Tower</button>
      <button id="radio-open">Radio · T</button><button id="show-keys">Controls</button><button id="machines-open">Machines</button></nav>
    <div id="pilot-status"></div><div id="route-bar"><span></span><button hidden></button><button hidden>Cancel trip</button></div>
    <div id="pilot-actions"><button id="context-use" hidden></button><button id="return-suit" hidden>F · Return to suit</button></div>
    <button id="west-layout-native" hidden></button><div id="pilot-hint" role="status">Opening Ascent…</div>
    <div id="pilot-panels" hidden></div><div id="pilot-touch"><div id="walk-stick">Move</div><div>
      <button data-hold="ShiftLeft">Boost</button><button data-hold="Space">Lift</button><button data-hold="KeyN">Dive</button>
      <button data-hold="KeyX">Brake</button><button data-hold="KeyE">E</button><button data-hold="KeyC">Cabin</button>
    </div></div>`;
  dialog.classList.add('native');dialog.append(root);
  const $=s=>root.querySelector(s),canvas=$('canvas'),panel=$('#pilot-panels'),hint=$('#pilot-hint');
  const route=$('#route-bar'),[go,cancel]=route.querySelectorAll('button'),use=$('#context-use');
  const listen=(target,event,fn,options)=>target.addEventListener(event,fn,{...options,signal:abort.signal});
  const text=(target,value)=>{if(target.textContent!==value)target.textContent=value;};
  const held=new Set(),stick=new Set(),pressed=[];
  let dx=0,dy=0,drag,busy=false,ready=false,raf,worker,latest,workspace,menu,lastSave='',timer,error;
  const pending=[],profile=bay.profile;
  const send=message=>{if(ready)worker.postMessage(message);else pending.push(message);};
  const tap=code=>pressed.push(code);
  const joy=$('#walk-stick');let joystick;
  const clear=()=>{
    held.clear();stick.clear();pressed.length=0;dx=dy=0;drag=null;
    if(joystick!==undefined&&joy.hasPointerCapture(joystick))joy.releasePointerCapture(joystick);
    joystick=undefined;
  };
  const title=pack=>roster.find(([id])=>id===pack?.profile)?.[1]||`Mark ${pack?.suit||85}`;
  const screen=()=>({width:canvas.clientWidth,height:canvas.clientHeight});
  const place=(place,mode)=>{tools.close();closeMenu();workspace=null;send({place,mode});};
  function confirmLeave(action){
    if(!latest?.trip||latest.trip.phase==='tower'){action();return;}
    section('confirm','Leave this journey?');
    panel.append(node('p','This ends your current trip. Your equipment stays with you.'));
    button('Resume journey',closeMenu);button('End journey',()=>{closeMenu();action();});
  }
  const home=()=>confirmLeave(()=>place('tower','visit'));
  const visit=(row,guided)=>{tools.close();workspace=row.identity;send({pad:row.pad,guided,layout:bay.layout(row.identity)});};
  const inspect=()=>{clear();bay.open(workspace&&bay.find(workspace)?workspace:undefined);};
  const openMap=()=>{clear();closeMenu();bay.open();};
  const tools=armors.playTools({dialog,canvas,release:clear,trigger:$('#menu-open'),seed:bay.seed,provider:armors.runtime.player,
    enabled:()=>ready&&!menu&&!bay.inspecting,places:openMap,tower:home,
    armory:()=>latest?.context==='rack'?armory():confirmLeave(()=>place('infinity','visit')),
    summary:()=>`${latest?.armoured?title(latest.pack):'Civilian'} · ${latest?.routeLabel||'Yorko Bay'}`,
    radio,child:()=>menu&&menu!=='error'?panel:null,back,experiment:()=>bay.experiment(true),apply:send});
  bay.attach({place,visit,exit:()=>{dispose();dialog.close();},resume(){canvas.focus();},refresh(){
    if(workspace&&(!bay.find(workspace)||bay.find(workspace).signal==='Stale')){workspace=null;send({cancelVisit:true});}
    send({lights:bay.pads.map(({light})=>({light}))});
  }});
  let backTo;
  function back(){const previous=backTo;closeMenu();previous?.();}
  function section(name,heading,parent){
    backTo=parent;
    clear();menu=name;panel.replaceChildren();panel.hidden=false;
    panel.append(node('h2',heading));
    const b=button('Back',back);b.className='panel-back';b.focus();
  }
  function closeMenu(){backTo=null;menu=null;panel.hidden=true;panel.replaceChildren();clear();canvas.focus();}
  function button(label,action){
    const b=node('button',label);b.onclick=action;panel.append(b);return b;
  }
  function armory(){
    section('armory','Infinity / Armory');
    const pack=latest.pack;
    panel.append(node('p',`${title(pack)} · ${latest.armoured?'Equipped':'Civilian'} · 14 profiles on two base rigs`));
    const grid=node('div','','suit-grid');
    for(const [id,label] of roster){
      const b=node('button',label);b.dataset.profile=id;
      b.setAttribute('aria-pressed',String(id===pack.profile));
      b.onclick=()=>fit({profile:id,ready:true});grid.append(b);
    }
    panel.append(grid);
    button(latest.armoured?'Unequip':'Equip',()=>fit({ready:!latest.armoured}));
    button('Configure gear',fabricator);
    button('Fabricator',()=>{
      section('bench','Cabin Fabricator',armory);
      panel.append(node('p',latest.shop.fit?'Positioning fan fitted. Press K at the sealed Nautilus helm to deploy.':'Board a vehicle with C. Press E to stand, walk back to the counter with S and press K. Use E to cut the fan, then E to install it.'));
      button('Plan a trip',openMap);button('Configure gear',fabricator);
    });
    panel.append(node('p','Choose a profile to fit it. Walk out with the same pilot and gear.'));
  }
  function fit(changes){closeMenu();send({fit:changes});}
  function fabricator(){
    section('fabricator','Equipment and finishes',armory);
    const pack=latest.pack,selection=new Set(pack.modules);
    panel.append(node('p','Choose up to two modules. The survival pod is standard. Use K at the cabin counter for the onboard workbench.'));
    const apply=button('Fit modules',()=>fit({modules:[...selection]}));
    for(const {id,name,description} of latest.inventory.modules){
      const b=button(name,()=>{
        if(selection.has(id))selection.delete(id);else if(selection.size<2)selection.add(id);
        else{feedback.textContent='Remove a module first. Both slots are full.';return;}
        feedback.textContent=`${selection.size} of 2 slots used`;b.setAttribute('aria-pressed',String(selection.has(id)));
      });b.title=description;b.setAttribute('aria-pressed',String(selection.has(id)));
    }
    if(pack.suit===85){
      panel.append(node('h3','Finish'));
      ['Classic','Adaptive gold','Champagne gold'].forEach((label,finish)=>button(label,()=>fit({finish})).setAttribute('aria-pressed',String((pack.finish||0)===finish)));
    }
    const feedback=node('p',`${selection.size} of 2 slots used`);panel.append(feedback);button('Profiles',armory);
  }
  let audio,source,track,trackName='',started=0,offset=0,fileTicket=0;
  function pause(){
    if(!source)return;
    offset=Math.min(track.duration,audio.currentTime-started);source.onended=null;source.stop();source.disconnect();source=null;
  }
  function radio(parent){
    if(menu==='radio'){back();return;}
    section('radio','Radio · Local tape',parent);
    panel.append(node('p',latest?.inventory.radio.online.message||'Choose audio on this device. Online embeds are unavailable on the JATT origin. Nothing is uploaded.'));
    const file=document.createElement('input');file.type='file';file.accept='audio/*';file.setAttribute('aria-label','Choose local audio');panel.append(file);
    const status=node('p',trackName||'No tape loaded');status.setAttribute('role','status');panel.append(status);
    const play=button(source?'Pause':'Play',async()=>{
      if(source){pause();play.textContent='Play';status.textContent='Paused · '+trackName;return;}
      try{
        if(navigator.userActivation&&!navigator.userActivation.isActive)throw Error();
        await audio.resume();if(!play.isConnected||source)return;
        source=audio.createBufferSource();source.buffer=track;source.connect(audio.destination);
        if(offset>=track.duration)offset=0;
        source.onended=()=>{source=null;offset=0;if(menu==='radio'){$('#pilot-panels [data-play]').textContent='Play';$('#pilot-panels [role=status]').textContent='Finished · '+trackName;}};
        started=audio.currentTime-offset;source.start(0,offset);play.textContent='Pause';status.textContent='Playing · '+trackName;
      }catch{pause();status.textContent='Playback blocked. Press Play to retry.';}
    });play.disabled=!track;play.dataset.play='';
    file.onchange=async()=>{
      const f=file.files[0];if(!f)return;
      const ticket=++fileTicket;pause();play.disabled=true;play.textContent='Play';status.textContent='Reading tape…';
      try{
        if(f.size>48*1024*1024)throw Error();
        audio??=new AudioContext();const decoded=await audio.decodeAudioData(await f.arrayBuffer());
        if(ticket!==fileTicket||!file.isConnected)return;
        track=decoded;trackName=f.name;offset=0;status.textContent='Ready · '+trackName;
      }catch{if(ticket===fileTicket)status.textContent='Cannot decode tape. Choose a supported audio file under 48 MB.';}
      if(ticket===fileTicket)play.disabled=!track;
    };
  }
  function controls(){
    section('keys','Ascent controls');
    for(const line of ['WASD · Walk, fly and bank   /   Shift · Sprint or boost','Space · Lift or catch   /   N or Ctrl · Descend   /   X · Brake','Drag or arrows · Aim   /   Q · Orbit   /   Z · Precision','E · Interact or stand in cabin   /   B · Suit   /   V · Visor','In flight: 1 · Longwing   /   2 · Nautilus   /   3 · Pod','C · Board or view outside   /   F · Form or return to suit','At helm: W/S · Thrust   /   A/D · Turn   /   ↑↓ · Rise or dive   /   Drag · Look','K · Workbench   /   G · Cut thrust   /   J · Reserve','M · Menu   /   T · Radio   /   R · Reset'])panel.append(node('p',line));
    button('Debug · F5',()=>{closeMenu();tools.debug.open(controls);});
    button('Visit Infinity',()=>confirmLeave(()=>place('infinity','visit')));
    button('Training course · Skyport controls',()=>{dispose();release();document.getElementById('fly-route').click();});
  }
  $('#map-open').onclick=openMap;$('#machines-open').onclick=()=>dialog.close();
  $('#return-home').onclick=home;$('#show-keys').onclick=controls;$('#radio-open').onclick=()=>radio();
  $('#west-layout-native').onclick=()=>{send({command:'layout'});canvas.focus();};
  go.onclick=()=>{send({command:'next'});canvas.focus();};cancel.onclick=home;
  $('#return-suit').onclick=()=>{if(latest?.canRelease)tap('KeyF');canvas.focus();};
  use.onclick=()=>{
    if(latest?.context==='workspace')inspect();
    else if(latest?.context==='west')send({command:'west'});
    else if(latest?.context==='counter')tap('KeyK');
    else if(latest?.context==='hull')tap('KeyC');
    else tap('KeyE');
    canvas.focus();
  };
  listen(dialog,'keydown',e=>{
    if(e.metaKey||e.altKey)return;
    if(e.target.matches('input,select,textarea')&&!['Escape','KeyT'].includes(e.code))return;
    if(menu&&e.code==='F5'&&!e.ctrlKey&&!e.shiftKey){e.preventDefault();return;}
    if(e.code==='Escape'||menu&&e.code==='KeyB'){
      e.preventDefault();if(e.repeat)return;
      if(menu==='error')dialog.close();else if(menu)back();else if(latest?.shop?.open)tap('Escape');else if(latest?.west)send({command:'west'});else $('#menu-open').click();return;
    }
    if(e.code==='KeyT'){e.preventDefault();if(!e.repeat){if(menu)radio();else tap('KeyT');}return;}
    if(menu)return;
    // Only flight keys can enter the worker or its short replay buffer.
    if(!/^(Key[A-LN-TVWXZ]|Digit[12356]|Space|Home|Arrow(Left|Right|Up|Down)|(Control|Shift|Bracket)(Left|Right))$/.test(e.code))return;
    e.preventDefault();if(e.repeat)return;
    if(e.code==='KeyM')return;
    if(e.code==='Home'||e.code==='KeyR'&&(latest?.west||latest?.trip.phase!=='tower')){home();return;}
    if(e.code==='KeyE'&&['workspace','west'].includes(latest?.context)){use.click();return;}
    if(!held.has(e.code))tap(e.code);held.add(e.code);
  });
  listen(dialog,'keyup',e=>held.delete(e.code));listen(window,'blur',clear);listen(document,'visibilitychange',clear);
  canvas.onpointerdown=e=>{canvas.focus();drag=e.pointerId;canvas.setPointerCapture(drag);};
  canvas.onpointermove=e=>{if(e.pointerId===drag){dx+=e.movementX;dy+=e.movementY;}};
  canvas.onlostpointercapture=()=>{drag=null;};
  for(const b of root.querySelectorAll('[data-hold]')){
    const k=b.dataset.hold;
    b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);if(k==='KeyE'&&['workspace','west'].includes(latest?.context))use.click();else{tap(k);held.add(k);}};
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>held.delete(k);
  }
  joy.onpointerdown=e=>{joystick=e.pointerId;joy.setPointerCapture(joystick);joy.onpointermove(e);};
  joy.onpointermove=e=>{
    if(e.pointerId!==joystick||!joy.hasPointerCapture(e.pointerId))return;
    const r=joy.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
    stick.clear();if(Math.abs(x)>12)stick.add(x<0?'KeyA':'KeyD');if(Math.abs(y)>12)stick.add(y<0?'KeyW':'KeyS');
  };
  joy.onlostpointercapture=()=>{stick.clear();joystick=undefined;};
  function save(data){
    if(profile!==bay.profile)return;
    const key=JSON.stringify([data.pack,data.trip]);
    if(key===lastSave)return;
    if(bay.store('player',data.pack)&&bay.store('journey',data.trip))lastSave=key;
    else error='Progress could not be saved on this device.';
  }
  let sample;
  function receive({data}){
    if(abort.signal.aborted)return;
    if(data.tuning){tools.debug.sync(data.tuning,data.rejected);return;}
    if(data.error){failed(data.error);return;}
    if(!ready){ready=true;clearTimeout(timer);for(const task of pending)send(task);pending.length=0;}
    busy=false;latest=data;save(data);
    tools.debug.update(data,sample?.dt,sample?.input);
    const {pack,armoured,mode,speed,pos,trip,context}=data;
    canvas.dataset.player=armors.runtime.player;canvas.dataset.tower=data.tower;canvas.dataset.phase=trip.phase;
    canvas.dataset.profile=pack.profile||String(pack.suit);
    const flight=mode==='air'&&!data.inner&&!data.walking;
    tools.engine(flight?data.thrust:0,speed);
    const state=data.walking?'Cabin':data.inner?'Helm':mode==='foot'?'On foot':data.boosting?'Boost':mode==='air'?'Flight':'Fall';
    text($('#pilot-status'),`Ascent · ${armoured?title(pack):'Civilian'} · ${state} · ${Math.round(speed*3.6)} km/h · ${Math.round(pos[1]-1.015)} m`);
    $('#west-layout-native').hidden=!data.west;text($('#west-layout-native'),data.layout==='studio'?'Switch to briefing':'Switch to studio');
    hint.hidden=!error&&!data.hint;
    text(hint,error||data.hint);text(route.firstElementChild,data.routeLabel||'');
    go.hidden=!data.next;text(go,data.next||'');cancel.hidden=!data.cancel;route.hidden=!data.next&&!data.cancel&&!data.routeLabel;
    use.hidden=!context;text(use,data.prompt||'E · Interact');
    $('#return-suit').hidden=!data.canRelease;
    if(data.interact==='rack'&&!menu)armory();
    if((data.interact==='fabricator'||data.interact?.startsWith('display_'))&&!menu)fabricator();
    if(['console','bay_post'].includes(data.interact)&&!menu)openMap();
    if(data.events.some(e=>e.type==='radio')&&!menu)radio();
    if(data.layout&&workspace&&bay.find(workspace)&&bay.layout(workspace)!==data.layout)bay.layout(workspace,data.layout);
    root.dispatchEvent(new CustomEvent('skyport:player',{bubbles:true,detail:data}));
  }
  let last;
  function frame(now){
    raf=requestAnimationFrame(frame);
    if(!ready||busy)return;
    const paused=bay.inspecting||document.hidden||!!menu||tools.paused;
    const dt=last===undefined?0:Math.min(.08,(now-last)/1000);last=now;
    if(paused){clear();return;}
    const pad=tools.blockPad||!document.hasFocus()?null:navigator.getGamepads?.()?.[0];
    const input={held:[...new Set([...held,...stick])],pressed:pressed.splice(0),dx,dy,
      pad:pad?{axes:Array.from(pad.axes),buttons:pad.buttons.map(({value,pressed},i)=>i===9?{value:0,pressed:false}:{value,pressed})}:null};
    dx=dy=0;busy=true;sample={dt,input};send({...sample,...screen()});
  }
  function dispose(){
    if(abort.signal.aborted)return;
    abort.abort();clearTimeout(timer);cancelAnimationFrame(raf);worker?.terminate();
    tools.dispose();bay.experiment(false);
    fileTicket++;pause();audio?.close();bay.attach(null);root.remove();dialog.classList.remove('native');
  }
  function failed(reason){
    if(abort.signal.aborted)return;
    ready=false;clearTimeout(timer);worker?.terminate();section('error','Ascent unavailable');
    panel.querySelector('.panel-back').remove();panel.append(node('p',`${reason}. Check the local player pack and reload JATT.`));
    button('Use Skyport controls',()=>{dispose();release();});button('Machines',()=>dialog.close());
  }
  listen(dialog,'close',dispose);canvas.focus();
  try{
    const surface=canvas.transferControlToOffscreen();worker=new Worker('/player-worker.js',{type:'module'});
    worker.onmessage=receive;worker.onerror=()=>failed('The player worker stopped');
    timer=setTimeout(()=>failed('Loading timed out'),45000);
    worker.postMessage({surface,...screen(),seed:bay.seed,profiles:flightProfiles(),loadout:bay.load('player',null),
      trip:bay.load('journey',{}),lights:bay.pads.map(({light})=>({light})),tower:armors.runtime.tower},[surface]);
    raf=requestAnimationFrame(frame);
  }catch{failed('Offscreen rendering requires a compatible browser');}
}
