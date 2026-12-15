import {DatabaseSync} from 'node:sqlite';
import {statSync} from 'node:fs';
import path from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {createUsageRollup} from '../src/usage-rollup.mjs';
import {ensureRetention,flowCutoff,flowRedaction} from '../src/flows.mjs';

// Optional pre-warm for a large existing portal. Run on the database host,
// before switching code. Never copy or replace a running database.
if(!process.env.DATA_DIR)throw Error('Explicit private DATA_DIR is required');
const file=path.resolve(process.env.DATA_DIR,'portal.sqlite');
if(!statSync(file).isFile())throw Error('Expected an existing database');
const db=new DatabaseSync(file);
try{
 db.exec('PRAGMA busy_timeout=5000');
 for(const table of ['usage_events','flow_events']){
  if(!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table))throw Error('Expected an existing Kenxu ledger');
 }
 const rollup=createUsageRollup(db);
 let folded=0,redacted=0;
 for(;;){
  const count=rollup(5000);
  folded+=count;
  if(count<5000)break;
  await sleep(25);
 }
 ensureRetention(db);
 if(!db.prepare('SELECT 1 FROM flow_retention WHERE singleton=1').get()){
  // The observer only appends. The next normal sweep handles newer IDs and
  // the time since this snapshot. Publish progress only after all chunks.
  const cutoff=flowCutoff(),last=db.prepare('SELECT coalesce(max(id),0) id FROM flow_events').get().id;
  const scrub=db.prepare(flowRedaction+'id IN (SELECT id FROM flow_events NOT INDEXED WHERE id>? AND id<=? AND at<?)');
  for(let start=0;start<last;start+=10000){
   redacted+=scrub.run(start,Math.min(start+10000,last),cutoff).changes;
   await sleep(20);
  }
  db.prepare('INSERT OR IGNORE INTO flow_retention VALUES(1,?,?)').run(cutoff,last);
 }
 console.log(JSON.stringify({folded,redacted}));
}finally{db.close();}
