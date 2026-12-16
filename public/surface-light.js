// A selected link keeps its own marker. A second, lighter lens follows
// hover independently, including when the pointer moves between rows.
const clamp=(value,max)=>Math.min(max,Math.max(0,value));
const control='button,a[href],input,select,textarea,summary,label[for],[role=tab],[role=button],[role=switch],[role=combobox],[role=checkbox]';
function decoration(name) {
 const el=document.createElement('span');
 el.className=name;
 el.setAttribute('aria-hidden','true');
 el.hidden=true;
 return el;
}

function railFollower(nav) {
 const lens=decoration('rail-tracker'),shine=document.createElement('i');
 lens.append(shine);
 let frame=0,previous=null,target=null,box=null,current=null,alpha=0;
 let x=0,y=0,lightX=0,lightY=0;
 function clear() {
  cancelAnimationFrame(frame);
  frame=0;previous=target=current=box=null;alpha=0;
  lens.hidden=true;
 }
 function schedule() {
  if(!frame)frame=requestAnimationFrame(update);
 }
 function track(link,event) {
  if(link!==target){target=link;box=null;}
  if(link){x=event.clientX;y=event.clientY;}
  if(link||current)schedule();
 }
 function update(now) {
  frame=0;
  const dt=previous===null?16.67:Math.min(60,now-previous);
  previous=now;
  let running=false;
  function ease(a,b,ms,threshold=.075) {
   if(Math.abs(a-b)<threshold)return b;
   running=true;
   return b+(a-b)*Math.exp(-dt/ms);
  }
  if(target && !nav.contains(target))return clear();
  alpha=ease(alpha,target?1:0,36,.008);
  if(!target && !alpha)return clear();
  lens.style.opacity=String(alpha);
  if(target) {
   if(!box) {
    const link=target.getBoundingClientRect(),parent=nav.getBoundingClientRect();
    if(!link.width||!link.height)return clear();
    box={left:link.left,top:link.top,width:link.width,height:link.height,
     x:link.left-parent.left+nav.scrollLeft-nav.clientLeft,
     y:link.top-parent.top+nav.scrollTop-nav.clientTop};
    if(lens.parentElement!==nav)nav.prepend(lens);
   }
   const px=clamp(x-box.left,box.width),py=clamp(y-box.top,box.height);
   const tx=box.x+6*px/box.width,ty=box.y+4*py/box.height;
   const w=box.width-6,h=box.height-4;
   if(!current){current={x:tx,y:ty,w,h};lightX=box.x+px;lightY=box.y+py;}
   current.x=ease(current.x,tx,49);current.y=ease(current.y,ty,49);
   current.w=ease(current.w,w,49);current.h=ease(current.h,h,49);
   lightX=ease(lightX,box.x+px,28);lightY=ease(lightY,box.y+py,28);
   const sx=current.w/w,sy=current.h/h;
   lens.toggleAttribute('data-selected',target.getAttribute('aria-current')==='page');
   lens.style.width=w+'px';lens.style.height=h+'px';
   lens.style.transform='translate3d('+current.x+'px,'+current.y+'px,0) scale('+sx+','+sy+')';
   shine.style.transform='translate('+clamp((lightX-current.x)/sx,w)+'px,'+clamp((lightY-current.y)/sy,h)+'px) translate(-50%,-50%)';
   lens.hidden=false;
  }
  if(running)schedule();
  else previous=null;
 }
 function invalidate() {
  if(!target)return;
  box=null;
  const link=document.elementFromPoint(x,y)?.closest('a.nav-button');
  target=link&&nav.contains(link)?link:null;
  schedule();
 }
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(invalidate).observe(nav);
 nav.addEventListener('scroll',invalidate,{passive:true});
 nav.addEventListener('pointerleave',()=>track(null));
 nav.addEventListener('click',invalidate);
 return {track,clear};
}

export function createSurfaceLight(rail) {
 const nav=rail.querySelector('nav'),follower=railFollower(nav);
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const forced=matchMedia('(forced-colors:active)');
 const light=decoration('control-light'),pulses=new Set();
 document.body.append(light);
 let frame=0,under=null,pressed=null,x=0,y=0;
 const enabled=()=>!document.hidden&&!reduced.matches&&!forced.matches;
 function hit(e) {
  if(!enabled()||!(e.target instanceof Element))return null;
  const item=e.target.closest(control);
  if(!item||item.closest('[inert],:disabled,[aria-disabled=true],[hidden]'))return null;
  if(!item.closest('.topbar,.sidebar,main')||item.closest('dialog'))return null;
  if(item.matches('input'))return item.closest('.password-input,.login-input')||item;
  return item.closest('.theme-control')||item;
 }
 function place(layer,el,px,py) {
  const box=el.getBoundingClientRect();
  if(!box.width||!box.height)return false;
  const radius=getComputedStyle(el).borderRadius;
  const style=layer.style;
  style.left=box.left+'px';style.top=box.top+'px';
  style.width=box.width+'px';style.height=box.height+'px';
  style.borderRadius=radius;
  style.setProperty('--light-x',clamp(px-box.left,box.width)+'px');
  style.setProperty('--light-y',clamp(py-box.top,box.height)+'px');
  layer.hidden=false;
  return box;
 }
 function hide() {
  cancelAnimationFrame(frame);frame=0;under=null;light.hidden=true;
 }
 function clear() {
  hide();pressed=null;follower.clear();
  for(const el of pulses)el.remove();
  pulses.clear();
 }
 function paint() {
  frame=0;
  if(!enabled()||!under?.isConnected||!place(light,under,x,y))return hide();
  light.toggleAttribute('data-pressed',under===pressed);
 }
 function highlight(el,px,py) {
  if(!el)return hide();
  under=el;x=px;y=py;
  if(!frame)frame=requestAnimationFrame(paint);
 }
 function follow(e) {
  if(!e.isPrimary)return;
  if(e.pointerType==='touch'){if(!pressed)hide();return;}
  const el=hit(e);
  if(el&&nav.contains(el)&&e.pointerType==='mouse'&&el!==pressed) {
   follower.track(el,e);hide();
  }else{
   follower.track(null);
   highlight(el,e.clientX,e.clientY);
  }
 }
 function release(){pressed=null;hide();}
 function pulse(e) {
  const el=hit(e);
  if(!el||e.button!==0)return;
  const ring=decoration('control-pulse');
  const bounds=el.getBoundingClientRect();
  const px=e.detail?e.clientX:bounds.left+bounds.width/2;
  const py=e.detail?e.clientY:bounds.top+bounds.height/2;
  if(!place(ring,el,px,py))return;
  const dx=Math.max(px-bounds.left,bounds.right-px);
  const dy=Math.max(py-bounds.top,bounds.bottom-py);
  ring.style.setProperty('--diameter',Math.max(54,Math.min(700,2.1*Math.hypot(dx,dy)))+'px');
  if(pulses.size>=3) {
   const oldest=pulses.values().next().value;
   oldest.remove();pulses.delete(oldest);
  }
  pulses.add(ring);document.body.append(ring);
  setTimeout(()=>{pulses.delete(ring);ring.remove();},520);
 }
 for(const type of ['pointerover','pointermove'])document.addEventListener(type,follow,{passive:true});
 document.addEventListener('pointerout',e=>{if(under&&!under.contains(e.relatedTarget))hide();});
 document.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return;
  if(e.pointerType!=='mouse')follower.clear();
  pressed=hit(e);highlight(pressed,e.clientX,e.clientY);
 },{passive:true});
 document.addEventListener('pointerup',release);
 document.addEventListener('pointercancel',clear);
 document.addEventListener('click',pulse,true);
 document.addEventListener('keydown',e=>{
  clear();
  if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||![' ','Enter'].includes(e.key))return;
  const el=hit(e);
  if(!el||!el.matches('button,a'))return;
  const bounds=el.getBoundingClientRect();
  pressed=el;highlight(el,bounds.left+bounds.width/2,bounds.top+bounds.height/2);
 },true);
 document.addEventListener('keyup',release);
 document.addEventListener('visibilitychange',clear);
 document.addEventListener('scroll',e=>{if(e.target!==nav)clear();},true);
 for(const type of ['resize','pagehide','blur'])window.addEventListener(type,clear);
 for(const setting of [reduced,forced])setting.addEventListener('change',clear);
 return clear;
}
