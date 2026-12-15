import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {openStore} from '../src/store.mjs';
import {createAIStatus} from '../src/ai-status.mjs';
import {createApp} from '../src/app.mjs';
import http from 'node:http';

const rss=items=>'<?xml version="1.0"?><rss version="2.0"><channel><title>Official status</title>'+items.map(i=>'<item><title>'+i.title+'</title><link>'+i.url+'</link><guid>'+i.url+'</guid><pubDate>'+i.at+'</pubDate><description><![CDATA['+i.body+']]></description></item>').join('')+'</channel></rss>';
const response=value=>new Response(typeof value==='string'?value:JSON.stringify(value));
const DAY=86400000;
test('official current status and RSS history stay distinct, cached and durable; a failed source is unknown rather than a provider outage',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'ai-status-'));let store=openStore(dir),clock=Date.UTC(2026,9,16,4),requests=0;
 try{
  const fetcher=async url=>{requests++;if(url==='https://status.openai.com/api/v2/summary.json')return response({status:{indicator:'minor'},components:[{id:'api',name:'Responses',status:'degraded_performance'}],incidents:[{id:'current',name:'API errors',status:'investigating',created_at:new Date(clock-3600000).toISOString(),updated_at:new Date(clock).toISOString(),incident_updates:[{status:'investigating',body:'Investigating',created_at:new Date(clock).toISOString()}]}]});
   if(url==='https://status.openai.com/feed.rss')return response(rss([{title:'Recovered issue',url:'https://status.openai.com/incidents/old',at:new Date(clock-86400000).toUTCString(),body:'<b>Status: Resolved</b><br/>Recovered safely.'}]));
   if(url==='https://status.openai.com/api/v2/incidents.json')return response({incidents:[]});return new Response('',{status:503});};
  let monitor=createAIStatus(store,{fetcher,now:()=>clock});assert.ok(monitor.snapshot().providers.every(p=>p.status==='unknown'));
  const result=await monitor.refresh(),openai=result.providers.find(p=>p.id==='openai');assert.equal(openai.status,'degraded');assert.equal(openai.available,true);assert.equal(openai.components[0].status,'degraded');assert.equal(openai.incidents.find(i=>i.id==='old').status,'resolved');assert.equal(openai.incidents.find(i=>i.id==='current').status,'investigating');assert.ok(result.providers.filter(p=>p.id!=='openai').every(p=>p.status==='unknown'&&!p.available));
  const count=requests;await monitor.refresh();assert.equal(requests,count,'Refreshing the cached view does not fan out provider requests');
  store.close();store=openStore(dir);monitor=createAIStatus(store,{fetcher,now:()=>clock});assert.equal(monitor.snapshot().providers.find(p=>p.id==='openai').incidents.length,2);
  clock+=16*60000;const expired=monitor.snapshot().providers.find(p=>p.id==='openai');assert.equal(expired.status,'unknown');assert.equal(expired.lastKnownStatus,'degraded');assert.equal(expired.stale,true);assert.equal(expired.incidents.length,2);
 }finally{store.close();await rm(dir,{recursive:true,force:true});}
});
test('a new unrecognized current incident phase is unknown, never silently green',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'ai-status-new-phase-')),store=openStore(dir),clock=Date.UTC(2026,9,16,4);let id='unrecognized';
 try{
  const fetcher=async url=>url==='https://status.openai.com/api/v2/summary.json'?response({status:{indicator:'none'},components:[{name:'API',status:'operational'}],incidents:[{id,name:'New vendor phase',status:'future_vendor_phase',created_at:new Date(clock-60000).toISOString(),updated_at:new Date(clock).toISOString()}]}):url.endsWith('/incidents.json')?response({incidents:[]}):url==='https://status.openai.com/feed.rss'?response(rss([])):new Response('',{status:503});
  const p=(await createAIStatus(store,{fetcher,now:()=>clock}).refresh()).providers[0];assert.equal(p.status,'unknown');assert.equal(p.incidents[0].status,'unknown');
  id='';const malformed=(await createAIStatus(store,{fetcher,now:()=>clock+300001}).refresh()).providers[0];assert.equal(malformed.status,'unknown');assert.equal(malformed.available,false,'Malformed current events cannot be dropped to manufacture a healthy status');
 }finally{store.close();await rm(dir,{recursive:true,force:true});}
});
test('OpenAI summary may omit incidents; its official event list corroborates the current status',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'ai-status-openai-compat-')),store=openStore(dir),clock=Date.UTC(2026,9,17,6);
 try{
  // Shape observed from the real OpenAI compatibility API on 2026-10-17:
  // page, status and components are present, but incidents is omitted.
  const fetcher=async url=>url==='https://status.openai.com/api/v2/summary.json'?response({page:{name:'OpenAI'},status:{indicator:'none'},components:[{name:'Responses',status:'operational'}]}):url==='https://status.openai.com/api/v2/incidents.json'?response({incidents:[{id:'recovered',name:'Recovered issue',status:'resolved',created_at:new Date(clock-3600000).toISOString(),updated_at:new Date(clock-60000).toISOString()}]}):url==='https://status.openai.com/feed.rss'?response(rss([])):new Response('',{status:503});
  const monitor=createAIStatus(store,{fetcher,now:()=>clock});const p=(await monitor.refresh()).providers[0];
  assert.equal(p.available,true);assert.equal(p.status,'operational');assert.equal(p.components[0].name,'Responses');assert.equal(p.incidents[0].status,'resolved');assert.equal(p.incidents[0].active,false);assert.equal(p.historyPartial,false);
 }finally{store.close();await rm(dir,{recursive:true,force:true});}
});
test('OpenAI omitted current events still report ongoing and unrecognized official phases conservatively',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'ai-status-openai-active-')),store=openStore(dir);let clock=Date.UTC(2026,9,17,6),status='investigating';
 try{
  const fetcher=async url=>url==='https://status.openai.com/api/v2/summary.json'?response({status:{indicator:'none'},components:[{name:'Responses',status:'operational'}]}):url==='https://status.openai.com/api/v2/incidents.json'?response({incidents:[{id:'current',name:'API incident',status,created_at:new Date(clock-3600000).toISOString(),updated_at:new Date(clock).toISOString()}]}):url==='https://status.openai.com/feed.rss'?response(rss([])):new Response('',{status:503});
  const monitor=createAIStatus(store,{fetcher,now:()=>clock});let p=(await monitor.refresh()).providers[0];assert.equal(p.available,true);assert.equal(p.status,'degraded');assert.equal(p.incidents[0].active,true);
  status='new_vendor_phase';clock+=300001;p=(await monitor.refresh()).providers[0];assert.equal(p.status,'unknown');assert.equal(p.incidents[0].status,'unknown');
  status='resolved';clock+=300001;p=(await monitor.refresh()).providers[0];assert.equal(p.status,'operational');assert.equal(p.incidents[0].active,false);
 }finally{store.close();await rm(dir,{recursive:true,force:true});}
});
test('OpenAI omitted current events require valid corroboration; failed or malformed lists retain history but never become healthy',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'ai-status-openai-required-')),store=openStore(dir);let clock=Date.UTC(2026,9,17,6),mode='good';
 try{
  const event={id:'known',name:'Recovered event',status:'resolved',created_at:new Date(clock-3600000).toISOString(),updated_at:new Date(clock-60000).toISOString()};
  const fetcher=async url=>{
   if(url==='https://status.openai.com/api/v2/summary.json')return response({status:{indicator:'none'},components:[{name:'Responses',status:'operational'}],...(mode==='explicit-null'?{incidents:null}:{})});
   if(url==='https://status.openai.com/api/v2/incidents.json')return mode==='unavailable'?new Response('',{status:503}):response(mode==='missing'?{}:mode==='malformed'?{incidents:[{id:'bad',name:'Undated disruption',status:'investigating'}]}:{incidents:[event]});
   return url==='https://status.openai.com/feed.rss'?response(rss([])):new Response('',{status:503});
  };
  const monitor=createAIStatus(store,{fetcher,now:()=>clock});assert.equal((await monitor.refresh()).providers[0].available,true);
  for(mode of ['unavailable','missing','malformed','explicit-null']){clock+=300001;const p=(await monitor.refresh()).providers[0];assert.equal(p.available,false,mode);assert.equal(p.status,'unknown',mode);assert.equal(p.stale,true,mode);assert.equal(p.incidents[0].id,'known',mode);}
 }finally{store.close();await rm(dir,{recursive:true,force:true});}
});
test('invalid current timestamps remain rejected; Claude still requires its current incident list',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'ai-status-incomplete-current-')),store=openStore(dir),clock=Date.UTC(2026,9,16,4);let includeList=true;
 try{
  const fetcher=async url=>['https://status.openai.com/api/v2/summary.json','https://status.claude.com/api/v2/summary.json'].includes(url)?response({status:{indicator:'none'},components:[{name:'API',status:'operational'}],...(includeList?{incidents:[{id:'without-time',name:'Current disruption',status:'investigating'}]}:{})}):url.endsWith('/incidents.json')?response({incidents:[]}):['https://status.openai.com/feed.rss','https://status.claude.com/history.rss'].includes(url)?response(rss([])):new Response('',{status:503});
  let p=(await createAIStatus(store,{fetcher,now:()=>clock}).refresh()).providers[0];assert.equal(p.status,'unknown');assert.equal(p.available,false);
  includeList=false;p=(await createAIStatus(store,{fetcher,now:()=>clock+300001}).refresh()).providers.find(p=>p.id==='claude');assert.equal(p.status,'unknown');assert.equal(p.available,false);
 }finally{store.close();await rm(dir,{recursive:true,force:true});}
});
test('an invalid or off-site RSS feed cannot manufacture a healthy Grok status or lose the last good incident',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'ai-status-untrusted-')),store=openStore(dir);let clock=Date.UTC(2026,9,16,4),evil=false;
 try{
  const fetcher=async url=>url==='https://status.x.ai/feed.xml'?response(rss([{title:'Incident',url:evil?'https://attacker.example/collect':'https://status.x.ai/grok-com/known',at:new Date(clock).toUTCString(),body:'<h3>Status: INVESTIGATING</h3><script>not executable</script>'}])):new Response('',{status:503});
  const monitor=createAIStatus(store,{fetcher,now:()=>clock});let p=(await monitor.refresh()).providers.find(p=>p.id==='grok');assert.equal(p.status,'degraded');assert.ok(!p.incidents[0].updates[0].body.includes('<script>'));
  evil=true;clock+=300001;p=(await monitor.refresh()).providers.find(p=>p.id==='grok');assert.equal(p.status,'unknown');assert.equal(p.stale,true);assert.equal(p.incidents.length,1);assert.ok(!JSON.stringify(p).includes('attacker.example'));
  const dtd=createAIStatus(store,{now:()=>clock+300001,fetcher:async()=>response('<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///etc/passwd">]><rss><channel><title>&x;</title></channel></rss>')});assert.ok((await dtd.refresh()).providers.every(p=>p.status==='unknown'));
  assert.throws(()=>createAIStatus(store,{proxyUrl:'http://attacker.example:8080'}),/loopback/);
 }finally{store.close();await rm(dir,{recursive:true,force:true});}
});
test('Grok ACTIVE RSS reports an ongoing event using its latest official update',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'ai-status-grok-active-')),store=openStore(dir);
 const published=Date.UTC(2026,10,19,16,1,13),updated=Date.UTC(2026,10,19,21,34,38),ended=Date.UTC(2026,10,20,14,10,0);
 let clock=Date.UTC(2026,10,20,14,5,0),lifecycle='ACTIVE';
 const when=at=>new Date(at).toUTCString();
 const update=(at,phase,body)=>'<div><p><strong>'+when(at)+'</strong></p><h3>'+phase+'</h3><p>'+body+'</p></div>';
 try{
  const fetcher=async url=>url==='https://status.x.ai/feed.xml'?response(rss([{
   title:'[Third-party Model Providers] Degraded upstream model',
   url:'https://status.x.ai/third-party-models/fixture',at:when(published),
   body:'<h3>Status: '+lifecycle+'</h3><p>Severity: info</p>'+
    (lifecycle==='RESOLVED'?'<p>Resolved: '+when(ended)+'</p>':'')+
    '<hr /><h4>Updates:</h4>'+
    (lifecycle==='RESOLVED'?update(ended,'Resolved','Service restored.'):'')+
    update(updated,'Investigating','An upstream model returns intermittent errors.')+
    update(published,'Investigating','Initial investigation.'),
  }])):new Response('',{status:503});
  const monitor=createAIStatus(store,{fetcher,now:()=>clock});
  let grok=(await monitor.refresh()).providers.find(p=>p.id==='grok');
  assert.equal(grok.status,'degraded');
  assert.equal(grok.available,true);
  assert.equal(grok.incidents[0].active,true);
  assert.equal(grok.incidents[0].status,'investigating');
  assert.equal(grok.incidents[0].startedAt,published);
  assert.equal(grok.incidents[0].updatedAt,updated);
  assert.match(grok.incidents[0].updates[0].body,/intermittent errors/);
  assert.equal(grok.history.at(-1).incidents,1);
  lifecycle='RESOLVED';clock=ended+300001;
  grok=(await monitor.refresh()).providers.find(p=>p.id==='grok');
  assert.equal(grok.status,'no-incident');
  assert.equal(grok.incidents[0].active,false);
  assert.equal(grok.incidents[0].endedAt,ended);
  assert.equal(grok.incidents[0].updates[0].status,'resolved');
 }finally{store.close();await rm(dir,{recursive:true,force:true});}
});
test('a partially malformed RSS feed is unknown even when it also contains a valid recovered event',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'ai-status-mixed-feed-')),store=openStore(dir),clock=Date.UTC(2026,9,16,4);
 try{
  const fetcher=async url=>url==='https://status.x.ai/feed.xml'?response(rss([
   {title:'Recovered event',url:'https://status.x.ai/grok-com/recovered',at:new Date(clock-3600000).toUTCString(),body:'<h3>Status: RESOLVED</h3>'},
   {title:'Current disruption with broken link',url:'https://other.example/grok-com/current',at:new Date(clock).toUTCString(),body:'<h3>Status: INVESTIGATING</h3>'},
  ])):new Response('',{status:503});
  const p=(await createAIStatus(store,{fetcher,now:()=>clock}).refresh()).providers.find(p=>p.id==='grok');assert.equal(p.status,'unknown');assert.equal(p.available,false);
 }finally{store.close();await rm(dir,{recursive:true,force:true});}
});
test('scheduled collection continues without any visitor and stops cleanly on shutdown',async t=>{
 t.mock.timers.enable({apis:['setInterval']});const dir=await mkdtemp(path.join(tmpdir(),'ai-status-schedule-')),store=openStore(dir),started=Date.UTC(2026,9,16,4);let clock=started,calls=0;
 const monitor=createAIStatus(store,{now:()=>clock,fetcher:async()=>{calls++;clock+=1000;return new Response('',{status:503});}});
 try{monitor.start();await monitor.refresh();assert.equal(calls,5,'Four primary feeds and one bounded Claude failover');clock=started+300000;t.mock.timers.tick(300000);await monitor.refresh();assert.equal(calls,10,'Network completion time must not make the next scheduled cycle skip its five-minute turn');await monitor.stop();clock+=300000;t.mock.timers.tick(300000);assert.equal(calls,10);}
 finally{await monitor.stop();store.close();await rm(dir,{recursive:true,force:true});}
});
test('ongoing official events span through today; observed outages are not diluted by a historical event marker',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'ai-status-history-')),store=openStore(dir);let clock=Date.UTC(2026,9,16,4),indicator='none';
 try{
  const fetcher=async url=>{if(url==='https://status.openai.com/api/v2/summary.json')return response({status:{indicator},components:[{name:'API',status:'degraded_performance'}],incidents:[{id:'long-event',name:'Ongoing issue',status:'identified',created_at:new Date(clock-2*DAY).toISOString(),updated_at:new Date(clock-DAY).toISOString()}]});if(url==='https://status.openai.com/feed.rss')return response(rss([]));if(url.endsWith('incidents.json'))return response({incidents:[]});return new Response('',{status:503});};
  const monitor=createAIStatus(store,{fetcher,now:()=>clock});let p=(await monitor.refresh()).providers[0];assert.equal(p.status,'degraded');assert.equal(p.history.at(-1).incidents,1);assert.equal(p.history.at(-2).incidents,1);
  indicator='major';clock+=300001;p=(await monitor.refresh()).providers[0];assert.equal(p.history.at(-1).status,'outage');assert.equal(p.history[0].status,'unknown');
 }finally{store.close();await rm(dir,{recursive:true,force:true});}
});
test('AI status is a protected cached read; caller URLs never trigger external requests and first-login/admin gates stay intact',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'ai-status-http-')),store=openStore(dir);let server,calls=0;
 try{
  store.importSource('proxies: [{name: Fixture, type: vless, server: example.test, port: 443}]');const user=await store.createUser('friend','fixture-ai-status-password',[]);await store.setPassword(user,'fixture-ai-status-password');
  store.aiStatus=createAIStatus(store,{fetcher:async()=>{calls++;throw Error('No network from a read');}});
  let app;server=http.createServer((req,res)=>app(req,res));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;app=createApp({store,origin});
  assert.equal((await fetch(origin+'/api/ai-status')).status,401);const session=store.session(user),headers={Cookie:'donson_local='+session.token};
  const r=await fetch(origin+'/api/ai-status?url=http://127.0.0.1/private&force=1',{headers});assert.equal(r.status,200);assert.equal((await r.json()).providers.length,4);assert.equal(calls,0);assert.match(r.headers.get('cache-control'),/no-store/);
  store.requirePasswordChange(user);assert.equal((await fetch(origin+'/api/ai-status',{headers})).status,403);
 }finally{if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}store.close();await rm(dir,{recursive:true,force:true});}
});
test('Google historical display IDs and its official Update phase do not break current Gemini monitoring',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'ai-status-google-history-')),store=openStore(dir),clock=Date.UTC(2026,9,16,4);
 try{
  const fetcher=async url=>url==='https://aistudio.google.com/status'?response('<script>{"WIu0Nc":"AIza-fixture-public-page-client-key"}</script>'):url.endsWith('MakerSuiteService/ListIncidentsHistory')?response([[[['Old status / human readable ID','Google incident',1,[[1,'',[(clock/1000-600).toString()],'Detected'],[3,'',[(clock/1000-120).toString()],'Mitigated'],[5,'',[(clock/1000-60).toString()],'Mitigations are underway']],1,[1]]]]]):new Response('',{status:503});
  const result=await createAIStatus(store,{fetcher,now:()=>clock}).refresh(),gemini=result.providers.find(p=>p.id==='gemini');assert.equal(gemini.available,true);assert.equal(gemini.status,'degraded');assert.equal(gemini.incidents[0].status,'update');assert.ok(gemini.incidents[0].active);assert.match(gemini.incidents[0].id,/^google:[a-f0-9]{32}$/);
 }finally{store.close();await rm(dir,{recursive:true,force:true});}
});
test('Gemini uses only the anonymous AI Studio incident source; Grok uses official RSS without guessing a global uptime',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'ai-status-adapters-')),store=openStore(dir),clock=Date.UTC(2026,9,16,4),calls=[];
 try{
  const fetcher=async(url,options)=>{calls.push({url,options});
   if(url==='https://aistudio.google.com/status')return response('<html><script>var WIZ_global_data={"WIu0Nc":"AIza-fixture-public-page-client-key"};</script></html>');
   if(url.endsWith('MakerSuiteService/ListIncidentsHistory')){assert.equal(options.headers.Authorization,undefined);assert.equal(options.credentials,'omit');assert.equal(options.body,'[]');assert.equal(options.headers['X-Goog-Api-Key'],'AIza-fixture-public-page-client-key');return response([[[['studio-issue','AI Studio API errors',1,[[1,'',[(clock/1000-600).toString()],'Investigation underway']],1,[1,3]]]]]);}
   if(url==='https://status.x.ai/feed.xml')return response(rss([{title:'[grok.com] Recovered',url:'https://status.x.ai/grok-com/fixture',at:new Date(clock-2*DAY).toUTCString(),body:'<h3>Status: RESOLVED</h3><p>Issue resolved.</p>'}]));
   return new Response('',{status:503});
  };
  const monitor=createAIStatus(store,{fetcher,now:()=>clock}),data=await monitor.refresh(),google=data.providers.find(p=>p.id==='gemini'),grok=data.providers.find(p=>p.id==='grok');
  assert.equal(google.status,'degraded');assert.equal(google.scope,'AI Studio · Gemini API');assert.deepEqual(google.components.map(c=>c.name),['Gemini API','Multimodal Live API','Google AI Studio']);assert.equal(google.incidents[0].active,true);
  assert.equal(grok.status,'no-incident');assert.equal(grok.incidents[0].status,'resolved');assert.ok(grok.history.slice(0,20).every(d=>d.status==='unknown'),'Never invent healthy historical days before local monitoring');assert.ok(!JSON.stringify(data).includes('AIza'));
  assert.ok(calls.every(c=>!c.url.includes('workspace')&&!c.url.includes('status.cloud.google.com')));
 }finally{store.close();await rm(dir,{recursive:true,force:true});}
});

test('a malformed Grok recovery or update time preserves the last valid incident as stale',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'grok-time-')),store=openStore(dir);
 let clock=Date.UTC(2026,10,20,15),body='<h3>Status: ACTIVE</h3>';
 const fetcher=async url=>url==='https://status.x.ai/feed.xml'?response(rss([{
  title:'Outage',url:'https://status.x.ai/grok-com/outage',at:new Date(clock-3600000).toUTCString(),body,
 }])):new Response('',{status:503});
 const monitor=createAIStatus(store,{fetcher,now:()=>clock});
 const read=async()=>(await monitor.refresh()).providers.find(p=>p.id==='grok');
 try{
  assert.equal((await read()).status,'degraded');
  for(const broken of ['<p>Resolved: broken</p>','<div><p><strong>broken</strong></p><h3>Resolved</h3></div>']){
   clock+=300001;body='<h3>Status: RESOLVED</h3>'+broken;
   const p=await read();
   assert.equal(p.status,'unknown');assert.equal(p.stale,true);
   assert.equal(p.incidents[0].active,true);
  }
 }finally{await monitor.stop();store.close();await rm(dir,{recursive:true,force:true});}
});

test('Claude uses only its verified Statuspage mirror after an unavailable summary',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'claude-source-')),store=openStore(dir);
 let clock=Date.UTC(2026,11,15,8),mode='blocked';
 const seen=[],page={id:'tymt9n04zgry',url:'https://status.claude.com'};
 const summary={page,status:{indicator:'none'},components:[],incidents:[]};
 const fetcher=async url=>{
  seen.push(url);
  if(url==='https://status.claude.com/api/v2/summary.json'){
   if(mode==='primary')return response(summary);
   if(mode==='malformed')return response({...summary,incidents:null});
   if(mode==='timeout')throw new DOMException('Read timed out','TimeoutError');
   return new Response('',{status:405});
  }
  if(url==='https://tymt9n04zgry.statuspage.io/api/v2/summary.json'){
   if(mode==='missing')return new Response('',{status:503});
   return response({...summary,page:mode==='wrong'?{...page,id:'other'}:page});
  }
  if(url.startsWith('https://tymt9n04zgry.statuspage.io/'))return response(url.endsWith('.rss')?rss([{title:'Resolved',at:new Date(clock-60000).toUTCString(),url:'https://tymt9n04zgry.statuspage.io/incidents/fixture',body:'<strong>Resolved</strong>'}]):{page,incidents:[]});
  return new Response('',{status:503});
 };
 const monitor=createAIStatus(store,{fetcher,now:()=>clock});
 try{
  for(mode of ['blocked','timeout','wrong','missing','malformed','primary']){
   seen.length=0;clock+=300001;
   const p=(await monitor.refresh()).providers.find(p=>p.id==='claude');
   const available=['blocked','timeout','primary'].includes(mode);
   assert.equal(p.available,available,mode);
   assert.equal(p.status,available?'operational':'unknown',mode);
   assert.equal(p.sourceUrl,'https://status.claude.com/');
   const mirrored=seen.filter(url=>url.startsWith('https://tymt9n04zgry.statuspage.io/'));
   assert.equal(mirrored.length,['primary','malformed'].includes(mode)?0:available?3:1,mode);
   assert.equal(new Set(mirrored).size,mirrored.length);
   if(mirrored.length===3){
    assert.equal(p.historyPartial,false);
    assert.equal(p.incidents[0].url,'https://status.claude.com/incidents/fixture');
   }
  }
 }finally{await monitor.stop();store.close();await rm(dir,{recursive:true,force:true});}
});

test('Grok retries a connection reset only once without extending the deadline or retrying HTTP errors',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'grok-retry-')),store=openStore(dir);
 let clock=Date.UTC(2026,11,15),attempts=0,mode='recover',signal;
 const fetcher=async(url,options)=>{
  if(url!=='https://status.x.ai/feed.xml')return new Response('',{status:503});
  attempts++;
  if(mode==='http')return new Response('',{status:429});
  if(attempts===1)signal=options.signal;
  else assert.equal(options.signal,signal);
  if(mode==='recover'&&attempts===2)return response(rss([]));
  throw new TypeError('network reset',{cause:{code:'ECONNRESET'}});
 };
 const monitor=createAIStatus(store,{fetcher,now:()=>clock});
 try{
  for(mode of ['recover','persistent','http']){
   attempts=0;clock+=300001;
   const p=(await monitor.refresh()).providers.find(p=>p.id==='grok');
   assert.equal(attempts,mode==='http'?1:2);
   assert.equal(p.available,mode==='recover');
  }
 }finally{await monitor.stop();store.close();await rm(dir,{recursive:true,force:true});}
});

test('OpenAI summary retries a transient network failure once and keeps real incidents visible',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'openai-summary-retry-')),store=openStore(dir);
 let clock=Date.UTC(2026,11,15),attempts=0,mode='timeout',first;
 const fetcher=async(url,opts)=>{
  if(url!=='https://status.openai.com/api/v2/summary.json')return new Response('',{status:503});
  attempts++;
  if(mode==='limited')return new Response('',{status:429});
  if(mode==='invalid')return response({status:{indicator:'none'},components:[],incidents:null});
  if(attempts===1)first=opts.signal;
  if(mode==='reset'&&attempts===1)throw new TypeError('reset',{cause:{code:'ECONNRESET'}});
  if(attempts===1||mode==='down')throw new DOMException('Timed out','TimeoutError');
  assert.notEqual(opts.signal,first);
  assert.equal(opts.signal.aborted,false);
  return response({status:{indicator:'minor'},components:[],incidents:[{id:'ongoing',name:'Delayed responses',created_at:new Date(clock).toISOString(),status:'monitoring'}]});
 };
 const monitor=createAIStatus(store,{fetcher,now:()=>clock});
 try{
  for(mode of ['timeout','reset','down','limited','invalid']){
   attempts=0;clock+=300001;
   const p=(await monitor.refresh()).providers.find(p=>p.id==='openai');
   assert.equal(attempts,['limited','invalid'].includes(mode)?1:2,mode);
   assert.equal(p.status,['timeout','reset'].includes(mode)?'degraded':'unknown',mode);
   assert.equal(p.incidents[0].id,'ongoing');
   assert.equal(p.stale,!p.available);
  }
 }finally{await monitor.stop();store.close();await rm(dir,{recursive:true,force:true});}
});
