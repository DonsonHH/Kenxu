import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import path from 'node:path';
import {openStore} from '../src/store.mjs';import {probeConfiguration,probeEnvironment} from '../src/probe.mjs';
import {createApp} from '../src/app.mjs';
test('health checks use the declared Reality upstream and reject missing or recursive upstreams',()=>{
 const options={'public-key':'fixture-key','short-id':'00'};
 const front={name:'Front',type:'vless',server:'front.example',port:443,uuid:'front',servername:'front.example','reality-opts':options};
 const exit={...front,name:'Exit',server:'exit.example',uuid:'exit','dialer-proxy':front.name};
 const {outbounds}=probeConfiguration(exit,18710,front);
 assert.equal(outbounds[0].settings.vnext[0].address,'exit.example');
 assert.equal(outbounds[1].settings.vnext[0].address,'front.example');
 assert.equal(outbounds[0].streamSettings.sockopt.dialerProxy,outbounds[1].tag);
 assert.deepEqual(probeConfiguration(exit,18710,{...front,'dialer-proxy':'DIRECT'}).outbounds,outbounds);
 assert.throws(()=>probeConfiguration(exit,18710),/upstream/);
 assert.throws(()=>probeConfiguration(exit,18710,{...front,'dialer-proxy':exit.name}),/upstream/);
});
test('node status uses real dated checks, not meter heartbeat; source changes and stale results are never normal',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'health-')),s=openStore(dir),realNow=Date.now;try{
 s.importSource('proxies: [{name: One, type: vless, server: example.com, port: 443, uuid: secret}, {name: Two, type: vless, server: other.example, port: 443, uuid: other}]');const [one,two]=s.inventory(),p=s.source().proxies[0];assert.equal(s.health.nodes([one.id])[0].status,'pending');
 s.health.record(one.id,p,{status:'normal',at:Date.now(),latency:300});assert.equal(s.health.nodes([one.id])[0].status,'normal');assert.equal(s.health.nodes([one.id]).length,1);assert.ok(!JSON.stringify(s.health.nodes()).includes('secret'));
 Date.now=()=>realNow()+40*60000;assert.equal(s.health.nodes([one.id])[0].status,'stale');Date.now=realNow;s.importSource('proxies: [{name: One, type: vless, server: changed.example, port: 443, uuid: secret}]');assert.equal(s.health.nodes([one.id])[0].status,'pending');
 const config=probeConfiguration({type:'vless',server:'example.com',port:443,uuid:'fixture',flow:'xtls-rprx-vision',servername:'sni.example','reality-opts':{'short-id':114514,'public-key':'fixture'}},18710);assert.equal(config.outbounds[0].streamSettings.realitySettings.shortId,'114514');assert.equal(config.inbounds[0].listen,'127.0.0.1');
 assert.deepEqual(probeEnvironment({PATH:'fixture',http_proxy:'other',HTTPS_PROXY:'other',ALL_PROXY:'other',NO_PROXY:'*',no_proxy:'*'}),{PATH:'fixture'});
 }finally{Date.now=realNow;s.close();await rm(dir,{recursive:true,force:true});}
});

test('health retains legacy timing meaning and stores split HTTPS response/setup timing without rewriting history',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'health-timing-')),s=openStore(dir);try{
  s.importSource('proxies: [{name: One, type: vless, server: fixture.example, port: 443, uuid: fixture}]');const node=s.inventory()[0],proxy=s.source().proxies[0],at=Date.now();
  s.health.record(node.id,proxy,{status:'normal',at:at-1000,latency:1250});assert.equal(s.health.nodes()[0].latencyMetric,'http-total-v1');
  s.health.record(node.id,proxy,{status:'normal',at,latency:80,setupMs:980,totalMs:1200,metric:'http-response-v2',target:'gstatic-204'});
  const result=s.health.nodes()[0];assert.equal(result.latency,80);assert.equal(result.setupMs,980);assert.equal(result.totalMs,1200);assert.equal(result.latencyMetric,'http-response-v2');assert.equal(result.target,'gstatic-204');
  assert.equal(result.history[0].latency,1250);assert.equal(result.history[0].latencyMetric,'http-total-v1');assert.equal(result.history[1].latencyMetric,'http-response-v2');
  assert.throws(()=>s.health.record(node.id,proxy,{status:'normal',at:at+1,latency:100,setupMs:1000,totalMs:500,metric:'http-response-v2',target:'gstatic-204'}));
 }finally{s.close();await rm(dir,{recursive:true,force:true});}
});

test('user health covers only deliverable nodes; pending enrollment, disabled gateways and removed grants stay excluded',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'health-delivery-')),store=openStore(dir),servers=[];
 try{
  store.importSource('proxies: [{name: Managed, type: vless, server: managed.example, port: 443, uuid: fixture}, {name: Unmanaged, type: vless, server: unmanaged.example, port: 443, uuid: fixture}, {name: Hidden, type: vless, server: hidden.example, port: 443, uuid: fixture}]');
  const [managed,unmanaged]=store.inventory(),id=await store.createUser('friend','friend-health-fixture',[managed.id,unmanaged.id]);await store.setPassword(id,'friend-health-fixture');
  const meter=store.meter.register(managed.id,'Managed');await store.createUser('owner','owner-health-fixture',[],'admin');
  for(const n of store.inventory())store.health.record(n.id,store.source().proxies.find(p=>p.name===n.name),{status:'normal',at:Date.now(),latency:80});
  const clients=[];
  for(const admin of [false,true]){
   const origin=admin?'http://127.0.0.1:4451':'http://127.0.0.1:4450',server=createApp({store,origin,admin}).listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));servers.push(server);
   const base='http://127.0.0.1:'+server.address().port,login=await fetch(base+'/api/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({username:admin?'owner':'friend',password:admin?'owner-health-fixture':'friend-health-fixture'})});assert.equal(login.status,200);
   const cookie=login.headers.get('set-cookie').split(';')[0];clients.push(async route=>{const response=await fetch(base+route,{headers:{Cookie:cookie}});assert.equal(response.status,200);return response.json();});
  }
  const [user,admin]=clients;
  async function expectVisible(ids){
   const me=await user('/api/me'),health=await user('/api/nodes/status');assert.deepEqual(me.nodes.map(n=>n.id),ids);
   assert.deepEqual(health.nodes.map(n=>n.id),ids,'Health and dashboard availability must use the same deliverable-node scope');
  }
  await expectVisible([unmanaged.id]);assert.equal((await admin('/api/admin/nodes/status')).nodes.length,3,'Private administration still inspects all source nodes');
  store.meter.allowUser(meter.id,id);await expectVisible([managed.id,unmanaged.id]);
  store.db.prepare('UPDATE meter_nodes SET enabled=0 WHERE id=?').run(meter.id);await expectVisible([unmanaged.id]);
  store.setAccess(id,true,[]);await expectVisible([]);
 }finally{for(const server of servers){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}store.close();await rm(dir,{recursive:true,force:true});}
});

test('a changed upstream invalidates a chain sample, including a probe already in flight',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'health-front-')),store=openStore(dir);
 try{
  const source=server=>'proxies: [{name: Front, type: vless, server: '+server+', port: 443}, {name: Exit, type: vless, server: exit.example, port: 443, dialer-proxy: Front}]';
  store.importSource(source('one.example'));
  const [front,exit]=store.source().proxies,id=store.inventory()[1].id,at=Date.now()-10;
  store.health.record(id,exit,{status:'normal',at,latency:70},front);
  assert.equal(store.health.nodes([id])[0].status,'normal');
  store.importSource(source('two.example'));
  assert.equal(store.health.nodes([id])[0].status,'pending');
  store.health.record(id,exit,{status:'normal',at:at+1,latency:80},front);
  assert.equal(store.health.nodes([id])[0].status,'pending');
  store.health.record(id,exit,{status:'normal',at:at+2,latency:90},store.source().proxies[0]);
  assert.deepEqual(store.health.nodes([id])[0].history.map(sample=>sample.latency),[90]);
 }finally{store.close();await rm(dir,{recursive:true,force:true});}
});
