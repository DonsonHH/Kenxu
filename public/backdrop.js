// A travelling wave projected onto a gently bowed grid. The field owns one
// clock, independent of the charts, data refreshes and sidebar transitions.
const tau = Math.PI * 2;
const sin = Math.sin, cos = Math.cos;
const palette = {
 user: {
  dark: ['#a9c6dd','#59e0e5','#94a8ff','#c7fbff'],
  light: ['#5382a9','#13869a','#6866c9','#22669f'],
 },
 admin: {
  dark: ['#a9badf','#a98fff','#64c6f4','#e2ddff'],
  light: ['#6879aa','#735ac9','#268ebf','#5245a9'],
 },
};

// Precompute a continuous cool-to-warm ramp. Abrupt hue thresholds make a
// moving line of dots flash as an entire row crosses the same threshold.
function ramp(colors){
 const stops=[colors[2],colors[0],colors[1],colors[3]].map(color=>
  [1,3,5].map(i=>parseInt(color.slice(i,i+2),16)));
 return Array.from({length:97},(_,i)=>{
  const left=Math.min(2,Math.floor(i/32)),weight=i/32-left;
  const rgb=stops[left].map((v,c)=>Math.round(v+(stops[left+1][c]-v)*weight));
  return 'rgb('+rgb.join(',')+')';
 });
}

function glow(color) {
 const sprite = document.createElement('canvas');
 sprite.width = sprite.height = 96;
 const ctx = sprite.getContext('2d');
 if(!ctx)return null;
 const gradient = ctx.createRadialGradient(48,48,0,48,48,48);
 gradient.addColorStop(0,color);
 gradient.addColorStop(.3,color+'92');
 gradient.addColorStop(.7,color+'22');
 gradient.addColorStop(1,color+'00');
 ctx.fillStyle = gradient;
 ctx.fillRect(0,0,96,96);
 return sprite;
}

function field(canvas,ctx){
 const w=canvas.clientWidth, h=canvas.clientHeight;
 if(!w||!h)return null;
 const mobile=w<=850, dark=document.documentElement.dataset.theme==='dark';
 const colors=palette[document.body.classList.contains('admin-shell')?'admin':'user'][dark?'dark':'light'];
 const gradient=ramp(colors);
 const scale=Math.min(devicePixelRatio||1,mobile?1.65:1.35,Math.sqrt(2500000/(w*h)));
 canvas.width=Math.floor(w*scale);
 canvas.height=Math.floor(h*scale);
 ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
 const step=Math.max(mobile?20:25,Math.sqrt(w*h/2650));
 const radius=step/26;
 const columns=Math.ceil(w/step)+4;
 const amplitude=Math.min(h*.085,mobile?40:85);
 const overscan=Math.ceil(amplitude*1.5/step)+2;
 const rows=Math.ceil(h/step)+2*overscan;
 const clouds=[glow(colors[1]),glow(colors[2])];
 const dots=Array.from({length:columns},(_,i)=>({
  x:(i-1.5)*step,
  frequency:(i-1.5)*step/Math.max(w,610)*tau,
 }));
 const knots=Array.from({length:3},()=>Array.from({length:8},()=>[0,0]));
 const polygon=[[0,0],[.14,-.24],[.3,.07],[.42,-.4],[.61,-.15],[.7,.26],[.83,-.1],[1,.13]];
 const edges=[[0,1],[0,2],[1,2],[1,3],[2,3],[2,4],[3,4],[4,5],[4,6],[5,6],[5,7],[6,7]];
 function light(i,x,y,width,height,alpha){
  if(!clouds[i])return;
  ctx.globalAlpha=alpha;
  ctx.drawImage(clouds[i],x-width*.5,y-height*.5,width,height);
 }
 function network(index,x,y,size,t){
  const points=knots[index];
  const phase=t*.44+index*3;
  for(let i=0;i<points.length;i++){
   const p=points[i],v=polygon[i];
   p[0]=x+(v[0]+.046*sin(phase+i*4))*size;
   p[1]=y+(v[1]+.11*cos(phase*1.4+i*2.8))*size*.55;
  }
  ctx.beginPath();
  ctx.lineWidth=.8;
  ctx.strokeStyle=colors[1];
  ctx.globalAlpha=(dark ? .27 : .18)+.07*sin(phase);
  for(const [a,b] of edges){
   ctx.moveTo(points[a][0],points[a][1]);
   ctx.lineTo(points[b][0],points[b][1]);
  }
  ctx.stroke();
  for(let i=0;i<points.length;i++){
   const p=points[i],pulse=(1+sin(phase*2.3+i*1.1))*.5;
   light(0,p[0],p[1],14,14,pulse*.38);
   ctx.globalAlpha=.38+pulse*.48;
   ctx.fillStyle=colors[3];
   ctx.beginPath();ctx.arc(p[0],p[1],1.1+.72*pulse,0,tau);ctx.fill();
  }
 }
 function render(t,pointer){
  ctx.clearRect(0,0,w,h);
  const swell=w*(mobile?1.65:1.02);
  light(1,w*(.32+.19*cos(t*.21)),h*(.36+.18*sin(t*.3)),swell,h*.92,dark ? .23 : .13);
  light(0,w*(.76+.18*sin(t*.25)),h*(.68+.27*cos(t*.18)),swell,h*1.12,dark ? .19 : .12);
  if(pointer)light(0,pointer.x,pointer.y,360,360,dark ? .19 : .14);

  // Each row follows the same continuous surface. Separate sine components
  // modulate height, curvature and the highlight travelling across a crest.
  const phase=t*.73;
  for(let row=-overscan;row<rows-overscan;row++){
   const y0=(row+.5)*step;
   const rowPhase=y0/h;
   const shear=sin(rowPhase*7-t*.23)*step*.43;
   const bend=rowPhase*2.85;
   for(const col of dots){
    const k=col.frequency;
    const wave=sin(k*1.11+bend-phase);
    const ripple=cos(k*1.94-bend*1.18+t*.51);
    let y=y0+amplitude*(wave*.74+ripple*.24)+sin(phase*.53+k)*step*.34;
    if(y< -12||y>h+12)continue;
    let x=col.x+shear+sin(k*.82+rowPhase*4+phase*.44)*step*.38;
    const front=cos(k*.84+rowPhase*10.4-phase*.91);
    const crest=Math.max(0,front);
    const gleam=crest*crest*crest*crest;
    let focus=0;
    if(pointer){
     const dx=x-pointer.x,dy=y-pointer.y;
     focus=Math.max(0,1-(dx*dx+dy*dy)/32000);
     if(focus>0){x+=dx*focus*.12;y+=dy*focus*.12;}
    }
    const peak=Math.min(1,gleam+focus);
    const shimmer=(sin(k*2.1+rowPhase*13+t*.68)+1)*.5;
    const r=radius*(.83+.44*shimmer+.53*peak);
    ctx.fillStyle=gradient[Math.min(96,Math.round(32+32*front+32*focus))];
    ctx.globalAlpha=Math.min(.88,(dark ? .24 : .15)+shimmer*.17+peak*(dark ? .39 : .27));
    ctx.beginPath();
    ctx.arc(x,y,r,0,tau);ctx.fill();
   }
  }
  network(0,w*(.62+.16*sin(t*.19)),h*.11+sin(t*.37)*24,mobile?124:212,t);
  network(1,w-(mobile?105:173)+39*sin(t*.23),h*(.56+.115*sin(t*.26)),mobile?145:200,t);
  if(!mobile)network(2,w*(.22+.075*cos(t*.25)),h*(.85+.08*cos(t*.32)),195,t);
  ctx.globalAlpha=1;
 }
 return {render,interval:1000/(mobile?18:30)};
}

export function createBackdrop(canvas,button,hideHint){
 const contrast=matchMedia('(forced-colors:active)');
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const fine=matchMedia('(hover:hover) and (pointer:fine)');
 const key='kenxu-sky-paused';
 let paused=false,signedIn=false,scene=null,ctx=null;
 let raf=0,wake=0,resize=0,last=null,elapsed=0,pointer=null,away=false;
 try{paused=localStorage.getItem(key)==='1';}catch{}
 const moving=()=>signedIn&&!document.hidden&&!away&&!contrast.matches&&!reduced.matches&&!paused;
 function stop(){
  clearTimeout(wake);cancelAnimationFrame(raf);
  wake=raf=0;last=null;
 }
 function tick(now){
  raf=0;
  if(!moving()||!scene)return;
  if(last!==null&&now-last<scene.interval-.6){
   raf=requestAnimationFrame(tick);
   return;
  }
  if(last!==null)elapsed+=Math.min(90,now-last)/1000;
  last=now;
  scene.render(elapsed,pointer);
  // Sleep between paints, including on high-refresh-rate monitors.
  wake=setTimeout(()=>{wake=0;raf=requestAnimationFrame(tick);},Math.max(0,scene.interval-7));
 }
 function sync(rebuild=false){
  stop();
  const visible=signedIn&&!contrast.matches;
  canvas.hidden=!visible;
  const hideControl=!visible||reduced.matches;
  if(hideControl&&signedIn&&document.activeElement===button){
   button.closest('.sidebar-brand').querySelector('.brand').focus({preventScroll:true});
  }
  if(hideControl||button.dataset.paused!==String(paused))hideHint();
  button.hidden=hideControl;
  const action=paused?'播放动态背景':'暂停动态背景';
  button.title=action;
  button.setAttribute('aria-label',action);
  button.dataset.paused=String(paused);
  if(!visible){
   clearTimeout(resize);
   pointer=null;scene=null;
   canvas.width=canvas.height=1;
   return;
  }
  if(!moving())pointer=null;
  if(away||document.hidden)return;
  if(!ctx)ctx=canvas.getContext('2d');
  if(!ctx){button.hidden=true;hideHint();return;}
  if(rebuild||!scene)scene=field(canvas,ctx);
  if(!scene)return;
  if(moving())raf=requestAnimationFrame(tick);
  else scene.render(elapsed,null);
 }
 function freeze(){pointer=null;hideHint();stop();}
 button.addEventListener('click',()=>{
  paused=!paused;
  try{localStorage.setItem(key,paused?'1':'0');}catch{}
  sync();
 });
 window.addEventListener('storage',e=>{
  if(e.key===key||e.key===null){paused=e.newValue==='1';sync();}
 });
 document.addEventListener('visibilitychange',()=>document.hidden?freeze():sync(true));
 window.addEventListener('pagehide',()=>{away=true;freeze();});
 window.addEventListener('pageshow',()=>{if(away){away=false;sync(true);}});
 window.addEventListener('portal-theme-change',()=>{if(signedIn)sync(true);});
 contrast.addEventListener('change',()=>sync(true));
 reduced.addEventListener('change',()=>sync());
 fine.addEventListener('change',()=>{pointer=null;});
 window.addEventListener('resize',()=>{
  clearTimeout(resize);
  if(signedIn)resize=setTimeout(()=>sync(true),120);
 });
 document.addEventListener('pointermove',event=>{
  if(event.pointerType==='mouse'&&fine.matches&&moving())pointer={x:event.clientX,y:event.clientY};
 },{passive:true});
 document.documentElement.addEventListener('pointerleave',()=>{pointer=null;});
 document.addEventListener('keydown',()=>{pointer=null;});
 return active=>{
  if(active===signedIn)return;
  signedIn=active;sync(true);
 };
}
