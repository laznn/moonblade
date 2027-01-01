'use strict';
// Local v22 | actor-space rig, anchored at the same feet as the combat sprites.
const Forge = (() => {
 const ink='#110e1c',gold='#ecaf54', bone='#fff0c3',iron='#373447';
 const poseData=[
 ['居合竖持',16,-58,-1.48,.92],['展扇护胸',24,-62,-.65,.75],
 ['大刀负肩',10,-77,-2.73,1.06],['双刃逆握',18,-57,1.1,.83],
 ['寒锋点地',17,-57,.64,.97],['背手拖刃',-5,-58,2.69,1.1],
 ['扛锏压肩',14,-76,-2.31,1.01],['平剑指喉',23,-64,-.12,1],
 ['锁镰垂坠',19,-62,-.89,.6],['剑分阴阳',11,-63,-.86,1.03],
 ['枪出游龙',13,-58,-.28,1.03],['斧刃镇地',25,-66,.69,.87],
 ['拈弦待发',33,-63,.09,.74],['双镰开翼',22,-60,.38,.85],
 ['架弩瞄准',17,-65,-.045,.84],['横戟当关',13,-60,-1.14,1],
 ['沉锤坠地',-7,-57,2.43,.72],['日轮擎天',26,-79,-1.28,1.06]];
 const ids=Object.keys(WEAPON_REST);
 ids.forEach((id,i)=>{const [label,x,y,ang,len]=poseData[i]; Object.assign(WEAPON_REST[id],{label,x,y,ang,len})});
 const poly=(c,fill,stroke,w,...a)=>{c.beginPath();c.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)c.lineTo(a[i],a[i+1]);c.closePath();if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke()}c.fillStyle=fill;c.fill()};
 const path=(c,d,fill,stroke,w=1)=>{const p=new Path2D(d);if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(p)}if(fill){c.fillStyle=fill;c.fill(p)}};
 function line(c,col,w,...a){c.beginPath();c.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)c.lineTo(a[i],a[i+1]);c.lineWidth=w;c.strokeStyle=col;c.stroke()}
 function disc(c,x,y,r,color,stroke,w=1){c.beginPath();c.arc(x,y,r,0,Math.PI*2);if(color){c.fillStyle=color;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke()}}
 function light(c,x,y,r,color,power=1){
  c.save();c.globalAlpha*=power;c.globalCompositeOperation='lighter';const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(.32,color+'77');g.addColorStop(1,color+'00');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);c.restore()
 }
 // A spring follows acceleration, not frame count. Negative X trails the facing direction.
 function step(s,dt,d){
  for(const f of d.units){
   const o=f.silk||(f.silk={x:f.x,speed:0,bend:0,turn:0,lastFace:f.face});
   if(lowMotion||dt<=0){o.x=f.x;continue}
   const v=clamp((f.x-o.x)/Math.max(dt,.006)*f.face,-460,560);o.x=f.x;
   if(o.lastFace!==f.face){o.turn=1;o.lastFace=f.face}
   o.turn*=Math.exp(-dt*7);
   const goal=clamp(v*.0023 + (f.act==='attack'?.31:0)-f.vy*.0013,-.75,1.6);
   const t=Math.min(.042,dt);
   o.speed+=((goal-o.bend)*111-13*o.speed)*t;
   o.bend=clamp(o.bend+o.speed*t,-1,1.8);
  }
 }
 function sprite(s,c,img,x,y,w,h,f,i,k){
  if(lowMotion||i>2){c.drawImage(img,x,y,w,h);return}
  const hero=!f.id,t=s.clock*5+f.id;const motion=f.silk||{};
  // The cape/hair lies behind the back. Partition only the free trailing end above the waist.
  const end=Math.round((-x-(hero?(i===0?19:15):30)*k)/w*img.width);
  const floor=Math.floor(img.height*(hero?.43:.46));
  if(end<8){c.drawImage(img,x,y,w,h);return}
  const dy=h/img.height, dx=w/img.width, split=Math.round(y+floor*dy);
  c.drawImage(img,0,floor,img.width,img.height-floor,x,split,w,h+y-split);
  const cols=14;
  for(let j=0;j<=cols;j++){
   const a=Math.round(j*end/cols),b=j===cols?img.width:Math.round((j+1)*end/cols);
   const left=Math.round(x+a*dx),right=Math.round(x+b*dx),u=1-j/cols;
   const yShift=k*u*u*((hero?4:3)*Math.sin(t-3*u)+1.6*Math.sin(t*1.53-7*u)-7*(motion.bend||0)+5*(motion.turn||0));
   c.drawImage(img,a,0,b-a,floor,left,Math.round(y+yShift),right-left,split-Math.round(y));
  }
 }
 function pose(s,f,wp,frame){
  if(!wp.restId)return;
  const id=wp.id, dual=id==='karasu'||id==='yofukuro', run=frame===1||frame===2, active=f.act==='dash'||f.y>8;
  const v=f.silk?.bend||0;
  if(f.id){
    const special=({9:[33,-63,.54,1.04],14:[36,-64,-.51,.93],15:[21,-59,.44,.94]})[s.id];
    if(special){[wp.x,wp.y,wp.ang]=special;wp.target=special[3]*WEAPON_VIEW[id].len}
    else {wp.x=wp.x*.72+(GRIP[1][0][0])*.28;wp.y=wp.y*.8-12}
  }
  if(f.id && !run){
   const hold=({8:[31,-97,-.56],10:[45,-105,.12],11:[36,-101,.82],12:[65,-91,-.15],13:[46,-91,-1.12]})[s.id];
   if(hold)[wp.x,wp.y,wp.ang]=hold;
  }
  if(run){
    const front=['shimohane','suzaku','onibi','ryusei','fan','eclipse'].includes(id);
    const wrist=GRIP[f.id][frame];
    wp.x=front&&!f.id?(frame===1?41:35):wrist[0];wp.y=front&&!f.id?(frame===1?-61:-67):wrist[1];
    const angle={katana:2.9,fan:-.97,onimaru:-2.99,karasu:2.44,shimotsuki:2.69,raikiri:3.05,gokuen:-2.74,eclipse:-.29,meiyaku:2.8,eclipseTrue:-2.54,onibi:-.17,rekkigan:2.76,shimohane:.36,yofukuro:2.46,suzaku:-.1,ryusei:-.55,kyuyu:-2.98,amaterasu:-2.63};
    wp.ang=angle[id]+(active?-.17:0);
  }
  if(!lowMotion){
    const t=s.clock*(dual?3:2)+ids.indexOf(id)*1.47;
    wp.ang+=(Math.sin(t)*.038+v*.115)*(run?1.5:.64);wp.y+=Math.sin(t*.75)*1.2;
  }
  if(frame===0 && !f.id){
    const ypad=({rekkigan:11,kyuyu:12,shimotsuki:2,karasu:2})[id]||0;
    if(ypad && Math.sin(wp.ang)>0)wp.target=Math.min(wp.target,(-wp.y-ypad)/Math.sin(wp.ang));
  }
  if(wp.restGlow){wp.restGlow.x=wp.x+Math.cos(wp.ang)*wp.target;wp.restGlow.y=wp.y+Math.sin(wp.ang)*wp.target}
 }
 function sleeve(c,x,y,tx,ty,boss,accent){
  line(c,ink,boss?14:12,x,y,tx,ty);line(c,boss?'#41333b':'#293053',9,x,y,tx,ty);
  line(c,accent,2.4,x,y-3,tx,ty-3)
 }
 function grip(c,x,y,ang,boss,accent){
  c.save();c.translate(x,y);c.rotate(ang*.3);
  poly(c,boss?'#48383c':'#2e2941',ink,2,-6,-3,-2,-6,5,-4,6,2,1,5,-6,3);
  line(c,boss?gold:'#f4c595',3,-3,-3,2,-3,5,-1);
  line(c,accent,1.4,-4,2,1,3,4,2); c.restore()
 }
 function front(s,c,f,frame,wp,after){
  if(f.id&&s.id===9&&wp&&!wp.hide&&after&&frame!==8){gauntlet(c,wp);return}
  if(!wp?.restId){if(f.id && s.id>=8&&wp&&!wp.hide&&after)grip(c,wp.x,wp.y,wp.ang,true,WEAPONS[wp.id].color);return}
  const x=wp.x,y=wp.y,q=wp.id,r=wp.ang,boss=f.id,t=lowMotion?0:s.clock;
  const col=boss?WEAPONS[q].color:'#5ec9cc';
  c.save();c.lineJoin='round';c.lineCap='round';
  if(!after){
   if(frame===0&&(!f.id||s.id<8||s.id===15))sleeve(c,boss?10:4,boss?-65:-59,x,y,boss,col);
   if(['karasu','yofukuro'].includes(q)){
    const back=frame===0?[-4,-58]:[38,-63],d=frame===0?(q==='karasu'?2.72:3.47):-.68;
    drawWeaponLocal(s,c,{...wp,x:back[0],y:back[1],ang:d,restGlow:null,target:wp.target*.88});
    grip(c,...back,d,boss,col)
   }
  }else{
   if(q==='meiyaku'){
    const xx=x+31+Math.sin(t*3)*10,yy=-9+Math.sin(t*4)*2;
    fxChain(c,x,y,xx,yy,'#613d94','#e6d5ff',1,10,10);
    disc(c,xx,yy,6,'#433647',gold,1.4);disc(c,xx,yy,2,'#cc99ff')
   }
   if(q==='onibi'||q==='ryusei'){
    const len=frame===0?56:44;
    c.save();c.translate(x,y);c.rotate(r);
    line(c,ink,6,-len,0,3,0);line(c,'#916a47',3,-len,0,3,0);line(c,bone,1,-len,-1,0,-1);
    poly(c,gold,ink,1,-len-7,0,-len,-4,-len+6,0,-len,4);
    if(frame===0)grip(c,-15,0,0,boss,col);c.restore()
   }
   grip(c,x,y,r,boss,col)
  }
  c.restore()
 }
 // New silhouettes for the light longbow and dual weapons, drawn at native sprite scale.
 function custom(c,wp,flash){
  const id=wp.id;
  if(!['shimohane','karasu','yofukuro','meiyaku'].includes(id))return false;
  const color=flash>.35?bone:WEAPONS[id].color;
  c.save();c.translate(wp.x,wp.y);c.rotate(wp.ang);c.lineJoin='round';
  const k=wp.target/70;c.scale(k,k);
  if(id==='shimohane'){
   const pull=Math.min(1,Math.max(0,wp.bowPull||0));
   const nock=-20-14*pull;
   const nockY=-10*pull;
   line(c,'#defaff',1,-9,-49,nock,nockY,-9,49);
   for(let z of [-1,1]){
    c.save();c.scale(1,z);
    path(c,'M -2 1 Q 4 24 -12 50 L -1 46 L 9 27 L 6 31 L 11 12 L 4 3 Z','#4289bb',ink,3);
    poly(c,'#c9faff',null,0,1,1,5,16,0,33,-9,47,2,41,9,15);
    poly(c,gold,ink,1,-4,9,5,6,7,11,2,14);
    poly(c,bone,ink,1,-11,52,-3,39,-4,47);c.restore()
   }
   c.save();c.translate(-14*pull,nockY);
   line(c,iron,6,-20,0,54,0);line(c,bone,2,-20,0,54,0);poly(c,color,ink,1,68,0,49,-5,53,0,49,5);
   c.restore();
  }else{
   line(c,ink,8,-11,0,46,0);line(c,'#835031',4,-11,0,46,0);
   for(let j=-8;j<=36;j+=7)line(c,gold,1.5,j,-2,j+2,2);
   if(id==='karasu'){
    poly(c,color,ink,3,10,-5,72,-1,42,6,10,4);
    poly(c,bone,null,0,12,-4,70,-1,15,0);line(c,gold,4,10,-8,10,8)
   }else{
    path(c,'M32 4 Q52 0 60 32 Q65 3 46 -10 L34 -8 L26 -20 L28 -4Z',color,ink,3);
    path(c,'M37 2 Q52 -4 60 32 L58 13 Q55 0 43 -3Z',bone);
    disc(c,38,0,5,gold,ink);disc(c,38,0,2,'#71324a')
   }
  }
  c.restore();return true
 }

 // Paths in oriented local space. The camera and the body pivot are shared with collision FX.
 function cloth(c,t,x,y,len,wide,col,edge,curl=0,bend=0){
  let xx=x,yy=y;
  for(let j=1;j<=12;j++){
   const u=j/12,ax=x-len*u,ay=y+u*(curl-10*bend)+Math.sin(t-u*6)*u*wide*.92;
   const w=wide*(1-u*.8);poly(c,col,null,0,xx,yy-w*.6,ax,ay-w*.5,ax,ay+w*.5,xx,yy+w*.6);
   line(c,edge,1.1,xx,yy-w*.55,ax,ay-w*.48);xx=ax;yy=ay;
  }
 }
 function robe(c,t,base,edge,lightCol,wide=40){
  for(let j=-3;j<=3;j++){
   const b=j/3,x=b*wide+Math.sin(t+2*b)*(2+Math.abs(b)*6);
   const h=-9-5*Math.abs(b)-3*Math.sin(t+b);
   poly(c,j%2?base:lightCol,ink,2,j*4-9,-84,j*4+6,-79,x+10,h-5,x-4,h,x-14,h-3);
   line(c,edge,1.45,j*4,-57,x-7,h-9,x+8,h-11);
   poly(c,edge,null,0,x,h-13,x+2,h-18,x+4,h-13,x+2,h-10)
  }
 }
 function eye(c,x,y,r,col,t){
  c.save();c.translate(x,y);c.scale(r/16,r/16);
  c.scale(1,.18+.82*Math.min(1,Math.abs(Math.cos(t*.71))*11));
  path(c,'M-18 0 Q0 -17 18 0 Q0 17 -18 0',bone,ink,3);
  disc(c,0,0,8,col,ink,1);disc(c,0,0,4,ink);
  disc(c,2,-3,1.65,'#fff');c.restore()
 }
 function orbit(c,x,y,r,t,n,col,eyes=false){
  c.save();c.translate(x,y);c.rotate(t);
  disc(c,0,0,r,null,ink,6);disc(c,0,0,r,null,col,3);disc(c,0,0,r-5,null,col,1.1);
  for(let j=0;j<n;j++){
   c.rotate(Math.PI*2/n);
   poly(c,j%2?bone:col,ink,1,r-3,0,r+3,-2,r+11,0,r+3,2);
   if(eyes && j%2===0){c.save();c.translate(r,0);c.rotate(-Math.PI/2);eye(c,0,0,8,'#ed713f',t*2+j);c.restore()}
  }
  c.restore()
 }
 function feather(c,len,sz,col,lit){
  c.save();c.scale(len/64,sz/14);
  path(c,'M0 -7 Q23 -11 67 -4 L54 1 L44 0 L51 3 L36 6 L27 3 L32 8 Q13 12 0 5Z',col,ink,2.2);
  path(c,'M4 -6 Q32 -11 66 -4 Q37 -6 3 0Z',lit);
  line(c,'#ba7a49',1.3,1,2,55,-4);c.restore()
 }
 function wings(c,t,pairs,black=false,fold=0){
  for(const dir of [-1,1])for(let p=pairs-1;p>=0;p--){
   c.save();c.translate(0,-77);c.scale(dir,1);c.rotate(-.72+p*.63+.15*Math.sin(t+p*.75)+fold*(p-1.5)*.30);
   for(let j=6;j>=0;j--){
    c.save();c.translate(23,-5);c.rotate(-.41+j*.137);
    feather(c,75-6*j-p*4,13,black?'#40354e':j%2?'#f1d7a3':'#dbaf72',black?'#ae4765':bone);c.restore()
   }
   for(let j=4;j>=0;j--){c.save();c.rotate(-.28+j*.19);feather(c,56-j*5,12,black?'#201d36':'#ffdf99',black?'#ba305c':'#fffcef');c.restore()}
   c.restore()
  }
 }
 function mask(c,x,y,col,scale=1){
  c.save();c.translate(x,y);c.scale(scale,scale);
  path(c,'M-12 -10 Q-2 -18 11 -11 L13 -1 L9 5 L7 14 L1 17 L-6 13 L-9 4 L-13 1Z','#ded0af',ink,2);
  poly(c,'#8d7776',null,0,-12,-10,-4,-4,-2,10,1,16,-6,12,-9,3);
  for(let side of [-1,1]){c.save();c.scale(side,1);
   poly(c,ink,null,0,1,2,11,-4,9,3,5,5);disc(c,6,1,1.5,col);
   line(c,'#802532',1.5,8,5,7,10);c.restore()}
  line(c,ink,1.5,-4,10,1,9,5,10);poly(c,col,null,0,0,-10,2,-6,0,-2,-2,-6);
  c.restore()
 }
 function addDetail(s,c,f,frame,front){
  if(frame>=3)return;
  const t=lowMotion?0:s.clock*3.55, b=f.silk?.bend||0,id=s.id;
  if(!f.id){
   if(!front){
    const h=frame===0?-93:-91;
    cloth(c,t,-14,h,65,8,'#076378','#41c5c8',11,b);
    cloth(c,t+1,-21,-64,25,7,'#e8f8f4','#81d9d8',13,b);
    cloth(c,t+2,-10,-110,24,6,'#a8abc8','#fffefa',-4,b)
   }else if(frame===0){
    c.save();c.translate(-11,-115);c.rotate(-.08+.15*Math.sin(t)+b*.19);
    path(c,'M5 8 Q-10 -14 -29 1 L-21 2 L-30 7 L-17 6 L-20 12 L-8 8 L-10 13Z','#adb2cb',ink,2);
    path(c,'M2 6 Q-10 -12 -28 1 L-15 1 L-20 5 L-11 3 L-13 7Z','#f6ffff');c.restore()
   }
   return
  }
  if(id>=8)return;
  const accent=WEAPONS[f.weapon].color;
  if(!front){
   cloth(c,t,-16,-85,48+(id%3)*11,8,iron,accent,17,b);
   if(id===1)for(let i=0;i<6;i++){c.save();c.translate(-21,-85);c.rotate(2.1+i*.2+.09*Math.sin(t*.9+i));feather(c,54-i*2,15,'#112d37','#3fa69e');c.restore()}
   if(id===2)for(let i=0;i<3;i++)cloth(c,t+i,-13,-90,66,14,'#b0c9ea','#efffff',i*19-6,b);
   if(id===3)for(let z=-1;z<=1;z+=2){c.save();c.translate(-9,-94);c.rotate(-1.9+z*.21+Math.sin(t)*.08);feather(c,52,10,'#4d4285','#ffe491');c.restore()}
  }
 }
 // V22. All points are local to the soles. Links sag in the middle and trail a turn.
 function shackle(c,x,y,x2,y2,sag,metal='#ae8362',w=1){
   const n=Math.max(3,Math.ceil((Math.hypot(x2-x,y2-y)+Math.abs(sag)*.8)/(5*w)));
   let px=x,py=y;
   for(let j=1;j<=n;j++){
     const a=j/n,q=x+(x2-x)*a,h=y+(y2-y)*a+sag*4*a*(1-a);
     line(c,ink,4*w,px,py,q,h);line(c,j%2?metal:'#635262',(j%2?2.4:1.6)*w,px,py-1,q,h-1);
     if(j%2)line(c,ink,.94*w,px*.72+q*.28,py*.72+h*.28-1,q*.72+px*.28,h*.72+py*.28-1);
     px=q;py=h;
   }
 }
 function seal(c,x,y,k,tone){
   c.save();c.translate(x,y);c.scale(k,k);
   disc(c,0,-5,5,null,ink,4);disc(c,0,-5,5,null,'#c59454',2);
   poly(c,'#733b26',ink,2,-7,-4,6,-4,8,-2,7,6,0,9,-7,6);
   line(c,gold,1.7,-6,4,-6,-3,6,-3,6,4,0,7);
   poly(c,tone,ink,1,0,-3,3,2,0,6,-3,2);c.restore()
 }
 function boots(c,z,v,scale,steel,edge){
   const a=v.run*z, knee=25+7*a+6*z*v.hit, foot=32+12*a, h=-4-12*Math.max(0,a);
   c.save();c.scale(z*scale,1);
   line(c,ink,21,7,-57,knee,-33,foot,h-6);
   line(c,'#2c202e',17,7,-57,knee,-33,foot,h-6);
   poly(c,steel,ink,2,knee-9,-34,knee+9,-35,foot+6,h-3,foot-7,h-4);
   for(let j=0;j<3;j++){
    let y=-30+(h+27)*j/3,x=knee+(foot-knee)*j/3;
    line(c,ink,3,x-7,y,x+3,y+2,x+7,y-1);line(c,edge,1,x-6,y-1,x+3,y+1,x+7,y-2)
   }
   poly(c,steel,ink,2,knee-11,-42,knee+6,-47,knee+12,-38,knee+2,-28,knee-8,-31);
   poly(c,edge,null,0,knee-10,-41,knee+5,-46,knee+9,-40,knee+4,-43,knee-4,-38);
   line(c,gold,1.6,knee-7,-33,knee+2,-30,knee+8,-36);
   c.translate(foot,h);if(z<0)c.scale(-1,1);
   poly(c,steel,ink,3,-9,-9,4,-10,13,-5,20,-6,17,1,-9,1);
   line(c,edge,1.8,1,-9,12,-4,19,-5);line(c,'#825237',2,-7,0,15,0);
   c.restore()
 }
 function slag(c,t,b,v){
   const heat='#ff9c32', edge='#b6774c', steel='#3c3845',shine='#c1ab99',{wind,hit,run}=v;
   // Split mantle. The two feet plant independently.
   for(let i=0;i<6;i++)cloth(c,t+i,-19,-104+i*8,45+i*2,18,i%2?'#5f111c':'#9a231c','#e97336',44-8*wind+i*2,b);
   for(let z of [-1,1])boots(c,z,v,1.07,steel,shine);
   poly(c,'#4c0e19',ink,3,-23,-59,23,-59,18,-36,6,-17,-4,-24,-14,-16,-19,-35);
   for(let z of [-1,1]){
    c.save();c.scale(z,1);
    for(let j=0;j<3;j++){
     c.save();c.translate(10+j*3,-58+8*j);c.rotate(z*run*.1+.09*j);
     poly(c,j%2?'#302d39':'#514654',ink,2,-5,-6,17,-8,23,6,3,12);
     line(c,edge,1.6,1,8,20,3);disc(c,5,3,1.4,gold);c.restore()
    }
    // Brass-bound horns grow from the mantle, well behind the sealed helm.
    c.translate(-3,-108);c.rotate((wind-hit)*.08);
    path(c,'M10 -7 C39 -7 57 -20 62 -55 C71 -14 50 6 25 14 L12 11Z','#9f683e',ink,4);
    path(c,'M14 -7 Q55 -12 62 -55 Q62 -16 21 5Z','#f3c98b');
    path(c,'M58 -35 L62 -55 L63 -26 Q56 -6 30 8 Q49 -5 58 -35Z','#fff0bf');
    for(let j=0;j<5;j++){
      c.save();c.translate(22+7*j,-4-j*j*.85);c.rotate(-.28-.16*j);
      line(c,'#372331',j<2?5:1.3,0,-5,0,13-j);if(j<2)line(c,gold,2,1,-5,1,12);c.restore()
    }
    c.restore()
   }
   // Broad cuirass, recessed kiln, segmented gorget.
   poly(c,'#211d29',ink,4,-36,-103,0,-122,37,-102,29,-69,18,-51,-24,-51,-39,-76);
   for(let j=0;j<4;j++){
    poly(c,j%2?'#6d5041':'#39313a',ink,2,-25,-81+j*6,26,-81+j*6,21,-72+j*6,1,-67+j*6,-22,-72+j*6);
    line(c,edge,1,-17,-73+j*6,2,-69+j*6,21,-74+j*6)
   }
   for(let z of [-1,1]){
    c.save();c.scale(z,1);
    poly(c,steel,ink,3,-1,-102,31,-107,37,-88,29,-77,0,-67);
    poly(c,'#615867',null,0,2,-101,28,-104,33,-96,19,-92,7,-79);
    line(c,shine,1.5,0,-95,14,-97,27,-103);line(c,gold,1.7,7,-72,29,-79,32,-87);
    for(let j=0;j<3;j++)line(c,ink,2,10+5*j,-82-2*j,13+5*j,-79-2*j);
    c.restore()
   }
   c.save();c.translate(6,-84);
   poly(c,'#521d17',ink,4,0,-17,15,-6,11,10,0,18,-13,9,-15,-7);
   for(let i=-2;i<=2;i++)line(c,i%2?heat:'#ffe47b',2,i*4,-11+3*Math.abs(i),i*4,12-3*Math.abs(i));
   line(c,edge,2,-13,-6,0,-16,14,-6,11,8,0,16,-12,7,-13,-6);light(c,0,0,29,'#ff480f',.44+wind*.22+.12*Math.sin(t*2));c.restore();
   // The near arm hangs in a wrist shackle, its fist rises into the swing.
   for(let z of [-1,1]){
    c.save();c.scale(z,1);c.translate(35,-93);c.rotate(.09*z*run+wind*.16);
    for(let j=0;j<3;j++){
     c.save();c.translate(3-j*2,12-9*j);
     poly(c,j===2?'#514c5a':'#292532',ink,3,-12,-8,6,-14,20,-8,26,5,9,10,-9,8);
     poly(c,j===2?'#8a7977':'#574755',null,0,-11,-7,5,-12,18,-7,20,-3,6,-6,-9,-2);
     line(c,edge,2,-9,5,8,7,23,3);
     for(let n=0;n<3;n++)disc(c,6*n-6,2,1.25,gold);
     c.restore()
    }
    for(let j=0;j<3;j++){
     const x=1+j*7,y=-17+j*3;
     poly(c,'#9e7862',ink,2,x-4,y+1,x+2+j*5,y-14+j*3,x+4,y+4);
     line(c,bone,1,x-3,y,x+2+j*5,y-13+j*3)
    }c.restore()
   }
   c.save();c.translate(8,-119+1.7*Math.sin(t));c.rotate(.08+hit*.12);
   poly(c,'#262430',ink,3,-18,-10,-11,-20,3,-24,16,-17,20,-1,11,19,-9,17,-18,8);
   poly(c,'#695968',null,0,-17,-9,-11,-18,3,-22,11,-18,-1,-11,-6,9,-14,6);
   poly(c,'#100f18',ink,2,-8,-12,7,-19,18,-12,17,2,9,17,-3,11);
   line(c,shine,2,-17,-10,-10,-18,3,-23,14,-17);
   for(let i=-2;i<=2;i++){let x=6+4.6*i;
    line(c,i===0?gold:'#866148',i===0?3:1.3,x,-17+Math.abs(i)*2,x+1,11-4*Math.abs(i))}
   shackle(c,-17,-7,17,4,1,'#c18d58',.9);shackle(c,-13,7,17,-9,1,'#d9a96d',.9);
   seal(c,5,1,.72,heat);c.restore();
   shackle(c,-33,-103,24,-60,10,shine,1.22);shackle(c,36,-102,-18,-60,12,edge,1.18);
   line(c,ink,10,-21,-57,0,-54,22,-56);line(c,'#905332',5,-21,-57,0,-54,22,-56);seal(c,2,-55,1.24,heat)
 }

 function talisman(c,x,y,a,k,col){
   c.save();c.translate(x,y);c.rotate(a);c.scale(k,k);
   poly(c,col,ink,1,-4,-1,4,-1,4,21,1,18,-4,23);
   line(c,'#9a1d30',1.3,-2,3,2,3,-2,7,2,8,-1,13,0,17);c.restore()
 }
 function infernal(c,id,t,b,v){
   if(id===9){slag(c,t,b,v);return}
   const {wind,hit,run}=v;
   if(id===8){
    // The candle-bearer wears a tall, padlocked gibbet. Its only light comes from outside.
    for(let z of [-1,1]){
     c.save();c.scale(z,1);
     cloth(c,t+z,5,-96,68,10,'#741328','#ef8061',42,b);
     line(c,ink,5,16,-78,23,-128,59,-112);line(c,'#cb9453',1.6,16,-78,23,-128,59,-112);
     for(let j=0;j<2;j++){
      let x=41+j*17,y=-55-j*32+Math.sin(t+j+z)*4;
      shackle(c,x,-120+j*6,x+Math.sin(t+z)*5,y-10,0,'#cca471',.75);
      c.save();c.translate(x+Math.sin(t+z)*5,y);c.rotate(.12*Math.sin(t+j+z));
      path(c,'M-6 -12 Q-17 0 -6 12 H6 Q17 0 6 -12Z','#b42331',ink,2);
      for(let i=-2;i<=2;i++)line(c,'#741425',1,-9,i*4,9,i*4);
      line(c,gold,3,0,-7,0,7);light(c,0,1,24,'#ff5a22',.83);
      for(let y of [-12,12])line(c,ink,3,-7,y,7,y);
      line(c,'#e03d2f',2,0,12,0,24);c.restore()
     }c.restore()
    }
    for(let i=0;i<5;i++)cloth(c,t+i,-10,-103+i*6,40+7*i,8,'#3b1625','#b3412f',70,b);
    robe(c,t,'#280f24','#c48453','#621732',29);
    for(let i=0;i<7;i++){
     const x=-15+i*5;
     poly(c,i%2?'#b51c2b':'#73162b',ink,1,x,-61,x+6,-68,x*1.9+5,-16+i%3*4,x*1.9,-27)
    }
    path(c,'M-26 -99 L26 -105 L15 -68 L25 -48 L3 -58 L-18 -47 L-14 -71Z','#551425',ink,3);
    for(let z of [-1,1]){c.save();c.scale(z,1);
     poly(c,'#a42031',ink,2,6,-103,32,-98,41,-63,27,-32,18,-91,-12,-71);
     line(c,gold,1.8,26,-96,35,-64,26,-38);line(c,'#fec074',2,17,-100,-8,-76);
     talisman(c,27,-75,.23*Math.sin(t+z),1.16,bone);c.restore()}
    shackle(c,-18,-77,17,-77,10);seal(c,1,-69,.85,gold);
    c.save();c.translate(3,-121);c.rotate(.075*Math.sin(t)+.11*wind);
    path(c,'M-20 19 L-15 -21 Q0 -45 15 -21 L19 19Z','#160f20',ink,3);
    for(let j=-2;j<=2;j++){
     line(c,'#735045',3,j*8,19,j*6,-20,0,-30);line(c,'#dda869',1,j*8-1,16,j*6-1,-20,-1,-30)
    }
    for(let y of [-20,-9,13,19]){line(c,ink,5,-19,y,0,y+2,19,y);line(c,'#c88541',2,-19,y-1,0,y+1,19,y-1)}
    disc(c,0,-34,5,null,ink,4);disc(c,0,-34,5,null,gold,1.7);
    shackle(c,-17,12,16,-11,1);seal(c,1,2,.7,'#e62a1e');talisman(c,5,5,.17*Math.cos(t),.79,bone);c.restore()
   }else if(id===10){
    const ice='#acebff';
    // A long bridal veil is pinned by a solid cangue, with dangling bolts and ice shards.
    for(let k=-3;k<=3;k++){
      c.save();c.translate(1,-73);c.rotate(k*.275);
      const h=67+7*Math.cos(k*3);
      line(c,ink,4,0,0,0,-h);line(c,ice,2,0,0,0,-h);
      poly(c,'#598db6',ink,1,-5,-h+4,0,-h-16,5,-h+4,0,-h+11);line(c,bone,1,0,-h-14,0,-h+7);c.restore()
    }
    for(let j=0;j<5;j++)cloth(c,t+j,-4,-103,47+j*6,11,'#2e4a6b','#92bfdc',65+j*6,b);
    robe(c,t,'#37587a',ice,'#8bacbf',26);
    path(c,'M-17 -98 L18 -98 L11 -62 L24 -19 L4 -4 L-9 -34 L-31 -19 L-12 -66Z','#a0c4d5',ink,2);
    for(let z of [-1,1]){
     c.save();c.scale(z,1);
     poly(c,'#29405f',ink,2,-8,-61,12,-91,25,-88,33,-33,22,-8,13,-68,0,-51);
     line(c,ice,1.6,20,-79,26,-36,22,-10);
     shackle(c,17,-84,22,-42,1,ice,.76);c.restore()
    }
    for(let i=-2;i<=2;i++)line(c,'#324867',3,-12,-65+i*3,11,-61+i*3);
    for(let j=-4;j<5;j++)cloth(c,t+j,j*4,-118,19+5*j,9,j%2?'#161a35':'#202843','#6897b8',76+3*j,b);
    path(c,'M-24 -84 Q-28 -139 -1 -139 Q27 -141 26 -82 L14 -93 L-13 -80Z','#182344',ink,2);
    path(c,'M-15 -109 Q-13 -135 7 -132 L19 -119 L15 -93 L-6 -89Z','#111627','#577ea0',1.6);
    for(let j=0;j<6;j++){
     const y=-122+j*5;
     poly(c,j%2?'#516a8b':'#7896ae',ink,1,-13,y+2,18,y-3,18,y+1,-13,y+7);
     line(c,ice,1,-12,y+3,17,y-2)
    }
    shackle(c,-12,-121,16,-96,2,ice,.79);talisman(c,3,-127,-.11,1.47,'#fff3ce');
    for(let j=0;j<2;j++){
     c.save();c.translate(0,-92+j*8);c.rotate(.075+run*.04);
     poly(c,j?'#233552':'#4b6781',ink,2,-52,-5,43,-7,50,0,46,5,-44,6,-52,1);
     line(c,ice,1.6,-49,-4,42,-6,48,0);
     for(let x of [-42,-18,19,39])disc(c,x,0,2.45,ice,ink,1);
     c.restore()
    }
    seal(c,1,-84,.97,ice);
    for(let z of [-1,1])for(let k=0;k<3;k++){
     const x=z*(32+6*k),y=-64+6*Math.sin(k*4+t+z)+k*8;
     shackle(c,x,-83+z*3,x+3*Math.sin(t+z),y,0,ice,.65);
     poly(c,ice,ink,1,x-3,y,x,y+13,x+4,y-2,x,y-4)
    }
   }else{
    // Hooked sabatons, folded blood feathers and a ratcheted throat lock.
    wings(c,t,2,true,v.spread);
    for(const z of [-1,1]){
     c.save();c.scale(z,1);
     for(let j=0;j<6;j++){
       c.save();c.translate(23+4*j,-85+j*4);c.rotate(-1.36+.095*j+.18*Math.sin(.68*t+j*.18)-wind*.3);
       feather(c,64-3*j,10,j%2?'#2f1a33':'#431d33','#d34751');c.restore()
     }
     c.restore();boots(c,z,v,.83,'#312338','#ce7381')
    }
    for(let j=0;j<4;j++)cloth(c,t+j,-5,-55,62+5*j,8,'#581434','#e0434c',27+j*5,b);
    poly(c,'#271429',ink,3,-34,-94,20,-103,32,-93,14,-47,6,-31,-18,-48);
    for(let i=0;i<6;i++){
     const y=-94+i*7,w=31-i*3;
     poly(c,i%2?'#351833':'#601934',ink,2,-w,y-3,7,y+5,w+3,y-4,w-5,y+9,5,y+17,-w+3,y+10);
     line(c,i===0?gold:'#bf4a54',1.6,-w,y-3,6,y+6,w+2,y-4)
    }
    for(let z of [-1,1]){
     c.save();c.scale(z,1);c.translate(16,-89);
     for(let k=0;k<5;k++){c.save();c.rotate(1.1-k*.32+.09*Math.cos(t+k));
      feather(c,38-k*2,13,'#27182e',k===4?gold:'#ac3645');c.restore()}
     c.restore()
    }
    c.save();c.translate(9,-110);c.rotate(.15+hit*.12);
    path(c,'M-21 2 L-27 -41 L-10 -30 L2 -26 L12 -21 L18 -8 L14 16 L-12 19Z','#191629',ink,3);
    for(let j=0;j<5;j++){
     const x=j*6-14;
     line(c,j%2?'#833142':'#66465b',3,x,10,x-2,-15,x-13,-32+(j*3));
     line(c,'#db7261',1,x+1,6,x-1,-14,x-12,-32+j*3)
    }
    for(let y of [-13,3,11,17]){
     line(c,ink,6,-19,y-2,16,y+1);line(c,y>9?'#de873d':'#994344',2,-19,y-3,16,y)
    }
    shackle(c,-18,-12,14,12,1);seal(c,6,13,1.15,'#ff2335');c.restore();
    shackle(c,-32,-91,25,-94,31,'#bc7b68');shackle(c,23,-89,-19,-84,17,'#e7b184',.82);
    seal(c,2,-57,.83,'#ff2d3e')
   }
 }

 // Six independent fans of watching feathers. Their eyelids close from tip to shoulder.
 function choir(c,t,b,v,rage){
   let {wind,hit}=v;
   const sun='#edba57',silk='#fff7d9',mid='#bab3b1',shade='#564458',red='#942331';
   light(c,1,-91,112,'#ffcf65',.27);
   for(const z of [-1,1])for(let p=2;p>=0;p--){
     c.save();c.translate(z*7,-87+6*p);c.scale(z,1);
     const beat=.11*Math.sin(.81*t-p*.95)-v.spread*(.16-p*.14);
     c.rotate([-.97,-.12,.68][p]+beat);
     const reach=[109,128,91][p];
     for(let j=4;j>=0;j--){
       c.save();c.rotate(-.32+j*.157);
       const len=reach-5*j;
       // Gilt barbs share the shape of an almond eye and a central shaft.
       c.scale(len/100,1);
       path(c,'M5 1 Q38 -22 79 -13 L100 -20 L91 -8 L86 -7 L89 -6 Q68 9 42 6 L46 9 L13 8Z',j%2?'#e9cd9c':'#fff3d0','#4c2d32',2.2);
       path(c,'M18 6 L94 -14 Q76 6 49 4 L55 7Z','#b97943');
       line(c,bone,1.8,23,-6,51,-13,80,-12,99,-20);
       line(c,'#885035',1.2,8,2,45,-5,92,-14);
       for(let k=0;k<4;k++)line(c,'#d9a968',1,28+k*6,-3-k,24+k*7,-10-k);
       c.translate(71,-6);c.rotate(-.22);c.scale(100/len,1);
       const blink=lowMotion?1:Math.min(1,Math.abs(Math.sin(t*.44+j*.23+p*.43))*8);
       const open=clamp((rage?.98:.8)+wind*.36-hit*.16,0,1)*blink;
       c.scale(1,.12+.91*open);
       path(c,'M-13 0 Q-2 -14 12 -1 Q2 12 -13 0Z','#fff6d9','#57272b',3.1);
       disc(c,.8,-.6,5.4,rage?'#f94a24':'#bb442b','#532126',1.5);
       disc(c,1+.92*Math.sin(t*.5+p),-.65,2.85,ink);disc(c,2,-3,1.45,'#fff');
       c.restore()
     }
     for(let j=0;j<5;j++){
       c.save();c.rotate(.41-j*.157);feather(c,56-j,12,j%2?'#b26a34':'#eeb65f',silk);c.restore()
     }
     c.restore()
   }
   // Head-sized halo and sun spokes, clear space kept around the face.
   c.save();c.translate(0,-121);c.rotate(t*.074);
   disc(c,0,0,24,'#573834',ink,2);disc(c,0,0,22,null,sun,2.2);disc(c,0,0,19,null,silk,1);
   for(let i=0;i<20;i++){
    c.rotate(Math.PI/10);const l=i%5===0?47:i%2?29:36;
    poly(c,i%2?silk:sun,'#653c2a',1,22,-2,l,0,22,2)
   }
   c.restore();
   for(let z of [-1,1]){
     c.save();c.scale(z,1);
     for(let j=0;j<3;j++)cloth(c,t+j,1,-93,55+j*6,7,j?'#882c37':'#b57643',sun,54+13*j,b);
     line(c,ink,9,5,-58,9,-26,6,-7,7,-4);line(c,'#d1956e',6,5,-58,9,-26,6,-7,7,-4);
     for(let j=0;j<5;j++)line(c,silk,2,5,-24+j*4,11,-23+j*4);
     c.restore()
   }
   robe(c,t,'#aaa4a9','#de9b47','#ede3ce',15);
   for(let z of [-1,1]){
    c.save();c.scale(z,1);c.translate(12,-94);c.rotate(.38+.17*Math.sin(t)+wind*.48-hit*.52);
    line(c,ink,11,0,1,20,10,40,6);line(c,'#d2a379',8,0,1,20,10,40,6);
    line(c,silk,2.6,12,3,20,7,38,4);line(c,'#842337',3,25,9,41,6);
    for(let j=0;j<4;j++)line(c,j%2?sun:'#853336',2,23+4*j,5,24+4*j,13);
    poly(c,silk,'#513645',2,-2,-8,16,-5,24,15,28,33,11,24,4,28,-5,8);
    line(c,sun,2,7,23,11,19,25,29);
    disc(c,1,-2,7,sun,ink,1.5);disc(c,1,-2,4,red);
    poly(c,'#641e2b',ink,2,33,1,41,1,46,5,46,11,35,12);
    line(c,gold,1.7,34,0,36,12);
    for(let j=0;j<4;j++){
      line(c,ink,2.9,41,5+j*1.3,46,3+j*2,51-j*1.1,-2+j*2.8);
      line(c,bone,1.3,41,5+j*1.3,46,3+j*2,51-j*1.1,-2+j*2.8)
    }
    disc(c,45,-6,4,red,ink,1.5);disc(c,45,-6,1.5,bone);
    light(c,45,-6,15,'#ff8720',.63);
    c.restore()
   }
   path(c,'M-16 -99 L0 -104 L17 -97 L10 -73 L22 -26 L10 -15 L0 -30 L-11 -17 L-25 -26 L-11 -65Z',silk,ink,2);
   for(let z of [-1,1]){
     c.save();c.scale(z,1);
     poly(c,mid,null,0,9,-70,19,-27,11,-19,4,-53,2,-28,1,-64);
     line(c,'#bf844a',2,9,-68,20,-28,10,-18);
     line(c,'#b6854a',3,16,-95,1,-78,0,-66);
     c.restore()
   }
   poly(c,red,ink,1,-11,-69,11,-72,7,-63,5,-32,0,-22,-5,-32,-6,-62);
   line(c,sun,2,0,-63,0,-28);seal(c,0,-70,.57,sun);
   disc(c,0,-91,5,sun,ink,1.6);disc(c,0,-91,2.6,red);
   c.save();c.translate(1,-116+Math.cos(t)*.8);c.rotate(.04+v.lean*.51);
   path(c,'M-10 0 Q-12 -12 0 -13 Q13 -12 10 2 L7 10 L2 14 L-6 10Z','#f5caa8','#5a3338',2);
   poly(c,'#c08572',null,0,-8,0,-3,10,2,13,-6,10);
   line(c,'#813b3a',1.15,0,8,4,8);
   for(let z of [-1,1]){
     c.save();c.scale(z,1);
     path(c,'M-1 -12 Q15 -18 15 5 Q14 18 19 29 L11 22 L13 28 Q6 21 9 4 L6 -4 L3 -1 L3 -8 L0 -2Z','#ffedc0',shade,1.3);
     line(c,'#bc7948',1.4,0,-10,8,-9,12,-2,11,12,14,20);
     c.restore()
   }
   line(c,'#532636',4.4,-9,0,1,2,10,-1);line(c,sun,1.5,-10,-2,0,0,10,-3);
   poly(c,sun,ink,1,0,-3,-5,-11,0,-22,5,-11);line(c,bone,1,0,-18,0,-6);c.restore();
 }
 function drake(c,t,b,v){
   const gem='#cab6ff',steel='#49416d';
   orbit(c,0,-85,67,-t*.093,14,'#8f83da');
   for(let j=27;j>=0;j--){
    const u=j/27,x=-7-97*Math.sin(u*1.56),y=-54+42*Math.sin(u*3.3)-u*u*21+7*u*Math.cos(t-u*5),r=14-10*u;
    poly(c,gem,ink,2,x+r,y,x-1.38*r,y-2*r,x-r,y);
    disc(c,x,y,r,j%2?steel:'#6f5b9f',ink,1.6);line(c,gem,1,x-r*.74,y-1,x,y+4,x+.5*r,y-4);
   }
   for(let z of [-1,1]){
    boots(c,z,v,.82,steel,gem);c.save();c.scale(z,1);
    for(let j=0;j<5;j++){
      c.save();c.translate(13,-89);c.rotate(-1.12+j*.38+Math.sin(t+j*.23)*.13-v.wind*.18);
      poly(c,j%2?'#3f3964':'#675490',ink,2,0,-8,85-j*5,-22,53,-9,50,0,14,21,0,10);
      line(c,gem,1.5,0,-7,83-j*5,-21,53,-10);c.restore()
    }c.restore()
   }
   for(let j=0;j<3;j++)cloth(c,t+j,-9,-104,69+8*j,9,'#6843a0','#e3c2ff',14+j*12,b);
   poly(c,steel,ink,3,-30,-105,29,-103,13,-60,29,-27,0,-45,-19,-31,-15,-67);
   for(let z of [-1,1]){
     c.save();c.scale(z,1);
     line(c,ink,16,24,-90,34,-69,18,-62);line(c,steel,13,24,-90,34,-69,18,-62);
     for(let j=0;j<4;j++){
      const x=9+5*j,y=-89-4*j;
      poly(c,'#6d5b9a',ink,2,x-7,y+4,x+25,y-13,x+19,y+5,x+5,y+14);
      line(c,gem,2,x-7,y+4,x+24,y-12)
     }
     c.save();c.translate(2,-113);c.rotate(.13*Math.sin(t));
     path(c,'M6 6 Q16 -11 24 -38 L29 -30 L48 -47 L36 -22 L27 -23 L17 1Z',gem,ink,2);
     line(c,bone,1.4,9,1,26,-33,28,-27,47,-46);c.restore();c.restore()
   }
   for(let j=0;j<5;j++){
    const y=-91+j*7,w=20-j*1.3;
    poly(c,j%2?'#41315a':'#7364a0',ink,1.7,-w,y,3,y+6,w,y,w-4,y+10,2,y+16,-w+5,y+9);
    line(c,j%2?gold:gem,1.6,-w,y,3,y+6,w,y)
   }
   poly(c,steel,ink,3,-13,-123,3,-143,18,-129,21,-109,10,-92,-9,-99);
   poly(c,'#181428',ink,1,-7,-118,9,-135,19,-125,18,-108,10,-93);
   for(let j=-1;j<2;j++)line(c,j===0?gold:gem,j===0?3:1,9+j*8,-130+Math.abs(j)*6,11+j*5,-106,10,-95);
   poly(c,'#eee0ff',ink,2,8,-126,2,-136,10,-155,14,-136)
 }

 // Set the helmets on the sprite sheet once. Dashes and white flashes use the same plates.
 function helms(sheets){
   for(const id of [1,2,3]){
    const fox=id===2, dusk=id===3, tone=fox?'#ffc975':dusk?'#dac2ff':'#60e4b6';
    const points=fox?
     [[8,-117],[54,-114],[65,-114],[5,-109],[45,-111],[29,-108],[9,-121],[-44,-130,.76],[28,-96,-.27]]:
     [[11,-109],[29,-106],[52,-107],[11,-104],[29,-100],[21,-97],[2,-108],[-35,-123,.28],[34,-82]];
    const sheet=sheets[id].map((a,j)=>{
     const [x,y,rot=0]=points[j],frame=document.createElement('canvas'),white=document.createElement('canvas');
     frame.width=white.width=a.frame.width;frame.height=white.height=a.frame.height;
     const c=frame.getContext('2d');c.drawImage(a.frame,0,0);
     c.save();c.translate(a.x+x,a.y+y);c.rotate(rot);
     const shade=fox?'#44405c':dusk?'#2d2156':'#192735';
     poly(c,shade,ink,2,-13,-6,-5,-14,8,-11,14,-4,14,9,6,15,-7,9,-13,0);
     poly(c,fox?'#8a8ca8':dusk?'#7964b5':'#364552',null,0,-12,-6,-4,-13,9,-9,2,-5,-4,10);
     poly(c,'#0e101e',ink,1,-1,-7,9,-9,16,0,13,11,6,16,2,9);
     if(fox){
      poly(c,'#d3dded',ink,1,-13,-12,-6,-20,6,-10,12,-19,10,-5,-3,4);
      line(c,'#be3a42',2,-13,-12,-4,-4,9,-9);
      for(let u=-2;u<=2;u++)line(c,u===0?gold:'#abb6d0',1.6,6+4*u,-9+Math.abs(u)*3,8+3*u,13-3*Math.abs(u))
     }else if(dusk){
      poly(c,'#8885dc',ink,1,-12,-4,-18,-17,2,-9,14,-12,10,1,7,14,4,-2);
      line(c,bone,1.8,-12,-12,9,-5,6,5,9,10)
     }else{
      for(let i=0;i<3;i++)line(c,'#668482',1.5,-7,-3+i*5,4,-6+i*5,14,-2+i*5);
      line(c,tone,1.3,-9,-8,3,-12,12,-8,13,8)
     }
     line(c,tone,1.4,-5,9,6,14,13,10);c.restore();
     const w=white.getContext('2d');w.drawImage(frame,0,0);w.globalCompositeOperation='source-in';w.fillStyle='#fff3d7';w.fillRect(0,0,frame.width,frame.height);
     return {...a,frame,white}
    });
    sheets[id]=sheet
   }
 }
 function portrait(c,id){
   const k=id===9?1.28:id===12?1.6:1.49;
   c.save();c.translate(50-4*k,50+108*k);c.scale(k,k);c.lineJoin='round';c.lineCap='round';
   const v={run:0,hit:0,wind:0,spread:0,lean:0};
   if(id<12)infernal(c,id,1,0,v);
   else celestial(c,id,1,0,v,0);
   c.restore()
 }

 function celestial(c,id,t,b,v,rage){
  if(id===12)choir(c,t,b,v,rage);
  else if(id===13)drake(c,t,b,v);
  else{
     const jade='#53f6c8';
   orbit(c,0,-88,54,.08*t,16,'#9c8a55');
   for(const z of [-1,1])for(let i=0;i<3;i++){
    c.save();c.scale(z,1);c.translate(13,-76);c.rotate(-.5+i*.54+.14*Math.sin(t+i)-v.wind*.44+v.hit*(.56-.14*i));
    line(c,ink,14,0,0,30,6,53,-15);line(c,'#3d2635',10,0,0,30,6,53,-15);
    line(c,gold,2,0,0,30,5,55,-17);
    for(let k=0;k<4;k++)line(c,bone,2,51+k,-15,52+k*2,-22,50+k*2,-26);
    line(c,jade,2,38,-7,46,1);disc(c,28,6,6,iron,gold);disc(c,28,6,2,jade);
    if(i===0){line(c,gold,1,55,-23,61,14);mask(c,61,17,jade,.59)}
    c.restore()
   }
   robe(c,t,'#191926','#dc9550','#481d2b',47);
   for(let z of [-1,1]){
    c.save();c.scale(z,1);poly(c,'#681928',ink,3,4,-82,39,-99,39,-84,22,-46,1,-34);
    for(let j=0;j<4;j++)line(c,j%2?gold:'#c74239',2,0,-62+j*6,28,-83+j*6,42,-83+j*6);
    c.restore()
   }
   mask(c,0,-97,jade,1.36);light(c,0,-93,20,jade,.38);
   path(c,'M-12 -86 L0 -89 L12 -86 L8 -66 L3 -70 L-4 -49 L-17 -60Z','#1a1822',ink,1.8);
   line(c,'#815557',1,-7,-82,-6,-65,-3,-58);
   poly(c,'#312636',ink,3,-16,-111,-14,-133,14,-133,16,-111);
   poly(c,jade,gold,1,0,-132,6,-121,0,-113,-6,-121);
   poly(c,'#471c23',ink,3,-31,-133,-13,-141,33,-136,26,-129);
   line(c,gold,2,-31,-133,26,-130,32,-136);
   for(let i=-4;i<=4;i++){const x=i*6.2,y=-130+Math.abs(i)*4;
    line(c,gold,1,x,-131,x+Math.sin(t+i)*2,y+14);
    disc(c,x+Math.sin(t+i)*2,y+14,1.7,jade)}
   for(let i=-2;i<=2;i++)disc(c,i*8,-48+3*Math.cos(i),3.7,i?gold:jade,ink,1.2);
   for(let i=0;i<3;i++)cloth(c,t+i,-17,-86,55,8,'#822133','#ef875b',16+i*17,b)
  }
 }
 // Deform the figure around its hips and shoulder on the beat of the hitbox.
 function dynamics(f,t,style){
   const a=f.act==='attack'&&attackOf(f), hurt=f.act==='hurt'||f.act==='recoil';
   let wind=0,hit=0,reel=0,run=f.act==='run'?Math.sin(f.walk*18):0;
   const limb=style&&style.limb?style.limb:1;
   if(a){
    const p=clamp(f.age/Math.max(.05,a.wind),0,1), power=a.slow||a.armor||a.ult?1.18:.89;
    wind=power*p*p*(1-clamp((f.age-a.wind+.044)/.10,0,1))*limb;
    hit=power*easeOut(clamp((f.age-a.wind+.039)/.102,0,1))*(1-easeInOut(clamp((f.age-a.wind-.08)/Math.max(.1,a.end-a.wind-.08),0,1)))*limb;
   }
   if(hurt)reel=Math.sin(Math.min(1,(f.age+.03)/Math.max(f.duration,.08))*Math.PI);
   if(f.act==='cast')wind=.64+.26*Math.cos(t*2);
   return {wind,hit,reel,run,limb,spread:wind-.6*hit,lean:hit*.26-wind*.176-reel*.21+run*.045}
 }
 function filigree(c,id,t,v,k,under){
   const {wind}=v, accent=['#fb654a','#ffa02b','#b8e7ff','#df1845','#fff0ad','#aea9ff','#59ebb5','#ffec93'][id-8];
   const rage=k>0;
   if(under)return;
   if(id===14){
     for(let z of [-1,1]){c.save();c.scale(z,1);
       for(let j=0;j<6;j++){let x=16+j*3;
         line(c,'#9d5632',1,x,-36,x+3,-16);line(c,gold,1,x,-38,x+3,-22);
         disc(c,x+3,-19,1.6,accent)}
       for(let j=0;j<10;j++)disc(c,8+j*2,-70+j*1.7,1.65,j%2?gold:'#bd4032',ink,.55);
       c.restore()}
   }
   if(rage||wind>.1)light(c,0,-83,44,accent,.18+.32*wind+.07*k);
 }
 // Render to a small transparent surface. Three light levels and ordered dither
 // keep metal and cloth legible at native pixel resolution.
 const tileW=352,tileH=282,anchorX=176,anchorY=249;
 let tile,tx;
 function bracer(c,id,x,y,x2,y2,w,n,reverse){
   const dx=x2-x,dy=y2-y,len=Math.hypot(dx,dy),edge=id===9?'#cf935c':id===10?'#bdebee':id===13?'#c7b3ff':'#cb8364';
   const deep=({8:'#602438',9:'#282432',10:'#233756',11:'#331529',13:'#302745',14:'#571b2a'})[id];
   const glint=({8:'#ad2638',9:'#514c5e',10:'#60819d',11:'#672637',13:'#695485',14:'#712631'})[id];
   c.save();c.translate(x,y);c.rotate(Math.atan2(dy,dx));
   if(reverse)c.scale(1,-1);
   line(c,ink,w*1.78,0,0,len,0);
   for(let i=n-1;i>=0;i--){
     const a=i*len/n,h=(i+1)*len/n+1.4,r=w*(1-i*.09);
     poly(c,deep,ink,2,a-2,-r*.93,h,-r*.72,h+1,r*.72,a-2,r*.94,a-4,0);
     poly(c,glint,null,0,a-2,-r*.84,h,-r*.62,h,-r*.24,a,-r*.07);
     line(c,edge,1.25,a-2,-r*.86,a+1,-r*.2,a,r*.72);
     if(w>7)disc(c,a+2,-r*.35,1.17,bone);
   }
   c.restore()
 }
 function armature(c,id,v,wp,size,wave,t){
   const x=wp.x/size,y=wp.y/size,heavy=id===9;
   const fore=(heavy?-30:-17)+v.lean*80, top=(heavy?-79:-85)+v.hit*8+([8,10].includes(id)?wave-11:0);
   const ex=(fore+x)*.5-(heavy?16:8)+v.hit*9;
   const ey=(top+y)*.5+(heavy?22:14)-v.hit*10;
   if(heavy){
     const bx=x+21*Math.cos(wp.ang),by=y+21*Math.sin(wp.ang);
     const ax=34+v.lean*74,ay=-79+v.hit*8, mx=(ax+bx)*.5+9,my=(ay+by)*.5+12;
     bracer(c,id,ax,ay,mx,my,10,2,false);
     bracer(c,id,mx,my,bx,by,9,3,false);
     shackle(c,ax,ay+5,mx+5,my+14+3*Math.cos(t),4,'#a98164',.83)
   }
   const w=heavy?11:id===13?7.4:5.9;
   bracer(c,id,fore,top,ex,ey,w,3,true);
   bracer(c,id,ex,ey,x,y,w*.95,4,false);
    c.save();c.translate(ex,ey);c.scale(w/11,w/11);
    poly(c,id===13?'#5e4c82':iron,ink,2,-10,-8,0,-12,11,-6,8,7,-2,12,-11,6);
    line(c,gold,1.5,-10,-7,0,-11,10,-5);line(c,'#aa7263',1.5,-9,5,-1,10,8,6);
    poly(c,id===9?'#ff8b29':bone,ink,2,0,-7,4,-1,0,6,-5,0);
    c.restore()
   // 长弓 Boss：第二只手臂把弦拉回；跟弓臂一起做风/击的摆动。
   if(id===10&&wp&&wp.id==='shimohane'&&wp.bowPull>0.02){
    const pull=Math.min(1,Math.max(0,wp.bowPull||0));
    const kk=(wp.target||112)/70;
    const nx=(wp.x+(Math.cos(wp.ang)*(-20-14*pull)-Math.sin(wp.ang)*(-10*pull))*kk)/size;
    const ny=(wp.y+(Math.sin(wp.ang)*(-20-14*pull)+Math.cos(wp.ang)*(-10*pull))*kk)/size;
    const sx=-18,sy=-78;
    const ex=sx+(nx-sx)*.45+3,ey=sy+(ny-sy)*.45-12;
    bracer(c,id,sx,sy,ex,ey,4.8,3,true);
    bracer(c,id,ex,ey,nx,ny,4.4,4,false);
    disc(c,nx,ny,3.4,'#dff9ff',ink,1.6);
   }
   }
 function gauntlet(c,wp){
   c.save();c.translate(wp.x,wp.y);c.rotate(wp.ang);
   for(let a of [0,21]){
    c.save();c.translate(a,0);
    poly(c,iron,ink,2,-8,-5,-5,-9,6,-8,9,-2,7,7,-5,8,-9,3);
    for(let i=-2;i<=1;i++){
      const x=3*i+1;
      line(c,ink,3,x,-5,x+1,3);line(c,i%2?gold:'#d3afa0',1.55,x,-6,x+1,0,x+1,3)
    }
    line(c,'#ae7052',2,-6,4,5,6);c.restore()
   }
   c.restore()
 }

 function renderSpecter(s,c,f,frame,wp,t,b){
  if(!tile){tile=document.createElement('canvas');tile.width=tileW;tile.height=tileH;tx=tile.getContext('2d',{willReadFrequently:true})}
  const id=s.id, v=dynamics(f,t,f.id?BOSS_CHOREO[s.id]:null),{wind,hit,reel,lean,run}=v;
  const zoom=({8:1.63,9:1.01,10:1.62,11:1.57,12:1.83,13:1.53,14:1.13})[id];
  let size=(s.enemyArtH||142)/(id===10||id===11?133:151)*zoom;
  const delta=f.act==='stun'?.16:0, wave=lowMotion?0:Math.sin(t*.83)*4;
  tx.clearRect(0,0,tile.width,tile.height);tx.save();tx.translate(anchorX,anchorY);tx.lineJoin='round';tx.lineCap='round';
  const floating=[8,10,12].includes(id);
  tx.translate(0,floating?wave-11-6*wind+7*hit:-3+wave*.31-4*Math.abs(run));
  tx.transform(1,.018*run,id===12?-lean*.47:-lean,1+wind*.065-hit*.088-reel*.11-delta,0,0);
  awakened(tx,id,t,s.bossPhase,false);
  filigree(tx,id,t,v,s.bossPhase,true);
  if(id<12)infernal(tx,id,t+hit*.97,b+wind,v);
  else celestial(tx,id,t+hit*.85,b+wind,v,s.bossPhase);
  filigree(tx,id,t,v,s.bossPhase,false);
  awakened(tx,id,t,s.bossPhase,true);
  tx.restore();
  if(wp&&!wp.hide&&frame!==8&&id!==12){
    tx.save();tx.translate(anchorX,anchorY);tx.lineCap='round';tx.lineJoin='round';
    armature(tx,id,v,wp,size,wave,t);tx.restore()
  }
  const im=tx.getImageData(0,0,tileW,tileH),pix=im.data,stride=tileW*4;
  const palette=id===8||id===11?[218,54,62]:id===10?[144,195,255]:id===13?[190,146,255]:id===14?[99,255,203]:[255,188,69];
  for(let row=0;row<tileH;row++)for(let column=0;column<tileW;column++){
   const x=column-anchorX+159,y=row-anchorY+205;
   const i=row*stride+column*4;if(pix[i+3]<88){pix[i+3]=0;continue}
   const bevel=pix[i-stride+3]<60||pix[i-1]<65, shadow=pix[i+stride+3]<42;
   const hash=(x*7307+y*563+x*y*137)%41, dither=((x+y)%2?4:-4)+(hash-19)*.56;
   const value=1.1-.00143*y+.063*Math.sin(.14*x+.1*y)+.044*Math.cos(.31*x-.24*y);
   const rim=(bevel?.51:shadow?.19:0)+(x<110?.024:0);
   const flash=f.glow>0?f.glow*6:0;
   for(let q=0;q<3;q++){
    const l=(pix[i+q]*value+dither+(q===2?4:0)+palette[q]*rim)*(1-flash)+flash*(251-12*q);
    pix[i+q]=Math.round(l/8)*8;
   }
   pix[i+3]=255
  }
  tx.putImageData(im,0,0);
  c.save();c.imageSmoothingEnabled=false;
  if(frame===8){c.scale(1,.62);c.rotate(-1.38)}
  c.drawImage(tile,-anchorX*size,-anchorY*size,tileW*size,tileH*size);c.restore();
  if(!wp||wp.hide||frame===8)return;
  const hue=WEAPONS[f.weapon].color;
  const px=wp.x,py=wp.y;
  if(id===12){
    c.save();c.globalAlpha=.36;
    for(let z of [-1,1])line(c,hue,1,0,-75*size,px*.5+z*8,(py-75*size)/2+Math.sin(t*3)*4,px,py);
    c.restore();light(c,px,py,20,hue,.8)
  }
 }

 function actor(s,c,f,frame,art,hi,breath,bk,wp){
   const id=s.id,t=lowMotion?0:s.clock*2.72,u=f.silk?.bend||0;
   const a=hi||art,k=hi?bk:1;
   c.save();c.lineJoin='round';c.lineCap='round';
   if(!f.id && frame===0 && f.act==='idle'){
    // Alternate lead foot, compression under heavy weapons and shoulder line.
    const i=ids.indexOf(f.weapon);
    const lean=[.02,-.041,-.064,.104,.028,.116,.078,-.023,.049,-.068,.097,.106,.035,.089,.04,-.026,.127,-.058][i]||0;
    c.transform(1,0,-lean,.996-Math.abs(lean)*.38,0,0)
   }
   if(f.id && id===15&&frame!==8)awakened(c,id,t,s.bossPhase,false);
   addDetail(s,c,f,frame,false);
   if(f.id && id===15 && frame!==8){
    orbit(c,-4,-90,63,t*.082,24,gold);
    orbit(c,-4,-90,74,-t*.056,12,bone);
    for(let j=0;j<6;j++){
     c.save();c.translate(-24,-70);c.rotate(-1.08+j*.41+.115*Math.sin(t*.8+j));
     path(c,'M0 0 Q-40 -39 -79 -17 Q-99 -12 -107 -24 Q-94 7 -58 1 L-68 5 Q-26 2 0 14Z',j%2?'#f4d4ac':'#fff2d0','#8a4d29',1.6);
     path(c,'M-106 -24 Q-81 1 -52 -7 L-64 -3 Q-93 2 -106 -24','#d57830');c.restore()
    }
    light(c,0,-93,64,'#ffc540',.42)
   }
   const special=f.id && id>=8 && id!==15;
   if(special){
     renderSpecter(s,c,f,frame,wp,t,u);
   }else{    c.save();
    if(f.act==='attack' && !lowMotion){
      const {wind,hit}=dynamics(f,t,f.id?BOSS_CHOREO[s.id]:null), power=f.id ? .9 : .63;
      c.transform(1,0,(wind*.096-hit*.083)*power,1-(wind*.035+hit*.045)*power,0,0)
    }
    c.scale(1/k,1/k);
    sprite(s,c,a.frame,-a.x,-a.y+breath*k,a.frame.width,a.frame.height-breath*k,f,frame,k);
    if(f.glow>0){c.globalAlpha=clamp(f.glow*6,0,1);c.drawImage(a.white,-a.x,-a.y)}
    c.restore();
    addDetail(s,c,f,frame,true);
    if(f.id && id===15 && frame<=2){
      for(let j=0;j<3;j++)cloth(c,t+j,-24,-105,68+j*5,6,'#fff7cf','#f4ba61',j*14,u);
      for(let j=-2;j<=2;j++){c.save();c.translate(-1,-124);c.rotate(j*.39+.04*Math.sin(t));poly(c,gold,ink,1,-3,0,0,-24+Math.abs(j)*3,4,0);disc(c,0,-14,1.8,'#ffebea');c.restore()}
    }
   }
   c.restore()
 }

 function scenery(s,c,d){
  const id=s.id;
  if(id<8||s.practice)return;
  const t=lowMotion?0:s.clock,p=s.bossPhase||0;
  c.save();c.lineJoin='round';c.lineCap='round';
  if(id<12){
   const col=['#af132b','#f95110','#5877b5','#d21237'][id-8];
   const grad=c.createLinearGradient(0,0,0,H);
   grad.addColorStop(0,'#04061188');grad.addColorStop(.62,id===9?'#2d08081f':'#12051555');grad.addColorStop(1,'#030611aa');c.fillStyle=grad;c.fillRect(0,0,960,540);
   if(id===9){
    // Solid firebox vents in place of the original animal-head spout.
    c.save();c.translate(480,126);
    poly(c,'#30232b','#130e19',5,-57,-8,-39,-40,0,-54,39,-40,57,-8,43,31,14,44,-14,44,-43,31);
    disc(c,0,0,42,'#110e17','#70442c',4);disc(c,0,0,35,'#4a180e','#ad6b34',2);
    for(let j=-3;j<=3;j++){
      let h=30-Math.abs(j)**2*1.91;
      line(c,'#d34814',5,j*9,-h,j*9,h);
      line(c,'#ffba45',2,j*9,-h*.35+Math.cos(t*3+j)*3,j*9,h);
    }
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8;
      disc(c,45*Math.cos(a),45*Math.sin(a),2,'#d19352',ink,1);
    }
    light(c,0,4,55,'#ff6f17',.4);c.restore();
    light(c,478,334,198,'#fc610d',.28+Math.sin(t*3)*.08);
    for(let j=0;j<38;j++){let v=(j/38+t*.58)%1;
     let x=478+6*Math.sin(10*v+1.2)+Math.sin(j*28)*9,y=164+v*217;
     line(c,j%3?'#ffbb39':'#fff7b9',1+j%4,x,y,x+1,y+12);
     let k=((j/38)+t*.92)%1;c.fillStyle=j%2?bone:gold;c.fillRect(480+Math.sin(j*6.413)*k*98,379-34*Math.sin(k*Math.PI),2,2)
    }
    for(let i=0;i<8;i++){c.fillStyle='rgba(252,122,29,.13)';c.fillRect(457-6*i+Math.sin(i+t*2)*13,390+i*15,40+i*11,2.5)}
   }else {
    for(let j=0;j<14;j++){
     const x=(j*139+(t*9))%1030-30,y=282+23*Math.sin(t*1.34+j*12)+j%3*19;
     c.save();c.translate(x,y);c.globalAlpha=.22;
     path(c,'M-10 0 Q0 -26 10 0 L21 84 Q0 71 -23 84Z','#090619',ink,2);
     talisman(c,0,-9,.07,.74,bone);c.restore()
    }
    for(let j=0;j<3;j++){c.save();c.globalAlpha=.14;cloth(c,t+j,1060,353+j*48,1200,45,col,'#badeea',4,0);c.restore()}
   }
  }else if(id===12||id===13||id===15){
    const col=id===13?'#c39bff':'#ffdf92';
    c.save();c.globalAlpha=.18;
    for(let j=0;j<12;j++){
      const x=((j*101+t*7)%1200)-150;
      poly(c,col,null,0,478,73,x,415,x+7+j%4*11,415)
    }c.restore();
    if(id===15){light(c,369,106,126,'#ffe6a0',.44);c.save();c.globalAlpha=.38;orbit(c,480,134,126,t*.054,32,gold);c.restore()}
    for(let j=0;j<3;j++){c.globalAlpha=.09;cloth(c,t*.5+j,1050,336+j*38,1120,36,col,bone,-22,0)}
  }else{
    const aperture=4+p*9+2*Math.sin(t);
    c.fillStyle='#040b11';c.fillRect(480-aperture,206,aperture*2,168);
    line(c,'#acffdb',2,480-aperture,206,480-aperture,374);
    light(c,480,285,107,'#5affdb',.27);
    for(let j=0;j<7;j++){let u=(t*.12+j/7)%1;c.save();c.globalAlpha=.5*Math.sin(Math.PI*u);mask(c,480+Math.sin(j*4)*aperture*.37,367-146*u,'#49ffbb',.5);c.restore()}
  }
  c.restore()
 }
 function veil(s,c,d){
   const v=d.mind;if(s.id<8||s.practice||v==null)return;
   const a=clamp((68-v)/60,0,1);if(!a)return;
   const t=lowMotion?0:s.clock;
   c.save();
   for(let z of [0,1]){
    c.save();if(z){c.translate(960,0);c.scale(-1,1)}
    const g=c.createLinearGradient(0,0,132,0);g.addColorStop(0,'#270517d1');g.addColorStop(1,'#0c031500');
    c.globalAlpha=a;c.fillStyle=g;c.fillRect(0,0,135,540);
    if(v<38)for(let j=0;j<4;j++){
     c.globalAlpha=a*(.36+.17*Math.sin(t*.7+j));eye(c,16+12*(j%2),125+93*j+Math.sin(t+j)*3,8+j,'#b81739',t+j)
    }
    c.restore()
   }
   c.restore()
 }
 // Scenic plates are rendered at 1:1 pixel density once and shared by the map and arena.
 const backdrops=new Map();
 function realm(id){
  if(![8,10,11,12,13].includes(id))return null;
  if(backdrops.has(id))return backdrops.get(id);
  const canvas=document.createElement('canvas');canvas.width=1152;canvas.height=540;
  const c=canvas.getContext('2d');let seed=20823+id*938;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const [night,ridge,mist,lightCol,fire]=({
    8:['#0c0c1c','#3d1a30','#cb4651','#fff1c9','#ff6646'],
    10:['#070d20','#202f56','#8faecb','#fbfdff','#5fcfff'],
    11:['#120917','#461027','#f73628','#ff9344','#ff3a2b'],
    12:['#0a101e','#284144','#cf9e56','#fffbc6','#da9a46'],
    13:['#0a071e','#342154','#a55eb4','#faf3ff','#ce98ff']})[id];
  const box=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x|0,y|0,Math.ceil(w),Math.ceil(h))};
  const grad=(y,h,...colors)=>{let g=c.createLinearGradient(0,y,0,y+h);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));box(0,y,1152,h,g)};
  const mx=id===8?608:id===11?519:id===13?646:576,my=id===10?157:146,r=id===8?69:id===13?104:94;
  grad(0,362,night,ridge,mist);light(c,mx,my,303,mist,.58);
  for(let i=0;i<1250;i++)box(rand()*1152,rand()*252,rand()<.98?1:2,1,lightCol+['35','57','aa'][i%3]);
  disc(c,mx,my,r,lightCol);light(c,mx,my,r*1.5,fire,.35);
  c.save();c.beginPath();c.arc(mx,my,r,0,Math.PI*2);c.clip();
  for(let i=0;i<225;i++){const x=mx+r*(rand()*2-1),y=my+r*(rand()*2-1);disc(c,x,y,rand()*17,ridge+'13')}
  if(id===10)disc(c,mx+22,my-16,r-6,'#314464');
  if(id===12||id===13){
    disc(c,mx,my,r-5,ridge);
    for(let j=0;j<4;j++)disc(c,mx,my,40+j*12,null,lightCol+'90',1);
    if(id===12){
     disc(c,mx,my,30,'#efcf81');light(c,mx,my,79,'#ffca5e',.87)
     for(let i=0;i<4;i++){c.save();c.translate(mx,my);c.rotate(Math.PI*.5*i);poly(c,bone,null,0,-8,0,0,-76,8,0);c.restore()}
    }
  }
  c.restore()
  if(id>=12){
   orbit(c,mx,my,r+14,.2,48,gold);
   for(let i=0;i<36;i++){let a=i*Math.PI/18;c.save();c.translate(mx,my);c.rotate(a);poly(c,lightCol+'35',null,0,r+9,-1,r+55+rand()*119,0,r+9,3);c.restore()}
  }
  if(id===13)for(let i=0;i<12;i++){
    let x=rand()*1152,y=rand()*250;poly(c,'#f8d9f8b3',null,0,x,y,x+204,y-175,x+3,y);disc(c,x,y,2,bone);light(c,x,y,32,fire,.75)
  }
  function wisps(n,y,spread,color){
   for(let i=0;i<n;i++){
    let x=rand()*1352-100,u=rand()*spread+y,l=30+rand()*220;
    for(let j=0;j<16;j++){let a=x+rand()*l;
      box(a,u-Math.sin((a-x)*Math.PI/l)*rand()*11,rand()*75,rand()*4,color)}
   }
  }
  wisps(110,78,203,night+'1e');
  function mountain(y,h,col){
   let rough=0,offset=rand()*7;
   for(let x=0;x<1152;x+=2){
    rough=rough*.95+(rand()-.5)*6;
    const b=y+rough+h*(Math.sin(x*.027+offset)*.38+Math.sin(x*.011+offset)*.53+.11*Math.sin(x*.094));
    box(x,b,2,410-b,col);if(rand()<.48)box(x,b,2,2,lightCol+'33')
   }
  }
  mountain(252,55,ridge+'84');mountain(288,39,ridge+'b3');
  function temple(x,y,n,scale,base,shine){
   c.save();c.translate(x,y);c.scale(scale,scale);
   box(-6,-n*24-14,12,n*24+18,base);box(-1,-n*24-38,2,30,base);
   for(let i=0;i<n;i++){
    const w=40-i*3,h=-24*i;
    box(-w*.59,h-23,w*1.18,25,base);
    for(let j=-2;j<=2;j++)if(rand()>.18)box(j*w*.19-2,h-12,3,8,shine);
    for(let z of [-1,1]){
      c.save();c.scale(z,1);
      poly(c,base,null,0,-1,h-36,w*.72,h-21,w+8,h-24,w,h-16,-1,h-15);
      line(c,shine,1.2,0,h-36,w*.72,h-21,w+8,h-24);
      box(w-2,h-16,1,9,base);disc(c,w-2,h-6,2,fire);c.restore()
    }
   }
   c.restore()
  }
  for(let j=0;j<26;j++){const x=rand()*1152;temple(x,326,2+Math.floor(rand()*5),.28+rand()*.47,ridge,lightCol+'6b')}
  if(id===12){
   for(let i=0;i<14;i++){let x=576+((i%2)*2-1)*(81+Math.floor(i/2)*59);
    const y=348+10*Math.sin(i);temple(x,y,4+Math.floor(i/3),.94+i*.042,'#1c232c',gold)}
   temple(576,339,5,1.12,'#171e26',bone)
  }else if(id===8){temple(326,312,6,1.3,night,fire);temple(849,323,4,1.3,night,fire)}
  if(id===13){
   for(let i=0;i<32;i++){let x=rand()*1152,y=rand()*222+85,l=rand()*28+3;
    poly(c,'#241736',ink,1,x-l,y,x+l,y-8,x+3,y+l*2);
    poly(c,'#57396e',null,0,x+l,y-8,x+3,y+l*2,x-1,y);line(c,'#cf99ff',1,x-l,y,x+l,y-8)}
  }
  function pine(x,y,h,col){
   box(x-1,y-h,3,h,col);
   for(let j=0;j<12;j++){
    let a=(j+.8)/14,u=y-h+h*a,w=a*h*.24;
    for(let z of [-1,1]){
     poly(c,col,null,0,x,u-h*.16,x+z*w,u,x,u-h*.035);
     if(id===10)line(c,'#bddefd69',Math.max(1,h*.008),x,u-h*.13,x+z*w*.96,u)
    }
   }
  }
  if(id===10)for(let i=0;i<100;i++){let x=rand()*1152;pine(x,347,24+rand()*(55+Math.abs(x-576)*.26),i<60?'#1b3047':'#132039')}
  grad(304,67,night+'00',mist+'85',night+'76');

  grad(360,182,ridge,night,'#090714');
  for(let i=0;i<173;i++){c.globalAlpha=.37*(1-i/210);c.drawImage(canvas,0,355-i*1.78,1152,2,Math.round((rand()-.5)*13),362+i,1152,1)}
  c.globalAlpha=1;
  for(let i=0;i<1900;i++){
    let x=rand()*1152,y=365+165*rand();
    box(x,y,rand()*19+1,1,Math.abs(x-mx)<(y-360)*.59+22?lightCol+'80':i%3?mist+'3d':night+'aa')
  }
  if(id!==10){
   grad(412,128,'#100e19e0',night,'#06060a');
   for(let z=0;z<8;z++){
    let y=411+z*6+Math.pow(z,2)*1.55;
    for(let x=-100;x<1152;){const w=64+rand()*155;
     box(x,y,w-2,2+z,ridge+'70');box(x,y,w-2,1,mist+'8a');x+=w}
   }
   for(let j=0;j<1600;j++)box(1152*rand(),413+rand()*107,rand()*8,1,j%2?mist+'46':night+'99')
  }else{
   for(let j=0;j<32;j++){let x=rand()*1152,y=395+rand()*128;line(c,'#bfe1ff67',1,x,y,x-48,y-9,x-71,y-5,x-105,y-13)}
  }
  function branch(x,y,a,l,d){
    let xx=x+l*Math.cos(a),yy=y+l*Math.sin(a);
    line(c,night,Math.max(1,l/7),x,y,xx,yy);
    line(c,mist+'61',Math.max(1,l/22),x,y-l/17,xx,yy-l/20);
    if(d>0){branch(xx,yy,a-.24-rand()*.52,l*.74,d-1);branch(xx,yy,a+.12+rand()*.93,l*.7,d-1)}
    if(id===11&&d<3)for(let i=0;i<48;i++){
      box(xx+65*rand()-34,yy+29*rand()-12,rand()*6+2,rand()*4+2,['#481126','#ad1523','#f54623','#791325'][i%4])}
  }
  for(let side of [-1,1]){
    c.save();c.translate(side===1?0:1152,0);c.scale(side,1);
    if(id===11||id===8||id===10){
      for(let j=0;j<3;j++)branch(53+j*57,410,-1.4+rand()*.4,77+rand()*72,6);
      if(id===11)branch(106,119,-.18,160,6);
      for(let i=0;i<8;i++){
       const x=65+i*38,y=rand()*119+21;
       line(c,night,2,x,0,x,y);disc(c,x,y,8,fire,ink,2);light(c,x,y,33,fire,.45);box(x-6,y-8,12,2,gold)
      }
    }else {
     for(let j=0;j<3;j++){const x=101+j*82,y=j*75-12;
      box(x,y,33,415-y,night);for(let n=0;n<5;n++)box(x+6*n+3,y,2,401-y,ridge);
      for(let yy of [y+31,y+38,366,382]){box(x-6,yy,45,8,night);box(x-6,yy,45,2,gold)}
      box(x-14,y+11,62,14,night);box(x-21,y+7,75,4,gold);
     }
    }
    for(let j=0;j<185;j++){const x=rand()*343,y=474+rand()*65;
     line(c,night,2,x,y,x-18,y-22);
     if(id===11||id===8)for(let a=0;a<7;a++)line(c,j%3?fire:'#a11731',1,x-18,y-23,x-18+rand()*17-9,y-29-rand()*7)
    }
    c.restore()
  }
  wisps(78,310,55,mist+'12');
  const raster=c.getImageData(0,0,1152,540),a=raster.data;
  for(let i=0;i<a.length;i+=4){const v=rand()*12-6;for(let j=0;j<3;j++)a[i+j]=Math.round((a[i+j]+v)/5)*5}
  c.putImageData(raster,0,0);
  backdrops.set(id,canvas);return canvas
 }

 // Moving from rest to a committed cut, and back to rest, must not teleport the hilt.
 function settle(s,f,wp){
  if(!wp || wp.hide||lowMotion){f.handMotion=null;return}
  const key=f.act+'/'+(f.attack||'')+'/'+wp.id+'/'+f.face,t=s.clock;
  let h=f.handMotion;
  if(!h||t<h.t||h.face!==f.face||t-h.last>.21){
   f.handMotion={key,t,last:t,face:f.face,x:wp.x,y:wp.y,a:wp.ang};return
  }
  if(h.key!==key){
   h.from={x:h.x,y:h.y,a:h.a};h.key=key;h.t=t;
 h.time=wp.restId?(f.act==='idle'?.155:.094):f.act==='attack'?Math.min(.106,attackOf(f).wind*.72):.057;
  }
  if(h.from&&t-h.t<h.time){
   const x=h.from,k=easeInOut((t-h.t)/h.time);
   wp.x=lerp(x.x,wp.x,k);wp.y=lerp(x.y,wp.y,k);
   wp.ang=x.a+k*Math.atan2(Math.sin(wp.ang-x.a),Math.cos(wp.ang-x.a));
  }
  if(wp.restId && Math.sin(wp.ang)>.1 && wp.y+Math.sin(wp.ang)*wp.target>2){
   wp.target=Math.max(18,(2-wp.y)/Math.sin(wp.ang))
  }
  h.x=wp.x;h.y=wp.y;h.a=wp.ang;h.last=t;
  if(wp.restGlow){wp.restGlow.x=wp.x+Math.cos(wp.ang)*wp.target;wp.restGlow.y=wp.y+Math.sin(wp.ang)*wp.target}
 }
 function awakened(c,id,t,rage,front){
   if(id<8||!rage)return;
   const z=lowMotion?0:t;
   c.save();
   const tone=['#ff6941','#fb7722','#95eaff','#ed3761','#ffdfa5','#e79bff','#56fed7','#ffc641'][id-8];
   if(!front){
    if(id===8||id===10){
     for(let j=0;j<7;j++){
      const x=-74+j*24,y=-102-Math.sin(j*.54)*43+Math.cos(t+j)*6;
      line(c,ink,1.3,x,y,0,-46);
      c.save();c.translate(x,y);c.rotate(Math.sin(z*.84+j)*.36);talisman(c,0,0,0,1.22,id===8?bone:tone);c.restore()
     }
    }else if(id===9){
     for(let j=0;j<9;j++){
      const x=-45+8*j,y=-85-Math.sin(j*.4)*32;
      c.save();c.translate(x,y);c.rotate(-.6+Math.sin(z*1.4+j)*.22);
      const d=21+7*Math.cos(z*2+j)+rage*9;
      poly(c,'#c32e0c','#fd7d14',1,-6,0,-2,-d*.8,2,-13,9,-d,8,0);
      poly(c,'#ffe464',null,0,0,0,4,-d*.75,7,0);c.restore()
     }
    }else if(id===11||id===13){
     for(let i=0;i<2;i++)orbit(c,0,-80,64+i*14,(i?-1:1)*t*.13,18,tone,false);
    }else if(id===12){
     orbit(c,0,-80,79,-t*.24,24,tone,false);
     orbit(c,0,-80,86,t*.16,17,gold)
    }else if(id===14){
     for(let j=0;j<8;j++){
      const x=-81+j*23,y=-110-Math.sin(j*.46)*48;
      c.save();c.translate(x,y);c.rotate(-.6+j*.17+.07*Math.sin(t+j));
      poly(c,'#e6bc7a',ink,2,-5,-10,5,-10,6,17,0,14,-5,17);
      for(let n=-1;n<3;n++)line(c,'#8d262b',1,-3,n*4,3,n*4-2);c.restore()
     }
    }else if(id===15){
     wings(c,z*.55,rage===2?3:2);
     if(rage===2)disc(c,0,-89,66,'#160f23',gold,2)
    }
   }else if(id===12){
     light(c,0,-126,27,tone,.35);
   }else if(id===13){
     light(c,48,-103,26,tone,.66);
   }
   c.restore()
 }

 return {helms,portrait,realm,step,settle,pose,custom,front,actor,scenery,veil}
})();
