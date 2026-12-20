/* Opt-in HRA homepage layout. Settings are local; data and routing are untouched. */
(()=>{
'use strict';
const d=document,h=d.documentElement;
if(!h.hasAttribute('data-hra-home-orders')||new URLSearchParams(location.search).has('qr'))return;
const word=(z,e,k)=>/^en/i.test(h.lang)?e:/^(km|kh)/i.test(h.lang)?k:z;
const create=(t,s)=>{const x=d.createElement(t);if(s)x.textContent=s;return x};
function btn(cb){const b=create('button');b.type='button';b.onclick=cb;return b}
const line=create('div');line.className='hra-home-order';line.dataset.noswipe='1';
const dialog=create('dialog');dialog.className='hra-home-edit';dialog.dataset.noswipe='1';
const title=create('h2'),pick=create('select'),live=create('p'),bar=create('div'),actions=create('div');
live.setAttribute('aria-live','polite');title.id='hra-home-edit-title';dialog.setAttribute('aria-labelledby',title.id);
const toggle=btn(()=>{if(!dialog.open){render();dialog.show();paintHandles();pick.focus()}});line.append(toggle);
const dirs=[[-1,0,'←'],[1,0,'→'],[0,-1,'↑'],[0,1,'↓']].map(([x,y,c])=>({x,y,b:btn(()=>swap(x,y)),c}));
const reset=btn(()=>{const m=models().find(x=>x.id===pick.selectedOptions[0]?.dataset.group);if(m){set(m,[]);render()}}),close=btn(()=>dialog.close());
for(const a of dirs)bar.append(a.b);actions.append(reset,close);dialog.append(title,pick,bar,actions,live);d.body.append(dialog);
pick.onchange=()=>{live.textContent='';direction()};
dialog.addEventListener('close',()=>{live.textContent='';stop(null);paintHandles();if(toggle.isConnected)toggle.focus()});
const base=new Map();
function models(){return Array.from(d.querySelectorAll('[data-hra-home-grid]')).filter(g=>g.getClientRects().length).map(grid=>{
 const id=grid.dataset.hraHomeGrid,items=Array.from(grid.children).filter(x=>x.hasAttribute('data-hra-home-card')&&x.getClientRects().length);
 return {id,grid,items,key:'vrt_hra_home_order_v1:'+id}
}).filter(m=>m.items.length>1&&new Set(m.items.map(key)).size===m.items.length)}
function key(el){return el.dataset.hraHomeCard}
function label(el){return el.querySelector('.mb-zh,h3,b')?.textContent.trim()||el.textContent.trim()}
function set(m,order){try{localStorage.setItem(m.key,JSON.stringify(order))}catch(_){}}
function apply(m){
 const map=new Map(m.items.map(e=>[key(e),e])),keys=new Set(map.keys());if(!base.has(m.id))base.set(m.id,[...keys]);
 let p=[];try{p=JSON.parse(localStorage.getItem(m.key)||'[]');if(!Array.isArray(p))p=[]}catch(_){}
 const n=[...p,...base.get(m.id),...map.keys()].filter(k=>keys.delete(k)).map(k=>map.get(k));
 if(n.every((e,i)=>e===m.items[i]))return;
 const slots=m.items.map(e=>{const s=d.createComment('home card slot');e.before(s);return s});
 n.forEach((e,i)=>slots[i].after(e));slots.forEach(s=>s.remove());
}
function neighboring(m,id,x,y){
 const e=m?.items.find(e=>key(e)===id);if(!e)return null;
 const p=e.getBoundingClientRect();
 return m.items.map(e=>{const q=e.getBoundingClientRect();return{e,major:x?x*(q.left-p.left):y*(q.top-p.top),minor:x?Math.abs(q.top-p.top):Math.abs(q.left-p.left)}})
 .filter(a=>a.major>4&&(!x||a.minor<6)).sort((a,b)=>a.major-b.major||a.minor-b.minor)[0]?.e||null;
}
function selectModel(){const selected=pick.selectedOptions[0];return [models().find(m=>m.id===selected?.dataset.group),selected?.dataset.key]}
function direction(){const [m,id]=selectModel();for(const a of dirs)a.b.disabled=!neighboring(m,id,a.x,a.y)}
function swap(x,y){
 const [m,id]=selectModel(),other=neighboring(m,id,x,y);if(!other)return;
 const keys=m.items.map(key),i=keys.indexOf(id),j=keys.indexOf(key(other));[keys[i],keys[j]]=[keys[j],keys[i]];set(m,keys);render();
 live.textContent=word('已交換：','Swapped: ','បានប្ដូរ៖ ')+label(other);
}

const layer=create('div');layer.className='hra-home-handles';layer.dataset.noswipe='1';d.body.append(layer);
const handles=new Map();
let drag=null,over=null,raf=0;
function clearOver(){over?.classList.remove('hra-home-drop');over=null}
function target(m,x,y){return m?.items.find(e=>{const r=e.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom})||null}
function currentDrag(){return models().find(m=>m.id===drag?.group)}
function stop(event){
 if(!drag||event&&event.pointerId!==drag.id)return;
 const old=drag,m=currentDrag();drag=null;clearOver();
 const hit=event?.type==='pointerup'&&old.moved?target(m,event.clientX,event.clientY):null;
 if(hit&&key(hit)!==old.key){
  const keys=m.items.map(key),i=keys.indexOf(old.key),j=keys.indexOf(key(hit));
  if(i>=0&&j>=0){[keys[i],keys[j]]=[keys[j],keys[i]];set(m,keys);render();live.textContent=word('已交換：','Swapped: ','បានប្ដូរ៖ ')+label(hit)}
 }
 paintHandles();
}
function paintHandles(){
 const wanted=new Set();
 if(dialog.open)for(const m of models())for(const e of m.items){
  const r=e.getBoundingClientRect(),id=m.id+'|'+key(e);
  if((r.bottom<24||r.top>window.innerHeight-24||r.right<26||r.left>window.innerWidth-26)&&drag?.handle!==handles.get(id))continue;
  wanted.add(id);let b=handles.get(id);
  if(!b){
   b=btn(()=>{if(!drag){pick.value=id;direction();}});b.textContent='⠿';
   b.className='hra-home-drag';b.dataset.noswipe='1';handles.set(id,b);layer.append(b);
   b.onpointerdown=ev=>{if(!dialog.open||drag||ev.button!==0||!ev.isPrimary)return;ev.preventDefault();ev.stopPropagation();drag={group:m.id,key:key(e),id:ev.pointerId,x:ev.clientX,y:ev.clientY,handle:b,moved:false};pick.value=id;direction();try{b.setPointerCapture(ev.pointerId)}catch(_){}};
   b.onpointermove=ev=>{if(drag?.id!==ev.pointerId)return;if(!drag.moved&&Math.hypot(ev.clientX-drag.x,ev.clientY-drag.y)<6)return;drag.moved=true;clearOver();const h=target(currentDrag(),ev.clientX,ev.clientY);if(h&&key(h)!==drag.key){over=h;h.classList.add('hra-home-drop')}};
   b.onlostpointercapture=stop;
  }
  b.style.left=Math.max(0,r.right-34)+'px';b.style.top=Math.max(0,r.top+4)+'px';b.setAttribute('aria-label',word('拖曳交換：','Drag to swap: ','អូសដើម្បីប្ដូរ៖ ')+label(e));
 }
 for(const [id,b] of handles)if(!wanted.has(id)&&b!==drag?.handle){b.remove();handles.delete(id)}
}
window.addEventListener('pointerup',stop,true);window.addEventListener('pointercancel',stop,true);
window.addEventListener('scroll',()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;paintHandles()})},{passive:true,capture:true});
const dcss=create('style','.hra-home-edit[open]{position:static;margin:0 0 8px}.hra-home-edit:not([open]){display:none}.hra-home-handles{position:fixed;inset:0;z-index:40;pointer-events:none}.hra-home-drag{position:absolute;pointer-events:auto;touch-action:none;cursor:grab;user-select:none;width:30px;height:30px;padding:0;border:1px solid #8299ac;border-radius:7px;background:#edf5ff;color:#16364f;font:700 22px system-ui}.hra-home-drop{outline:3px solid #2486cd!important;outline-offset:-3px}@media print{.hra-home-handles{display:none}}');d.head.append(dcss);
let sig='';

function render(){
 const ms=models();ms.forEach(apply);
 const first=ms[0]?.grid;
 if(first){if(dialog.nextElementSibling!==first)first.before(line,dialog);line.hidden=false}else{line.hidden=true;if(dialog.open)dialog.close()}
 const s=word('調整首頁卡片','Arrange home cards','រៀបកាតទំព័រដើម');toggle.textContent='🔒 '+s;title.textContent=s;
 reset.textContent=word('還原這組預設','Reset this group','ស្ដារក្រុមនេះ');close.textContent=word('鎖定順序','Lock order','ចាក់សោលំដាប់');
 pick.setAttribute('aria-label',word('選擇要移動的卡片','Pick a card to move','ជ្រើសកាតដើម្បីផ្លាស់ទី'));
 dirs.forEach((a,i)=>{a.b.textContent=a.c;a.b.setAttribute('aria-label',[word('向左交換','Swap left','ប្ដូរទៅឆ្វេង'),word('向右交換','Swap right','ប្ដូរទៅស្ដាំ'),word('向上交換','Swap up','ប្ដូរឡើងលើ'),word('向下交換','Swap down','ប្ដូរចុះក្រោម')][i])});
 const stay=pick.value,rows=models().flatMap(m=>m.items.map(e=>[m.id,key(e),label(e)])),data=JSON.stringify(rows);
 if(data!==sig){sig=data;pick.replaceChildren(...rows.map(([g,k,l])=>{const o=create('option',l);o.dataset.group=g;o.dataset.key=k;o.value=g+'|'+k;return o}));if([...pick.options].some(o=>o.value===stay))pick.value=stay}
 if(dialog.open)direction();paintHandles();
}
const c=create('style',`.hra-home-order{margin:4px 0;display:flex;justify-content:flex-end}.hra-home-order[hidden]{display:none}.hra-home-order button,.hra-home-edit button,.hra-home-edit select{max-width:100%;min-height:36px;padding:4px 8px;border:1px solid #8299ac;border-radius:7px;font:700 13px system-ui;background:#edf5ff;color:#16364f}.hra-home-edit{width:min(95vw,430px);max-height:min(82dvh,620px);overflow:auto;overscroll-behavior:contain;border:1px solid #8299ac;border-radius:12px;background:#fff;color:#17344d}.hra-home-edit::backdrop{background:#172b4066}.hra-home-edit div{display:flex;flex-wrap:wrap;gap:5px;margin:7px 0}.hra-home-edit select{appearance:auto;width:100%}.hra-home-edit button:disabled{opacity:.4}@media print{.hra-home-order,.hra-home-edit{display:none!important}}`);
d.head.append(c);
let queued=0;function later(){if(!queued)queued=requestAnimationFrame(()=>{queued=0;render()})}
new MutationObserver(records=>{if(records.some(r=>!r.target.closest?.('.hra-home-order,.hra-home-edit')&&(r.target===h||r.target.closest?.('[data-hra-home-grid]')||[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&!n.matches('.hra-home-order,.hra-home-edit')&&(n.matches('[data-hra-home-grid]')||n.querySelector('[data-hra-home-grid]'))))))later()}).observe(h,{subtree:true,childList:true,attributes:true,attributeFilter:['lang','hidden']});
window.addEventListener('resize',later,{passive:true});window.addEventListener('storage',e=>{if(!e.key||e.key.startsWith('vrt_hra_home_order_v1:'))later()});
render();
})();

/* Home section controls are integrated in the existing home-card editor. */
(()=>{const d=document,id='psj-home-3d-layout-loader';if(window.top!==window||d.getElementById(id)||new URLSearchParams(location.search).has('qr'))return;const s=d.createElement('script');s.id=id;s.src='/ac-admin/shared/psj-home-3d-layout-v1.js?v=20261220.1';d.head.append(s);})();
