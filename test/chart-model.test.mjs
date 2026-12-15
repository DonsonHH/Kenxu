import {test} from 'node:test';import assert from 'node:assert/strict';import {mergeDaily,routeRanking,statusCounts,activeUsageDays} from '../public/chart-model.js';
test('chart aggregates preserve exact bytes and unknown status; logical nodes are not merged into physical-core totals',()=>{
 const users=[{daily:[{date:'2026-10-01',up:10,down:100}],routes:[{meterId:'sg',month:{up:10,down:100}},{meterId:'uk',month:{up:20,down:200}}]},{daily:[{date:'2026-10-01',up:20,down:200}],routes:[{meterId:'sg',month:{up:5,down:50}}]}];
 assert.deepEqual(mergeDaily(users),[{date:'2026-10-01',up:30,down:300}]);const ranking=routeRanking(users,[{id:'sg',name:'SG'},{id:'uk',name:'UK'}]);assert.equal(ranking[0].name,'UK');assert.equal(ranking[1].down,150);assert.deepEqual(statusCounts([{status:'normal'},{status:'stale'},{status:'pending'},{status:'failed'}]),{normal:1,failed:1,unknown:2});
});
test('the usage detail lists only active dates newest first without losing bytes or compressing the chart timeline',()=>{
 const days=[{date:'2026-10-12',up:0,down:0},{date:'2026-10-13',up:1,down:0},{date:'2026-10-14',up:0,down:0},{date:'2026-10-15',up:0,down:4096}];
 assert.deepEqual(activeUsageDays(days),[days[3],days[1]]);assert.equal(days.length,4);assert.deepEqual(days.map(d=>d.date),['2026-10-12','2026-10-13','2026-10-14','2026-10-15']);assert.deepEqual(activeUsageDays(days.map(d=>({...d,up:0,down:0}))),[]);
});

test('monthly chart reconciles hidden history and the long tail without exposing private labels',async()=>{
 const {monthlyShares,hasUsage}=await import('../public/chart-model.js');
 const routes=Array.from({length:9},(_,i)=>({name:'Route '+i,month:{up:1,down:9-i}}));
 const all={routes,month:{up:10,down:50},total:{up:10,down:50}};
 const slices=monthlyShares(all);
 assert.equal(slices.length,8);
 assert.deepEqual(slices.at(-1),{name:'其他线路',bytes:11});
 assert.equal(slices.reduce((sum,x)=>sum+x.bytes,0),60);
 assert.equal(monthlyShares({...all,routes:routes.slice(0,8),month:{up:8,down:44}}).at(-1).name,'Route 7');
 assert.deepEqual(monthlyShares({...all,routes:[]}),[{name:'其他线路',bytes:60}]);
 assert.equal(hasUsage({...all,routes:[]}),true);
 assert.equal(hasUsage({routes:[],total:{up:0,down:0}}),false);
 assert.equal(hasUsage({routes,total:{up:0,down:0}}),true);
});
