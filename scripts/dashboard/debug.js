import {civilianTuning,validate} from './debug-state.js';

const defaultView=()=>({exposure:1,collisions:false,interactions:false});
const write=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
const button=(label,run)=>{
  const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=run;return b;
};
function download(name,data){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

// This panel gets measurements and a narrow tuning callback. It never gets
// a machine, action URL, game save or credential. Traces stay in memory.
export function playtest({dialog,canvas,release,enabled,experiment,apply,provider,seed}){
  const local=provider?null:civilianTuning(),build=provider||'skyport-civilian-v1';
  const abort=new AbortController(),panel=document.createElement('dialog');
  const flag=document.createElement('span');flag.id='test-flag';flag.hidden=true;canvas.parentElement.append(flag);
  let state=local?.(),dirty=false,view=defaultView(),latest,fields=[],last=0,openSample;
  const trace=[],markers=[],key='jatt.playtest.v1.'+build;
  panel.id='flight-debug';panel.setAttribute('aria-label','Flight debug');
  panel.innerHTML=`<header><strong>Flight debug</strong><button type="button" autofocus>Back · Esc</button></header>
    <div class="debug-body"><small></small><p class="measurement"></p>
    <p class="session-note">Changes last for this visit. Playtesting suspends progress saves until you leave.</p>
    <section id="tuning"><div class="compare"></div><div class="fields"></div>
      <label class="god"><input type="checkbox"> God mode · unlimited drive and all modules</label>
      <details><summary>Local presets</summary>
        <input id="preset-name" placeholder="Preset name" maxlength="36" aria-label="Preset name">
        <button id="save-tuning">Save preset</button><select id="choose-tuning" aria-label="Load preset"></select>
        <textarea aria-label="Preset JSON" rows="3" placeholder="Paste version 1 preset JSON"></textarea>
        <button id="import-tuning">Import JSON</button><button id="export-tuning">Export JSON</button>
      </details></section>
    <p id="debug-support"></p>
    <details open><summary>Tower and lighting</summary>
      <label>Exposure <input type="range" min="0.5" max="1.8" step="0.05" value="1" id="exposure"></label>
      <label><input type="checkbox" id="collisions"> Tower collisions</label>
      <label><input type="checkbox" id="interactions"> Interaction zones</label>
    </details>
    <section class="feedback"><input maxlength="140" aria-label="Feedback note" placeholder="What felt wrong? No private details.">
      <button id="mark-feedback">Mark feedback</button><button id="export-trace">Export trace</button></section>
    <p role="status"></p></div>`;
  document.body.append(panel);
  const $=s=>panel.querySelector(s),status=$('[role=status]');
  const tell=message=>write(status,message);
  function start(){
    if(dirty)return;
    dirty=true;experiment();flag.hidden=false;
    write($('.session-note'),'Temporary experiment · Saves paused until you exit Skyport, even after reset.');
  }
  function sync(next,error){
    state=next;
    if(error)tell('Rejected. The previous tuning is still active.');
    if(dirty)write(flag,`${state?.god?'GOD · ':''}TEST · ${state?.compare?'A':'B'} · Saves paused`);
    if(!panel.open)return;
    $('#tuning').hidden=!state;
    write($('#debug-support'),!state?'Player tuning unavailable with this export. Install a compatible player pack.':
      local?'Civilian flight · God mode and Ascent equipment unavailable.':'');
    if(!state)return;
    if(!fields.length){
      fields=state.fields.map(f=>{
        const row=document.createElement('div'),input=document.createElement('input'),label=document.createElement('label'),out=document.createElement('output');
        Object.assign(input,{id:'tune-'+f.id,type:'range',min:f.min,max:f.max,step:f.step});
        label.htmlFor=input.id;label.textContent=f.label;out.htmlFor.add(input.id);
        input.oninput=()=>change({op:'set',id:f.id,value:input.valueAsNumber});
        const reset=button('Revert',()=>change({op:'reset',id:f.id}));reset.setAttribute('aria-label','Revert '+f.label);
        row.append(label,input,out,reset);$('.fields').append(row);return {f,input,out};
      });
    }
    for(const {f,input,out} of fields){
      input.value=state.values[f.id];input.disabled=state.compare;
      write(out,`${state.effective[f.id]}${f.unit}`);
    }
    a.setAttribute('aria-pressed',String(state.compare));b.setAttribute('aria-pressed',String(!state.compare));
    $('.god').hidden=!!local;$('.god input').checked=state.god;
  }
  function change(command){
    try{
      validate(command,state.fields,!local);start();tell('');
      if(local){sync(local(command));apply(state.effective,view);}
      else apply({debug:command});
    }catch{tell('Invalid settings. Use all seven numeric fields in range and version 1.');}
  }
  function lighting(){
    start();view={exposure:$('#exposure').valueAsNumber,collisions:$('#collisions').checked,interactions:$('#interactions').checked};
    if(local)apply(state.effective,view);else apply({view});sync(state);
  }
  for(const name of Object.keys(view))$('#'+name).oninput=lighting;
  const a=button('A · Baseline',()=>change({op:'compare',value:true}));
  const b=button('B · Live',()=>change({op:'compare',value:false}));
  $('.compare').append(a,b,button('Revert all',()=>{
    change({op:'reset'});$('#exposure').value=1;$('#collisions').checked=$('#interactions').checked=false;lighting();
  }));
  $('.god input').onchange=e=>change({op:'god',value:e.target.checked});
  const preset=()=>({version:1,values:{...state.values}});
  const picker=$('#choose-tuning');
  function named(){
    const entries=JSON.parse(localStorage.getItem(key)||'[]');
    if(!Array.isArray(entries)||entries.length>24||entries.some(p=>typeof p?.name!=='string'))throw TypeError();
    return entries;
  }
  function options(){
    picker.replaceChildren(new Option('Load preset…',''));
    try{named().forEach(({name},i)=>picker.add(new Option(name,i)));}catch{tell('Local preset storage unavailable.');}
  }
  picker.onchange=()=>{
    try{if(picker.value)change({op:'import',preset:named()[+picker.value].preset});}
    catch{tell('Preset unavailable.');}picker.value='';
  };
  $('#save-tuning').onclick=()=>{
    const name=$('#preset-name').value.trim();if(!name){tell('Name this preset first.');return;}
    try{
      const others=named().filter(p=>p.name!==name);
      if(others.length>=24){tell('24 presets saved. Reuse a name to replace it.');return;}
      localStorage.setItem(key,JSON.stringify([...others,{name,preset:preset()}]));options();tell('Preset saved on this device.');
    }catch{tell('Cannot save locally. Use Export JSON.');}
  };
  $('#export-tuning').onclick=()=>download('skyport-tuning',preset());
  $('#import-tuning').onclick=()=>{
    try{const raw=$('textarea').value;if(raw.length>4096)throw TypeError();change({op:'import',preset:JSON.parse(raw)});}
    catch{tell('Invalid JSON. Tuning unchanged.');}
  };
  const capture=()=>({at:new Date().toISOString(),build,seed,scene:latest?.scene,view:{...view},
    state:latest,beforeOpening:openSample,compare:state?.compare,god:state?.god,
    diff:state?Object.fromEntries(Object.entries(state.values).filter(([id,v])=>v!==state.baseline[id])):{},steps:trace.slice()});
  $('#mark-feedback').onclick=()=>{
    markers.push({...capture(),note:$('.feedback input').value});if(markers.length>12)markers.shift();
    $('.feedback input').value='';tell(`${markers.length} local markers · Export trace before leaving.`);
  };
  $('#export-trace').onclick=()=>download('skyport-playtest',{version:1,...capture(),markers});
  function update(frame,dt,input){
    if(!frame||!Number.isFinite(frame.speed))return;
    const {speed,mode,fov,clock,time,bank,roll,pos}=frame;
    latest={speed,mode,fov,bank:roll??bank,time:clock??time,pos:Array.isArray(pos)?pos:pos.toArray(),
      scene:frame.west?'west':frame.trip?.route||'bay'};
    if(!panel.open&&dt>0&&input){
      trace.push({dt,input});if(trace.length>300)trace.shift();
    }
    if(panel.open&&performance.now()-last>100){
      const altitude=latest.pos[1]-(provider?1.015:0);
      last=performance.now();write($('.measurement'),`${mode} · ${speed.toFixed(1)} m/s · ${Math.round(altitude)} m · Bank ${Math.round(latest.bank*180/Math.PI)}° · FOV ${fov.toFixed(1)}°`);
    }
  }
  let parent;
  function open(back){
    if(panel.open||!dialog.open)return;
    parent=back;
    openSample=latest;release();if(document.pointerLockElement)document.exitPointerLock();
    write($('small'),provider?'Ascent · '+build:'Standalone · Skyport');
    panel.showModal();panel.scrollTop=0;sync(state);options();
  }
  function close(){
    if(!panel.open)return;
    panel.close();release();
    if(dialog.open){canvas.focus();parent?.();}
    parent=null;
  }
  $('header button').onclick=close;
  panel.oncancel=e=>{e.preventDefault();close();};
  const plain=e=>e.code==='F5'&&!e.ctrlKey&&!e.shiftKey&&!e.metaKey&&!e.altKey;
  panel.onkeydown=e=>{
    const typing=e.target.matches('input,textarea,select');
    if(plain(e)||!typing&&e.code==='KeyB'){e.preventDefault();if(!e.repeat&&!typing)close();}
  };
  dialog.addEventListener('keydown',e=>{
    if(!plain(e)||!enabled()||!dialog.contains(document.activeElement)||e.target.matches('input,textarea,select,[contenteditable]'))return;
    e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)open();
  },{capture:true,signal:abort.signal});
  return {open,update,sync,get active(){return dirty;},get visible(){return panel.open;},
    dispose(){abort.abort();panel.remove();flag.remove();}};
}
