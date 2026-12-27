// The WebGL rig is drawn from each actor's simulated pose. Effects originate
// at projected joints, including when an opponent leaps over the player.
function drawMatch(ctx,armors,w,h,match,reduced) {
  const [player,cpu]=match.actors;
  const reach=Math.max(Math.abs(player.x-match.focus),Math.abs(cpu.x-match.focus));
  const floor=h*(w<610?.69:.757);
  const jump=Math.max(player.y,cpu.y);
  const headroom=Math.max(h*.42,floor-(h<530?97:129));
  const unit=Math.min(w/Math.max(3.9,match.gap+2,reach*2+1.68),
    h*(w<610?.14:.185),headroom/(2.26+jump));
  const clock=match.time;
  const pan=match.focus*.32;
  const shock=match.effects.reduce((m,e)=>Math.max(m,e.kind==="impact"||e.kind==="clash"?1-e.age/e.duration:0),0);
  armors.deck(ctx,w,h,clock,pan,shock);
  const tint=(color,alpha)=>"rgba("+color.join(",")+","+alpha+")";
  const px=x=>w*.5+unit*(x-match.focus), py=y=>floor-unit*y;
  const blue=[76,216,255],orange=[255,139,61];
  const line=(p,q,color,r,opacity)=>{
    ctx.lineCap="round";
    for(const [width,alpha] of [[4,.11],[2,.36],[1,.92],[.43,1]]) {
      ctx.lineWidth=Math.max(.5,r*width);
      ctx.strokeStyle=tint(width<1?[255,255,255]:color,opacity*alpha);
      ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();
    }
  };
  const orb=(point,r,color,opacity)=>armors.halo(color,point.x,point.y,r,opacity,ctx);
  const attackWeight=actor=>{
    const m=actor.move;
    return m?Math.min(1,m.age/m.wind,Math.max(0,1-(m.age-m.wind)/m.recover)):0;
  };
  ctx.save();
  if (!reduced) ctx.translate(Math.sin(clock*109)*shock*2,Math.cos(clock*151)*shock*1.4);
  for (const actor of match.actors) {
    ctx.save();ctx.translate(px(actor.x),floor);ctx.scale(1,.16);
    orb({x:0,y:0},unit*.86,[0,0,0],.95/(1+actor.y));
    ctx.restore();
  }
  const figures=match.actors.map((f,i)=>{
    const color=i?orange:blue, move=f.move?.key, k=attackWeight(f),face=f.face;
    const hit=f.stun>0, punch=["jab","cross","upper"].includes(move);
    const kick=move==="kick", pulse=move==="pulse", beam=move==="beam", air=f.y>0;
    const stride=air?0:Math.sin(f.step)*Math.min(1,Math.abs(f.vx)*.39);
    const stance=blend("stand","brace",f.guard?1:.48);
    stance[0]=.27;stance[1]=1.28;stance[2]=.31;stance[3]=1.51;
    if(air) {
      stance[5]=.87;stance[7]=1.35;
    }
    if (f.guard) {stance[1]=2.05;stance[3]=2.19;}
    const down=match.phase==="over"||match.phase==="result";
    const ko=down&&match.winner!==-1&&match.winner!==i?Math.min(1,match.tally*2.8):0;
    const lean=(hit?-.25:0)+(punch?.24*k:kick?-.28*k:beam?.13*k:0);
    const aim=(punch||pulse)?k:0;
    const weapon=pulse?{code:f.weapon,open:Math.min(1,k*2)}:beam?{code:2,open:k}:null;
    const size=unit*(f.heavy?2.22:1.95);
    const x=px(f.x), y=py(f.y)-size*(.49-.35*ko);
    const pose={ctx,x,y,size:size/(WARDENS[f.name].tall||1),yaw:face*(1.1+.16*k),angle:face*(lean-ko*1.44),
      track:"match-"+i,t:clock*1000,thrust:air?.38+Math.min(.56,Math.abs(f.vy)*.17):0,air,weapon,aim,stance,
      travel:f.flight?{...f.flight,forward:f.vx*face*3.4,lateral:0,bank:f.flight.bank*.33}:null,
      combat:{kick:kick?k:0,stride,block:f.guard,cross:move==="cross",upper:move==="upper",hit,ko},
      surge:beam?k*1.3:pulse?k*.5:0,detail:1.05};
    pose.y+=(size-pose.size)*.5;
    const result=armors.warden(f.name,pose);
    const core=result?.core||{x,y:y-size*.16};
    if(f.flash>0&&!reduced)orb(core,unit*.75,[255,236,201],f.flash*2.9);
    if(f.guard) {
      const shieldX=x+face*unit*.45;
      ctx.strokeStyle=tint(color,.9);ctx.fillStyle=tint(color,.17);
      ctx.beginPath();ctx.ellipse(shieldX,y,unit*.15,unit*.95,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    }
    if(beam||pulse){
      const point=pulse&&result?result.hands[face>0?0:1]:core;
      orb(point,unit*k*.84,color,.76*k);
    }
    return {core,color};
  });
  ctx.globalCompositeOperation="lighter";
  for (const shot of match.shots) {
    const p={x:px(shot.x),y:py(shot.y)},color=shot.owner===player?blue:orange;
    orb(p,unit*.37,color,.72);
    line({x:p.x-Math.sign(shot.vx)*unit*.41,y:p.y},p,color,unit*.066,1);
  }
  const clash=match.effects.find(e=>e.kind==="clash");
  for (const [i,f] of match.actors.entries()) {
    if (f.move?.key!=="beam"||!f.move.fired)continue;
    const age=f.move.age-f.move.wind;
    const {core,color}=figures[i],target=figures[1-i].core;
    const end=clash?{x:px(clash.x),y:py(clash.y)}:
      Math.abs(match.actors[1-i].y-f.y)<.96?target:{x:f.face>0?w:0,y:core.y};
    const fade=Math.max(0,1-age/.43);
    if(fade) {
      line(core,end,color,unit*.1*fade,fade);
      orb(end,unit*.88,color,fade*.86);
    }
  }
  for (const e of match.effects) {
    const a=e.age/e.duration,x=px(e.x),y=py(e.y), flat=e.kind==="land"||e.kind==="jet";
    const color=e.kind==="shield"?blue:e.kind==="impact"?[255,186,90]:[206,235,255];
    const radius=unit*(e.kind==="clash"?2:flat?.61:.85);
    orb({x,y},radius*(.17+a),color,.72*(1-a)**3);
    ctx.strokeStyle=tint(color,.88*(1-a)**2);
    ctx.lineWidth=1.5;
    ctx.beginPath();ctx.ellipse(x,y,radius*Math.sqrt(a),radius*Math.sqrt(a)*(flat?.16:1),0,0,Math.PI*2);ctx.stroke();
    if (!flat&&!reduced) for(let n=0;n<17;n++){
      const angle=n*2.4,d=radius*(.65+.35*Math.sin(n*7.7));
      const at=k=>({x:x+Math.cos(angle)*d*k,y:y+Math.sin(angle)*d*k+radius*.57*k*k});
      line(at(Math.max(0,a-.085)),at(a),color,1.25,1-a);
    }
  }
  ctx.restore();
}
