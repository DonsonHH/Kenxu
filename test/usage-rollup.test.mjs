import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {openStore} from '../src/store.mjs';

test('day rollup preserves Shanghai boundaries, late reports, partial catch-up and corrections across restarts',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'kenxu-rollup-'));
 const realNow=Date.now,midnight=Date.UTC(2026,10,30,16);
 Date.now=()=>midnight+60000;
 let store=openStore(dir);
 try{
  const id=await store.createUser('fixture','usage-rollup-fixture');
  const add=(who,node,at,up,down)=>store.db.prepare('INSERT INTO usage_events(user_id,node_id,at,up,down) VALUES(?,?,?,?,?)').run(who,node,at,up,down);
  const first=add(id,'A',midnight-1,3,7).lastInsertRowid;
  add(id,'A',midnight,4,16);add(id,'B',midnight+1,2,28);add('other','B',midnight,9,91);
  const check=()=>{
   const data=store.meter.usage(id);
   assert.deepEqual(data.today,{up:6,down:44});
   assert.deepEqual(data.month,{up:6,down:44});
   assert.deepEqual(data.daily.slice(-2).map(row=>({...row})),[{date:'2026-11-30',up:3,down:7},{date:'2026-12-01',up:6,down:44}]);
   assert.deepEqual(store.meter.totals(null,'B').month,{up:11,down:119});
   assert.deepEqual(store.meter.totals(id,'A').total,{up:7,down:23});
   assert.equal(data.daily.length,30);
  };
  check();
  assert.equal(store.meter.rollup(2),2);check();
  store.close();store=openStore(dir);check();
  assert.equal(store.meter.rollup(2),2);assert.equal(store.meter.rollup(),0);check();
  add(id,'B',midnight-1,1,2);
  assert.deepEqual(store.meter.totals(id).total,{up:10,down:53});
  store.meter.rollup();
  assert.deepEqual(store.meter.totals(id).total,{up:10,down:53});
  store.db.prepare('UPDATE usage_events SET down=12 WHERE id=?').run(first);
  assert.deepEqual(store.meter.totals(id).total,{up:10,down:58});
  store.meter.rollup();
  store.db.prepare('DELETE FROM usage_events WHERE id=?').run(first);
  assert.deepEqual(store.meter.totals(id).total,{up:7,down:46});
  store.meter.rollup();
  assert.deepEqual(store.meter.totals(id).total,{up:7,down:46});
 }finally{Date.now=realNow;store.close();await rm(dir,{force:true,recursive:true});}
});

test('upgrade preparation can be repeated without duplicating traffic or redacting recent metadata',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'kenxu-prepare-'));
 let store=openStore(dir);
 try{
  const now=Date.now();
  store.db.prepare("INSERT INTO usage_events(user_id,node_id,at,up,down) VALUES('u','n',?,8,9)").run(now);
  const add=store.db.prepare("INSERT INTO flow_events(agent_id,user_id,node_id,at,host,port,network,source,up,down,quality) VALUES('a','u','n',?,'fixture.example',443,'tcp','192.0.2.1',3,4,'actual')");
  add.run(now-31*86400000);add.run(now);
  store.db.exec('DROP TABLE flow_retention');store.close();store=null;
  const {execFileSync}=await import('node:child_process');
  const {fileURLToPath}=await import('node:url');
  for(let i=0;i<2;i++)execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/prepare-usage.mjs',import.meta.url))],{env:{...process.env,DATA_DIR:dir},stdio:'pipe'});
  store=openStore(dir);
  assert.deepEqual(store.meter.totals('u').total,{up:8,down:9});
  assert.equal(store.meter.rollup(),0);
  assert.deepEqual(store.db.prepare('SELECT host,source,port,down FROM flow_events ORDER BY id').all().map(Object.values),[['','',0,4],['fixture.example','192.0.2.1',443,4]]);
 }finally{store?.close();await rm(dir,{force:true,recursive:true});}
});
