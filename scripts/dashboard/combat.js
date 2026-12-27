// Distances in metres, time in seconds. Advance at 60 Hz independent of drawing.
function createMatch(hero, rival, weapon=0, pilot=null) {
  const attacks={
    jab:   {wind:.105, recover:.16, reach:1.25, damage:6, push:.9},
    cross: {wind:.12, recover:.19, reach:1.38, damage:8, push:1.4},
    upper: {wind:.16, recover:.36, reach:1.48, damage:13, push:4},
    kick:  {wind:.23, recover:.34, reach:1.84, damage:14, push:3.8},
    pulse: {wind:.24, recover:.42, cost:22, damage:10, push:2.6},
    beam:  {wind:.61, recover:.62, cost:75, damage:32, push:6.5}
  };
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const fighter=(name,side)=>({
    name,side,face:side,x:-side*2.13,y:0,vx:0,vy:0,hp:100,energy:80,guard:false,
    stun:0,move:null,chain:0,combo:0,hitAt:-1,flash:0,step:0,buffer:null,
    engine:pilot?.(name),lifting:0,flight:null,
    heavy:["hulkbuster","igor"].includes(name),weapon:side===1?weapon:1
  });
  const m={round:1,wins:[0,0],time:0,phase:"ready",tally:0,paused:false,shots:[],effects:[]};
  const held=new Set();
  let reaction,decision,freeze,carry=0,seed=hero.length*431+rival.length*17+57;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function reset() {
    m.actors=[fighter(hero,1),fighter(rival,-1)];
    m.timer=60; m.phase="ready";m.focus=0;m.gap=4.26; m.tally=0; m.shots=[]; m.effects=[];
    m.winner=null; m.notice=""; m.noticeTime=0;
    held.clear();reaction=.46;decision={};freeze=0;
  }
  reset();
  function set(key,down) {
    if(!down) {held.delete(key);return;}
    if(held.has(key)||m.paused||m.phase!=="fight") return;
    held.add(key);
    if(["jab","kick","pulse","beam","jump"].includes(key))
      m.actors[0].buffer={key,until:m.time+.23};
  }
  function pause(value) {
    m.paused=value;
    held.clear();m.actors[0].buffer=null;
  }
  function effect(kind,x,y,side,duration=.34) {
    m.effects.push({kind,x,y,side,age:0,duration});
  }
  function command(f,key) {
    if (f.move||f.stun>0||f.guard) return;
    if(key==="jump") {
      if(f.y===0) {f.vy=7.5;effect("jet",f.x,0,f.side);}
      return;
    }
    if(key==="jab") {
      if(m.time-f.hitAt>.7) f.chain=0;
      key=["jab","cross","upper"][f.chain];
    } else f.chain=0;
    const a=attacks[key];
    if(!a) return;
    if(f.energy<(a.cost||0)) {
      if(f.side===1){m.notice="Recharge";m.noticeTime=.46;}
      return;
    }
    f.energy-=a.cost||0;
    f.move={key,age:0,wind:a.wind*(f.heavy?1.15:1),recover:a.recover,fired:false};
    if(a.reach) f.vx=f.face*(key==="kick"?2.4:1.65);
  }
  function impact(f,enemy,key) {
    const a=attacks[key],guard=enemy.guard&&enemy.y===0;
    const damage=a.damage*(f.heavy&&a.reach?1.15:1)*(enemy.heavy?.90:1);
    enemy.hp=Math.max(0,enemy.hp-(guard?(a.cost?2:0):Math.round(damage)));
    enemy.vx=Math.sign(enemy.x-f.x)*a.push*(guard?.46:1);
    enemy.flash=.16;
    effect(guard?"shield":"impact",enemy.x+enemy.face*.28,enemy.y+1.21,f.side);
    if(guard) {
      enemy.energy=Math.min(100,enemy.energy+6);
      f.chain=0;
      return;
    }
    freeze=key==="beam"?.12:.045;
    enemy.stun=key==="beam"?.49:key==="upper"?.39:.205;
    enemy.move=null;enemy.chain=0;enemy.combo=0;
    if(key==="upper") enemy.vy=5.4;
    f.combo=m.time-f.hitAt<.72?f.combo+1:1;
    f.hitAt=m.time;
    f.chain=key==="jab"?1:key==="cross"?2:0;
    f.energy=Math.min(100,f.energy+(a.cost?0:11));
    enemy.energy=Math.min(100,enemy.energy+4);
  }
  function attack(f,other,dt) {
    const move=f.move;
    if(!move)return;
    move.age+=dt;
    const {key,age,wind}=move,a=attacks[key];
    if(!move.fired&&age>=wind) {
      move.fired=true;
      const delta=(other.x-f.x)*f.face;
      if(key==="pulse") {
        m.shots.push({x:f.x+f.face*.57,y:f.y+1.32,vx:f.face*9,owner:f});
      } else if(key==="beam") {
        const opposing=other.move;
        if(opposing?.key==="beam"&&!opposing.fired&&opposing.age>opposing.wind-.2) {
          opposing.fired=true;
          effect("clash",(f.x+other.x)*.5,1.38,0,.61);
          f.vx=-f.face*3; other.vx=-other.face*3;
          freeze=.08;
        } else if(delta>0&&Math.abs(f.y-other.y)<.96) impact(f,other,key);
      } else if(delta>0&&delta<=a.reach&&Math.abs(f.y-other.y)<1.03) impact(f,other,key);
      else f.chain=0;
    }
    if(age>=wind+move.recover) f.move=null;
  }
  function think(cpu,player,dt) {
    reaction-=dt;
    if(reaction>0)return;
    const gap=Math.abs(cpu.x-player.x), roll=rand();
    const shot=m.shots.some(s=>s.owner===player&&Math.abs(s.x-cpu.x)<2.7);
    reaction=.17+.19*rand();
    decision={};
    if (cpu.stun>0||cpu.move) return;
    if(player.flight && player.y>.56 && cpu.y===0) {
      command(cpu,"jump");
      return;
    }
    if((shot||player.move?.key==="beam"||gap<1.55&&player.move)&&roll<.49) {
      decision.guard=true;reaction=.36;
    } else if(cpu.energy>=75&&gap>2.3&&roll<.28) {
      command(cpu,"beam");
    } else if(gap<1.42) {
      if(roll<.17) decision.dir=-cpu.face;
      else if(roll<.39) decision.guard=true;
      else command(cpu,roll>.79?"kick":"jab");
    } else if(gap<1.8&&roll<.55) command(cpu,"kick");
    else if(gap>2.7&&cpu.energy>=22&&roll<.31) command(cpu,"pulse");
    else {
      decision.dir=cpu.face;
      if(gap>2.6&&roll>.83) command(cpu,"jump");
    }
  }
  function flight(f,dir,block,dt) {
    if (!f.engine)return false;
    const human=f===m.actors[0],rival=m.actors[0];
    const rise=human?held.has("jump"):rival.flight && rival.y-f.y>.33;
    const descend=human?block:f.y-rival.y>.28;
    f.lifting=rise?f.lifting+dt:0;
    if(f.stun) {f.flight=null;return false;}
    if(!f.flight && (!f.y || f.lifting<.18))return false;
    const {keys,sync,advance}=f.engine;
    // The arena compresses eight metres of Ascent travel into one.
    const scale=8;
    sync(f.x*scale,f.y*scale,f.vx*scale,f.vy*scale);
    keys.clear();
    if(dir&&!f.move) keys.add(dir<0?"KeyA":"KeyD");
    if(rise && !descend)keys.add("Space");
    if(descend)keys.add("ControlLeft");
    if(human && held.has("brake"))keys.add("KeyX");
    if(human && held.has("boost") && dir)keys.add("ShiftLeft");
    const now=advance(dt);
    f.x=clamp(now.x/scale,-4,4);
    f.y=clamp(now.height/scale,0,2.35);
    f.vx=Math.abs(f.x)<4?now.lateral/scale:0;
    f.vy=f.y<2.35?now.vertical/scale:0;
    f.flight=f.y?now:null;
    if(!f.flight)effect("land",f.x,0,f.side);
    return true;
  }
  function motion(f,dir,block,dt) {
    f.stun=Math.max(0,f.stun-dt); f.flash=Math.max(0,f.flash-dt);
    f.guard=!!block&&!f.move&&!f.stun&&!f.y;
    if(f.buffer&&m.time>f.buffer.until) f.buffer=null;
    if(f.buffer&&!f.move&&!f.stun&&!f.guard) {
      command(f,f.buffer.key);
      f.buffer=null;
    }
    f.energy=Math.min(100,f.energy+dt*(f.guard?4:8));
    if(flight(f,dir,block,dt))return;
    const speed=(f.heavy?2.55:3.22)*(f.guard?.22:1);
    if(!f.move&&!f.stun) {
      f.vx+=(dir*speed-f.vx)*(f.y?.08:.34);
      f.step+=Math.abs(f.vx)*dt*5;
    } else f.vx*=.88;
    f.x=clamp(f.x+f.vx*dt,-4,4);
    f.vy-=18*dt;
    f.y+=f.vy*dt;
    if(f.y<=0) {
      if(f.vy< -3) effect("land",f.x,0,f.side);
      f.y=f.vy=0;
    }
  }
  function tick(dt) {
    m.time+=dt;
    m.noticeTime=Math.max(0,m.noticeTime-dt);
    for(const e of m.effects)e.age+=dt;
    m.effects=m.effects.filter(e=>e.age<e.duration);
    if(m.phase!=="fight") {
      m.tally+=dt;
      if(m.phase==="ready"&&m.tally>1.3){m.phase="fight";m.tally=0;}
      if(m.phase==="result"&&m.tally>2.1){m.round++;reset();}
      return;
    }
    if(freeze>0){freeze-=dt;return;}
    const [a,b]=m.actors;
    m.timer=Math.max(0,m.timer-dt);
    think(b,a,dt);
    motion(a,Number(held.has("right"))-Number(held.has("left")),held.has("block"),dt);
    motion(b,decision.dir||0,decision.guard,dt);
    const facing=b.x>=a.x?1:-1;
    const push=(.82-Math.abs(b.x-a.x))*.5;
    if(push>0&&Math.abs(a.y-b.y)<1.2) {
      const center=clamp((a.x+b.x)*.5,-3.59,3.59);
      a.x=center-facing*.41;b.x=center+facing*.41;
    }
    if(!a.move)a.face=facing;
    if(!b.move)b.face=-facing;
    m.focus+=((a.x+b.x)*.5-m.focus)*.07;
    m.gap+=(Math.abs(b.x-a.x)-m.gap)*.092;
    attack(a,b,dt);attack(b,a,dt);
    m.shots=m.shots.filter(p=>{
      const target=p.owner===a?b:a;
      p.x+=p.vx*dt;
      if(Math.abs(p.x-target.x)<.37&&Math.abs(p.y-target.y-1)<.84) {
        impact(p.owner,target,"pulse");return false;
      }
      return Math.abs(p.x)<4.8;
    });
    if(a.hp<=0||b.hp<=0||!m.timer) {
      m.winner=a.hp===b.hp?-1:a.hp>b.hp?0:1;
      if(m.winner!==-1) m.wins[m.winner]++;
      m.phase=m.wins.includes(2)?"over":"result";
      m.tally=0;held.clear();m.shots=[];
      for (const actor of m.actors) {actor.move=null;actor.guard=false;}
    }
  }
  function advance(seconds) {
    if(m.paused||m.phase==="over"&&m.tally>1.2)return;
    carry+=Math.min(seconds,.12);
    while(carry>=1/60) {tick(1/60);carry-=1/60;}
  }
  return Object.assign(m,{set,pause,advance});
}

// Keep input handling local to the modal. No global game shortcuts while the
// operator is typing a workspace name or interacting with the real dashboard.
function matchControls(dialog,canvas,refresh,pilot) {
  const el=id=>document.getElementById(id);
  const keys={KeyA:"left",ArrowLeft:"left",KeyD:"right",ArrowRight:"right",KeyW:"jump",ArrowUp:"jump",
    Space:"jump",KeyX:"brake",ShiftLeft:"boost",ShiftRight:"boost",KeyS:"block",ArrowDown:"block",KeyJ:"jab",KeyK:"kick",KeyL:"pulse",KeyI:"beam"};
  const buttons=[...el("commands").querySelectorAll("button")];
  const pause=el("pause-match");
  let game,create,previous;
  function input(key,down) {
    if(!game)return;
    game.set(key,down);
    for(const b of buttons) if(b.dataset.act===key)b.classList.toggle("held",down);
  }
  for(const b of buttons){
    b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);input(b.dataset.act,true);};
    b.onlostpointercapture=b.onpointercancel=b.onpointerup=()=>input(b.dataset.act,false);
    b.onclick=e=>{
      if(e.detail===0) {
        input(b.dataset.act,true);
        input(b.dataset.act,false);
      }
    };
  }
  function restart(){
    game=create();
    previous=undefined;
    canvas.focus();
    refresh();
  }
  function suspend(paused) {
    if(!game||game.phase==="over")return;
    game.pause(paused);
    previous=undefined;
    for (const b of buttons) b.classList.remove("held");
    refresh();
  }
  function blur(){suspend(true);}
  pause.onclick=()=>{
    if(!game)return;
    if(game.phase==="over")restart();
    else suspend(!game.paused);
  };
  function key(e,down) {
    if(!game)return;
    if(keys[e.code]) {
      e.preventDefault();
      if(!e.repeat)input(keys[e.code],down);
    } else if(down&&!e.repeat&&(e.code==="KeyP"||e.code==="Enter"&&e.target===canvas)) {
      e.preventDefault();pause.click();
    }
  }
  function stop() {
    game=null;
    window.removeEventListener("blur",blur);
    for(const b of buttons)b.classList.remove("held");
    el("battle").hidden=true;
  }
  return {key,stop,blur,
    start(left,right,preset) {
      el("battle").hidden=false;
      el("player-name").textContent=left[1];
      el("rival-name").textContent=right[1];
      create=()=>createMatch(left[0],right[0],Math.max(0,preset-1),pilot);
      window.addEventListener("blur",blur);
      restart();
    },
    paint(ctx,armors,w,h,time,reduced) {
      const m=game;
      if(previous!==undefined)m.advance((time-previous)/1000);
      previous=time;
      drawMatch(ctx,armors,w,h,m,reduced);
      m.actors.forEach((f,i)=>{
        const prefix=i?"rival-":"player-";
        el(prefix+"health").value=f.hp;
        el(prefix+"energy").value=f.energy;
        el(prefix+"wins").textContent=m.wins[i]+"/2";
      });
      el("round").textContent="R"+m.round;
      el("seconds").textContent=Math.ceil(m.timer);
      const player=m.actors[0];
      for(const b of buttons){
        const threshold=b.dataset.act==="beam"?75:b.dataset.act==="pulse"?22:0;
        b.classList.toggle("unavailable",player.energy<threshold);
      }
      pause.textContent=m.phase==="over"?"Rematch":m.paused?"Resume":"Pause";
      const result=m.winner===-1?"Draw":m.winner===0?"Victory":"Defeat";
      el("announcement").textContent=m.paused?"Paused":m.phase==="ready"?(m.tally<.84?"Round "+m.round:"Fight"):
        m.phase==="over"?result:m.phase==="result"?(m.winner<0?"Draw":m.winner?"Round lost":"Round won"):
        m.noticeTime>0?m.notice:player.combo>1&&m.time-player.hitAt<.7?player.combo+" hits":"";
      return !m.paused&&!(m.phase==="over"&&m.tally>1.2);
    }
  };
}
