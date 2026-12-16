import {pointerMotion} from './motion.js';
import {createBackdrop} from './backdrop.js';
import {createSurfaceLight} from './surface-light.js';

export function createWorkspace(){
 const byId=id=>document.getElementById(id);
 const rail=byId('sidebar'),toggle=byId('rail-toggle');
 const appearance=document.querySelector('.theme-control'),header=document.querySelector('.header-right');
 const desktop=matchMedia('(min-width:1280px)');
 const key='kenxu-rail-compact';
 let signedIn=false,surface,compact=false,settleTimer;
 try{compact=localStorage.getItem(key)==='1';}catch{}
 const profile=byId('profile-toggle'),actions=byId('profile-actions');
 function setProfile(open) {
  profile.setAttribute('aria-expanded',String(open));
  actions.hidden=!open;
 }
 profile.addEventListener('click',()=>setProfile(actions.hidden));
 profile.addEventListener('keydown',event=>{
  if(event.key==='ArrowDown'){
   event.preventDefault();
   setProfile(true);
   actions.querySelector('button:not([hidden])')?.focus();
  }
 });
 const outside=event=>{
  if(signedIn&&!profile.parentElement.contains(event.target))setProfile(false);
 };
 document.addEventListener('pointerdown',outside);
 document.addEventListener('focusin',outside);
 document.addEventListener('keydown',event=>{
  if(signedIn&&event.key==='Escape'&&!actions.hidden){
   setProfile(false);
   profile.focus({preventScroll:true});
  }
 });
 actions.addEventListener('click',event=>{
  if(signedIn&&event.target.closest('button'))setProfile(false);
 });
 const drawerTheme=byId('drawer-theme');
 const themeLabel=()=>{drawerTheme.querySelector('span').textContent=window.portalTheme.resolved==='dark'?'浅色模式':'深色模式';};
 window.addEventListener('portal-theme-change',themeLabel);
 themeLabel();
 drawerTheme.addEventListener('click',()=>window.portalTheme.set(window.portalTheme.resolved==='dark'?'light':'dark'));
 const hint=byId('rail-hint');
 function hideHint(){hint.hidden=true;hint.textContent='';}
 const motionButton=byId('sky-motion');
 const clearLights=createSurfaceLight(rail);
 const resetBackdrop=createBackdrop(byId('sky'),motionButton,hideHint);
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
  toggle.querySelector('span').textContent=small?'展开':'收起';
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
  const motionHost=signedIn?brand.parentElement:header;
  if(motionButton.parentElement!==motionHost){
   if(signedIn)motionHost.append(motionButton);
   else motionHost.prepend(motionButton);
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
  profile.querySelector('.account-glyph').textContent=Array.from(name).slice(0,1).join('').toUpperCase();
  document.querySelector('.profile-note .space-label').textContent=user?.role==='admin'?'私有管理空间':'私人连接空间';
 }
 function finishWidthChange(){
  clearTimeout(settleTimer);
  document.body.classList.remove('rail-changing');
 }
 toggle.addEventListener('click',()=>{
  compact=!compact;
  try{localStorage.setItem(key,compact?'1':'0');}catch{}
  if(pointerMotion()){
   clearTimeout(settleTimer);
   document.body.classList.add('rail-changing');
   settleTimer=setTimeout(finishWidthChange,340);
  }
  layout();
 });
 desktop.addEventListener('change',()=>{finishWidthChange();layout();});
 matchMedia('(prefers-reduced-motion:reduce)').addEventListener('change',finishWidthChange);
 document.addEventListener('keydown',finishWidthChange);
 return {updateName,layout,sync(authenticated,user){
  profile.hidden=!authenticated;
  setProfile(!authenticated&&!!user?.mustChange);
  const next=authenticated?'workspace':user?.mustChange?'first-password':'login';
  if(next===surface)return;
  surface=next;
  signedIn=authenticated;
  if(!authenticated){hideHint();finishWidthChange();}
  updateName(authenticated?user:null);
  layout();
  // Only decorative state survives sign-out. Never retain a previous pointer or ripple.
  clearLights();
  resetBackdrop();
 }};
}
