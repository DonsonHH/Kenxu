// Display only: never feed these labels back into configuration or grant IDs.
const flags=/[\u{1f1e6}-\u{1f1ff}]{2}/gu;
const countryFor=flag=>[...flag].map(c=>String.fromCharCode(c.codePointAt(0)-0x1f1e6+65)).join('');
export const displayNodeName=value=>String(value).replace(flags,flag=>' ['+countryFor(flag)+']');
function countryFlag(country){
 if(!['SG','US','GB','JP'].includes(country))return null;
 const image=document.createElement('img');
 image.src='/flags/'+country.toLowerCase()+'.svg';
 image.width=24;image.height=18;image.alt='';image.setAttribute('aria-hidden','true');
 return image;
}
export function appendCountryFlags(element,text){
 text=String(text??'');
 let start=0;
 for(const match of text.matchAll(flags)){
  const flag=countryFlag(countryFor(match[0]));
  if(!flag)continue;
  flag.className='announcement-country-flag';
  element.append(text.slice(start,match.index),flag);
  start=match.index+match[0].length;
 }
 element.append(text.slice(start));
 return element;
}
export const httpResponseMs=n=>n?.status==='normal'&&n.latencyMetric==='http-response-v2'&&typeof n.latency==='number'&&Number.isFinite(n.latency)&&n.latency>=0?n.latency:null;
export function nodePresentation(n,meter){
 const flag=n.name.match(flags)?.[0],label=n.name.replace(flags,'').trim();
 const sg=/^(?:SG@Azure|Azure@SG|Singapore\s*)(\d+)$/i.exec(label),us=/^(?:US@(?:Azure|Aether)|(?:Azure|Aether)@US|US\s*)(\d+)$/i.exec(label);
 const usHome=label==='USHome'||label==='US@HomeLA',usAether=label==='US@Aether';
 const country=flag?countryFor(flag):sg?'SG':us||usHome||/^US@/.test(label)?'US':/^UK@/.test(label)?'GB':/@JP/.test(label)?'JP':'';
 const group=sg?'sg':us||usHome||usAether?'us':'other';
 const order=usHome?Number.MAX_SAFE_INTEGER:usAether?3:Number((sg||us)?.[1]||0);
 return {label,country,group,order,kind:meter?.kind||(n.kind&&n.kind!=='unmanaged'?n.kind:'direct-unmetered')};
}
export function groupNodes(nodes){
 return [['sg','SG · 新加坡'],['us','US · 美国'],['other','其他线路']].flatMap(([id,label])=>{
  const selected=nodes.filter(n=>nodePresentation(n).group===id).sort((a,b)=>nodePresentation(a).order-nodePresentation(b).order||a.name.localeCompare(b.name));
  return selected.length?[{id,label,nodes:selected}]:[];
 });
}
export function renderNodeGroups(container,nodes,renderCard,{node,list=false}){
 container.replaceChildren();
 for(const group of groupNodes(nodes)){
  const section=node('section',undefined,'node-group'),heading=node('div',undefined,'node-group-heading'),grid=node(list?'ul':'div',undefined,'route-grid');
  section.dataset.nodeGroup=group.id;section.style.setProperty('--node-span',Math.min(3,group.nodes.length));section.style.setProperty('--node-span-wide',Math.min(6,group.nodes.length));heading.append(node('h3',group.label),node('span',group.nodes.length+' 条线路','badge'));
  grid.append(...group.nodes.map(renderCard));section.append(heading,grid);container.append(section);
 }
}
export function nodeTitle(n,{node}){
 const {label,country}=nodePresentation(n),identity=node('div',undefined,'node-identity');identity.append(node('strong',label,'route-title'));
 if(country){
  const badge=node('span',undefined,'country-badge');
  const flag=countryFlag(country);if(flag)badge.append(flag);
  badge.append(node('span',country));identity.append(badge);
 }
 return identity;
}
