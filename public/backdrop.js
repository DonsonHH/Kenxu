// Render the perspective grid in twelve batches. Each point keeps its own
// spring so the field settles behind the cursor instead of snapping back.
const circle = 2 * Math.PI;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const interactive = '#login-view .intro,a,button,input,textarea,select,label,form,summary,[contenteditable],dialog,[aria-modal=true],[role=menu],[role=button],[role=link],[role=textbox],[role=combobox],[role=tab],[role=switch],[inert]';

function grid(width, height, dark) {
 const groups = Array.from({length:12}, (_,i) => {
  const color = dark ? (i<6?'176 198 212':'89 207 228') : (i<6?'64 90 109':'9 116 139');
  const opacity = (dark ? .30 : .21) + i%6 / 5 * (dark ? .43 : .34);
  return {color:'rgb('+color+' / '+opacity+')', points:[]};
 });
 const spacing = Math.max(width<=600 ? 23 : 28, Math.sqrt(width*height/2050));
 function add(x,y,depth,radius,alpha,blue,star=false) {
  const u=x/width, v=y/height;
  const band=v-.63+.16*Math.sin(3.4*u+.8);
  const heightFactor=.19+.81*Math.exp(-Math.pow(band/.28,2));
  const amplitude=star ? 1.4+depth*3.3 : Math.min(44,height*.045,width*.04)*heightFactor;
  const a=8.4*u+4.9*v, b=4.2*u-5.3*v;
  const group=groups[Math.round(5*clamp(alpha,0,1))+(blue?6:0)];
  group.points.push({x,y,depth,radius,star,amplitude,
   s:Math.sin(a),c:Math.cos(a),s2:Math.sin(b),c2:Math.cos(b),
   dx:0,dy:0,vx:0,vy:0});
 }
 const rows=Math.ceil(height/spacing);
 for(let row=-1;row<=rows+1;row++) {
  const v=(row+.5)/rows, depth=clamp(v,.025,1);
  const y=height*v*(.94+.06*v);
  if(y>height+spacing)continue;
  const stride=spacing*(.91+.21*depth);
  for(let col=-Math.ceil(width/stride/2)-1;;col++) {
   const x=width*.5+(col+.5)*stride;
   if(x>width+spacing)break;
   if(x< -spacing)continue;
   const u=x/width;
   const highlight=.5+.5*Math.cos(6.9*u+5.5*v-1.25);
   const band=Math.exp(-Math.pow((v-.61+.18*Math.sin(3.4*u+.8))/.16,2));
   add(x,y,depth,1.05+.8*depth+.15*highlight,.24+.23*depth+.15*highlight+.28*band,
    band*(.47+.53*highlight)>.39);
  }
 }
 // Stable, sparse stars are independent of the elastic surface.
 let seed=226694511;
 const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 const count=Math.floor(clamp(width*height/22000,20,70));
 for(let i=0;i<count;i++) {
  const x=random()*width,y=random()*height,light=random();
  add(x,y,.1+random()*.6,.75+(light>.9?1.05:.62*light),.32+.37*light,light>.75,true);
 }
 return groups;
}

function meteor(ctx,time,width,height,dark) {
 const progress=time%13/3.9;
 if(progress>=1)return;
 const pass=Math.floor(time/13)%3, distance=Math.min(330,width*.42);
 const x=width*[.83,.58,.91][pass]-distance*progress;
 const y=height*[.08,.15,.24][pass]+distance*progress*.43;
 const light=Math.sin(Math.PI*progress), step=Math.min(14,distance*.042);
 ctx.fillStyle=ctx.strokeStyle=dark?'#72e0f0':'#137a92';
 for(let i=0;i<6;i++) {
  const strength=1-i/6;
  ctx.globalAlpha=light*strength*.48;
  ctx.lineWidth=1+.65*strength;
  ctx.beginPath();
  ctx.moveTo(x+i*step,y-i*step*.43);
  ctx.lineTo(x+(i+1)*step,y-(i+1)*step*.43);
  ctx.stroke();
 }
 ctx.globalAlpha=.79*light;
 ctx.beginPath();ctx.arc(x,y,1.8,0,circle);ctx.fill();
 ctx.globalAlpha=1;
}

function field(canvas,ctx) {
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return null;
 const dark=document.documentElement.dataset.theme==='dark';
 const ratio=Math.min(devicePixelRatio||1,1.75,Math.sqrt(3100000/(w*h)),4096/Math.max(w,h));
 canvas.width=Math.floor(w*ratio);canvas.height=Math.floor(h*ratio);
 ctx.setTransform(ratio,0,0,ratio,0,0);
 const groups=grid(w,h,dark),small=w<600;
 const accent=dark?'#6ce4f5':'#077c99';
 const reach=small?115:155, connection=small?32:40;
 const waveRadius=clamp(w*.21,155,265);
 let driftX=0,driftY=0,force=0,settling=false;
 const lit=[];
 function drawConnections() {
  if(!lit.length)return;
  ctx.fillStyle=ctx.strokeStyle=accent;
  ctx.globalAlpha=.9;
  ctx.beginPath();
  for(const dot of lit) {
   ctx.moveTo(dot.px+dot.size,dot.py);
   ctx.arc(dot.px,dot.py,dot.size,0,circle);
  }
  ctx.fill();
  ctx.globalAlpha=.25;ctx.lineWidth=.82;
  ctx.beginPath();
  let edges=0;
  for(let i=0;i<lit.length && edges<48;i++) {
   const a=lit[i];
   for(let j=i+1;j<lit.length && edges<48;j++) {
    const b=lit[j];
    if((a.px-b.px)**2+(a.py-b.py)**2>=connection**2)continue;
    ctx.moveTo(a.px,a.py);ctx.lineTo(b.px,b.py);edges++;
   }
  }
  ctx.stroke();ctx.globalAlpha=1;
 }
 function render(time,dt,mouse,wave,still) {
  const approach=1-Math.exp(-Math.min(85,dt)/105);
  const smooth=(from,to)=>Math.abs(from-to)<.004 ? to : from+(to-from)*approach;
  driftX=smooth(driftX,mouse.active ? clamp(2*mouse.x/w-1,-1,1) : 0);
  driftY=smooth(driftY,mouse.active ? clamp(2*mouse.y/h-1,-1,1) : 0);
  force=smooth(force,Number(mouse.active));
  const step=Math.min(dt/33,1.55);
  const sa=Math.sin(time*.41),ca=Math.cos(time*.41),sb=Math.sin(time*.26),cb=Math.cos(time*.26);
  const progress=wave ? clamp((time-wave.start)/1.15,0,1) : 1;
  const ring=progress*waveRadius, strength=(1-progress)*Math.min(1,progress*9);
  const applySpring=force>0||settling;
  settling=false;
  lit.length=0;
  ctx.clearRect(0,0,w,h);
  for(const group of groups) {
   ctx.beginPath();ctx.fillStyle=group.color;
   for(const dot of group.points) {
    const {depth,amplitude,s,c,s2,c2}=dot;
    let x=dot.x+12*driftX*depth*depth+.22*amplitude*(c*ca-s*sa);
    let y=dot.y+8*driftY*depth*depth+amplitude*(.72*(s*ca+c*sa)+.28*(s2*cb+c2*sb));
    let energy=0;
    if(!dot.star && applySpring) {
     const dx=x-mouse.x,dy=y-mouse.y,dist2=dx*dx+dy*dy;
     let push=0;
     if(force && dist2<reach*reach) {
      const dist=Math.sqrt(dist2);
      energy=(1-dist/reach)*force;
      push=37*energy*energy/Math.max(dist,1);
     }
     const ex=dx*push-dot.dx,ey=dy*push-dot.dy;
     dot.vx=.72*(dot.vx+.16*ex*step);
     dot.vy=.72*(dot.vy+.16*ey*step);
     dot.dx+=dot.vx*step;dot.dy+=dot.vy*step;
     if(Math.abs(dot.vx)+Math.abs(dot.vy)+Math.abs(ex)+Math.abs(ey)>.12)settling=true;
     x+=dot.dx;y+=dot.dy;
    }
    if(wave && strength && !dot.star && Math.abs(x-wave.x)<ring+38 && Math.abs(y-wave.y)<ring+38) {
     const dx=x-wave.x,dy=y-wave.y,dist=Math.hypot(dx,dy);
     const ripple=Math.max(0,1-Math.abs(dist-ring)/38)**2*strength;
     const push=ripple*(15+17*depth)/Math.max(1,dist);
     x+=dx*push;y+=dy*push-5*ripple;
     energy=Math.max(energy,ripple);
    }
    const radius=dot.radius+energy*1.35;
    ctx.moveTo(x+radius,y);ctx.arc(x,y,radius,0,circle);
    if(energy>.21) {
     dot.px=x;dot.py=y;dot.size=radius*(.4+energy*.66);
     lit.push(dot);
    }
    if(dot.star && radius>1.55) {
     ctx.rect(x-.38,y-radius*2.25,.76,radius*4.5);
     ctx.rect(x-radius*2.25,y-.38,radius*4.5,.76);
    }
   }
   ctx.fill();
  }
  drawConnections();
  if(strength) {
   ctx.strokeStyle=accent;ctx.lineWidth=1.2;
   ctx.globalAlpha=.47*(1-progress)**1.5;
   ctx.beginPath();ctx.arc(wave.x,wave.y,ring,0,circle);ctx.stroke();
   ctx.globalAlpha=1;
  }
  if(!still)meteor(ctx,time+1.3,w,h,dark);
  return settling||progress<1||force!==Number(mouse.active);
 }
 return {render,idle:small?70:49};
}

export function createBackdrop(canvas,button,hideHint) {
 const contrast=matchMedia('(forced-colors:active)');
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const key='kenxu-sky-paused';
 const mouse={x:0,y:0,active:false};
 let paused=false,ready=false,away=false,scene=null,ctx=null;
 let raf=0,wake=0,resize=0,last=null,elapsed=0,wave=null,touch=null;
 try{paused=localStorage.getItem(key)==='1';}catch{}
 const moving=()=>ready&&!!ctx&&!document.hidden&&!away&&!contrast.matches&&!reduced.matches&&!paused;
 function stop() {
  clearTimeout(wake);cancelAnimationFrame(raf);
  wake=raf=0;last=null;
  mouse.active=false;wave=touch=null;
 }
 function request() {
  if(!moving()||raf||!scene)return;
  clearTimeout(wake);raf=requestAnimationFrame(tick);
 }
 function tick(now) {
  raf=0;
  if(!moving()||!scene)return;
  const dt=last===null?33:Math.max(0,now-last);
  if(dt<28){wake=setTimeout(request,28-dt);return;}
  last=now;elapsed+=Math.min(dt,130)/1000;
  if(wave && wave.start===null)wave.start=elapsed;
  if(wave && elapsed-wave.start>=1.15)wave=null;
  const busy=scene.render(elapsed,dt,mouse,wave,false);
  wake=setTimeout(request,busy?19:scene.idle);
 }
 function sync() {
  stop();
  const visible=ready&&!contrast.matches;
  canvas.hidden=!visible;
  if(visible&&!ctx) {
   // Some privacy modes block 2D contexts. Leave the CSS gradient and sign-in usable.
   try{ctx=canvas.getContext('2d');}catch{ctx=null;}
  }
  const hideControl=!visible||!ctx||reduced.matches;
  if(hideControl&&document.activeElement===button) {
   const fallback=button.closest('.sidebar-brand')?.querySelector('.brand')||document.getElementById('theme-choice');
   fallback?.focus({preventScroll:true});
  }
  if(hideControl||button.dataset.paused!==String(paused))hideHint();
  button.hidden=hideControl;
  button.title=paused?'播放动态背景':'暂停动态背景';
  button.setAttribute('aria-label',button.title);
  button.dataset.paused=String(paused);
  if(!visible||!ctx) {
   clearTimeout(resize);scene=null;
   canvas.width=canvas.height=1;
   return;
  }
  if(away||document.hidden)return;
  scene=field(canvas,ctx);
  if(moving())request();
  else scene?.render(reduced.matches?0:elapsed,0,mouse,null,true);
 }
 function freeze(){hideHint();stop();}
 button.addEventListener('click',()=>{
  paused=!paused;
  try{localStorage.setItem(key,paused?'1':'0');}catch{}
  sync();
 });
 window.addEventListener('storage',e=>{
  if(e.key===key||e.key===null){paused=e.newValue==='1';sync();}
 });
 document.addEventListener('visibilitychange',()=>document.hidden?freeze():sync());
 window.addEventListener('pagehide',()=>{away=true;freeze();});
 window.addEventListener('pageshow',()=>{if(away){away=false;sync();}});
 window.addEventListener('portal-theme-change',()=>{if(ready)sync();});
 contrast.addEventListener('change',sync);
 reduced.addEventListener('change',sync);
 window.addEventListener('resize',()=>{
  clearTimeout(resize);
  if(ready)resize=setTimeout(sync,120);
 });
 const blocked=e=>!(e.target instanceof Element)||!!e.target.closest(interactive);
 function release() {
  if(mouse.active){mouse.active=false;request();}
 }
 function pulse(e) {
  wave={x:e.clientX,y:e.clientY,start:null};
  request();
 }
 const travel=e=>Math.abs(e.clientX-touch.x)+Math.abs(e.clientY-touch.y);
 document.addEventListener('pointermove',e=>{
  if(!moving()||!e.isPrimary)return;
  if(e.pointerType==='touch') {
   if(touch&&travel(e)>12)touch=null;
   return;
  }
  if(blocked(e)){release();return;}
  mouse.active=true;mouse.x=e.clientX;mouse.y=e.clientY;request();
 },{passive:true});
 document.addEventListener('pointerdown',e=>{
  touch=null;
  if(!moving()||e.button!==0||!e.isPrimary||blocked(e))return;
  if(e.pointerType==='touch')touch={id:e.pointerId,x:e.clientX,y:e.clientY};
  else pulse(e);
 },{passive:true});
 document.addEventListener('pointerup',e=>{
  if(!touch||touch.id!==e.pointerId)return;
  if(moving()&&!blocked(e)&&travel(e)<=12)pulse(e);
  touch=null;
 },{passive:true});
 document.addEventListener('pointercancel',()=>{touch=null;release();});
 document.documentElement.addEventListener('pointerleave',release);
 document.addEventListener('keydown',release);
 window.addEventListener('blur',()=>{touch=null;release();});
 return ()=>{ready=true;sync();};
}
