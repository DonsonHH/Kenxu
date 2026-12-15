import {openDialog,closeDialog} from './overlay-ui.js';
import {announcementSnoozed,setAnnouncementSnooze} from './announcement-model.js';
import {appendCountryFlags} from './node-model.js';

export function createAnnouncementsUI({node,getIdentity,onSubscription,tell}){
 const dialog=document.querySelector('#announcement-dialog'),button=document.querySelector('#announcement-open'),content=document.querySelector('#announcement-content'),checkbox=document.querySelector('#announcement-snooze');
 const pagination=document.querySelector('#announcement-pagination'),position=document.querySelector('#announcement-position');
 let account=null,notices=[],shownKey='',current=null;
 const storage={getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value),removeItem:key=>localStorage.removeItem(key)};
 const valid=()=>getIdentity()?.role==='user'&&!getIdentity()?.mustChange&&getIdentity()?.username===account;
 function clear(){
  current=null;checkbox.checked=false;pagination.hidden=true;
  if(dialog.open)closeDialog(dialog,{immediate:true});content.replaceChildren();
 }
 function reset(){
  account=null;notices=[];shownKey='';button.hidden=true;clear();
 }
 function savePreference(){
  if(current===null||!valid())return;
  const notice=notices[current];
  if(checkbox.checked===announcementSnoozed(storage,account,notice))return;
  if(!setAnnouncementSnooze(storage,account,[notice],checkbox.checked))tell('浏览器未能保存提醒偏好，下次进入可能仍会弹出。','info');
 }
 function dismiss({immediate=false}={}){
  savePreference();current=null;if(dialog.open)closeDialog(dialog,{immediate});
 }
 function showSlide(index){
  current=index;
  const notice=notices[index],article=node('article',undefined,'announcement-entry'),heading=node('div',undefined,'announcement-entry-heading'),date=node('time',notice.publishedAt);
  date.dateTime=notice.publishedAt;
  heading.append(node('span','线路更新','badge'),date);
  article.append(heading,node('h3',notice.title));
  if(notice.quota){
   const capacity=node('div',undefined,'announcement-capacity');capacity.append(node('strong',notice.quota),node('span',notice.quotaLabel));
   article.append(capacity);
  }
  const steps=node('ol',undefined,'announcement-steps');
  for(const text of notice.steps)steps.append(appendCountryFlags(node('li'),text));
  article.append(appendCountryFlags(node('p'),notice.message),steps,appendCountryFlags(node('p',undefined,'announcement-note'),notice.note));
  content.replaceChildren(article);
  checkbox.checked=announcementSnoozed(storage,account,notice);
  pagination.hidden=notices.length<2;
  position.textContent=(index+1)+' / '+notices.length;
 }
 function step(direction){
  if(current===null||notices.length<2||!valid())return;
  savePreference();showSlide((current+direction+notices.length)%notices.length);
 }
 function open(){
  if(!valid()||!notices.length||dialog.open)return;
  showSlide(0);
  openDialog(dialog,{opener:button});
 }
 button.addEventListener('click',()=>open());
 document.querySelector('#announcement-prev').addEventListener('click',()=>step(-1));
 document.querySelector('#announcement-next').addEventListener('click',()=>step(1));
 pagination.addEventListener('keydown',event=>{
  if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
  event.preventDefault();step(event.key==='ArrowLeft'?-1:1);
 });
 document.querySelector('#announcement-close').addEventListener('click',()=>dismiss());
 document.querySelector('#announcement-done').addEventListener('click',()=>dismiss());
 document.querySelector('#announcement-subscription').addEventListener('click',()=>{dismiss({immediate:true});if(valid())onSubscription();});
 dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss();});
 return {
  reset,
  sync(identity,{auto=true}={}){
   if(!identity||identity.role!=='user'||identity.mustChange){reset();return;}
   if(account!==identity.username)reset();
   account=identity.username;notices=identity.announcements||[];button.hidden=!notices.length;
   const next=JSON.stringify([account,notices.map(notice=>[notice.id,notice.revision])]);
   if(next===shownKey)return;shownKey=next;
   // Profile refresh can revoke a route while its notice is open. Remove the
   // stale surface, but do not introduce a new modal during an ongoing visit.
   clear();
   if(auto&&notices.length&&!announcementSnoozed(storage,account,notices[0]))open();
  },
 };
}
