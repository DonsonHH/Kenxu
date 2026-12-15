const finite=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0?n:0;
// Presentation only: keep the ledger and the complete daily chart unchanged.
export const activeUsageDays=rows=>rows.filter(r=>finite(r.up)+finite(r.down)>0).sort((a,b)=>b.date.localeCompare(a.date));
export function mergeDaily(users){
 const days=new Map();for(const u of users)for(const r of u.daily||[]){const d=days.get(r.date)||{date:r.date,up:0,down:0};d.up+=finite(r.up);d.down+=finite(r.down);days.set(r.date,d);}
 return [...days.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
export function routeRanking(users,nodes){return nodes.map(n=>{const amount=users.reduce((a,u)=>{const r=u.routes.find(r=>r.meterId===n.id);return {up:a.up+finite(r?.month.up),down:a.down+finite(r?.month.down)};},{up:0,down:0});return {name:n.name,...amount};}).sort((a,b)=>b.up+b.down-a.up-a.down);}
export function statusCounts(nodes){const counts={normal:0,failed:0,unknown:0};for(const n of nodes)counts[n.status==='normal'?'normal':n.status==='failed'?'failed':'unknown']++;return counts;}

export const hasUsage=({routes,total})=>routes.length>0||finite(total?.up)+finite(total?.down)>0;
export function monthlyShares({routes,month}){
 const ranked=routes.map(r=>({name:r.name,bytes:finite(r.month.up)+finite(r.month.down)})).sort((a,b)=>b.bytes-a.bytes);
 const hidden=Math.max(0,finite(month.up)+finite(month.down)-ranked.reduce((sum,r)=>sum+r.bytes,0));
 if(!hidden&&ranked.length<=8)return ranked;
 const rest=ranked.slice(7).reduce((sum,r)=>sum+r.bytes,hidden);
 return [...ranked.slice(0,7),{name:'其他线路',bytes:rest}];
}

export function formatUsageBytes(value,digits=2){
 if(value<1024)return value+' B';
 const units=['KB','MB','GB','TB'];
 let n=value/1024,i=0;
 while(n>=1024&&i<3){n/=1024;i++;}
 return n.toFixed(digits)+' '+units[i];
}

export function collectionStatus({enabled,routes}){
 if(!enabled)return '已停用 · 保留历史';
 const active=routes.filter(r=>r.assigned);
 if(!active.length)return routes.length?'仅保留历史':'尚未接入计量';
 const fresh=active.filter(r=>r.online&&r.synced).length;
 if(!fresh)return '等待同步或采集';
 return fresh===active.length?'采集正常':fresh+' / '+active.length+' 条采集正常';
}
