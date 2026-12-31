// A local, filtered air rush for both flight controllers. Audio stays on the
// host; a dropped frame stream must never leave the engine running audibly.
export function engineSound(dialog,signal,playing){
  let ctx,filter,volume,muted=false;
  function arm(){
    if(muted||!globalThis.AudioContext)return;
    try{
      if(!ctx){
        ctx=new AudioContext();
        const source=ctx.createBufferSource(),buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
        const noise=buffer.getChannelData(0);
        for(let i=0;i<noise.length;i++)noise[i]=Math.random()*2-1;
        source.buffer=buffer;source.loop=true;
        filter=ctx.createBiquadFilter();filter.type='lowpass';filter.Q.value=3;
        volume=ctx.createGain();volume.gain.value=0;
        source.connect(filter).connect(volume).connect(ctx.destination);source.start();
      }
      if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    }catch{ctx?.close();ctx=volume=null;}
  }
  function update(thrust,speed=0){
    if(!volume)return;
    const now=ctx.currentTime;
    const power=thrust&&!muted&&playing()&&!document.hidden&&document.hasFocus()?Math.max(0,(thrust-.2)/.8):0;
    volume.gain.cancelScheduledValues(now);
    volume.gain.setTargetAtTime(.26*power,now,.055);
    if(power){
      filter.frequency.setTargetAtTime(130+power*420+Math.min(700,speed),now,.09);
      volume.gain.setTargetAtTime(0,now+.25,.06);
    }
  }
  dialog.addEventListener('keydown',e=>{
    if(e.isTrusted&&!e.repeat&&playing()&&['Space','KeyW','ShiftLeft','ShiftRight'].includes(e.code))arm();
  },{signal});
  dialog.addEventListener('pointerdown',e=>{if(e.isTrusted&&playing())arm();},{signal});
  window.addEventListener('blur',()=>update(0),{signal});
  document.addEventListener('visibilitychange',()=>update(0),{signal});
  signal.addEventListener('abort',()=>{ctx?.close();},{once:true});
  return {update,get muted(){return muted;},toggle(){muted=!muted;if(!muted)arm();else update(0);}};
}
