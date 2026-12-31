import test from 'node:test';
import assert from 'node:assert/strict';
import {restore,tripState} from '../scripts/dashboard/voyage.js';

const full={suit:true,vault:true,wing:true,sub:true,workshop:true,destination:true};
const run=(trip,seconds,input={})=>{
  for(let i=0;i<seconds*60;i++)trip.advance(1/60,input);
};
const choices=trip=>trip.hud({}).actions.map(([id])=>id);

test('direct visits do not invent a vehicle, equipment or workspace',()=>{
  for(const route of ['sub','wing']){
    const features={...full,destination:false};
    const t=tripState({finish:2},features);t.start(route,'visit');
    assert.equal(t.v.phase,'station');assert.equal(t.v.equipped,false);
    assert.equal(t.v.finish,2);assert.deepEqual(choices(t),['home']);
    assert.equal(tripState(t.v,features).v.phase,'station');
    assert.equal(tripState(t.v,{...features,[route]:false}).v.phase,'tower');
    assert.throws(()=>tripState({},{}).start(route,'travel'));
  }
});

test('only a fitted pilot can board, and interrupted formation resumes on the deck',()=>{
  const t=tripState({},full);
  assert.equal(t.near(),false);
  run(t,2,{forward:1});assert.ok(t.near());
  t.command('wing');assert.equal(t.v.phase,'tower');
  t.v.equipped=true;t.command('wing');run(t,1);
  assert.ok(t.form>0&&t.form<1);
  assert.equal(restore(t.v,full).phase,'tower');
  t.command('abort');run(t,2);assert.equal(t.form,0);
  assert.equal(t.v.equipped,true);
});

for(const route of ['wing','sub'])test(`${route}: fly, pause, reload, dock, walk to inspect and reboard`,()=>{
  let t=tripState({equipped:true,finish:2,paired:true},full);
  t.command(route);run(t,6);t.command('board');
  assert.equal(t.v.phase,'outbound');assert.ok(!choices(t).includes('inspect'));
  run(t,2,{forward:1});const d=t.v.distance;assert.ok(d>0&&d<1);
  t.command('walk');run(t,2,{forward:1});assert.equal(t.v.distance,d);
  t=tripState(t.v,full);assert.equal(t.v.distance,d);
  t.command('helm');t.command('cruise');run(t,10);
  t.command('dock');assert.equal(t.v.phase,'station');assert.ok(!choices(t).includes('inspect'));
  run(t,2,{forward:1});assert.ok(choices(t).includes('inspect'));
  t=tripState(t.v,full);assert.ok(choices(t).includes('inspect'));
  t.command('return');t.command('cruise');run(t,15);
  assert.equal(t.v.phase,'tower');assert.equal(t.v.finish,2);assert.equal(t.v.paired,true);
});

test('both routes work without inventory and never offer a workspace action',()=>{
  for(const route of ['wing','sub']){
    const t=tripState({equipped:true},{...full,destination:false});
    t.command(route);run(t,6);t.command('board');t.command('cruise');run(t,10);t.command('dock');
    run(t,2,{forward:1});assert.equal(t.v.phase,'station');
    assert.deepEqual(choices(t),['return']);
    t.command('return');t.command('cruise');run(t,15);assert.equal(t.v.phase,'tower');
  }
});

test('unknown saves and unavailable capabilities fail closed independently',()=>{
  const t=tripState({equipped:true,route:'sub',phase:'station',distance:Infinity,finish:-1,paired:true},
    {...full,sub:false,workshop:false});
  assert.equal(t.v.phase,'tower');assert.ok(!t.v.paired);assert.equal(t.v.finish,0);
  assert.ok(!choices(t).includes('sub'));assert.ok(choices(t).includes('wing'));
  t.command('sub');assert.equal(t.v.phase,'tower');
  assert.equal(restore({phase:'station',equipped:'true'},full).phase,'tower');
});
