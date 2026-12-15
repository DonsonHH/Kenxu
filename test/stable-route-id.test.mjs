import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import YAML from 'yaml';
import {generateConfig,inventory,parseSource} from '../src/config.mjs';
import {openStore} from '../src/store.mjs';

const proxy=(name,extra={})=>({name,type:'vless',server:'fixture.example',port:443,uuid:'health-only',...extra});
const serialized=proxies=>YAML.stringify({proxies,rules:['MATCH,DIRECT']});

test('an in-place rename retains grants, meter UUIDs and the subscription signature',async()=>{
 const directory=await mkdtemp(path.join(tmpdir(),'kenxu-stable-route-'));
 const store=openStore(directory);
 try{
  store.importSource(serialized([proxy('Old')]));
  const {id}=store.inventory()[0];
  assert.throws(()=>store.importSource(serialized([proxy('Old',{'kenxu-route-id':'b'.repeat(24)})])),/标识不能重新分配/);
  assert.equal(store.inventory()[0].id,id);
  const {id:meterId}=store.meter.register(id,'Old',{clientTemplate:{server:'relay.fixture.example',port:443,network:'tcp'}});
  const userId=await store.createUser('fixture','fixture-password',[id]);
  await store.setPassword(userId,'fixture-password');
  const user=store.getUser(userId),token=store.subscription(user),before=YAML.parse(store.config(user)).proxies[0];
  store.importSource(serialized([proxy('Renamed',{'kenxu-route-id':id})]));
  const fresh=store.subscriptionUser(token),next=YAML.parse(store.config(fresh)).proxies[0];
  assert.equal(store.inventory()[0].id,id);
  assert.equal(store.meter.nodes()[0].id,meterId);
  assert.equal(store.meter.nodes()[0].name,'Renamed');
  assert.equal(store.meter.nodeUsage(meterId).node.name,'Renamed');
  assert.equal(store.meter.usage(userId).routes[0].name,'Renamed');
  assert.deepEqual(next,{...before,name:'Renamed'});
  assert.ok(!Object.hasOwn(next,'kenxu-route-id'));
  store.importSource(serialized([proxy('Renamed')]));
  assert.equal(store.inventory()[0].id,id);
  assert.throws(()=>store.importSource(serialized([proxy('Renamed',{'kenxu-route-id':'a'.repeat(24)})])));
 }finally{await store.aiStatus.stop();store.close();await rm(directory,{recursive:true,force:true});}
});

test('pinned identities are unique and an unavailable HomeLA uses the reachable AI policy',()=>{
 const fixed='f'.repeat(24);
 for(const bad of [null,'x',42])assert.throws(()=>parseSource(serialized([proxy('Bad',{'kenxu-route-id':bad})])));
 assert.throws(()=>parseSource(serialized([proxy('A',{'kenxu-route-id':fixed}),proxy('B',{'kenxu-route-id':fixed})])));
 const config={proxies:[proxy('US@HomeLA',{'kenxu-route-id':fixed}),proxy('Other')],
  'geox-url':{geosite:'https://data.fixture.example/geosite.dat'},
  'proxy-groups':[{name:'AI Policy',type:'select',proxies:['Other']},{name:'Anthropic Route',type:'fallback',proxies:['US@HomeLA','AI Policy'],hidden:true}],
  rules:['GEOSITE,anthropic,Anthropic Route','MATCH,AI Policy']};
 const parsed=parseSource(YAML.stringify(config)),grants=inventory(parsed).map(x=>x.id);
 const fallback=YAML.parse(generateConfig(parsed,[grants[1]]));
 assert.deepEqual(fallback['proxy-groups'].find(g=>g.name==='Anthropic Route').proxies,['AI Policy']);
 assert.equal(fallback.rules[0],config.rules[0]);
 assert.deepEqual(fallback['geox-url'],config['geox-url']);
});
