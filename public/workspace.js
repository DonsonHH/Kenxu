import {pointerMotion} from './motion.js';

// A still, curved field of points across the gaps between panels. The canvas
// never requests animation frames while idle, scrolling or refreshing usage.
function drawSky(canvas) {
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 const scale=Math.min(devicePixelRatio||1,1.5,Math.sqrt(3200000/(w*h)));
 canvas.width=Math.round(w*scale);
 canvas.height=Math.round(h*scale);
 const ctx=canvas.getContext('2d');
 if(!ctx)return;
 ctx.scale(scale,scale);
 const dark=document.documentElement.dataset.theme==='dark';
 const admin=document.body.classList.contains('admin-shell');
 const bright=admin?(dark?'#b8acff':'#755fca'):(dark?'#6fe2ec':'#258eb5');
 const base=dark?'#b6d8df':'#6392b0';
 const step=Math.max(22,Math.min(31,w/56));
 for(let j=-6;j<h/step+7;j++){
  for(let i=-2;i<w/step+3;i++){
   const x=(i+.5)*step+9*Math.sin(j*.23+i*.05);
   const drift=Math.sin(x/w*5.7+j*.09);
   const y=(j+.5)*step+drift*Math.min(h*.065,72)+Math.cos(x/w*8-j*.14)*14;
   const crest=Math.cos((j*step/h-.4)*8+x/w*3.3);
   const beat=Math.sin(i*.09-j*.18);
   const light=.5+.5*Math.cos(i*.82+j*.44);
   ctx.fillStyle=crest>.16?bright:base;
   ctx.globalAlpha=(dark ? .25 : .19)+.09*beat+.055*light+.10*Math.max(0,crest);
   const r=.83+.47*light+Math.max(0,crest)*.26;
   ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();
  }
 }
 // One thin constellation at either edge, outside the reading surface.
 const stars=[[0,0],[32,-19],[58,6],[97,-24],[124,-13],[147,-49],[172,-24],[195,-36]];
 for(const [originX,originY,direction] of [[w*.69,111,1],[w-9,h*.65,-1],[w*.22,h*.82,1]]){
  ctx.save();ctx.translate(originX,originY);ctx.scale(direction,1);
  ctx.strokeStyle=bright;ctx.fillStyle=bright;ctx.lineWidth=.8;ctx.globalAlpha=dark ? .28 : .22;
  ctx.beginPath();
  for(const [a,b] of [[0,1],[0,2],[1,2],[1,3],[2,3],[2,4],[3,4],[3,5],[4,5],[4,6],[5,6],[6,7]]){
   ctx.moveTo(...stars[a]);ctx.lineTo(...stars[b]);
  }
  ctx.stroke();ctx.globalAlpha=dark ? .75 : .54;
  for(const [i,[x,y]] of stars.entries()){
   ctx.beginPath();ctx.arc(x,y,i===4?2.2:1.55,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
 }
 ctx.globalAlpha=dark ? .68 : .56;
 for(const [x,y] of [[.195,.29],[.54,.104],[.976,.44],[.865,.935],[.086,.67],[.345,.66]]){
  ctx.save();ctx.translate(x*w,y*h);
  ctx.beginPath();ctx.moveTo(0,-5);ctx.quadraticCurveTo(.6,-.7,4,0);ctx.quadraticCurveTo(.6,.7,0,5);
  ctx.quadraticCurveTo(-.6,.7,-4,0);ctx.quadraticCurveTo(-.6,-.7,0,-5);ctx.fill();ctx.restore();
 }
}

export function createWorkspace(){
 const byId=id=>document.getElementById(id);
 const canvas=byId('sky'),rail=byId('sidebar'),toggle=byId('rail-toggle');
 const appearance=document.querySelector('.theme-control'),header=document.querySelector('.header-right');
 const desktop=matchMedia('(min-width:851px)'),contrast=matchMedia('(forced-colors:active)');
 const key='kenxu-rail-compact';
 let signedIn=false,compact=false,frame,animation;
 try{compact=localStorage.getItem(key)==='1';}catch{}
 const hint=byId('rail-hint'),glint=byId('sky-glint');
 const fine=matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
 let lastGlow,glowFrame;
 function hideHint(){hint.hidden=true;hint.textContent='';}
 function showHint(event){
  if(!signedIn||!compact||!desktop.matches)return;
  const item=event.target.closest('a.nav-button,#rail-toggle,#theme-choice');
  if(!item)return;
  const r=item.getBoundingClientRect();
  hint.textContent=item.getAttribute('aria-label');
  hint.style.left=(rail.getBoundingClientRect().right+10)+'px';
  hint.style.top=Math.max(8,Math.min(innerHeight-45,r.y+(r.height-34)/2))+'px';
  hint.hidden=false;
 }
 rail.addEventListener('pointerover',showHint);
 rail.addEventListener('pointerout',hideHint);
 rail.addEventListener('focusin',showHint);
 rail.addEventListener('focusout',hideHint);
 rail.addEventListener('scroll',hideHint,true);
 rail.addEventListener('click',hideHint);
 document.addEventListener('keydown',event=>{if(event.key==='Escape')hideHint();});
 function clearGlow(){
  cancelAnimationFrame(glowFrame);glowFrame=0;lastGlow=null;
  glint.style.opacity='0';
 }
 function paintGlow(){
  glowFrame=0;
  if(!lastGlow)return;
  glint.style.transform='translate3d('+(lastGlow.x-160)+'px,'+(lastGlow.y-160)+'px,0)';
  glint.style.opacity='1';
 }
 function move(event){
  if(event.pointerType!=='mouse'||!signedIn||!fine.matches||contrast.matches)return;
  lastGlow={x:event.clientX,y:event.clientY};
  if(!glowFrame)glowFrame=requestAnimationFrame(paintGlow);
 }
 document.addEventListener('pointermove',move,{passive:true});
 document.documentElement.addEventListener('pointerleave',clearGlow);
 document.addEventListener('visibilitychange',clearGlow);
 document.addEventListener('keydown',clearGlow);
 fine.addEventListener('change',clearGlow);
 function layout(){
  hideHint();
  const docked=signedIn&&desktop.matches,small=docked&&compact;
  document.body.classList.toggle('rail-compact',small);
  const brand=rail.querySelector('.brand');
  brand.setAttribute('aria-label',brand.querySelector('span').textContent);
  const name=small?'展开侧栏':'收起侧栏';
  toggle.setAttribute('aria-label',name);toggle.setAttribute('aria-expanded',String(!small));
  const destination=docked?byId('rail-appearance'):header;
  if(appearance.parentElement!==destination){
   const current=document.activeElement;
   destination.prepend(appearance);
   if(signedIn&&appearance.contains(current)){
    // The drawer's breakpoint handler releases inert after this handler.
    requestAnimationFrame(()=>{
     if(document.activeElement===document.body&&signedIn)current.focus({preventScroll:true});
    });
   }
  }
  appearance.removeAttribute('title');
 }
 function backdrop(){
  cancelAnimationFrame(frame);
  canvas.hidden=!signedIn||contrast.matches;
  if(canvas.hidden){canvas.width=canvas.height=1;return;}
  frame=requestAnimationFrame(()=>drawSky(canvas));
 }
 function updateName(user){
  const name=user?.displayName||user?.username||'';
  const plan=user?.role==='user'?user.planName||'好友共享':'';
  const label=byId('header-plan');
  if(label.textContent!==plan){
   label.textContent=plan;
   label.parentElement.title=plan?plan+' · 查看我的订阅':'查看我的订阅';
  }
  byId('header-password').querySelector('.account-glyph').textContent=Array.from(name).slice(0,1).join('').toUpperCase();
  document.querySelector('.sidebar-note .space-label').textContent=user?.role==='admin'?'私有管理空间':'私人连接空间';
 }
 toggle.addEventListener('click',()=>{
  compact=!compact;
  try{localStorage.setItem(key,compact?'1':'0');}catch{}
  animation?.cancel();
  const old=rail.getBoundingClientRect().right;
  layout();
  if(pointerMotion()&&rail.animate){
   const delta=old-rail.getBoundingClientRect().right;
   animation=document.querySelector('.heading-stack').animate([
    {transform:'translateX('+delta+'px)',opacity:.45},{transform:'none',opacity:1}
   ],{duration:220,easing:'cubic-bezier(.23,1,.32,1)'});
  }
 });
 desktop.addEventListener('change',layout);
 matchMedia('(prefers-reduced-motion:reduce)').addEventListener('change',()=>animation?.cancel());
 document.addEventListener('keydown',()=>animation?.cancel());
 contrast.addEventListener('change',backdrop);
 window.addEventListener('portal-theme-change',backdrop);
 let timer;
 window.addEventListener('resize',()=>{
  clearTimeout(timer);
  if(signedIn)timer=setTimeout(backdrop,110);
 });
 return {updateName,layout,sync(authenticated,user){
  const changed=authenticated!==signedIn;
  signedIn=authenticated;
  if(!changed)return;
  if(!authenticated){clearGlow();hideHint();animation?.cancel();}
  updateName(authenticated?user:null);
  layout();
  backdrop();
 }};
}
