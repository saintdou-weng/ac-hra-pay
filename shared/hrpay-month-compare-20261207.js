/* Payroll and meal-fee summary extensions, only reads selected ledger periods. */
(function(){
'use strict';
const monthBefore=m=>{const d=new Date(m+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()-1);return d.toISOString().slice(0,7);};
const ids=rows=>new Set(rows.map(r=>String(r.id||r.empId||'').trim().toUpperCase()).filter(Boolean));
const diff=(a,b)=>[...a].filter(x=>!b.has(x));
const cash=n=>(n<0?'−':'')+'$'+fmt(Math.abs(n));
const signed=n=>(n>=0?'+':'−')+Math.abs(n);
const pct=(a,b)=>b?' ('+((a-b)/b*100).toFixed(1)+'%)':'';
if(location.pathname.endsWith('/payroll.html')){
 const old=buildSummaryTableText;
 buildSummaryTableText=function(which,key){const r=old(which,key);if(r.err||which==='adv'||!r.text||!/^20\d{2}-\d{2}$/.test(key))return r;
 const p=monthBefore(key),cur=STORE[key]||{},prev=STORE[p]||{},a=cur.advanceRecords||[],b=prev.advanceRecords||[],pay=cur.payrollRecords||[],prevPay=prev.payrollRecords||[],ai=ids(a),bi=ids(b),pi=ids(pay),ppi=ids(prevPay);
 const total=rs=>rs.reduce((n,x)=>n+Math.abs(N(x.totalSalary)),0),ded=pay.reduce((n,x)=>n+Math.abs(N(x.advDeduction)),0);
 let out='\n\n<b>📌 預付薪資 Advance Pay · 跨月核對</b>\n'+key+'：'+(a.length?ai.size+' 人 · '+cash(total(a)):'未匯入 / Not available')+'\n'+p+'：'+(b.length?bi.size+' 人 · '+cash(total(b)):'未匯入 / Not available');
 if(a.length&&b.length)out+='\n增減 Change：'+signed(ai.size-bi.size)+' 人 · '+cash(total(a)-total(b))+pct(total(a),total(b));
 let warn=!a.length;
 if(a.length){const id=x=>String(x.id||x.empId||'').trim().toUpperCase(),am=new Map(a.map(x=>[id(x),x])),pm=new Map(pay.map(x=>[id(x),x])),matched=[...ai].filter(x=>pi.has(x)),bad=matched.filter(x=>Math.abs(Math.abs(N(am.get(x).totalSalary))-Math.abs(N(pm.get(x).advDeduction)))>.01),onlyA=diff(ai,pi),onlyP=diff(pi,ai);
 warn=Boolean(bad.length||onlyA.length||onlyP.length||a.length!==ai.size||Math.abs(ded-total(a))>.01);
 out+='\n'+(Math.abs(ded-total(a))>.01?'🟡':'🟢')+' 正式薪資扣回 '+cash(ded)+' / 預付 '+cash(total(a))+' · 差 '+cash(ded-total(a))+'\n'+(bad.length?'🟡':'🟢')+' 同工號比對 '+matched.length+' 人 · 金額差異 '+bad.length+' 人\n'+(onlyA.length||onlyP.length?'🟡':'🟢')+' 只在 Advance '+onlyA.length+' 人；只在 Payroll '+onlyP.length+' 人';
 if(onlyA.length||onlyP.length)out+='\n可能入離職、未領預支或離職結算，須核對人事紀錄，非直接判錯。';if(a.length!==ai.size)out+='\n🟡 Advance 有重複／空白工號';
 }else out+='\n🟡 未取得預付資料，不可確認扣回是否正確。';
 if(prevPay.length)out+='\nPayroll 名單 vs 上月：新出現 '+diff(pi,ppi).length+' 人／未列 '+diff(ppi,pi).length+' 人（非已確認入離職）';
 if(warn){r.text=r.text.replace(/✅ 經計算核對正確 Verified/g,'⚠️ 薪資公式與預支差異需分開核對');if(r.chart)r.chart.foot='⚠️ Advance reconciliation requires review';}r.text+=out;return r;};
}
if(location.pathname.endsWith('/meal_fee.html')){
 function collect(m,parts){const keys=Object.keys(STORE).filter(k=>k.startsWith(m+':')&&(!parts||parts.includes(k.split(':')[1]))).sort(),batches=[],all=[];for(const k of keys){const e=STORE[k],rs=(e.meal?e.meal.rows:e.att?e.att.rows:[])||[];if(!rs.length)continue;batches.push({part:k.split(':')[1],n:ids(rs).size,total:rs.reduce((a,x)=>a+N(x.usd),0),estimate:!e.meal});all.push(...rs);}return {batches,n:ids(all).size,total:all.reduce((a,x)=>a+N(x.usd),0),days:all.reduce((a,x)=>a+(x.days||[]).filter(y=>N(y.present)>0).length,0)};}
 function comparison(m){if(!/^20\d{2}-\d{2}$/.test(m))return '';const p=monthBefore(m),a=collect(m),b=collect(p),complete=x=>['1','2'].every(part=>x.batches.some(z=>z.part===part&&!z.estimate)),describe=(k,x)=>k+'：'+(x.batches.length?x.batches.map(z=>(z.part==='1'?'上半月':'下半月')+' '+z.n+' 人 '+cash(z.total)+(z.estimate?'（估算）':'')).join('；')+'\n去重 '+x.n+' 人 · '+cash(x.total)+' · '+x.days+' 餐日 · 人均 '+cash(x.n?x.total/x.n:0)+(complete(x)?'':' · ⚠ 未結月／估算'):'未匯入 / Not available');
 let t='\n\n<b>📆 全月伙食費比較 Monthly comparison</b>\n'+describe(m,a)+'\n'+describe(p,b);
 if(complete(a)&&complete(b))t+='\n增減 Change：'+signed(a.n-b.n)+' 人 · '+cash(a.total-b.total)+pct(a.total,b.total);
 else{const parts=a.batches.filter(z=>!z.estimate&&b.batches.some(v=>v.part===z.part&&!v.estimate)).map(z=>z.part);if(parts.length){const ac=collect(m,parts),bc=collect(p,parts);t+='\n同半月批次比較 '+parts.join('/')+'：'+signed(ac.n-bc.n)+' 人 · '+cash(ac.total-bc.total)+pct(ac.total,bc.total);}else t+='\n🟡 無相同已匯入批次可比較';}return t;}
 const old=buildTgSummaryTable;buildTgSummaryTable=function(key){const r=old(key);if(r.err||!r.text)return r;if(key==='@scope'){if(UNIT==='month'&&!qs('#sel-dept')?.value&&!qs('#sel-division')?.value)r.text+=comparison(String(mealAnchor()).slice(0,7));}else r.text+=comparison(String(key).slice(0,7));return r;};
}
})();