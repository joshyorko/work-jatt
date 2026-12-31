// Only this host knows the selected workspace. The scene worker receives
// motion inputs and numeric equipment state, never a workspace or action.
export function openPassage({dialog,canvas,bay,release,reduced,exit,place,mode}){
  const el=id=>document.getElementById(id),panel=el('voyage'),title=el('voyage-title');
  const controls=el('voyage-actions'),hint=el('flight-hint');
  const live=()=>bay.pads.flatMap(p=>p.items).filter(r=>r.signal!=='Stale');
  let worker,view,identity,signature,checkpoint,timeout,primary,ready=false,busy=false;
  let dx=0,dy=0,lastWrite=0,pending,unsaved=false;
  const valid=()=>!identity || live().some(r=>r.identity===identity);
  function flush(){
    if(pending&&valid())unsaved=!bay.voyage(identity,pending);
    pending=null;lastWrite=performance.now();
  }
  function unload(){
    flush();
    clearTimeout(timeout);worker?.terminate();worker=null;
    view?.remove();view=null;ready=busy=false;signature=checkpoint=primary=null;
    controls.replaceChildren();
  }
  function add(text,run){
    const button=document.createElement('button');button.type='button';button.textContent=text;
    button.onclick=()=>{if(button.isConnected && valid() && !bay.inspecting){release();canvas.focus();run();}};
    controls.append(button);return button;
  }
  function fail(){
    unload();title.textContent='Passage unavailable · Safe on Yorko Tower';
    hint.textContent='Check the local Ascent folder with Connect Ascent, then restart JATT or return to the deck.';
    add('Retry',()=>start(identity));
  }
  function receive({data}){
    if(!valid())return exit();
    if(data.error)return fail();
    clearTimeout(timeout);ready=true;busy=false;
    const row=bay.find(identity);
    const label=`${data.title} · ${bay.label} · ${row?.id||'Free exploration'}${unsaved?' · Unsaved':''}`;
    if(title.textContent!==label)title.textContent=label;
    if(hint.textContent!==data.hint)hint.textContent=data.hint;
    const next=JSON.stringify(data.actions);
    if(next!==signature){
      controls.replaceChildren();signature=next;primary=null;
      for(const [id,text] of data.actions){
        // Inspection is a host button, never a command from content. The
        // existing card checks identity and profile again for every action.
        const button=add(text,()=>{
          if(id==='home'){pending={...data.save,phase:'tower',direct:false};exit(true);}
          else if(id==='inspect'){
            if(identity&&valid()&&data.save.phase==='station'){
              flush();bay.open(identity,data.save.route==='sub'?'Submerged workspace':'Orbital workspace');
            }
          }
          else worker.postMessage({command:id});
        });
        primary??=button;
      }
    }
    // Commit milestones immediately. Coalesce continuous motion and flush
    // it before reload, inspection, or closing the worker.
    const saved=data.save;
    const milestone=[saved.phase,saved.equipped,saved.finish,saved.paired,saved.walk].join(':');
    if(JSON.stringify(saved)!==checkpoint){
      pending=saved;checkpoint=JSON.stringify(saved);
      if(view.dataset.milestone!==milestone){view.dataset.milestone=milestone;flush();}
    }
    if(pending&&performance.now()-lastWrite>300)flush();
    if(view.dataset.phase!==saved.phase)view.dataset.phase=saved.phase;
    view.dispatchEvent(new CustomEvent('skyport:voyage',{bubbles:true,detail:data.stats}));
  }
  function start(id){
    unload();identity=id;
    if(!valid())return exit();
    title.textContent='Connecting to the Tower vault…';hint.textContent='Escape to cancel';
    try{
      view=document.createElement('canvas');view.id='voyage-world';
      canvas.before(view);
      const surface=view.transferControlToOffscreen();
      const current=worker=new Worker('/voyage-worker.js',{type:'module'});
      current.onmessage=e=>{if(worker===current)receive(e);};
      current.onerror=()=>{if(worker===current)fail();};
      timeout=setTimeout(fail,45000);
      current.postMessage({surface,saved:bay.voyage(id),place,mode,width:canvas.clientWidth,height:canvas.clientHeight,
        reduced:reduced.matches,destination:!!identity},[surface]);
    }catch{fail();}
  }
  window.addEventListener('pagehide',flush);
  dialog.classList.add('voyaging');panel.hidden=false;canvas.focus();
  el('voyage-close').onclick=()=>exit();
  const rows=live();
  if(place)start();
  else if(rows.length<=1)start(rows[0]?.identity);
  else{
    title.textContent='Infinity · '+bay.label;hint.textContent='Select a verified workspace';
    const select=document.createElement('select');select.setAttribute('aria-label','Workspace');
    for(const r of rows)select.append(new Option(r.id,r.identity));
    controls.append(select);add('Open vault',()=>start(select.value));
  }
  return {valid,dispose(){window.removeEventListener('pagehide',flush);unload();dialog.classList.remove('voyaging');panel.hidden=true;el('voyage-close').onclick=null;},
    key(code){if(code==='Escape')exit();else if(code==='Home')exit(true);else if(code==='KeyG'||code==='KeyE')primary?.click();},
    steer(x,y){dx+=x;dy+=y;},
    draw(dt,width,height,{keys,stick}){
      if(!ready||busy)return;
      const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
      worker.postMessage({width,height,resuming:dt===0,forward:axis('KeyW','KeyS')+stick.y,right:axis('KeyD','KeyA')+stick.x,
        dx,dy,turn:axis('ArrowRight','ArrowLeft'),pitch:axis('ArrowDown','ArrowUp'),brake:keys.has('KeyX')});
      busy=true;dx=dy=0;
    }};
}
