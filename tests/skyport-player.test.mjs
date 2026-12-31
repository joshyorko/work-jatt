import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {harbor} from '../scripts/dashboard/harbor.js';
import {pilotMap} from '../scripts/dashboard/pilot-map.js';

test('the shared player receives every existing profile and no asset paths',()=>{
  const code=readFileSync(new URL('../scripts/dashboard/avatars.js',import.meta.url),'utf8');
  const list=runInNewContext(code+'\nflightProfiles()');
  assert.equal(new Set(list.map(p=>p.id)).size,14);
  assert.equal(list.filter(p=>p.suit===42).length,6);
  assert.equal(list.filter(p=>p.suit===85).length,8);
  assert.equal(list.filter(p=>p.heavy).length,2);
  assert.equal(new Set(list.map(p=>[p.suit,p.color,p.trim,p.light].join())).size,14);
  for(const profile of list){
    assert.match(profile.id,/^\w+$/);
    for(const field of ['color','light','trim'])if(profile[field])assert.match(profile[field],/^#[a-f0-9]{6}$/);
  }
});

test('walk from spawn to the fitting station, hit its case, then step off into air',()=>{
  const map=pilotMap(harbor());
  const p={x:0,y:107.015,z:276};
  for(let i=0;i<145;i++){
    const before={...p};
    if(i<50)p.x+=.1;else p.z-=.1;
    map.move(before,p,{x:0,y:0,z:0});
    assert.equal(map.floor(p.x,p.z,p.y-1.015),106);
  }
  assert.ok(p.z>267&&p.z<268);
  assert.ok(Math.hypot(p.x-map.rack[0],p.z-map.rack[2])<2);
  assert.ok(map.floor(0,251,106)<106);
  assert.equal(map.floor(0,180,106),null);
});

test('conditional tower collisions track the sight state',()=>{
  const world=harbor(6327,{deck:{center:[0,-.5,0],half:[26,.5,23],when:'always'},
    sight:{center:[-5,1,-21],half:[1,1,1],when:'sight not nested'}});
  assert.equal(world.floorAt(-5,255,110),106);
  world.setSight(true);assert.equal(world.floorAt(-5,255,110),108);
});
