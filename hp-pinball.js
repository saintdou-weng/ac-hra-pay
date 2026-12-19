/* Original HRA PAY pinball: four independent themed tables, deterministic arcade physics. */
(()=>{'use strict';
const host=document.getElementById('hp-pinball');if(!host||host.shadowRoot)return;document.getElementById("vhs-bar")?.after(host);host.dataset.noswipe="1";host.dataset.nobrick="1";
const root=host.attachShadow({mode:'open'}),T=(z,e,k)=>document.documentElement.lang.startsWith('en')?e:document.documentElement.lang.startsWith('km')?k:z,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),key='vrt.hrapay.pinball.v1';
let prefs={};try{prefs=JSON.parse(localStorage.getItem(key)||'{}')}catch{}const save=()=>{try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}};
root.innerHTML=`<style>
:host{display:block;margin:10px 0;font:14px system-ui,sans-serif;color:#16344e}*{box-sizing:border-box}
details{background:#edf4fa;border:1px solid #9bb5cf;border-radius:12px;overflow:hidden;box-shadow:0 3px 7px #0002}summary{list-style:none;display:flex;align-items:center;justify-content:space-between;background:linear-gradient(115deg,#133654,#2a5886);color:#fff;padding:12px 14px;font-weight:700;cursor:pointer}summary::-webkit-details-marker{display:none}summary:after{content:'⌄';font-size:18px}details[open] summary:after{content:'⌃'}section{padding:9px;display:grid;gap:8px}
.toolbar,.flips{display:grid;grid-template-columns:1.5fr 1fr 1fr .8fr;gap:6px}button,select{border:1px solid #b9cee1;background:white;color:#12344f;border-radius:8px;font:700 13px system-ui;min-height:42px;min-width:0;padding:6px;cursor:pointer;touch-action:manipulation}button:focus-visible,select:focus-visible,canvas:focus-visible{outline:3px solid #62bffe;outline-offset:-3px}button.blue{background:#174e86;color:white}.flips{grid-template-columns:1fr 1fr 1fr}.flips button{min-height:51px;background:#163b60;color:white;touch-action:none}.flips button.active{background:#e79a30;color:#172d46}.flips #launch{background:#e2a33d;color:#162a43}
.stage{position:relative;background:#090f19;border-radius:10px;overflow:hidden;aspect-ratio:400/590;max-height:690px;touch-action:none}canvas{display:block;width:100%;height:100%;touch-action:none}.hud{position:absolute;left:12px;right:12px;top:9px;display:flex;justify-content:space-between;pointer-events:none;color:white;font:700 11px system-ui;text-shadow:0 1px 5px #000}.hud b{display:block;color:#fff3ce;font:800 19px system-ui;font-variant-numeric:tabular-nums}.hud div:last-child{text-align:right}.note{font-size:12px;text-align:center;color:#486783;line-height:1.4}.msg{position:absolute;inset:0;display:grid;place-content:center;text-align:center;background:#04142699;color:white;gap:10px;padding:14px}.msg[hidden]{display:none}.msg b{font-size:25px}.msg small{font-size:13px;color:#d3e6f5}.msg button{font-weight:800;background:#ffbc57;color:#192d43;justify-self:center;min-width:130px}.controls{font-size:11px;color:#46647f}
@media(min-width:650px){.stage{max-height:680px}}

/* fit desktop screens: controls stay in view */.stage{width:min(100%,470px,max(210px,calc((100dvh - 225px)*400/590)));max-height:none!important;margin-left:auto;margin-right:auto}
</style><details><summary><span id="title"></span></summary><section><div class="toolbar"><select id="table" aria-label="Pinball table"></select><button id="reset"></button><button id="pause"></button><button id="sound" aria-pressed="false">♫ OFF</button></div><div class="stage"><canvas tabindex="0" aria-label="Pinball"></canvas><div class="hud"><div id="score"></div><div id="best"></div><div id="ball"></div></div><div class="msg"><b></b><small></small><button></button></div></div><div class="flips"><button id="left"></button><button id="launch"></button><button id="right"></button></div><div class="note"></div></section></details>`;
const q=s=>root.querySelector(s),details=q('details'),canvas=q('canvas'),ctx=canvas.getContext('2d'),table=q('#table'),msg=q('.msg');
const themes=[
{n:['銀河航行','Nebula Orbit','អវកាស'],bg:'#17254d',rail:'#637ab3',lit:'#5cf0ff',accent:'#fd8a61',b:[[100,155,24],[203,126,27],[288,206,24],[154,272,28],[254,350,22]],pins:[[50,320],[320,310],[174,194],[88,400],[290,420]]},
{n:['山谷探險','Jade Valley','ជ្រលងភ្នំ'],bg:'#153c3b',rail:'#588a6a',lit:'#e4d385',accent:'#87f6d0',b:[[112,115,29],[268,130,29],[190,240,32],[82,332,22],[304,331,22]],pins:[[52,250],[320,250],[148,351],[240,351],[190,410]]},
{n:['海洋寶藏','Coral Reef','សមុទ្រ'],bg:'#10314a',rail:'#447e9b',lit:'#62d8f6',accent:'#f6bc75',b:[[96,175,26],[285,175,26],[190,132,25],[140,303,22],[246,303,22],[190,390,20]],pins:[[54,288],[326,290],[192,248],[96,401],[278,401]]},
{n:['霓虹競速','Neon Circuit','ការប្រណាំង'],bg:'#311c46',rail:'#ae75a4',lit:'#f6a1f9',accent:'#9cfc9a',b:[[80,125,21],[300,125,21],[120,230,22],[262,230,22],[190,330,30]],pins:[[190,147],[55,325],[320,325],[126,400],[254,400]]}
];
let id=clamp(+prefs.table||0,0,3),theme=themes[id],running=false,paused=false,raf=0,last=0,score=0,balls=1,combo=0,high=prefs.high||{},hitFlash=new Map(),hold=[false,false],ang=[.38,Math.PI-.38],ball={x:365,y:490,vx:0,vy:0,r:8,ready:true},frameCount=0,clock=0,bumpClock=0;
let extra=[],sparks=[],pops=[],burst=0,trigger=0,audio=null,sound=!!prefs.sound,fxHits=0;
function tone(freq=440){if(!sound)return;try{audio??=new (window.AudioContext||window.webkitAudioContext)();if(audio.state==="suspended")return;const now=audio.currentTime,o=audio.createOscillator(),g=audio.createGain();o.type="triangle";o.frequency.setValueAtTime(freq,now);o.frequency.exponentialRampToValueAtTime(freq*1.7,now+.09);g.gain.setValueAtTime(.055,now);g.gain.exponentialRampToValueAtTime(.001,now+.20);o.connect(g).connect(audio.destination);o.start(now);o.stop(now+.21)}catch{}}
function impact(x,y,points){fxHits++;burst=clock;trigger=clock+1.6;for(let i=0;i<14;i++){let a=i*Math.PI*2/14;let v=45+Math.random()*90;sparks.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,age:0})}pops.push({x,y,points,age:0});tone([300,360,450,540,660][combo%5]);if(combo%7===0&&extra.length<2){extra.push({x:Math.min(310,Math.max(80,x+25)),y:y+30,vx:Math.random()>.5?180:-180,vy:-200,r:8,ready:false});pops.push({x:200,y:390,points:"MULTIBALL",age:0});tone(820)} host.dataset.hits=fxHits;}
function text(){q('#sound').textContent=sound?'♫ ON':'♫ OFF';q('#sound').setAttribute('aria-pressed',String(sound));q('#title').textContent=T('3D 彈珠遊戲','3D Pinball','3D បាល់ប៉ុង');table.replaceChildren(...themes.map((t,i)=>{let o=document.createElement('option');o.value=i;o.textContent=t.n[document.documentElement.lang.startsWith('en')?1:document.documentElement.lang.startsWith('km')?2:0];return o}));table.value=id;q('#reset').textContent=T('重玩','Restart','ចាប់ផ្តើម');q('#pause').textContent=paused?T('繼續','Resume','បន្ត'):T('暫停','Pause','ផ្អាក');q('#left').textContent=T('◀ 左撥桿','◀ Left','◀ ឆ្វេង');q('#right').textContent=T('右撥桿 ▶','Right ▶','ស្តាំ ▶');q('#launch').textContent=T('發球 ↑','Launch ↑','បាញ់ ↑');q('.note').textContent=T('按住左右撥桿 · 點發球 · 電腦 A / D 或方向鍵 · 無限彈珠','Hold left/right flippers · Launch · A/D or arrows · Unlimited balls','ចុចឆ្វេង/ស្តាំ • បាញ់ • បាល់គ្មានកំណត់');hud();overlay()}
function hud(){q('#score').innerHTML=T('分數','Score','ពិន្ទុ')+'<b>'+score.toLocaleString()+'</b>';q('#best').innerHTML=T('最高分','Best','ល្អបំផុត')+'<b>'+Number(high[id]||0).toLocaleString()+'</b>';q('#ball').innerHTML=T('第幾球','Ball','បាល់')+'<b>'+balls+'</b>'}
function overlay(){msg.hidden=running&&!paused;if(!running||paused){msg.querySelector('b').textContent=paused?T('已暫停','Paused','ផ្អាក'):theme.n[document.documentElement.lang.startsWith('en')?1:document.documentElement.lang.startsWith('km')?2:0];msg.querySelector('small').textContent=T('虛擬彈珠台 · 無限續玩','Arcade table · Unlimited plays','លេងគ្មានកំណត់');msg.querySelector('button').textContent=paused?T('繼續','Resume','បន្ត'):T('開始','Play','លេង')}}
const W=400,H=590,cy=570;function xy(x,y,z=0){let p=.62+y*.00062;return[200+(x-200)*p,60+y*.85-z*.82]}
function line(a,b,c,w){let A=xy(...a),B=xy(...b);ctx.beginPath();ctx.moveTo(...A);ctx.lineTo(...B);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineCap='round';ctx.stroke()}
function path(points,c){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...xy(...p)):ctx.moveTo(...xy(...p)));ctx.closePath();ctx.fillStyle=c;ctx.fill()}
function ring(x,y,r,c,raised=0){let p=xy(x,y,raised),s=.62+y*.00062;ctx.beginPath();ctx.ellipse(p[0],p[1],r*s,r*.72,0,0,7);ctx.fillStyle=c;ctx.fill()}
const walls=[[17,95,17,475],[17,475,112,547],[383,95,383,560],[17,95,62,38],[62,38,326,38],[326,38,383,95],[343,143,343,510],[112,547,144,569],[288,547,262,569],[343,510,288,547],[43,374,91,453],[91,453,58,471],[316,374,268,453],[268,453,300,471]];
function flipper(i){let x=i===0?116:266,y=522,a=ang[i];return[x,y,x+Math.cos(a)*62,y+Math.sin(a)*62]}
function add(points){score+=points;if(score>Number(high[id]||0)){high[id]=score;prefs.high=high;save()}hud()}
function hitSegment(x1,y1,x2,y2,boost=1,force=0){let dx=x2-x1,dy=y2-y1,d=dx*dx+dy*dy,t=clamp(((ball.x-x1)*dx+(ball.y-y1)*dy)/d,0,1),px=x1+t*dx,py=y1+t*dy,x=ball.x-px,y=ball.y-py,l=Math.hypot(x,y),rr=ball.r+4;if(l<rr){let nx=x/Math.max(l,.0001),ny=y/Math.max(l,.0001);if(l<.001){nx=0;ny=-1}ball.x=px+nx*(rr+.32);ball.y=py+ny*(rr+.32);const dot=ball.vx*nx+ball.vy*ny;if(dot<0){ball.vx-=dot*(1+boost)*nx;ball.vy-=dot*(1+boost)*ny}if(force){ball.vy=Math.min(ball.vy,-force);ball.vx+=nx*force*.37}}}
function hitCircle(x,y,r,points,i){let dx=ball.x-x,dy=ball.y-y,d=Math.hypot(dx,dy),rr=ball.r+r;if(d<rr&&d>.01){let nx=dx/d,ny=dy/d;ball.x=x+nx*(rr+.6);ball.y=y+ny*(rr+.6);let dot=ball.vx*nx+ball.vy*ny;if(dot<0){ball.vx-=2*dot*nx;ball.vy-=2*dot*ny}ball.vx+=nx*95;ball.vy+=ny*95;if((hitFlash.get(i)||-8)<clock-.11){hitFlash.set(i,clock);combo++;let pts=points+Math.min(100,combo*5);add(pts);impact(x,y,pts)}}}
function serve(){extra=[];ball={x:362,y:520,vx:0,vy:0,r:8,ready:true};combo=0}
function launch(){if(!running||paused){running=true;paused=false;overlay();text();kick()}if(ball.ready){ball.ready=false;ball.vx=-8;ball.vy=-630;canvas.focus({preventScroll:true})}}
function step(dt){clock+=dt;for(let i=0;i<2;i++){let target=i===0?(hold[i]?-.58:.40):(hold[i]?Math.PI+.58:Math.PI-.40);ang[i]+=(target-ang[i])*Math.min(1,dt*28)}
 for(const p of sparks){p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=80*dt}sparks=sparks.filter(p=>p.age<.65).slice(-100);for(const p of pops)p.age+=dt;pops=pops.filter(p=>p.age<1.1).slice(-8);
 const main=ball;let drained=physics(dt);if(drained){if(extra.length){ball=extra.shift()}else{balls++;serve();hud()}}const primary=ball;for(const b of [...extra]){ball=b;if(physics(dt))extra=extra.filter(x=>x!==b)}ball=primary;
}
function physics(dt){
 if(ball.ready)return false;ball.vy+=185*dt;ball.vx*=Math.pow(.994,dt*60);ball.vy*=Math.pow(.998,dt*60);let speed=Math.hypot(ball.vx,ball.vy);if(speed>850){ball.vx*=850/speed;ball.vy*=850/speed}ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;
 // Shooter lane opens at the upper curved rail, directing the launched ball into play.
 if(ball.y<70&&ball.x>340){ball.vx=-260;ball.vy=40}
 for(let w of walls)hitSegment(...w,.87);
 theme.b.forEach(([x,y,r],i)=>hitCircle(x,y,r,120,i));theme.pins.forEach(([x,y],i)=>hitCircle(x,y,8,45,20+i));
 for(let i=0;i<2;i++){hitSegment(...flipper(i),.85,hold[i]?570:0)}
 if(ball.y>579||ball.x< -20||ball.x>420)return true;
 if(ball.y>150&&ball.y<470&&Math.hypot(ball.vx,ball.vy)<7){ball.vx=35;ball.vy=-85}
}
function drawScenery(){
 let phase=clock*.48,hot=trigger>clock;
 // A raised animated decoration travels on a different path for each table.
 let x=190+Math.cos(phase)*102,y=205+Math.sin(phase)*120,heading=phase+Math.PI/2;
 let p=xy(x,y,hot?32:22);ctx.save();ctx.translate(p[0],p[1]);ctx.rotate(heading);ctx.globalAlpha=hot?1:.52;
 const grd=ctx.createLinearGradient(-18,-12,18,12);grd.addColorStop(0,'#f9ffff');grd.addColorStop(.45,theme.lit);grd.addColorStop(1,theme.rail);ctx.fillStyle=grd;ctx.strokeStyle='#102234';ctx.lineWidth=2;
 if(id===0){ctx.beginPath();ctx.moveTo(24,0);ctx.lineTo(-9,-6);ctx.lineTo(-17,-19);ctx.lineTo(-22,-5);ctx.lineTo(-22,5);ctx.lineTo(-17,19);ctx.lineTo(-9,6);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle=theme.accent;ctx.fillRect(-29,-3,9,6)}
 else if(id===1){let flap=Math.sin(clock*9)*7;ctx.beginPath();ctx.moveTo(18,0);ctx.quadraticCurveTo(0,-24-flap,-21,-3);ctx.quadraticCurveTo(-5,4,-21,10+flap);ctx.quadraticCurveTo(2,15+flap,18,0);ctx.fill();ctx.stroke()}
 else if(id===2){ctx.beginPath();ctx.ellipse(0,0,18,9,0,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.moveTo(-15,0);ctx.lineTo(-29,-11);ctx.lineTo(-29,11);ctx.closePath();ctx.fill();ctx.fillStyle='#182b42';ctx.beginPath();ctx.arc(10,-2,2,0,7);ctx.fill()}
 else{ctx.fillStyle='#112130';for(let x of [-13,13]){ctx.beginPath();ctx.ellipse(x,0,8,6,0,0,7);ctx.fill()}ctx.fillStyle=grd;ctx.fillRect(-13,-5,26,10);ctx.fillStyle=theme.accent;ctx.fillRect(-3,-10,11,20)}
 ctx.restore();
 const a=clock-burst;if(a>=0&&a<.35&&fxHits){ctx.fillStyle=theme.lit+Math.round((1-a/.35)*27).toString(16).padStart(2,'0');ctx.fillRect(20,80,360,450)}
}
function drawFX(){for(const s of sparks){let p=xy(s.x,s.y,12);ctx.globalAlpha=1-s.age/.65;ctx.fillStyle=s.age<.15?'#fff':theme.lit;ctx.beginPath();ctx.arc(p[0],p[1],2.7*(1-s.age/.65)+.7,0,7);ctx.fill()}for(const s of pops){let p=xy(s.x,s.y,15+s.age*34);ctx.globalAlpha=1-s.age/1.1;ctx.fillStyle='#fff8c1';ctx.strokeStyle='#172536';ctx.lineWidth=3;ctx.textAlign='center';ctx.font='bold 17px system-ui';let label=typeof s.points==='number'?'+'+s.points:s.points;ctx.strokeText(label,p[0],p[1]);ctx.fillText(label,p[0],p[1])}ctx.globalAlpha=1}
function draw(){const rect=canvas.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1);if(rect.width&&rect.height){let w=Math.round(rect.width*dpr),h=Math.round(rect.height*dpr);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}}ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);const g=ctx.createLinearGradient(0,0,400,590);g.addColorStop(0,'#141a27');g.addColorStop(1,'#05090d');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 // Real-height cabinet side faces and angled apron: camera projection is shared with the ball and rails.
 path([[0,25,-6],[400,25,-6],[400,590,-6],[0,590,-6]],'#060c13');
 path([[0,25,0],[0,590,0],[0,590,-25],[0,25,-25]],'#526372');
 path([[400,25,0],[400,590,0],[400,590,-25],[400,25,-25]],'#263544');
 path([[0,590,0],[400,590,0],[400,590,-25],[0,590,-25]],'#1c2934');
 path([[0,25,0],[400,25,0],[400,590,0],[0,590,0]],'#536879');
 path([[10,34,0],[390,34,0],[390,580,0],[10,580,0]],theme.bg);
 path([[17,38],[383,38],[383,568],[17,568]],theme.bg);
 const sheen=ctx.createLinearGradient(0,80,360,560);sheen.addColorStop(0,'#ffffff15');sheen.addColorStop(.5,'#00000000');sheen.addColorStop(1,'#00000052');ctx.fillStyle=sheen;ctx.fillRect(40,95,320,442);
 // Distinct floor artwork, drawn under the 3D objects.
 if(id===0){for(let i=0;i<46;i++){let x=30+(i*127)%310,y=70+(i*181)%420;ring(x,y,1.2+(i%3)*.45,i%4===0?'#d5f7ff':'#718ac2')}}
 if(id===1){for(let i=0;i<4;i++){let y=100+i*80;path([[24,y+40],[100,y],[160,y+35],[210,y-15],[310,y+28],[340,y+56]],'#64ab8b25');line([42,y+45],[330,y+60],'#c3d98630',3)}}
 if(id===2){for(let i=0;i<11;i++){let x=45+i*27,y=390+(i%3)*20;line([x,y,0],[x+8,y-40,0],'#ed9e6e40',4);line([x+5,y-15,0],[x-9,y-30,0],'#ed9e6e40',3)}}
 if(id===3){for(let i=0;i<8;i++)for(let j=0;j<3;j++)if((i+j)%2===0)path([[43+i*36,466+j*12],[79+i*36,466+j*12],[79+i*36,478+j*12],[43+i*36,478+j*12]],'#f9f3ff26')}
 
 // Layered perspective rail, luminous routed lanes, and four individually laid-out boards.
 for(let i=0;i<14;i++){let y=66+i*35;line([33,y,0],[331,y,0],theme.rail+'32',.8)}
 for(let i=0;i<7;i++){let x=53+i*45;line([x,38,0],[x,550,0],theme.rail+'22',.8)}
 const glow=ctx.createRadialGradient(200,300,6,200,300,210);glow.addColorStop(0,theme.lit+'33');glow.addColorStop(1,theme.bg+'00');ctx.fillStyle=glow;ctx.fillRect(35,80,330,460);
 for(let i=0;i<3;i++){ctx.beginPath();let p=xy(190,255+i*31);ctx.ellipse(p[0],p[1],80+i*22,60+i*8,.1,0,7);ctx.strokeStyle=theme.lit+'25';ctx.lineWidth=2;ctx.stroke()}
 drawScenery();
 for(let w of walls){line([w[0]+2,w[1]+4,0],[w[2]+2,w[3]+4,0],'#030913',17);for(let z=0;z<13;z+=3)line([w[0],w[1],z],[w[2],w[3],z],z>6?theme.rail:'#29384b',9);line([w[0],w[1],13],[w[2],w[3],13],'#d1e5ee',2.5)}
 for(const [x,y] of [[43,374],[316,374]])path([[x,y,3],[x+(x<200?46:-46),453,3],[x+(x<200?15:-15),471,3]],theme.accent+'91');
 theme.b.forEach(([x,y,r],i)=>{let flash=clock-(hitFlash.get(i)||-8)<.16;ring(x+3,y+7,r+7,'#02060cbb',0);for(let z=0;z<12;z+=2)ring(x,y,r+2,z<4?'#101b28':theme.rail,z);ring(x,y,r,flash?'#fff4c3':theme.accent,12);ring(x,y,r*.82,'#e5f6f3',13);ring(x,y,r*.68,theme.bg,15);ring(x,y,r*.39,flash?'#fff':theme.lit,17);const p=xy(x,y,18);ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.fillStyle='#0c2536';ctx.fillText('★',p[0],p[1]+3)});
 theme.pins.forEach(([x,y],i)=>{ring(x,y,10,'#061725',0);ring(x,y,7,clock-(hitFlash.get(i+20)||-8)<.16?'#fff':theme.lit,7)});
 for(let i=0;i<2;i++){const [x,y,x2,y2]=flipper(i);line([x,y,0],[x2,y2,0],'#03070d',16);line([x,y,6],[x2,y2,6],hold[i]?theme.lit:theme.accent,13);line([x,y,8],[x2,y2,8],'#ece4d6',5);ring(x,y,9,'#465463',8)}
 const pp=xy(362,535,4);ctx.fillStyle=theme.accent;ctx.fillRect(pp[0]-7,pp[1],14,23);
 for(const b of [ball,...extra]){let p=xy(b.x,b.y,7),r=b.r*1.05;ctx.fillStyle='#0006';ctx.beginPath();ctx.ellipse(p[0]+3,p[1]+6,r,5,0,0,7);ctx.fill();let br=ctx.createRadialGradient(p[0]-3,p[1]-4,1,p[0],p[1],r);br.addColorStop(0,'#ffffff');br.addColorStop(.35,'#d4ebf6');br.addColorStop(.72,'#718795');br.addColorStop(1,'#273643');ctx.fillStyle=br;ctx.beginPath();ctx.arc(p[0],p[1],r,0,7);ctx.fill()}drawFX()
}
function loop(t){raf=0;if(!details.open||!running||paused||document.hidden)return;let dt=last?Math.min(.04,(t-last)/1000):0;last=t;for(let i=0;i<4;i++)step(dt/4);draw();raf=requestAnimationFrame(loop)}
function stop(){cancelAnimationFrame(raf);raf=0;last=0;hold=[false,false];q('#left').classList.remove('active');q('#right').classList.remove('active')}
function kick(){if(details.open&&running&&!paused&&!document.hidden&&!raf){last=0;raf=requestAnimationFrame(loop)}}
function begin(){sparks=[];pops=[];fxHits=0;score=0;balls=1;serve();running=true;paused=false;hud();overlay();text();kick()}
function pause(){if(!running)return;paused=!paused;if(paused)stop();else kick();text();draw()}
q('#sound').onclick=()=>{sound=!sound;prefs.sound=sound;save();if(sound){try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume().then(()=>tone(440))}catch{}}text()};q('#reset').onclick=begin;q('#pause').onclick=pause;q('#launch').onclick=launch;msg.querySelector('button').onclick=()=>paused?pause():begin();
table.onchange=()=>{sparks=[];pops=[];fxHits=0;id=+table.value;theme=themes[id];prefs.table=id;save();stop();running=false;paused=false;score=0;balls=1;serve();text();draw()};
function setFlip(i,v){hold[i]=v;q(i?'#right':'#left').classList.toggle('active',v)}
for(const [i,s] of [[0,'#left'],[1,'#right']]){let b=q(s);b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);if(!running)begin();if(paused)pause();setFlip(i,true)});for(let a of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(a,()=>setFlip(i,false))}
let pointers=new Map();canvas.addEventListener('pointerdown',e=>{if(!running||paused)return;let i=e.clientX<canvas.getBoundingClientRect().left+canvas.clientWidth/2?0:1;pointers.set(e.pointerId,i);canvas.setPointerCapture(e.pointerId);setFlip(i,true)});for(let a of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(a,e=>{if(pointers.has(e.pointerId)){setFlip(pointers.get(e.pointerId),false);pointers.delete(e.pointerId)}})
canvas.addEventListener('keydown',e=>{let k=e.key.toLowerCase();if(['a','arrowleft','d','arrowright',' '].includes(k)){e.preventDefault();if(k===' ')launch();else setFlip(k==='a'||k==='arrowleft'?0:1,true)}});canvas.addEventListener('keyup',e=>{let k=e.key.toLowerCase();if(['a','arrowleft','d','arrowright'].includes(k))setFlip(k==='a'||k==='arrowleft'?0:1,false)});canvas.addEventListener('blur',()=>{setFlip(0,false);setFlip(1,false)})
details.addEventListener('toggle',()=>{if(details.open&&innerWidth>=700)setTimeout(()=>{try{host.scrollIntoView({block:'nearest',behavior:'smooth'})}catch(_){}},80);if(!details.open){if(running)paused=true;stop();text()}else{draw();text()}});document.addEventListener('visibilitychange',()=>{if(document.hidden&&running){paused=true;stop();text()}});new MutationObserver(text).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});new ResizeObserver(()=>{if(details.open&&(!running||paused))draw()}).observe(canvas);text();draw();
})();
