import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
import {openStore} from '../src/store.mjs';
import {createApp} from '../src/app.mjs';

const names=['Relay SG3','Ordinary US3','Residential US3','Other US'];
const fixture={proxies:names.map((name,i)=>({name,type:'vless',server:'192.0.2.'+(i+1),port:443,uuid:'fixture-shared-'+i,tls:true})),
 'proxy-groups':[{name:'AI Policy',type:'select',proxies:names}],
 rules:['DOMAIN-SUFFIX,example.com,AI Policy','MATCH,AI Policy']};
const policy={front:names[0],exits:[names[1],names[2]]};
const scopeKey=id=>'user_dialer_profile:'+id;

test('only the named account’s Clash export chains the two managed routes; credentials and mobile formats stay unchanged',async()=>{
 const directory=await mkdtemp(path.join(tmpdir(),'kenxu-dialer-test-')),store=openStore(directory);let server;
 try{
  store.importSource(YAML.stringify(fixture));
  for(const entry of store.inventory())store.meter.register(entry.id,entry.name);
  const authorized=store.inventory().map(n=>n.id);
  const own=await store.createUser('owner','own-fixture-password',authorized);
  const peer=await store.createUser('friend','peer-fixture-password',authorized);
  await store.setPassword(own,'own-fixture-password');await store.setPassword(peer,'peer-fixture-password');
  server=createApp({store,origin:'http://127.0.0.1:4450'}).listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  const sameLinks=[own,peer].map(id=>store.subscription(store.getUser(id)));
  const download=async(i,format)=>{
   const r=await fetch(base+'/s/'+sameLinks[i]+'.yaml'+(format?'?format='+format:''));
   assert.equal(r.status,200);
   return r.text();
  };
  const oldOwn=await download(0),oldPeer=await download(1),oldStash=await download(0,'stash'),oldRocket=await download(0,'shadowrocket');
  const write=store.db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  write.run(scopeKey(own),JSON.stringify(policy));
  const changed=YAML.parse(await download(0)),before=YAML.parse(oldOwn);
  const changedNodes=changed.proxies.filter(p=>p['dialer-proxy']);
  assert.deepEqual(changedNodes.map(p=>[p.name,p['dialer-proxy']]),policy.exits.map(n=>[n,policy.front]));
  assert.ok(changedNodes.every(p=>p.uuid&&!p.uuid.startsWith('fixture-shared-')));
  for(const row of changedNodes)delete row['dialer-proxy'];
  assert.deepEqual(changed,before,'all logical nodes, individual credentials, groups and rules stay the same');
  assert.equal(await download(1),oldPeer);assert.equal(await download(0,'stash'),oldStash);
  assert.equal(await download(0,'shadowrocket'),oldRocket);
  assert.equal(store.subscription(store.getUser(own)),sameLinks[0]);
  write.run(scopeKey(own),JSON.stringify({front:names[1],exits:[names[1],names[2]]}));
  assert.equal(await download(0),oldOwn,'no dependency on the same node and no partial malformed overlay');
  write.run(scopeKey(own),JSON.stringify(policy));
  store.setAccess(own,true,authorized.slice(1));
  const revoked=YAML.parse(store.config(store.getUser(own)));
  assert.ok(revoked.proxies.every(p=>p.name!==names[0]&&!p['dialer-proxy']),'removed relay authorization is never restored by the overlay');
 }finally{
  if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  store.close();await rm(directory,{recursive:true,force:true});
 }
});
