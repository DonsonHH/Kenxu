import {pointerMotion} from './motion.js';
import {createBackdrop} from './backdrop.js';

export function createWorkspace(){
 const byId=id=>document.getElementById(id);
 const rail=byId('sidebar'),toggle=byId('rail-toggle');
 const appearance=document.querySelector('.theme-control'),header=document.querySelector('.header-right');
 const desktop=matchMedia('(min-width:851px)');
 const key='kenxu-rail-compact';
 let signedIn=false,compact=false,animation;
 try{compact=localStorage.getItem(key)==='1';}catch{}
 const hint=byId('rail-hint');
 function hideHint(){hint.hidden=true;hint.textContent='';}
 const setBackdrop=createBackdrop(byId('sky'),byId('sky-motion'),hideHint);
 function showHint(event){
  if(!signedIn||!compact||!desktop.matches)return;
  const item=event.target.closest('a.nav-button,#rail-toggle,#theme-choice,#sky-motion');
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
 return {updateName,layout,sync(authenticated,user){
  const changed=authenticated!==signedIn;
  signedIn=authenticated;
  if(!changed)return;
  if(!authenticated){hideHint();animation?.cancel();}
  updateName(authenticated?user:null);
  layout();
  setBackdrop(authenticated);
 }};
}
