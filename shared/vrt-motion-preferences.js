/* Opt-in chart and legacy motion controls for PSJHR, PSJGAS, Audit. No business-data changes. */
(function(){'use strict';
const w=window,d=document,H=d.documentElement,site=location.pathname.split('/')[1].toLowerCase();
if(!['psjhr','psjgas','ac-audit'].includes(site)||w.VRTMotionPreferences)return;
const key=site==='ac-audit'?'ac_audit_home_fx_v1':'vrt_page_motion_'+site,marker=key+'_pause_20261209';
const read=()=>{try{return JSON.parse(localStorage.getItem(key)||'{}')||{}}catch(_){return {}}};
try{if(!localStorage.getItem(marker)){localStorage.setItem(key,JSON.stringify({...read(),on:false}));localStorage.setItem(marker,'1')}}catch(_){}
const enabled=()=>read().on===true&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
let lib=null,base,button=null;const chartPrefs=new WeakMap();
const apply=()=>{const on=enabled();H.dataset.vrtPageMotion=on?'on':'off';if(button){button.textContent='⚙ FX / Charts '+(on?'ON':'OFF');button.setAttribute('aria-pressed',String(on));}
for(const x of d.querySelectorAll('.v14-data-chart')){x.classList.remove('v14-play');if(on&&!d.hidden&&x.getClientRects().length)x.classList.add('v14-play');}
const C=w.Chart;if(C?.defaults){if(lib!==C){lib=C;base=C.defaults.animation;}C.defaults.animation=on?base:false;for(const c of Object.values(C.instances||{})){if(!c||!c.canvas)continue;if(!chartPrefs.has(c))chartPrefs.set(c,c.config?.options?.animation);try{c.stop();if(c.config?.options){const prev=chartPrefs.get(c);if(on){if(prev===undefined)delete c.config.options.animation;else c.config.options.animation=prev;}else c.config.options.animation=false;}c.update('none')}catch(_){}}}};
const save=on=>{try{localStorage.setItem(key,JSON.stringify({...read(),on:!!on}))}catch(_){}apply();w.dispatchEvent(new Event('vrt-motion-change'))};
w.VRTMotionPreferences={enabled,save,apply};
const css=d.createElement('style');css.textContent='html[data-vrt-page-motion=off] .v14-data-chart *{animation:none!important;transition:none!important}html[data-vrt-page-motion=off] :is(.ux-h,.ux-tilt,.ux-spot,.ux-card){transition:none!important;translate:none!important;transform:none!important}html[data-vrt-page-motion=off] .ux-spot{opacity:0!important}';(d.head||H).append(css);
H.dataset.vrtPageMotion=enabled()?'on':'off';
function boot(){if(!button){button=d.createElement('button');button.type='button';button.id='vrt-page-motion';button.style.cssText='border:1px solid #8298ad;border-radius:8px;padding:6px 10px;font:600 12px system-ui;margin:4px;color:inherit;background:transparent';button.onclick=()=>save(!enabled());let host=d.querySelector('header,.topbar,.top,#page,main');(host||d.body).prepend(button)}apply();}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
w.addEventListener('load',apply,{once:true});w.addEventListener('storage',e=>{if(e.key===key)apply()});
})();
