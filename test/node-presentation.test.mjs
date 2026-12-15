import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groupNodes,nodePresentation,displayNodeName} from '../public/node-model.js';
test('primary SG/US groups are separate from backups and display does not rename subscription identities',()=>{
 const names=['China@US🇺🇸','Azure@US2🇺🇸','Azure@SG3🇸🇬','UK@GUSecure2🇬🇧','Azure@SG1🇸🇬','Backup@JP🇯🇵','Azure@US1🇺🇸','Azure@SG2🇸🇬'];
 const nodes=names.map((name,i)=>Object.freeze({id:String(i),name})),before=JSON.stringify(nodes),groups=groupNodes(nodes);
 assert.deepEqual(groups.map(g=>[g.id,g.nodes.length]),[['sg',3],['us',2],['other',3]]);
 assert.deepEqual(groups[0].nodes.map(n=>n.name),['Azure@SG1🇸🇬','Azure@SG2🇸🇬','Azure@SG3🇸🇬']);
 assert.equal(nodePresentation(nodes[0]).kind,'direct-unmetered');
 assert.equal(nodePresentation(nodes[0]).group,'other');
 assert.equal(nodePresentation(nodes[0]).country,'US');
 assert.equal(nodePresentation(nodes[0],{kind:'direct'}).kind,'direct','Registered managed nodes never get reclassified by name');
 assert.equal(displayNodeName('Azure@US1🇺🇸'),'Azure@US1 [US]');
 assert.equal(displayNodeName('DOMAIN,x.test,Azure@SG1🇸🇬'),'DOMAIN,x.test,Azure@SG1 [SG]');
 assert.equal(JSON.stringify(nodes),before,'The presentation model must not alter source names, IDs or ordering');
 assert.equal(groupNodes([]).length,0);
});

test('US3 and USHome join the primary US category while backups keep their existing category',()=>{
 const names=['Aether@US-家宽IPv6🇺🇸','Aether@US3🇺🇸','Azure@US2🇺🇸','UK@GUSecure2🇬🇧','Azure@SG3🇸🇬','China@US🇺🇸','Azure@US1🇺🇸','USHome'];
 const nodes=names.map((name,i)=>Object.freeze({id:String(i),name})),before=JSON.stringify(nodes),groups=groupNodes(nodes);
 assert.deepEqual(groups.map(g=>g.id),['sg','us','other']);
 assert.deepEqual(groups.find(g=>g.id==='us').nodes.map(n=>n.name),['Azure@US1🇺🇸','Azure@US2🇺🇸','Aether@US3🇺🇸','USHome']);
 assert.deepEqual(nodePresentation(nodes[1],{kind:'direct'}),{label:'Aether@US3',country:'US',group:'us',order:3,kind:'direct'});
 const home=nodePresentation(nodes[7],{kind:'direct'});
 assert.equal(home.label,'USHome');
 assert.equal(home.country,'US');
 assert.equal(home.kind,'direct');
 for(const n of [nodes[0],nodes[5]])assert.equal(nodePresentation(n).group,'other');
 assert.equal(JSON.stringify(nodes),before);
});

test('region-prefixed subscription names retain the US and SG grouping',()=>{
 const names=['US@AetherIPv6🇺🇸','SG@Azure3🇸🇬','US@HomeLA🇺🇸','US@Azure2🇺🇸','SG@Azure1🇸🇬','US@Aether🇺🇸','US@Backup🇺🇸','SG@Azure2🇸🇬','US@Azure1🇺🇸','UK@GUSecure2🇬🇧'];
 const groups=groupNodes(names.map(name=>({name})));
 assert.deepEqual(groups.map(g=>g.nodes.map(n=>n.name)),[
  ['SG@Azure1🇸🇬','SG@Azure2🇸🇬','SG@Azure3🇸🇬'],
  ['US@Azure1🇺🇸','US@Azure2🇺🇸','US@Aether🇺🇸','US@HomeLA🇺🇸'],
  ['UK@GUSecure2🇬🇧','US@AetherIPv6🇺🇸','US@Backup🇺🇸'],
 ]);
 assert.equal(nodePresentation({name:'US@HomeLA'}).country,'US');
});
