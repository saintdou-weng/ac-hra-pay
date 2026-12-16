/* Reviewed batch entry for paper and spreadsheet logs. OCR runs in the browser.
   Copy of ac-ga-exp/shared/vrt-log-scan.js (2026-12-16) for HRA-PAY paper forms; only change: options.file. */
(function (g) {
  'use strict';
  const txt = value => String(value ?? '').trim();
  const normalize = value => txt(value).normalize('NFKC').replace(/[០-៩]/g, c => String(c.charCodeAt(0) - 0x17e0));
  const token = value => normalize(value).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
  const esc = value => txt(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pad = n => String(n).padStart(2, '0');

  function date(value) {
    if(typeof value==='number' && value>=20000 && value<80000) {
      return new Date(Date.UTC(1899,11,30)+Math.floor(value)*86400000).toISOString().slice(0,10);
    }
    let s=normalize(value).replace(/\s*([/.-])\s*/g,'$1');
    if(/^\d{6}$/.test(s))s=s.slice(0,2)+'/'+s.slice(2,4)+'/'+s.slice(4);
    if(/^\d{1,2}\s+\d{1,2}\s+\d{2,4}$/.test(s))s=s.replace(/\s+/g,'/');
    const m=s.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?:$|[ T])/);
    const d=s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?:$|[ T])/);
    const a=m?[+m[1],+m[2],+m[3]]:d?[+d[3]+(d[3].length===2?2000:0),+d[2],+d[1]]:null;
    if(!a||a[0]<2000||a[0]>2099)return '';
    const out=a[0]+'-'+pad(a[1])+'-'+pad(a[2]);
    const stamp=new Date(Date.UTC(a[0],a[1]-1,a[2])).toISOString().slice(0,10);
    return stamp===out?out:'';
  }
  function time(value, exact=false) {
    if(typeof value==='number'&&value>=0&&value<1){
      const total=Math.round(value*(exact?86400:1440))%(exact?86400:1440);
      const mins=exact?Math.floor(total/60):total;
      return pad(Math.floor(mins/60))+':'+pad(mins%60)+(exact&&total%60?':'+pad(total%60):'');
    }
    const s=normalize(value);
    const m=s.match(/^(\d{1,2})\s*[:.hH]\s*(\d{2})(?::(\d{2}))?\s*([ap]m)?$/i)||
      s.match(/^(\d{1,2})\s+(\d{2})$/)||s.match(/^(\d{1,2})(\d{2})$/);
    if(!m||+m[2]>59||+m[3]>59||+m[1]>(m[4]?12:23)||m[4]&&+m[1]===0)return '';
    const h=m[4]?(+m[1]%12)+(/^p/i.test(m[4])?12:0):+m[1];
    return pad(h)+':'+m[2]+(exact&&+m[3]?':'+m[3]:'');
  }
  function period(day,mode) {
    const d=new Date(day+'T12:00:00Z');
    const move=n=>new Date(d.valueOf()+n*86400000).toISOString().slice(0,10);
    if(mode==='week'){
      const dow=(d.getUTCDay()+6)%7;return [move(-dow),move(6-dow)];
    }
    if(mode==='month')return [day.slice(0,7)+'-01',new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).toISOString().slice(0,10)];
    if(mode==='year')return [day.slice(0,4)+'-01-01',day.slice(0,4)+'-12-31'];
    return [day,day];
  }
  function fieldsMap(cells,fields) {
    const map={},columns=fields.map(field=>({key:field.key,aliases:field.alias.map(token)}));
    const find=value=>value&&columns.find(f=>f.aliases.includes(value)||
      f.aliases.some(a=>a&&value.startsWith(a)&&f.aliases.includes(value.slice(a.length))));
    for(let i=0;i<cells.length;i++){
      const first=i,current=cells[i],next=cells[i+1],value=token(current.value);
      // Column headers such as "Employee ID" can be two OCR words. Anchor
      // the match at the first word, where the values below the heading start.
      let f;
      if(next&&Number.isFinite(current.right)&&next.x-current.right<=Math.min(next.h,current.h)*1.15){
        f=find(value+token(next.value));
        if(f)i++;
      }
      if(!f)f=find(value);
      if(f&&map[f.key]==null)map[f.key]=first;
    }
    return map;
  }
  function tableRows(lines,options) {
    if(options.parseRows)return options.parseRows(lines,options);
    const fields=options.fields;
    const viable=m=>(m.date!=null||options.dateOptional)&&(options.identities||[]).some(key=>m[key]!=null);
    let header=-1,map={},score=0,lastDate='';
    for(let i=0;i<Math.min(lines.length,35);i++){
      const cand=fieldsMap(lines[i],fields),n=Object.keys(cand).length;
      if(viable(cand)&&n>score){map=cand;score=n;header=i;}
    }
    if(header<0||score<2)return [];
    for(let i=0;i<header;i++){
      const title=lines[i].map(c=>normalize(c.value)).join(' ');
      const found=title.match(/\b\d{4}\s*[-/.]\s*\d{1,2}\s*[-/.]\s*\d{1,2}\b|\b\d{1,2}\s*[-/.]\s*\d{1,2}\s*[-/.]\s*\d{4}\b/);
      if(found&&date(found[0]))lastDate=date(found[0]);
    }
    const cols=Object.entries(map).sort((a,b)=>a[1]-b[1]),headerCells=lines[header];
    const boundaries=headerCells.map((c,i)=>i?Math.min(c.x,(c.x+headerCells[i-1].right)/2):-Infinity);
    const out=[];
    for(const cells of lines.slice(header+1)){
      const repeated=fieldsMap(cells,fields);
      if(Object.keys(repeated).length>=Math.min(3,score))continue;
      const row={};
      for(const [key,index] of cols){
        if(options.positioned){
          row[key]=cells.filter(c=>{const x=c.x;return x>=boundaries[index]&&x<(boundaries[index+1]??Infinity);}).map(c=>c.value).join(' ');
        }else{
          const cell=cells[index];
          row[key]=cell?.value??'';
          if(fields.find(f=>f.key===key)?.type==='text'&&cell?.display!=null&&typeof row[key]==='number')row[key]=cell.display;
        }
      }
      if(date(row.date))lastDate=date(row.date);
      if(!txt(row.date)&&lastDate)row.date=lastDate;
      if((options.identities||[]).some(k=>txt(row[k]))||(options.detailKeys||[]).some(k=>txt(row[k])))out.push(row);
    }
    return out;
  }


  function accessFallback(lines){
    const out=[];
    for(const cells of lines){
      const dIndex=cells.findIndex(c=>date(c.value));
      if(dIndex<0)continue;
      const d=date(cells[dIndex].value);
      const after=cells.slice(dIndex+1);
      const idIndex=after.findIndex(c=>/^\d{4,6}$/.test(normalize(c.value)));
      if(idIndex<0)continue;
      const emp=normalize(after[idIndex].value);
      const name=after.slice(0,idIndex).map(c=>c.value).join(' ');
      const tail=after.slice(idIndex+1);
      const times=tail.map((c,i)=>({i,v:time(c.value)})).filter(c=>c.v);
      if(!times.length)continue;
      // Only use time-like cells to the right of the employee ID.
      const a=times[0],b=times[1];
      out.push({date:d,inDate:d,emp,name,inTime:a.v,outTime:b?.v||'',note:'OCR fallback — review all fields'});
    }
    return out;
  }

  function wordLines(words) {
    const lines=[];
    for(const w of words.slice().sort((a,b)=>a.y-b.y||a.x-b.x)){
      const row=lines.findLast(row=>Math.abs(row.y-w.y)<=Math.max(3,Math.min(row.h,w.h)*0.6));
      if(row)row.words.push(w);
      else lines.push({y:w.y,h:w.h,words:[w]});
    }
    return lines.map(line=>{
      const out=[];
      for(const word of line.words.sort((a,b)=>a.x-b.x)){
        const prev=out.at(-1);
        if(prev&&word.x-prev.right<Math.max(3,0.58*Math.min(word.h,prev.h))){
          prev.value+=' '+word.value;prev.right=Math.max(prev.right,word.right);
        }else out.push({...word});
      }
      return out;
    });
  }

  function plan(rows,existing,key,namespace) {
    const seen=new Map(existing.filter(r=>r&&!r._del&&!r._deleted).map(r=>[key(r),r]).filter(([k])=>k));
    const ids=new Set(existing.filter(Boolean).map(r=>r.id));
    const added=[];
    for(const row of rows){
      const k=key(row);
      if(!k||seen.has(k))continue;
      const id=namespace+hash(k);
      if(ids.has(id))continue;
      const record={...row,id};
      seen.set(k,record);ids.add(id);
      added.push(record);
    }
    return added;
  }
  function hash(value) {
    let a=2166136261,b=2246822507;
    for(const c of value){const n=c.codePointAt(0);a=Math.imul(a^n,16777619);b=Math.imul(b^n,3266489917);}
    return (a>>>0).toString(36)+'-'+(b>>>0).toString(36);
  }

  function within(work,ms,message){
    let timer;
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms);});
    return Promise.race([work,timeout]).finally(()=>clearTimeout(timer));
  }
  const scripts=new Map();
  function script(url,ready) {
    if(ready())return Promise.resolve();
    if(!scripts.has(url))scripts.set(url,within(new Promise((resolve,reject)=>{
      const el=document.createElement('script');el.src=url;el.onload=resolve;el.onerror=()=>reject(Error('Could not load '+url.split('/').pop()));
      document.head.append(el);
    }),18000,'Could not load '+url.split('/').pop()).catch(error=>{scripts.delete(url);throw error;}));
    return scripts.get(url);
  }
  const pdfBase='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  const ocrBase='https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/5.1.0/';
  let workerPromise;
  let scanQueue=Promise.resolve();
  function recognize(image) {
    const run=scanQueue.then(async()=>{
      if(!workerPromise)workerPromise=script(ocrBase+'tesseract.min.js',()=>!!g.Tesseract)
        .then(()=>within(g.Tesseract.createWorker('eng+chi_tra+khm',1,{workerPath:ocrBase+'worker.min.js'}),45000,'OCR model loading timed out'))
        .catch(error=>{workerPromise=null;throw error;});
      const worker=await workerPromise;
      await worker.setParameters({tessedit_pageseg_mode:'11',preserve_interword_spaces:'1'});
      const {data}=await within(worker.recognize(image),45000,'OCR recognition timed out');
      return wordLines((data.words||[]).filter(w=>w.text&&w.bbox).map(w=>({
        value:w.text,x:w.bbox.x0,right:w.bbox.x1,y:(w.bbox.y0+w.bbox.y1)/2,h:w.bbox.y1-w.bbox.y0
      })));
    });
    scanQueue=run.catch(()=>{});
    return run;
  }
  function imageCanvas(file) {
    return new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(file),im=new Image();
      im.onload=()=>{
        URL.revokeObjectURL(url);
        const scale=Math.min(1,2400/Math.max(im.width,im.height)),c=document.createElement('canvas');
        c.width=Math.round(im.width*scale);c.height=Math.round(im.height*scale);
        c.getContext('2d').drawImage(im,0,0,c.width,c.height);resolve(c);
      };
      im.onerror=()=>{URL.revokeObjectURL(url);reject(Error('Unable to decode image'));};im.src=url;
    });
  }
  function rotatedCanvas(canvas,angle) {
    const c=document.createElement('canvas'),swap=Math.abs(angle)%180===90;
    c.width=swap?canvas.height:canvas.width;c.height=swap?canvas.width:canvas.height;
    const ctx=c.getContext('2d');ctx.translate(c.width/2,c.height/2);ctx.rotate(angle*Math.PI/180);
    ctx.drawImage(canvas,-canvas.width/2,-canvas.height/2);return c;
  }
  function previewImage(canvas) {
    const c=document.createElement('canvas'),scale=Math.min(1,1400/Math.max(canvas.width,canvas.height));
    c.width=Math.round(canvas.width*scale);c.height=Math.round(canvas.height*scale);
    c.getContext('2d').drawImage(canvas,0,0,c.width,c.height);
    return c.toDataURL('image/jpeg',0.72);
  }
  function pdfText(items) {
    return wordLines(items.filter(x=>txt(x.str)&&x.transform).map(x=>({
      value:x.str,x:x.transform[4],right:x.transform[4]+x.width,y:-x.transform[5],h:x.height||10
    })));
  }
  /* Smart Scan: shared Gemini backend (gas/vrt-smart-scan.gs). Live since 2026-12-12 (SMART_URL below)
     after the owner deploys it; Tesseract stays the fallback. No key ever reaches the browser. */
  const SMART_URL='https://script.google.com/macros/s/AKfycbwlalSt7n7SD7g5YlZB8MNZ7G3jr_hqC9NVrFxtIde7YW7o1Sr_opopXcHDZRNZrDrZ/exec';
  const smartUrl=()=>{try{return g.VRT_SMART_SCAN_URL||g.localStorage?.getItem('vrt_smart_scan_url')||SMART_URL;}catch(e){return SMART_URL;}};
  let smartHealth=null;
  function smartPost(body,ms){
    const url=smartUrl();
    if(!/^https:\/\/script\.google(usercontent)?\.com\//.test(url))return Promise.reject(Error('not_configured'));
    // text/plain keeps the request simple (no CORS preflight) for Apps Script.
    return within(fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body),redirect:'follow'})
      .then(r=>r.json()),ms,'Smart Scan timed out');
  }
  function smartAvailable(){
    if(!smartUrl())return Promise.resolve(null);
    return smartHealth||(smartHealth=smartPost({action:'health'},12000)
      .then(h=>h&&h.ok&&h.ready?h:null).catch(()=>{smartHealth=null;return null;}));
  }
  function smartImage(canvas){
    const scale=Math.min(1,2000/Math.max(canvas.width,canvas.height));
    const c=document.createElement('canvas');c.width=Math.round(canvas.width*scale);c.height=Math.round(canvas.height*scale);
    c.getContext('2d').drawImage(canvas,0,0,c.width,c.height);
    return c.toDataURL('image/jpeg',0.82).split(',')[1];
  }
  function smartFields(options){
    return options.fields.map(f=>({key:f.key,label:f.label||f.key,
      type:f.options?'option':['date','time','number'].includes(f.type)?f.type:'text',
      options:f.options?f.options.filter(o=>o[0]!=='').map(o=>[o[0],o[1]]):undefined}));
  }
  /* Rows keep the module's own field keys, so prepare/normalize/valid run unchanged.
     _uncertain lists the keys the reader must check; empty means unreadable, never guessed. */
  function smartRows(reply,options){
    const keys=new Set(options.fields.map(f=>f.key));
    return (reply.rows||[]).map(r=>{
      const row={};
      for(const k of keys)row[k]=r.values?.[k]??'';
      const unsure=(r.uncertain||[]).filter(k=>keys.has(k));
      if(reply.mock)for(const k of keys)if(!unsure.includes(k))unsure.push(k);
      if(unsure.length)Object.defineProperty(row,'_uncertain',{value:unsure,enumerable:false,writable:true});
      return row;
    });
  }
  async function smartRead(canvas,options,health){
    const reply=await smartPost({action:'extract',module:options.smartModule||'generic',title:options.title||'',
      hint:options.smartHint||'',fields:smartFields(options),mime:'image/jpeg',data:smartImage(canvas)},180000);
    if(!reply||!reply.ok)throw Error('Smart Scan: '+(reply&&reply.code||'failed'));
    return {rows:smartRows(reply,options),mock:!!reply.mock,note:reply.note||'',model:reply.model||health.model||''};
  }
  function smartLabel(L,res){
    return res.mock?L('測試模式：沒有呼叫 AI，請逐欄填寫。','Test mode: no AI was called. Fill every field.','របៀបសាកល្បង៖ មិនបានហៅ AI ទេ។'):
      L('AI 辨識完成，紅框欄位請逐一確認。','AI read the form. Check every field outlined in red.','AI បានអាន។ សូមពិនិត្យវាលដែលមានស៊ុមក្រហម។');
  }

  async function read(file,options,onPage) {
    if(/\.(xlsx?|xlsm|xlsb|csv)$/i.test(file.name)){
      if(options.loadExcel)await options.loadExcel();
      else await script('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',()=>!!g.XLSX);
      const X=g.XLSX,wb=X.read(await file.arrayBuffer(),{type:'array'});
      return wb.SheetNames.filter(name=>!options.includeSheet||options.includeSheet(name)).map(name=>{
        const sheet=wb.Sheets[name];
        const aoa=X.utils.sheet_to_json(sheet,{header:1,raw:true,defval:'',blankrows:true});
        const origin=X.utils.decode_range(sheet['!ref']||'A1').s;
        const lines=aoa.map((row,i)=>row.map((value,j)=>({value,display:sheet[X.utils.encode_cell({r:i+origin.r,c:j+origin.c})]?.w})));
        return {label:name,rows:tableRows(lines,options),image:''};
      });
    }
    if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){
      await script(pdfBase+'pdf.min.js',()=>!!g.pdfjsLib);
      g.pdfjsLib.GlobalWorkerOptions.workerSrc=pdfBase+'pdf.worker.min.js';
      const task=g.pdfjsLib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false});
      const pdf=await within(task.promise,25000,'PDF reading timed out').catch(error=>{task.destroy().catch(()=>{});throw error;});
      const pages=[];
      try{
        for(let i=1;i<=pdf.numPages;i++){
          onPage?.(i,pdf.numPages);
          const p=await pdf.getPage(i),text=await p.getTextContent();
          let rows=tableRows(pdfText(text.items),{...options,positioned:true});
          const base=p.getViewport({scale:1}),vp=p.getViewport({scale:Math.min(3,2400/Math.max(base.width,base.height))});
          const c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;
          await p.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;
          let error='';
          let smart=null;
          if(!rows.length&&options.smart!==false){const h=await smartAvailable();if(h){try{smart=await smartRead(c,options,h);rows=smart.rows;}catch(e){error=e.message;}}}
          if(!rows.length&&!smart){try{rows=tableRows(await recognize(c),{...options,positioned:true});}catch(e){error=e.message;}}
          pages.push({label:file.name+' · '+i,rows,image:previewImage(c),error,smart});
          p.cleanup();
        }
      }finally{await pdf.destroy();}
      return pages;
    }
    const c=await imageCanvas(file);
    if(options.smart!==false){
      const h=await smartAvailable();
      if(h){
        onPage?.(0,0,'smart');
        try{const smart=await smartRead(c,options,h);return [{label:file.name,rows:smart.rows,image:previewImage(c),error:'',smart}];}
        catch(e){options._smartError=e.message;}
      }
    }
    let best=[],bestCanvas=c,error=options._smartError||'';
    const angles=options.rotatePaper?(c.height>c.width?[90,-90,0,180]:[0,180,90,-90]):[0];
    for(const angle of angles){
      const candidate=angle?rotatedCanvas(c,angle):c;
      try{
        const lines=await recognize(candidate);
        let rows=tableRows(lines,{...options,positioned:true});
        if(options.accessFallback){const fallback=accessFallback(lines);const score=rs=>rs.filter(r=>date(r.date||r.inDate)&&r.emp&&(time(r.inTime)||time(r.outTime))).length;if(score(fallback)>score(rows))rows=fallback;}
        if(rows.length>best.length){best=rows;bestCanvas=candidate;}
        if(rows.length&&(!options.rotatePaper||options.parseRows||rows.filter(r=>date(r.date||r.inDate)&& (r.emp||r.name)&& (time(r.inTime)||time(r.outTime))).length>=Math.max(1,Math.ceil(rows.length*0.6))))break;
      }catch(e){error=e.message;break;}
    }
    return [{label:file.name,rows:best,image:previewImage(bestCanvas),error:best.length?'':error,smartError:options._smartError||''}];
  }

  let staffPromise;
  function staff() {
    return staffPromise||(staffPromise=new Promise(resolve=>{
      try{
        const request=indexedDB.open('psjhr');
        request.onupgradeneeded=()=>request.transaction.abort();
        request.onerror=request.onblocked=()=>resolve(new Map());
        request.onsuccess=()=>{
          const db=request.result;
          try{
            const lookup=db.transaction('kv','readonly').objectStore('kv').get('db_v1');
            lookup.onerror=()=>{db.close();resolve(new Map());};
            lookup.onsuccess=()=>{
              db.close();
              const data=lookup.result||{},out=new Map();
              for(const r of [...(data.emp||[]),...(data.empdet||[])]){
                const id=staffId(r.emp_no);
                if(!id)continue;
                const prev=out.get(id)||{};
                out.set(id,{name:r.name_en||r.name||prev.name||'',dept:r.group||r.dept||prev.dept||''});
              }
              resolve(out);
            };
          }catch(e){db.close();resolve(new Map());}
        };
      }catch(e){resolve(new Map());}
    }));
  }
  function staffId(id){return token(id).replace(/^0+(?=\d)/,'');}

  function pick(capture,accept) {
    return new Promise(resolve=>{
      const input=document.createElement('input');input.type='file';
      input.accept=capture?'image/*':accept||'image/*,.pdf,.xls,.xlsx,.xlsb,.xlsm,.csv';
      if(capture)input.setAttribute('capture','environment');
      input.addEventListener('change',()=>resolve(input.files[0]||null),{once:true});
      input.addEventListener('cancel',()=>resolve(null),{once:true});
      input.click();
    });
  }

  async function open(options,capture) {
    const L=options.L, file=options.file||await pick(capture,options.accept); /* HRA-PAY: hub passes the file it already has */
    if(!file)return;
    if(options.onFile&&await options.onFile(file))return;
    const dialog=document.createElement('dialog');
    dialog.style.cssText='width:min(94vw,850px);max-height:90vh;border:1px solid #aab8ba;border-radius:14px;padding:12px;background:Canvas;color:CanvasText;box-sizing:border-box;z-index:2147483647';
    dialog.setAttribute('aria-label',options.title);
    dialog.innerHTML='<div style="display:flex;justify-content:space-between;gap:8px"><b>'+esc(options.title)+'</b><button type="button" data-close aria-label="'+esc(L('關閉','Close','បិទ'))+'">✕</button></div><p data-status role="status"></p><div data-sheet></div><button type="button" data-save disabled>✓ '+esc(L('確認並儲存','Confirm and save','បញ្ជាក់ និងរក្សាទុក'))+'</button>';
    document.body.append(dialog);dialog.showModal();
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    const status=dialog.querySelector('[data-status]'),host=dialog.querySelector('[data-sheet]'),save=dialog.querySelector('[data-save]');
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    const loading=L('正在讀取表單…','Reading form…','កំពុងអានទម្រង់…');
    status.textContent=loading;
    try{
      const pages=await read(file,options,(i,n,kind)=>{status.textContent=kind==='smart'?L('AI 辨識中…（約 1–2 分鐘，請勿關閉）','AI is reading the form… (about 1–2 minutes, keep this open)','AI កំពុងអាន… (ប្រហែល 1–2 នាទី)'):loading+' '+i+'/'+n;});
      if(!dialog.isConnected)return;
      if(!pages.length)throw Error(L('沒有找到可讀的工作表','No readable sheets','រកមិនឃើញសន្លឹកទិន្នន័យ'));
      status.textContent=L('核對每列的日期、時間和識別資料，刪去不需要的列再儲存。','Review the date, time and identifiers on each row. Remove unwanted rows before saving.','ពិនិត្យកាលបរិច្ឆេទ ម៉ោង និងលេខសម្គាល់ក្នុងជួរនីមួយៗ រួចរក្សាទុក។');
      function addRow(section,row){
        const card=document.createElement('div');card.dataset.row='';
        card.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:6px;padding:8px 0;border-bottom:1px solid #9caab0';
        card.innerHTML=options.fields.filter(f=>!f.hidden).map(f=>{
          const value=row[f.key]??'',list=f.list?.()||[];
          const unsure=(row._uncertain||[]).includes(f.key),hint=unsure&&row._hints&&row._hints[f.key]?'<small data-hint style="display:block;color:#b91c1c;line-height:1.25">⚠ '+esc(row._hints[f.key])+'</small>':'';
          const attr=' data-field="'+esc(f.key)+'" style="display:block;width:100%;box-sizing:border-box;font:inherit'+(unsure?';outline:2px solid #dc2626;outline-offset:1px':'')+'"'+(unsure?' data-uncertain="1" title="'+esc(L('請確認','Please check','សូមពិនិត្យ'))+'"':'');
          if(f.options)return '<label>'+esc(f.label)+'<select'+attr+'>'+[['','—'],...f.options].map(([v,label])=>'<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select>'+hint+'</label>';
          const id='vrt-scan-'+f.key;
          return '<label>'+esc(f.label)+'<input type="'+esc(f.type||'text')+'"'+attr+(f.type==='number'?' step="any"':f.type==='time'&&f.preserveSeconds?' step="1"':'')+(list.length?' list="'+esc(id)+'"':'')+' value="'+esc(value)+'">'+hint+'</label>';
        }).join('')+'<button type="button" data-remove>'+esc(L('刪除此列','Remove row','លុបជួរនេះ'))+'</button>';
        section.querySelector('[data-rows]').append(card);
      }
      const lists=options.fields.filter(f=>f.list).map(f=>'<datalist id="vrt-scan-'+esc(f.key)+'">'+f.list().map(x=>'<option value="'+esc(x)+'"></option>').join('')+'</datalist>');
      host.insertAdjacentHTML('afterbegin',lists.join(''));
      const sections=pages.map((p,i)=>{
        const section=document.createElement('section');section.dataset.page=String(i);
        section.innerHTML='<h3 style="overflow-wrap:anywhere;font-size:14px">'+esc(p.label)+'</h3>'+(p.image?'<details><summary>'+esc(L('檢視原始表單','View original form','មើលទម្រង់ដើម'))+'</summary><img src="'+esc(p.image)+'" alt="" style="max-width:100%"></details>':'')+
          (p.smart?'<p style="color:#b91c1c">'+esc(smartLabel(L,p.smart))+'</p>':'')+(p.smartError&&!p.smart?'<p style="color:#b91c1c">'+esc(L('AI 辨識沒有完成（'+p.smartError+'），下面是手機本機辨識結果，可能缺漏，請逐列核對或重新上傳。','AI reading did not finish ('+p.smartError+'); the rows below come from on-device OCR and may be incomplete. Check each row or upload again.','AI មិនបានអានចប់ ('+p.smartError+')។ សូមពិនិត្យជួរនីមួយៗ ឬផ្ទុកឡើងម្ដងទៀត។'))+'</p>':'')+(p.rows.length?'':'<p>'+esc(L('這頁沒有自動帶出資料。可展開原表逐列補登。','No rows were recognized on this page. Open the original form to enter them.','មិនបានស្គាល់ជួរទិន្នន័យ។ អាចបើកទម្រង់ដើមដើម្បីបញ្ចូល។'))+(p.error?' '+esc(p.error):'')+'</p>')+
          '<div data-rows></div><button type="button" data-add>'+esc(L('＋ 加一列','＋ Add row','＋ បន្ថែមជួរ'))+'</button>';
        host.append(section);
        const rows=p.rows.flatMap(row=>[].concat(options.prepare(row,p)||[]).filter(Boolean).map(r=>{if(row._uncertain&&!r._uncertain)Object.defineProperty(r,'_uncertain',{value:row._uncertain,enumerable:false,writable:true});return r;}));
        (rows.length?rows:[options.blank?.()||{}]).forEach(row=>addRow(section,row));
        return section;
      });
      host.oninput=e=>{const el=e.target.closest('[data-uncertain]');if(el){el.style.outline='';el.removeAttribute('data-uncertain');el.parentElement?.querySelector('[data-hint]')?.remove();}};
      host.onclick=e=>{
        if(e.target.closest('[data-remove]'))e.target.closest('[data-row]').remove();
        if(e.target.closest('[data-add]')){
          const section=e.target.closest('[data-page]'),prior=section.querySelector('[data-row]:last-child');
          const carry=Object.fromEntries((options.carry||[]).map(k=>[k,prior?.querySelector('[data-field="'+k+'"]')?.value]).filter(([,v])=>v));
          addRow(section,{...(options.blank?.()||{}),...carry});
        }
      };
      save.disabled=false;
      let unsureAcked=false;
      save.onclick=async()=>{
        const pending=[...host.querySelectorAll('[data-uncertain]')].filter(el=>el.closest('[data-row]')&&el.value.trim());
        if(pending.length&&!unsureAcked){
          unsureAcked=true;pending[0].scrollIntoView({block:'center'});
          status.textContent=L('還有 '+pending.length+' 個紅框欄位沒改過，請再核對一次；確定無誤再按一次儲存。',pending.length+' outlined fields were not changed. Check them, then press save again.','នៅមានវាល '+pending.length+' ដែលមិនទាន់ពិនិត្យ។ ចុចរក្សាទុកម្តងទៀត។');
          return;
        }
        const batch=[],held=[],cards=[];
        for(const section of sections){
          for(const card of section.querySelectorAll('[data-row]')){
            const draft=Object.fromEntries([...card.querySelectorAll('[data-field]')].map(el=>[el.dataset.field,el.value.trim()]));
            if(options.hasData?!options.hasData(draft):!(options.identities||[]).some(k=>draft[k])&&!(options.detailKeys||[]).some(k=>draft[k]))continue;
            const row=options.normalize(draft);
            if(!options.valid(row)){
              card.style.outline='2px solid #b45309';
              /* partialSave: correct rows are saved now; rows that need checking stay here (12/15 Paul). */
              if(options.partialSave){held.push(card);continue;}
              card.scrollIntoView({block:'center'});
              status.textContent=options.invalid;return;
            }
            card.style.outline='';
            batch.push({row,page:pages[+section.dataset.page]});cards.push(card);
          }
        }
        if(!batch.length){if(held[0])held[0].scrollIntoView({block:'center'});status.textContent=options.invalid;return;}
        save.disabled=true;
        try{
          await options.commit(batch,file.name);
          if(!held.length){dialog.close();return;}
          cards.forEach(c=>c.remove());unsureAcked=false;save.disabled=false;held[0].scrollIntoView({block:'center'});
          status.textContent=L('已儲存 '+batch.length+' 列；還有 '+held.length+' 列（橘框）要核對後再儲存，或刪除。','Saved '+batch.length+' row(s); '+held.length+' row(s) outlined in orange still need checking before saving, or remove them.','បានរក្សាទុក '+batch.length+' ជួរ; នៅសល់ '+held.length+' ជួរត្រូវពិនិត្យ។')+' '+options.invalid;
        }
        catch(e){status.textContent=e.message;save.disabled=false;}
      };
    }catch(e){status.textContent=e.message||String(e);}
  }

  const common={
    date:['Date','日期','記錄日期','កាលបរិច្ឆេទ','ថ្ងៃ'],time:['Time','時間','時刻','ម៉ោង'],
    emp:['Employee ID','Employee No','Emp No','Emp ID','Staff ID','ID','工號','員工編號','លេខកូដ','អត្តលេខ'],
    name:['Name','Full name','Employee name','姓名','名字','ឈ្មោះ','ឈ្មោះបុគ្គលិក'],
    dept:['Dept','Department','Section','部門','組別','ផ្នែក'],
    pass:['Visitor ID','Visitor Card','Pass No','Visitor Pass','Badge','Badge No','訪客證','訪客證號','來賓證號','លេខប័ណ្ណ','ប័ណ្ណភ្ញៀវ'],
    plate:['Plate','Plate No','Vehicle No','Registration','車牌','車牌號','車牌號碼','ស្លាកលេខ','លេខឡាន'],
    reason:['Reason','Purpose','Reason / Purpose','理由','原因','用途','事由','មូលហេតុ','គោលបំណង'],
    note:['Notes','Note','Remark','Remarks','備註','說明','កំណត់ចំណាំ'],
    tin:['Time In','Check In','In Time','Arrival','進入時間','入廠時間','進廠時間','入倉時間','到廠時間','遲到時間','上班時間','ម៉ោងចូល'],
    tout:['Time Out','Check Out','Out Time','Departure','離開時間','出廠時間','離廠時間','出倉時間','下班時間','ម៉ោងចេញ']
  };
  const api={date,time,period,token,hash,plan,tableRows,wordLines,accessFallback,common,open,staff,staffId,
    read,smart:{available:smartAvailable,fields:smartFields,rows:smartRows,url:smartUrl,
      /* readCanvas: one page image in, the module's own rows out (each row may carry _uncertain).
         Used by pages that keep their own review screen, such as PROD BOM, orders and receiving. */
      readCanvas:async(canvas,options)=>{const h=await smartAvailable();if(!h)throw Error('smart_not_ready');return smartRead(canvas,options,h);}}};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else g.VRTLogScan=api;
})(typeof window==='undefined'?globalThis:window);
