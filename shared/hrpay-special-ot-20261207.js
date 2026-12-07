/* Special OT: use cash-sheet formula from 2026-12; no historical migration. */
(function(){
'use strict';
const future=r=>Number(r.year)*100+Number(r.month)>=202612;
function tripPerson(r){
 const id=String(r.empId||'').trim(),name=String(r.name||'').normalize('NFKC').toLowerCase().trim(),driver=/\b(driver|chauffeur)\b|អ្នកបើកបរ|បើកឡាន|司機|司机/i.test([r.dept,r.position,r.sourceGroup].join(' '));
 if(id==='5972')return 'tola';
 if(driver&&(/\bsaron\b/.test(name)||(r.saronConfirmed===true&&/\b(sarorn|sarun|saroun)\b/.test(name))))return 'saron';
 return '';
}
function tripRate(r){const who=tripPerson(r);return who==='tola'?22:who==='saron'?50:0;}
function calc(r){
 const d=N(r.escortDays),b=N(r.specialBasic),rate=tripRate(r),n=N(r.normalOtHours),night=N(r.nightOtHours),h=N(r.holidayDays),s=N(r.sundayDays),m=N(r.mealFee);
 if(N(r.holidayHours)>0||[d,b,rate,n,night,h,s,m].some(v=>v<0)||(d>0&&rate<=0)||((n||night||h||s)&&b<=0)||!(d||n||night||h||s||m))return null;
 const trip=d*rate,ot=b/208*(1.5*n+2*night)+b/26*(h+2*s);
 return {trip,ot,meal:m,amount:Math.round((trip+ot+m+1e-9)*10)/10};
}
const oldHours=specialEqHours;specialEqHours=function(r){return future(r)?N(r.normalOtHours)+N(r.nightOtHours)+N(r.holidayHours)+8*(N(r.holidayDays)+N(r.sundayDays)):oldHours(r);};
const oldParse=parseVrtCashSpecialOtSheet;parseVrtCashSpecialOtSheet=function(ws,sn,fn){
 const rows=oldParse(ws,sn,fn);if(!rows||!rows.some(future))return rows;
 const raw=XLSX.utils.sheet_to_json(ws,{header:1,defval:null,raw:true});
 for(const r of rows){if(!future(r))continue;
 let hdr=null;for(let i=0;i<raw.length;i++){const a=raw[i]||[],labels=a.map(v=>String(v||'').trim());const id=labels.findIndex(v=>/^(factory\s*id|id\s*card)$/i.test(v)||/លេខកាត/.test(v)),basic=labels.findIndex(v=>/ប្រាក់ប្រចាំខែ|^basic(?:\s+salary)?$|monthly\s+salary/i.test(v));if(id>=0&&basic>=0){hdr={id,basic,date:labels.findIndex(v=>/^(ot\s*)?dates?$|加班日期|出差日期/i.test(v)),reason:labels.findIndex(v=>/remark|reason|原因|備註/i.test(v))};continue;}
 if(hdr&&String(a[hdr.id]||'').trim()===String(r.empId)){r.specialBasic=N((raw[i+1]||[])[hdr.basic])||N(a[hdr.basic]);if(hdr.date>=0)r.otDates=String(a[hdr.date]||'');if(hdr.reason>=0)r.otReason=String(a[hdr.reason]||'');break;}}
 r.tripRate=tripRate(r);r.sourceCashAmount=N(r.expense);const c=calc(r);if(c)r.expense=c.amount;r.hour=specialEqHours(r);
 }return rows;
};
const oldBase=_otBaseTable;_otBaseTable=function(type,period){
 const result=oldBase(type,period);if(type!=='special'||result.err)return result;
 const dept=qs('#sel-dept')?qs('#sel-dept').value:'',m=period.match(/^(\d{4})(?:-(\d{2})|-(Q[1-4]))?$/);
 if(!m)return result;
 const rr=RECS.filter(r=>r.type==='special'&&future(r)&&String(r.year)===m[1]&&(!m[2]||Number(m[2])===Number(r.month))&&(!m[3]||Math.ceil(Number(r.month)/3)===Number(m[3][1]))&&(!dept||r.dept===dept));
 if(!rr.length)return result;
 let ok=0,bad=0,unknown=0,dates=0;const lines=[];
 for(const r of rr){const c=calc(r),status=!c?'🟡':Math.abs(c.amount-N(r.expense))>.011||r.sourceCashAmount!=null&&Math.abs(c.amount-N(r.sourceCashAmount))>.011?'🔴':'🟢';if(status==='🟢')ok++;else if(status==='🔴')bad++;else unknown++;if(!String(r.otDates||'').trim())dates++;
 if(lines.length<10)lines.push(status+' '+esc(String(r.empId||'')+' '+(r.name||''))+' · '+(c?'OT $'+fmt(c.ot)+' / Trip '+fmt(r.escortDays||0)+'d $'+fmt(c.trip)+' / Meal $'+fmt(c.meal)+' = $'+fmt(c.amount)+(status==='🔴'?' · Excel/record $'+fmt(r.sourceCashAmount??r.expense):''):(!tripRate(r)&&N(r.escortDays)>0?'出差日數非指定司機，請填實際加班 / Enter actual OT':'待確認底薪或費率 / Rate pending'))+'\n'+esc('Dates '+String(r.otDates||'未提供').slice(0,160)+' · Reason '+String(r.otReason||'未提供').slice(0,100)));
 }
 result.text+='\n<b>逐人計算 Formula check</b>\n'+(bad?'🔴':unknown?'🟡':'🟢')+' '+ok+' 相符 / '+bad+' 不符 / '+unknown+' 待確認\n'+(dates?'🟡 '+dates+' 人日期待補\n':'')+lines.join('\n');
 result.specialAuditIncomplete=Boolean(bad||unknown||dates);
 if(result.items)result.items=result.items.map(i=>{const r=rr.find(x=>String(x.empId)===String(i.empId));return r?{...i,otDates:r.otDates||'',otReason:r.otReason||'',tripRate:tripRate(r),remark:'Special OT · '+(r.otDates||'Dates missing')+' · '+(r.otReason||'Reason not provided')}:i;});
 return result;
};
const oldSummary=buildTgSummaryTable;buildTgSummaryTable=function(type,period){const r=oldSummary(type,period);if(r.specialAuditIncomplete){r.text=r.text.replace(/✅ 經計算核對正確 Verified/g,'⚠️ 公式或日期待核對 / Review required');if(r.chart)r.chart.foot='⚠️ Formula / dates require review';}return r;};
const oldEnsure=ensureOtMaint;ensureOtMaint=function(){oldEnsure();const anchor=qs('#om-eq-note');if(!anchor||qs('#om-basic'))return;const box=document.createElement('div');box.className='grid grid-cols-1 sm:grid-cols-2 gap-2 sm:col-span-2';box.innerHTML='<label>Basic pay USD / 底薪<input id="om-basic" type="number" min="0" step="0.01" class="border rounded-lg p-2 w-full"></label><label>Trip USD/day / 指定司機出差費率<input id="om-triprate" type="number" readonly class="border rounded-lg p-2 w-full"></label><label><input id="om-saron" type="checkbox"> Confirm this driver is Saron / 確認此司機為 Saron（姓名拼法有異時）</label><label>OT dates and times / 加班日期時間<textarea id="om-dates" placeholder="YYYY-MM-DD HH:mm–HH:mm" class="border rounded-lg p-2 w-full"></textarea></label><label>Reason / 原因<textarea id="om-reason" class="border rounded-lg p-2 w-full"></textarea></label>';anchor.before(box);for(const id of ['om-period','om-empid','om-name','om-position','om-dept','om-saron']){const el=qs('#'+id);if(el){el.addEventListener('change',()=>otMaintTypeChanged());if(id!=='om-saron')el.addEventListener('input',()=>otMaintTypeChanged());}}};
function editIdentity(){return {empId:qs('#om-empid').value.trim(),name:qs('#om-name').value.trim(),dept:qs('#om-dept').value.trim(),position:qs('#om-position').value.trim(),saronConfirmed:!!qs('#om-saron')?.checked};}
const oldTypeChanged=otMaintTypeChanged;otMaintTypeChanged=function(){oldTypeChanged();const p=qs('#om-period'),sp=qs('#om-type');if(!p||!sp||sp.value!=='special'||p.value<'2026-12')return;const h=N(qs('#om-normalot').value)+N(qs('#om-nightot').value)+N(qs('#om-holiday').value)+8*(N(qs('#om-holidayday').value)+N(qs('#om-sunday').value));qs('#om-hour').value=h;const note=qs('#om-eq-note'),r=editIdentity(),rate=tripRate(r);if(qs('#om-triprate'))qs('#om-triprate').value=rate||'';if(note)note.textContent='OT hours: '+fmt(h)+(rate?' · Trip $'+rate+'/day (specified driver)':' · Regular OT only; enter actual OT hours/days')+(!rate&&N(qs('#om-escort').value)>0?' ⚠ Trip days cannot be converted automatically; enter actual OT components.':'');};
const oldNew=otMaintNew;otMaintNew=function(){oldNew();if(qs('#om-basic')){qs('#om-basic').value='';qs('#om-triprate').value='';qs('#om-saron').checked=false;qs('#om-dates').value='';qs('#om-reason').value='';}};
const oldLoad=otMaintLoad;otMaintLoad=function(){oldLoad();const r=RECS.find(x=>otKey(x)===OT_MAINT_KEY);if(r&&qs('#om-basic')){qs('#om-basic').value=r.specialBasic??'';qs('#om-saron').checked=r.saronConfirmed===true;qs('#om-triprate').value=tripRate(r)||'';qs('#om-dates').value=r.otDates||'';qs('#om-reason').value=r.otReason||'';otMaintTypeChanged();}};
let edit=null;const oldUpsert=otUpsert;otUpsert=function(list,incoming){if(edit)incoming=incoming.map(r=>r.type==='special'&&future(r)?{...r,...edit}:r).map(r=>{if(r.type==='special'&&future(r)){const c=calc(r);return {...r,hour:specialEqHours(r),expense:c?c.amount:r.expense};}return r;});return oldUpsert(list,incoming);};
const oldSave=otMaintSave;otMaintSave=function(){const p=qs('#om-period').value,sp=qs('#om-type').value==='special',old=RECS.find(x=>otKey(x)===OT_MAINT_KEY);if(!sp||p<'2026-12'||!qs('#om-basic'))return oldSave();const ident=editIdentity();edit={specialBasic:N(qs('#om-basic').value),tripRate:tripRate(ident),saronConfirmed:ident.saronConfirmed,otDates:qs('#om-dates').value.trim(),otReason:qs('#om-reason').value.trim(),sourceCashAmount:old?.sourceCashAmount??null};if(edit.specialBasic<0){edit=null;toast('Invalid basic pay / trip rate','error');return;}const temp={...ident,...edit,escortDays:N(qs('#om-escort').value),holidayDays:N(qs('#om-holidayday').value),normalOtHours:N(qs('#om-normalot').value),nightOtHours:N(qs('#om-nightot').value),sundayDays:N(qs('#om-sunday').value),holidayHours:N(qs('#om-holiday').value),mealFee:N(qs('#om-meal').value)};const c=calc(temp);if(c)qs('#om-exp').value=c.amount;try{return oldSave();}finally{edit=null;}};
window.HRPaySpecialOTV20261207={calc,future,tripPerson,tripRate};
})();