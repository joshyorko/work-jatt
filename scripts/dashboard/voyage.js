// Skyport owns the journey. Only stable milestones survive a reload. A
// half-built hull returns to a fully dressed pilot, never a sealed cockpit.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const number=(n,a,b,fallback)=>Number.isFinite(n)?clamp(n,a,b):fallback;
export function restore(saved,features){
  const v=saved||{};
  const route=v.route==='sub'?'sub':'wing';
  const equipped=v.equipped===true;
  const direct=v.direct===true && v.phase==='station' && !!features[route];
  const traveling=direct || equipped && features[route] && ['outbound','station','inbound'].includes(v.phase);
  return {phase:traveling?v.phase:'tower',route,equipped,direct,
    finish:[1,2].includes(v.finish)?v.finish:0,paired:!!features.workshop&&v.paired===true,
    distance:traveling?number(v.distance,0,1,0):0,
    z:number(v.z,2,6,equipped?2:6),x:number(v.x,-2.2,2.2,0),
    walk:traveling && v.walk===true,eyeX:number(v.eyeX,-1.18,1.18,0),eyeZ:number(v.eyeZ,-1.31,3.4,-.3),
    pan:number(v.pan,-Math.PI,Math.PI,0),nod:number(v.nod,-1.25,1.25,0),
    stationX:number(v.stationX,-3,3,0),stationZ:number(v.stationZ,-1.9,4,3.5)};
}

export function tripState(saved,features){
  const v=restore(saved,features);
  const finishes=['Classic','Adaptive gold','Champagne gold'];
  let speed=0,form=v.phase==='tower'||v.direct?0:1,auto=false,plan;
  const sea=()=>v.route==='sub';
  const route=()=>sea()?'Nautilus':'Longwing';
  const location=()=>`${sea()?'Submerged':'Orbital'} ${features.destination?'workspace':'station'}`;
  const near=()=>Math.hypot(v.x,v.z)<2.95;
  const terminal=()=>Math.hypot(v.stationX,v.stationZ+2.55)<2.4;
  const helm=()=>{v.walk=false;v.eyeX=0;v.eyeZ=-.3;v.pan=v.nod=0;};
  function start(place,mode){
    if(mode==='resume'||!place)return;
    const route=['wing','sub'].includes(place);
    if(route&&!features[place])throw Error('Journey unavailable');
    speed=form=0;auto=false;helm();v.x=0;v.z=2;v.distance=0;
    v.direct=route&&mode==='visit';v.phase=v.direct?'station':'tower';
    if(route)v.route=place;
    plan=route&&mode==='travel'?place:null;
    if(v.direct){v.stationX=0;v.stationZ=3.5;v.distance=1;}
  }
  function command(id){
    if(id==='cancel-plan'){plan=null;return;}
    if(v.phase==='tower' && v.equipped && ['wing','sub'].includes(id) && features[id]){
      plan=null;v.route=id;v.phase='forming';form=0;v.distance=0;helm();
    }else if(v.phase==='forming' && id==='abort')v.phase='folding';
    else if(v.phase==='formed' && id==='board'){v.phase='outbound';helm();}
    else if(v.phase==='formed' && id==='abort')v.phase='folding';
    else if(['outbound','inbound'].includes(v.phase)){
      if(id==='walk'){v.walk=true;auto=false;speed=0;}
      if(id==='helm')helm();
      if(id==='cruise'&&!v.walk)auto=!auto;
      if(id==='reverse' && v.phase==='outbound'){v.phase='inbound';auto=false;speed=0;helm();}
      if(id==='dock'&&v.phase==='outbound'&&v.distance===1){
        v.phase='station';v.stationX=0;v.stationZ=3.5;helm();
      }
    }else if(v.phase==='station'&&!v.direct&&id==='return'){
      v.phase='inbound';helm();speed=0;auto=false;
    }
  }
  function advance(dt,input){
    const {forward=0,right=0,brake=false}=input;
    const step=dt*2.6/Math.max(1,Math.hypot(forward,right));
    if(v.phase==='tower'){
      v.z=clamp(v.z-step*forward,2,6);v.x=clamp(v.x+step*right,-2.2,2.2);
    }else if(v.phase==='station'){
      const angle=v.pan;
      v.stationX=clamp(v.stationX+step*(right*Math.cos(angle)-forward*Math.sin(angle)),-3,3);
      v.stationZ=clamp(v.stationZ-step*(forward*Math.cos(angle)+right*Math.sin(angle)),-1.9,4);
    }else if(v.phase==='forming'||v.phase==='folding'){
      form=clamp(form+dt*(v.phase==='forming'?.2:-.31),0,1);
      if(form===1)v.phase='formed';
      if(form===0){v.phase='tower';v.distance=0;helm();}
    }else if(!v.walk && (v.phase==='outbound'||v.phase==='inbound')){
      if(brake||forward<-.1)auto=false;
      const throttle=brake?0:auto?1:clamp(forward,0,1);
      speed+=(throttle-speed)*-Math.expm1(-dt*(brake?12:3.5));
      // A fitted pair of vanes improves the submerged transit only.
      const rate=sea()?(v.paired?.19:.13):.16;
      v.distance=clamp(v.distance+(v.phase==='outbound'?1:-1)*speed*rate*dt,0,1);
      if(v.phase==='outbound'&&v.distance===1){auto=false;speed=0;}
      if(v.phase==='inbound'&&v.distance<=0){v.phase='folding';auto=false;speed=0;}
    }
  }
  function hud({vault,clad,building,workshop,warning}){
    const actions=[],add=(id,label)=>actions.push([id,label]);
    const finish=finishes[v.finish];
    let title=route(),hint='';
    if(v.phase==='tower'){
      title=`Yorko Tower · ${features.vault?'Infinity':'Fitting bay'} · ${finish}`;
      if(workshop){
        title='Arc Fabricator · '+finish;
        if(building){hint=`Forming paired vanes · ${Math.round(building.progress*100)}%`;add('cancel','Cancel refit');}
        else{
          add('finish','Next finish');
          if(features.workshop&&!v.paired)add('build','Fabricate paired vanes');
          add('done','Done');
          hint=v.paired?'Paired vanes fitted · Nautilus cruise improved':'Refit the 85 · Finish saves immediately';
        }
      }else if(v.equipped){
        if(plan)add(plan,'Form '+route());
        else{
          if(features.wing)add('wing','Form Longwing');
          if(features.sub)add('sub','Form Nautilus');
        }
        add('shop','Arc Fabricator');add('remove','Unequip');
        hint=[v.paired?'Paired vanes':'85 equipped',!features.wing?'Longwing unavailable':'',!features.sub?'Nautilus unavailable':''].filter(Boolean).join(' · ');
      }else if(clad>0){
        add('reverse','Reverse fitting');hint=`Fitting · ${Math.round(100*clad)}% · Step back to release`;
      }else if(near()){
        add('equip','Equip 85');hint='E to equip · S to back away';
      }else hint=`${vault||'Fitting bay'} · Walk forward with W or the stick`;
      if(plan&&!workshop){
        add('cancel-plan','Cancel trip');
        hint=route()+' · '+(v.equipped?'Form the vehicle, then board':hint);
      }
    }else if(v.phase==='forming'||v.phase==='formed'||v.phase==='folding'){
      if(v.phase==='formed')add('board',sea()?'Take helm':'Enter cockpit');
      if(v.phase!=='folding')add('abort','Reverse formation');
      hint=`${v.phase==='folding'?'Returning to suit':'Assembly'} · ${Math.round(form*100)}%`;
    }else if(v.phase==='station'){
      title=location()+' · '+finish;
      if(terminal()&&features.destination)add('inspect','Inspect workspace');
      if(v.direct)add('home','Return to Tower');else add('return','Reboard '+route());
      hint=!features.destination?'Walk around the observation deck · Drag to look':
        terminal()?'Console linked · Inspect to see tools':'Walk to the illuminated console · WASD or stick';
    }else{
      const out=v.phase==='outbound';
      title+=` · ${out?location():'Yorko Tower'} · ${Math.round((out?v.distance:1-v.distance)*100)}%`;
      if(v.walk)add('helm','Take helm');
      else if(out && v.distance===1)add('dock','Dock');
      else add('cruise',auto?'Cut thrust':'Engage drive');
      if(!v.walk)add('walk','Walk cabin');
      if(out)add('reverse','Return to Tower');
      hint=v.walk?'WASD or stick · Drag to look around':`${sea()?Math.round(v.distance*740)+' m deep':Math.round(v.distance*380)+' km'} · Hold W to drive · X to brake · Drag to look`;
    }
    return {title,hint:warning||hint,actions};
  }
  return {v,start,advance,command,hud,near,get form(){return form;},get speed(){return speed;}};
}
