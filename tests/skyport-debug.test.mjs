import test from 'node:test';
import assert from 'node:assert/strict';
import {civilianTuning,validate,validView} from '../scripts/dashboard/debug-state.js';
import {harbor} from '../scripts/dashboard/harbor.js';
import {handling} from '../scripts/dashboard/handling.js';
import {chase,flightSession} from '../scripts/dashboard/free-flight.js';
import {mechanism} from '../scripts/dashboard/tower.js';

test('typed commands are atomic and never import test mode or a partial preset',()=>{
  const tune=civilianTuning(),{fields,values}=tune(),preset={version:1,values};
  for(const bad of [null,{op:'god',value:true},{op:'compare',value:1},{op:'reset',id:'missing'},
    {op:'reset',action:'run'},{op:'set',id:'gravity',value:Infinity},{op:'set',id:'fov',value:-21},
    ...[{...preset,god:true},{...preset,version:2},{version:1,values:{}},
      ...['1',NaN,2.5,null].map(boost=>({version:1,values:{...values,boost}}))].map(preset=>({op:'import',preset}))]){
    assert.throws(()=>validate(bad,fields,false));
    if(bad)assert.throws(()=>tune(bad));
    assert.deepEqual(tune().values,values);
  }
  const view={exposure:1.8,collisions:true,interactions:false};
  assert.ok(validView(view));assert.ok(!validView({...view,command:'next'}));assert.ok(!validView({...view,exposure:8}));
  tune({op:'set',id:'gravity',value:.6});
  assert.equal(tune({op:'compare',value:true}).effective.gravity,1);
  assert.equal(tune({op:'compare',value:false}).effective.gravity,.6);
  assert.equal(tune({op:'reset'}).dirty,false);
});

test('seed 6327 civilian flight responds to each parameter; reset replays exactly',()=>{
  const world=harbor(),tune=civilianTuning();
  function run(values){
    const pilot=handling({},world,undefined,0,values);
    const step=(n,input)=>{let s;while(n--)s=pilot.advance(1/60,input);return s;};
    const lift=step(8,{lift:1}).vertical;
    const boost=step(60,{boost:true,forward:1}).speed;
    const bank=step(3,{right:1}).bank;
    const brake=step(3,{brake:true}).speed;
    const walk=flightSession(world,{},null,values);walk.keys.add('KeyW');walk.keys.add('ShiftLeft');
    let s;for(let i=0;i<300&&!s?.falling;i++)s=walk.advance(1/60);
    assert.ok(s.falling);const gravity=walk.advance(.12).vertical;
    const follow=chase(world,values);follow(s,1.5,false);
    const camera=follow({...s,time:s.time+.04,speed:80,forward:60},1.5,false);
    return {acceleration:lift,boost,bank,braking:brake,gravity,fov:camera.fov,lag:camera.position.z};
  }
  const base=run(tune().effective);
  for(const {id,max} of tune().fields){
    assert.notEqual(run(tune({op:'set',id,value:max}).effective)[id],base[id],id);
    assert.deepEqual(run(tune({op:'reset'}).effective),base);
  }
});

test('machine clips reverse mid-wake, loop open and nest on release independently',()=>{
  const spec={open_at:3,loop_until:6,closed_at:9},left=mechanism(spec),right=mechanism(spec);
  assert.equal(left(2,true),2);assert.equal(left(.25,false),1.75);assert.equal(right(.5,false),0);
  assert.equal(left(2,true),3.75);assert.equal(left(3,true),3.75);
  assert.equal(left(.5,false),6.5);assert.equal(left(.25,true),6.25);assert.equal(left(3,false),0);
});
