"use strict";

const roofs=["Tower","West","North","East","South"];
const skyportPlaces=[
  ['tower','Yorko Tower','Flight deck · Yorko Bay'],
  ['infinity','Infinity / Armory','Inside Yorko Tower · fitting station'],
  ['sub','Underwater • Submerged Station','Nautilus · Reef galleries'],
  ['wing','Orbit • Orbital Station','Longwing · Orbital observatory']
];
const signalLight={Launching:"#ffe58a",Running:"#86cbff",Connected:"#80f7d1","Task busy":"#dbafff",
  Failed:"#ff955e",Stale:"#f3cda3",Offline:"#a4adc4",Unknown:"#dadfe6"};

function workspaceSignal(machine,job,stale){
  if(stale)return "Stale";
  const tasks=Object.values(machine.tasks || {});
  const active=job?.workspace===machine.id && (!job.identity || job.identity===machine.identity);
  if(active && job.busy && job.action==="launch")return "Launching";
  if(tasks.some(t=>t.busy) || (active && job.busy))return "Task busy";
  if(tasks.some(t=>t.error) || (active && job.error))return "Failed";
  if(machine.state==="Unknown")return "Unknown";
  if(machine.state!=="Running")return "Offline";
  return machine.port || machine.t3?"Connected":"Running";
}

function destinations(machines,previous,job,stale){
  const assigned=new Map(),counts=roofs.map((_,index)=>index?0:Infinity);
  const verified=machines.filter(m=>m.identity).sort((a,b)=>a.id.localeCompare(b.id));
  for(const {identity} of verified){
    const pad=previous.get(identity);
    if(Number.isInteger(pad) && pad>0 && pad<roofs.length){
      assigned.set(identity,pad);
      counts[pad]++;
    }
  }
  return verified.map(machine=>{
    const {id,identity}=machine;
    const pad=assigned.get(identity) ?? counts.indexOf(Math.min(...counts));
    if(!assigned.has(identity))counts[pad]++;
    return {id,identity,pad,signal:workspaceSignal(machine,job,stale)};
  });
}

function workspaceDirectory(){
  const dialog=el("directory"),entries=el("bay-entries"),seedInput=el("bay-seed");
  let profile,seed,places,rows=[],pads,machines,busy,stale,selected,flight,signature,job;
  const key=field=>`jatt.bay.${profile}.${field}`;
  const catalog=el('bay-places');
  let sandbox;
  function store(field,value){
    if(sandbox){sandbox.set(field,value);return true;}
    try{localStorage.setItem(key(field),JSON.stringify(value));return true;}catch{return false;}
  }
  let world,confirming;
  const sharedPlayer=()=>world?.runtime&&!flight?.compatibility;
  const storedTrip=()=>sharedPlayer()?load('journey',{}):load('voyage.tower',{});
  const activeTrip=()=>['outbound','inbound','station'].includes(storedTrip()?.phase);
  function startPlace(place,mode){
    if(!world?.ready)return;
    if(activeTrip() && mode!=='resume' && !confirming){
      confirming={place,mode};renderPlaces();dialog.scrollTop=0;return;
    }
    if(!sharedPlayer()&&confirming&&['tower','infinity'].includes(place)){
      store('voyage.tower',{...storedTrip(),phase:'tower',direct:false});
    }
    dialog.close();
    if(!flight)el('observation').click();
    flight?.place(place,mode);
  }
  function renderPlaces(){
    catalog.replaceChildren();
    if(selected)return;
    const add=(parent,label,action)=>{
      const b=node('button',label);b.type='button';b.onclick=()=>{if(b.isConnected)action();};parent.append(b);return b;
    };
    catalog.append(node('h3','Places'));
    const resume=()=>startPlace(storedTrip().route,'resume');
    if(confirming){
      const {place,mode,workspace}=confirming;
      catalog.append(node('p','Start a new trip? This replaces your current journey. Your equipment stays with you.'));
      add(catalog,'Resume journey',resume);
      add(catalog,'Replace journey',()=>workspace?travelTo(workspace,mode):startPlace(place,mode));
      add(catalog,'Cancel',()=>{confirming=null;renderPlaces();});return;
    }
    if(activeTrip()&&(world?.passage||sharedPlayer()))add(catalog,`Resume ${storedTrip().route==='sub'?'Nautilus':'Longwing'} journey`,resume);
    for(const [id,title,detail] of skyportPlaces){
      const item=node('div','','place');item.dataset.place=id;
      const info=node('div');info.append(node('strong',title),node('small',detail));item.append(info);
      const vehicle=id==='wing'||id==='sub';
      const missing=!world?.ready?'Skyport needs WebGL 2. Check graphics acceleration and reload.':
        vehicle&&!world.passage&&!sharedPlayer()?'Connect a compatible local Ascent folder and restart JATT.':'';
      add(item,'Visit now',()=>startPlace(id,'visit')).disabled=!!missing;
      if(vehicle)add(item,'Travel by vehicle',()=>startPlace(id,'travel')).disabled=!!missing;
      if(missing)item.append(node('small',missing,'place-warning'));
      catalog.append(item);
    }
    catalog.append(node('h3','Workspaces'));
  }
  const find=identity=>rows.find(r=>r.identity===identity);
  function travelTo(identity,guided){
    const row=find(identity);
    if(!row)return open();
    if(flight&&sharedPlayer()&&activeTrip()&&!confirming){
      confirming={workspace:identity,mode:guided};renderPlaces();dialog.scrollTop=0;return;
    }
    if(flight&&row.signal!=='Stale')flight.visit(row,guided);
    if(guided)dialog.close();else open(identity);
  }
  const label=()=>profile==="work"?"Work":"Personal";
  function load(field,fallback){
    if(sandbox?.has(field))return sandbox.get(field);
    try{return JSON.parse(localStorage.getItem(key(field))) ?? fallback;}
    catch{return fallback;}
  }
  function setSeed(value){
    if(!Number.isInteger(value) || value<1 || value>2147483646)return;
    seed=seedInput.valueAsNumber=value;
    localStorage.setItem(key("seed"),String(seed));
    sessionStorage.removeItem(key("return"));
    el("bay-feedback").textContent=`Map ${seed} ready. Enter Skyport to explore.`;
  }
  el("bay-map").onsubmit=e=>{e.preventDefault();setSeed(seedInput.valueAsNumber);};
  el("bay-random").onclick=()=>setSeed(1+(seed+Math.floor(Math.random()*2147483645))%2147483646);
  el("bay-default").onclick=()=>setSeed(6327);
  el("bay-close").onclick=()=>dialog.close();
  el("bay-back").onclick=()=>open();
  el("destinations").onclick=()=>open();
  dialog.onclose=()=>{
    selected=null;
    entries.replaceChildren();
    flight?.resume();
  };
  let remote,paused;
  function open(identity,location){
    if(identity && !find(identity))return;
    remote=location;
    selected=identity;
    confirming=null;
    renderPlaces();
    signature=null;
    el("bay-feedback").textContent="";
    seedInput.value=seed;
    render();
    if(!dialog.open)dialog.showModal();
    el("bay-close").focus();
  }
  function render(){
    const row=find(selected),machine=machines.find(m=>m.identity===selected);
    const launching=job?.action==="launch" && job.busy && job.workspace;
    const next=JSON.stringify([rows,machine,busy,stale,launching,job?.message,paused]);
    if(signature===next)return;
    signature=next;
    const focused=document.activeElement;
    const focusKey=entries.contains(focused) && focused.dataset.focus;
    entries.replaceChildren();
    el("bay-profile").textContent=`Skyport · Yorko Bay · ${label()}`;
    el("directory-heading").textContent=row?`${remote||roofs[row.pad]+" roof"} · ${row.signal}`:"Destinations";
    el("bay-map").hidden=!!flight || !!row;
    el("bay-back").hidden=!row;
    if(row){
      entries.append(machineCard(machine,busy,true),node("p","Agent activity unknown"));
      for(const task of Object.values(machine.tasks || {})){
        if(task.error)entries.append(node("p",task.message || "Task failed","error"));
      }
      if(job?.workspace===row.id && job.identity===row.identity)entries.append(node("p",job.message));
      for(const control of entries.querySelectorAll("button,select,a"))
        control.dataset.focus=control.getAttribute("aria-label") || control.textContent;
    }else{
      if(paused)entries.append(node("p","Machine checks are paused. Return to Machines and choose Load machines to see workspaces."));
      else if(stale)entries.append(node("p","Stale inventory. Waiting for a connection."));
      if(launching && !rows.some(r=>r.id===launching))entries.append(node("p",`${launching} · Launching`));
      if(!rows.length && !launching && !stale)entries.append(node("p",`No verified ${label()} workspaces.`));
      for(const item of rows){
        const line=node("div","","destination");
        const action=(text,click)=>{
          const button=node("button",text);
          button.dataset.focus=item.identity+text;
          button.onclick=()=>{if(button.isConnected && find(item.identity))click();};
          line.append(button);
        };
        const info=node("div");
        info.append(node("strong",item.id),node("small",`${roofs[item.pad]} roof · ${item.signal}`,item.signal==="Failed"?"error":""));
        line.append(info);
        if(flight&&item.signal!=='Stale')action("Fly to",()=>travelTo(item.identity,true));
        action(flight?"Visit":"Inspect",()=>travelTo(item.identity,false));
        entries.append(line);
      }
    }
    if(focusKey)([...entries.querySelectorAll("[data-focus]")].find(c=>c.dataset.focus===focusKey && !c.disabled) || el("bay-close")).focus();
  }
  function update(active,inventory,operation,locked,disconnected,localOnly=false){
    paused=localOnly;
    if(active!==profile){
      if(dialog.open)dialog.close();
      flight?.exit();
      flight=null;
      profile=active;
      seed=load("seed",6327);
      if(!Number.isInteger(seed) || seed<1 || seed>2147483646)seed=6327;
      places=new Map(Object.entries(load("places",{})));
    }
    machines=inventory;busy=locked;stale=disconnected;job=operation;
    rows=destinations(machines,places,job,stale);
    pads=roofs.map((name,index)=>{
      const items=rows.filter(r=>r.pad===index);
      const lead=items.find(r=>r.signal==="Failed") || items[0];
      return {name,items,lead,light:signalLight[lead?.signal]};
    });
    if(!stale && (places.size!==rows.length || rows.some(r=>places.get(r.identity)!==r.pad))){
      places=new Map(rows.map(r=>[r.identity,r.pad]));
      localStorage.setItem(key("places"),JSON.stringify(Object.fromEntries(places)));
    }
    el("destinations").disabled=false;
    if(dialog.open){
      if(selected && !find(selected))dialog.close();
      else render();
    }
    flight?.refresh();
  }
  function restore(){
    let saved;
    try{saved=JSON.parse(sessionStorage.getItem(key("return")));}catch{return;}
    if(saved?.seed===seed && (!saved.pad || find(saved.identity)?.pad===saved.pad))return saved;
  }
  return {update,open,find,restore,get pads(){return pads;},get label(){return label();},get seed(){return seed;},get profile(){return profile;},
    setWorld(value){if(world===value)return;world=value;if(dialog.open)renderPlaces();},
    load,store,experiment(active){sandbox=active?new Map():null;},
    voyage(identity,value){
      if(identity&&(stale || !find(identity)))return null;
      const field=`voyage.${identity||'tower'}`;
      if(value&&!store(field,value))return null;
      return load(field,{});
    },
    layout(identity,value){
      const field=`west.${identity}`;
      if(value && find(identity)?.pad===1 && !stale){
        if(!store(field,value))return null;
      }
      return load(field)==="briefing"?"briefing":"studio";
    },
    get inspecting(){return dialog.open;},
    attach(controls){flight=controls;},
    save(point){if(!sandbox)sessionStorage.setItem(key("return"),JSON.stringify({...point,seed}));}};
}
