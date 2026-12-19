/* Opt-in navigation ordering. No application actions or data access. */
(function(){
'use strict';
const D=document,H=D.documentElement;
if(!H.hasAttribute('data-vrt-local-menu-order')||H.hasAttribute('data-vrt-menu-order-initialized')||new URLSearchParams(location.search).has('qr'))return;
H.setAttribute('data-vrt-menu-order-initialized','');
const labels={
 sort:['↕ 排序','↕ Order','↕ លំដាប់'],tabs:['分頁','Tabs','ផ្ទាំង'],fx:['✦ 特效','✦ Effects','✦ បែបផែន'],palette:['🎨 調色盤','🎨 Palette','🎨 ពណ៌'],close:['關閉','Close','បិទ'],
 filter:['篩選','Filters','តម្រង'],cards:['統計卡片','Summary cards','កាតសង្ខេប'],photos:['照片','Photos','រូបថត'],charts:['圖表','Charts','ក្រាប'],list:['列表','Lists','បញ្ជី'],
 menu:['選單順序','Menu order','លំដាប់ម៉ឺនុយ'],sections:['區塊順序','Section order','លំដាប់ផ្នែក'],
 locked:['🔒 調整','🔒 Reorder','🔒 រៀបលំដាប់'],lock:['🔓 鎖定順序','🔓 Lock order','🔓 ចាក់សោលំដាប់'],
 reset:['還原預設','Restore default','ស្ដារលំនាំដើម'],up:['上移','Move earlier','ផ្លាស់ទៅមុន'],down:['下移','Move later','ផ្លាស់ទៅក្រោយ'],fixed:['固定最後','Fixed at end','នៅចុងក្រោយ']
};
const memory=new Map(), controllers=new WeakMap();
let dialog,dock,choices,pane,sort,ef,pa,active='';
const preferred=list=>list.map(id=>D.getElementById(id)).find(el=>el&&el.getClientRects().length);
const nativeFx=()=>preferred(['pv-settings','hv-control','sv-settings']);
const nativePalette=()=>typeof window.vrtPalette?.open==='function'?preferred(['vpBtn','tintBtn']):null;
const oldTab=new WeakMap();
function dockOld(el,on){if(!el)return;if(on){if(!oldTab.has(el))oldTab.set(el,el.getAttribute('tabindex'));el.dataset.hraDockedControl='';el.setAttribute('tabindex','-1');}else{el.removeAttribute('data-hra-docked-control');const value=oldTab.get(el);oldTab.delete(el);if(value==null)el.removeAttribute('tabindex');else el.setAttribute('tabindex',value);}}
let queued=false;
const word=k=>labels[k]?.[/^en/i.test(H.lang)?1:/^(km|kh)/i.test(H.lang)?2:0]||k;
const node=(tag,cls,value)=>{const e=D.createElement(tag);if(cls)e.className=cls;if(value)e.textContent=value;return e;};
function read(scope){
 const key='vrt_local_menu_order_v1:'+location.pathname+'|'+scope;
 if(!memory.has(key)){
   let raw;try{raw=JSON.parse(localStorage.getItem(key)||'null')}catch(_){}
   memory.set(key,{key,order:Array.isArray(raw?.order)?raw.order:[],locked:raw?.locked!==false});
 }
 return memory.get(key);
}
function save(s){try{localStorage.setItem(s.key,JSON.stringify({order:s.order,locked:s.locked}))}catch(_){}}
function order(base,s){
 const ids=new Set(base);return [...s.order,...base].filter(k=>ids.delete(k));
}
function moveNodes(host,desired,current){
 if(desired.length!==current.length||desired.every((e,i)=>e===current[i]))return;
 // One temporary anchor preserves the position of the marked run; unmarked controls stay in place.
 const slots=current.map(n=>{const slot=D.createComment('menu order');n.before(slot);return slot;});
 for(const [i,n] of desired.entries())slots[i].after(n);
 for(const slot of slots)slot.remove();
}
function menuLabel(el){return (el.querySelector('.t')||el).textContent.trim();}
function btn(text,fn,opts={}){
 const b=node('button','sec-order-btn',text);b.type='button';b.onclick=fn;
 if(opts.label)b.setAttribute('aria-label',opts.label);
 if(opts.disabled)b.disabled=true;
 return b;
}
function control(host,scope,base,fixed,kind,layout){
 let c=controllers.get(host);
 if(!c||c.scope!==scope){
   c?.root.remove();
   const root=node('div','sec-order-ui');root.setAttribute('role','group');root.dataset.vrtOrderId=scope;
   const panel=node('div','sec-order-panel');
   const toggle=btn('',()=>{const s=read(scope);s.locked=!s.locked;save(s);refresh(c);toggle.focus();});
   root.append(toggle,panel);c={root,panel,toggle,scope};controllers.set(host,c);
 }
 if(!c.root.isConnected)pane.append(c.root);
 Object.assign(c,{base,fixed,kind,layout,host});
 refresh(c);
}
function refresh(c,focus){
 const s=read(c.scope),byId=new Map(c.base.map(x=>[x.id,x]));
 const ids=order([...byId.keys()],s);
 c.layout(ids);
 const signature=JSON.stringify([H.lang,s.locked,ids,c.base.map(x=>x.label),c.fixed.map(x=>x.label)]);
 if(c.signature!==signature){
   c.signature=signature;
   c.root.setAttribute('aria-label',word(c.kind));
   c.toggle.textContent=(s.locked?word(c.kind)+' '+word('locked'):word('lock'));
   c.toggle.setAttribute('aria-expanded',String(!s.locked));
   c.panel.hidden=s.locked;
   c.panel.replaceChildren();
   if(!s.locked){
     for(const [i,id] of ids.entries()){
       const {label}=byId.get(id),r=node('div','sec-order-item');
       r.append(node('span','',label));
       for(const [delta,key,symbol] of [[-1,'up',c.kind==='menu'?'←':'↑'],[1,'down',c.kind==='menu'?'→':'↓']]){
         const b=btn(symbol,()=>{
           if(s.locked)return;
           const next=order([...byId.keys()],s),at=next.indexOf(id),j=at+delta;
           if(at<0||j<0||j>=next.length)return;
           [next[at],next[j]]=[next[j],next[at]];s.order=next;save(s);
           refresh(c,{id,key});
         },{label:word(key)+' '+label,disabled:i+delta<0||i+delta>=ids.length});
         b.dataset.secOrderId=id;b.dataset.secOrderDir=key;r.append(b);
       }
       c.panel.append(r);
     }
     for(const item of c.fixed){const r=node('div','sec-order-item sec-order-fixed');r.append(node('span','',item.label),node('small','',word('fixed')));c.panel.append(r);}
     c.panel.append(btn(word('reset'),()=>{if(s.locked)return;s.order=[];save(s);refresh(c);c.toggle.focus();}));
   }
 }
 if(focus){
   const controls=[...c.panel.querySelectorAll('[data-sec-order-id]')].filter(b=>b.dataset.secOrderId===focus.id&&!b.disabled);
   (controls.find(b=>b.dataset.secOrderDir===focus.key)||controls[0]||c.toggle).focus({preventScroll:true});
 }
}

const originalOrder=new WeakMap(), wiredLegacyTabs=new WeakSet();
function menu(host){
 if(host.closest('form,dialog,[role="dialog"],[data-vrt-no-menu-order]'))return;
 const scope=host.dataset.vrtMenuOrder;
 if(!scope||scope.length>100)return;
 const all=[...host.children].filter(e=>e.matches('button[data-vrt-menu-key],a[data-vrt-menu-key],[role="tab"][tabindex][data-vrt-menu-key]'));
 const unique=new Set(all.map(e=>e.dataset.vrtMenuKey));
 if(unique.size!==all.length||unique.has(''))return;
 for(const tab of all){
   if(tab.matches('button,a')||wiredLegacyTabs.has(tab))continue;
   wiredLegacyTabs.add(tab);
   tab.addEventListener('keydown',e=>{
     if(e.defaultPrevented||e.target!==tab||e.repeat||![' ','Enter'].includes(e.key)||tab.getAttribute('aria-disabled')==='true')return;
     e.preventDefault();tab.click();
   });
 }
 if(originalOrder.get(host)?.scope!==scope)originalOrder.set(host,{scope,keys:[...unique]});
 const rank=new Map(originalOrder.get(host).keys.map((k,i)=>[k,i]));
 const base=all.map(el=>({el,id:el.dataset.vrtMenuKey,label:((el.querySelector('[data-vrt-menu-label]')||el).textContent||el.getAttribute('aria-label')||'').trim(),fixed:el.hasAttribute('data-vrt-menu-fixed')}))
   .sort((a,b)=>(rank.get(a.id)??999)-(rank.get(b.id)??999));
 const movable=base.filter(x=>!x.fixed),fixed=base.filter(x=>x.fixed);
 if(movable.length<2)return;
 const byId=new Map(movable.map(x=>[x.id,x.el]));
 control(host,'nav:'+scope,movable,fixed,'menu',ids=>{
   const current=[...host.children].filter(e=>all.includes(e));
   moveNodes(host,[...ids.map(id=>byId.get(id)),...fixed.map(x=>x.el)],current);
 });
}
function scan(){
 queued=false;
 for(const host of D.querySelectorAll('[data-vrt-menu-order]'))menu(host);
 
 const hosts=[...D.querySelectorAll('[data-vrt-menu-order]')].filter(h=>h.getClientRects().length&& !h.closest('[hidden],[inert]'));
 const cs=hosts.map(h=>controllers.get(h)).filter(Boolean);
 for(const el of pane.children)if(![...D.querySelectorAll('[data-vrt-menu-order]')].some(h=>controllers.get(h)?.root===el))el.remove();
 if(!cs.length){if(dialog.open)dialog.close();dock.hidden=true;D.querySelectorAll('[data-hra-docked-control]').forEach(el=>dockOld(el,false));return;}
 dock.hidden=false;
 const lead=cs[0].host,anchor=lead.closest('nav,.sticky,header')||lead;
 if(dock.nextElementSibling!==anchor)anchor.before(dock);
 if(!cs.some(x=>x.scope===active))active=cs[0].scope;
 const groups=cs.map((x,i)=>[x.scope,(x.host.getAttribute('aria-label')||word('tabs')+' '+(cs.length>1?i+1:'')+' · '+x.base.slice(0,3).map(t=>t.label).join(' / ')).trim()]);
 const sig=JSON.stringify(groups);
 if(choices.dataset.choices!==sig){choices.dataset.choices=sig;choices.replaceChildren(...groups.map(([id,l])=>{const o=node('option','',l);o.value=id;return o;}));}
 choices.value=active;
 for(const el of pane.children)el.hidden=el.dataset.vrtOrderId!==active;
 sort.textContent=word('sort');ef.textContent=word('fx');pa.textContent=word('palette');
 const fx=nativeFx(),palette=nativePalette();
 ef.hidden=!fx;pa.hidden=!palette;
 for(const elem of D.querySelectorAll('[data-hra-docked-control]'))if(elem!==fx&&elem!==palette)dockOld(elem,false);
 if(fx)dockOld(fx,true);if(palette)dockOld(palette,true);
 for(const field of D.querySelectorAll('#hv-settings,#pv-dialog,#sv-dialog'))field.dataset.noswipe='1';
 
}
function queue(){if(queued)return;queued=true;requestAnimationFrame(scan);}
function boot(){
 dock=node('div','hra-reorder-dock');dock.hidden=true;dock.dataset.noswipe='1';
 dialog=node('dialog','hra-reorder-dialog');dialog.dataset.noswipe='1';dialog.setAttribute('aria-label',word('sort'));
 choices=node('select','');choices.setAttribute('aria-label',word('tabs'));choices.onchange=()=>{active=choices.value;queue()};
 pane=node('div','');
 sort=btn(word('sort'),()=>{if(!dialog.open){dialog.showModal();choices.focus()}});
 ef=btn(word('fx'),()=>nativeFx()?.click());
 pa=btn(word('palette'),()=>{if(nativePalette())window.vrtPalette.open(pa)});
 dock.append(ef,sort,pa);
 dialog.append(choices,pane,btn(word('close'),()=>dialog.close()));
 dialog.addEventListener('close',()=>{if(sort.isConnected&&!dock.hidden)sort.focus()});
 D.body.append(dialog);
 D.head.append(node('style','','.hra-reorder-dock{display:flex;flex-wrap:wrap;gap:5px;margin:4px 0;padding-inline:5px}.hra-reorder-dock[hidden],.hra-reorder-dock button[hidden],.hra-reorder-dialog .sec-order-ui[hidden]{display:none!important}[data-hra-docked-control]{position:absolute!important;clip-path:inset(50%)!important;width:1px!important;height:1px!important;min-height:0!important;pointer-events:none!important;overflow:hidden!important}.hra-reorder-dialog{width:min(90vw,460px);max-height:80dvh;overflow:auto;overscroll-behavior:contain;border:1px solid #839aae;border-radius:12px;background:#edf5ff;color:#173044}.hra-reorder-dialog::backdrop{background:#14334866}.hra-reorder-dialog select,.hra-reorder-dock .sec-order-btn,.hra-reorder-dialog .sec-order-btn{min-height:36px;padding:4px 8px;border:1px solid #839aae;border-radius:7px;background:#edf5ff;color:#173044;font:700 13px system-ui}.hra-reorder-dialog select{width:100%;appearance:auto}#hv-settings select,#pv-dialog select,#sv-dialog select{appearance:auto;pointer-events:auto} @media print{.hra-reorder-dock,.hra-reorder-dialog{display:none!important}}'));
 window.addEventListener('storage',event=>{if(event.key?.startsWith('vrt_local_menu_order_v1:')){memory.delete(event.key);queue()}});
 const css=node('style','','.sec-order-ui[data-vrt-order-id]{margin:3px 0;min-width:0;color:var(--ink,#183446)}.sec-order-ui[data-vrt-order-id] .sec-order-panel[hidden]{display:none!important}.sec-order-ui[data-vrt-order-id] .sec-order-panel{box-sizing:border-box;display:grid;gap:4px;max-width:490px;margin-top:5px;padding:6px;border:1px solid #658197;border-radius:8px;background:var(--bg2,#edf5ff);color:var(--ink,#173044)}.sec-order-ui[data-vrt-order-id] .sec-order-item{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:5px;align-items:center;padding:1px 3px}.sec-order-ui[data-vrt-order-id] .sec-order-item>span{overflow-wrap:anywhere}.sec-order-ui[data-vrt-order-id] .sec-order-fixed{grid-template-columns:minmax(0,1fr) auto}.sec-order-ui[data-vrt-order-id] .sec-order-btn{font:700 12px system-ui;padding:4px 8px;min-width:36px;min-height:36px;max-width:100%;color:#173044;background:#eaf0f7;border:1px solid #839aae;border-radius:7px;cursor:pointer}.sec-order-ui[data-vrt-order-id] .sec-order-btn:disabled{opacity:.42;cursor:default}.sec-order-ui[data-vrt-order-id] .sec-order-btn:focus-visible{outline:2px solid #58b2f1;outline-offset:1px}@media print{.sec-order-ui[data-vrt-order-id]{display:none!important}}');
 D.head.append(css);
 new MutationObserver(ms=>{
   if(ms.some(x=>!x.target.closest?.('.sec-order-ui,.hra-reorder-dock,.hra-reorder-dialog')&&(x.type==='attributes'||[...x.addedNodes,...x.removedNodes].some(n=>n.nodeType===1&&!n.matches('.sec-order-ui,.hra-reorder-dock,.hra-reorder-dialog')))))queue();
 }).observe(H,{subtree:true,childList:true,attributes:true,attributeFilter:['lang','hidden','data-vrt-menu-key','data-vrt-menu-fixed','data-vrt-menu-order']});
 queue();
}
if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
