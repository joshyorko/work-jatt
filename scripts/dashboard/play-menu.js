import {playtest} from './debug.js';
import {engineSound} from './engine-sound.js';

// Only mounted during a 3D visit. The dashboard and its machine dialogs
// own their own keyboard events and continue to receive inventory updates.
export function playTools(options){
  const {dialog,canvas,release,enabled,trigger,places,tower,armory,radio,summary}=options;
  const panel=document.createElement('dialog'),abort=new AbortController();
  panel.id='play-menu';panel.setAttribute('aria-labelledby','pause-title');document.body.append(panel);
  const debug=playtest({...options,enabled:()=>enabled()&&!panel.open&&!options.legacyTrip?.()});
  const motor=engineSound(dialog,abort.signal,()=>enabled()&&!panel.open&&!debug.visible&&!options.legacyTrip?.());
  let page,frame,previous=[],waitForRelease=false;
  function close(){
    if(!panel.open)return;
    panel.close();release();canvas.focus();waitForRelease=true;
  }
  const leave=action=>()=>{close();action();};
  function row(title,hint,action){
    const b=document.createElement('button'),small=document.createElement('small');
    b.textContent=title;small.textContent=hint;small.setAttribute('aria-hidden','true');b.append(small);b.onclick=action;panel.append(b);
  }
  function show(settings=false){
    motor.update(0);release();page=settings?'settings':'pause';
    if(document.pointerLockElement)document.exitPointerLock();
    panel.innerHTML='<small>SKYPORT  /  YORKO BAY</small><h2 id="pause-title"></h2><p></p>';
    panel.querySelector('h2').textContent=settings?'Controls / Settings':'Paused';
    panel.querySelector('p').textContent=summary();
    if(settings){
      row('Back','Esc · B',()=>show());
      row('Engine sound',motor.muted?'Off':'On',()=>{motor.toggle();show(true);});
      const text=document.createElement('p');text.className='key-guide';
      text.textContent='WASD or stick · Walk and steer\nW + Shift · Sprint or boost in flight\nSpace · Lift or catch a fall\nX · Brake\nDrag or arrows · Look around\n'+
        (options.provider?'N · Dive    V · Visor    T · Radio\nE · Interact or stand    C · Cabin\n1 · Longwing    2 · Nautilus    3 · Pod\nB · Suit    K · Cabin workbench':'Q · Descend    C · Precision\nE · Infinity    F · Destinations\nG · Enter or leave West');panel.append(text);
    }else{
      row('Resume','M · Start',close);
      row('Places','Destinations',places);
      row('Return to Tower','Home',leave(tower));
      row('Armory & equipment','Infinity',leave(armory));
      if(radio)row('Radio','T',leave(()=>radio(()=>show())));
      row('Controls / Settings','›',()=>show(true));
    }
    if(!options.legacyTrip?.())row('Debug','F5',leave(()=>debug.open(()=>show(settings))));
    else panel.append('Live tuning is unavailable during a compatibility voyage.');
    if(!settings)row('Back to Machines','Exit Skyport',()=>{close();dialog.close();});
    const footer=document.createElement('small');footer.textContent='Esc / B · Back   ↑ ↓ · Move   Enter / A · Select';panel.append(footer);
    if(!panel.open)panel.showModal();panel.querySelector('button').focus();
  }
  const back=()=>page==='settings'?show():close();
  function move(direction,root=panel){
    const buttons=[...root.querySelectorAll('button:enabled')].filter(b=>b.getClientRects().length);
    if(buttons.length)buttons[(buttons.indexOf(document.activeElement)+buttons.length+direction)%buttons.length].focus();
  }
  trigger.onclick=()=>{if(enabled())show();};
  panel.oncancel=e=>{e.preventDefault();back();};
  panel.onkeydown=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(radio&&e.code==='KeyT'){
      e.preventDefault();if(!e.repeat){close();radio(()=>show());}return;
    }
    if(!['KeyB','KeyM','F5','ArrowUp','ArrowDown'].includes(e.code))return;
    e.preventDefault();if(e.repeat)return;
    if(e.code==='KeyB')back();else if(e.code==='KeyM')close();
    else if(e.code!=='F5')move(e.code==='ArrowUp'?-1:1);
  };
  dialog.addEventListener('keydown',e=>{
    if(e.code!=='KeyM'||e.metaKey||e.altKey||e.ctrlKey||!enabled()||e.target.matches('input,select,textarea,[contenteditable]'))return;
    e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)show();
  },{capture:true,signal:abort.signal});
  function controller(){
    frame=requestAnimationFrame(controller);
    const pad=navigator.getGamepads?.()?.[0];
    if(!pad||document.hidden||!document.hasFocus()){previous=[];return;}
    const keys=pad.buttons.map(b=>b.pressed);
    keys[12]||=pad.axes[1]<-.6;keys[13]||=pad.axes[1]>.6;
    const hit=i=>keys[i]&&!previous[i];
    if(!keys.some(Boolean)&&pad.axes.every(x=>Math.abs(x)<.25))waitForRelease=false;
    const modal=document.activeElement?.closest('dialog');
    if(modal===panel){
      if(hit(9))close();else if(hit(1))back();else if(hit(0))document.activeElement.click();
      else if(hit(12)||hit(13))move(hit(12)?-1:1);
    }else if(modal===dialog&&options.child?.()){
      const child=options.child();
      if(hit(1)){waitForRelease=true;options.back();}
      else if(hit(12)||hit(13))move(hit(12)?-1:1,child);
      else if(hit(0)&&child.contains(document.activeElement)){waitForRelease=true;document.activeElement.click();}
    }else if(modal===dialog&&hit(9)&&enabled())show();
    else if(modal?.id==='directory'&&dialog.open){
      // Never activate a machine card from the gameplay controller.
      if(hit(1)){waitForRelease=true;modal.close();}
      else if(hit(12)||hit(13))move(hit(12)?-1:1,modal.querySelector('#bay-places'));
      else if(hit(0)&&document.activeElement.closest('#bay-places')){waitForRelease=true;document.activeElement.click();}
    }else if(modal?.id==='flight-debug'&&hit(1)){waitForRelease=true;modal.requestClose();}
    previous=keys;
  }
  frame=requestAnimationFrame(controller);
  return {close,debug,engine:motor.update,get paused(){return panel.open;},get blockPad(){return panel.open||waitForRelease||debug.visible;},
    dispose(){cancelAnimationFrame(frame);abort.abort();panel.remove();trigger.onclick=null;debug.dispose();}};
}
