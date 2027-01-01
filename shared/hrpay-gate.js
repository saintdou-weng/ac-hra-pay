/* DEL-GUARD BEGIN — 人按刪除才要 Paul 核可 v3.0（2027-01-01：加軟刪除墓碑、SEC／Audit／PROD 平台名、核可卡中英＋返回鈕）
 * 共用於 VRT HR、HRA-PAY、HRA Portal、GASCheck、GA-EXP、VRT ERP；原始檔在 psjhr/tools/del-guard.js，各平台貼在第一個載入的 js 最前面。
 * v1.0（11/6）把正常同步也當成刪除、一直私訊 Paul，11/7 停用；v2.0 照 Paul 的規則重做：
 *  1) 只攔「有人按了刪除」：刪除類動作（delete、deleteBatch、warnDelete、img_del、hr_photo_del…）
 *     且在按鍵／確認視窗 8 秒內送出。系統匯入、同步、重新匯入（hr_drop／erp_drop）、整理區塊、自動去重一律不攔。
 *  2) 私訊 Paul 一則：哪個平台哪一頁、誰按的、要刪哪幾筆（姓名／工號／房號／日期），附核可連結（按鈕＋文字連結）。
 *  3) Paul 在 VRT HR 核可頁按 ✅ → 這台裝置自動把那次刪除重送出去；按 ❌ → 雲端保留。
 *  4) 等核可期間，那幾筆的「刪除記號」不會被同步上雲（雲端保留原資料）。
 * v3.0（2027-01-01 Paul：「凡日後要刪除資料都要經過我核准」）：
 *  · 軟刪除也攔：人按刪除後 3 分鐘內，同步上傳裡出現「剛標記（10 分鐘內）的刪除墓碑 _deleted」→ 先從上傳拿掉（雲端保留），私訊 Paul 核可；
 *    核可後下次同步才送出刪除；不核可 → 這台裝置永遠不送這幾筆的刪除（雲端保留）。舊墓碑、系統自動去重（內容重複）、Paul 本人裝置不攔。
 *  · 核可卡：總數先、一行一筆、中英，底部 Dashboard／Main／Portal 按鈕。
 * v2.1（2026-12-01 Paul：PSJHR 一直顯示 80 多個刪除等核可，不知道是什麼）：
 *  · 只有按到「刪除」字樣的按鈕／圖示（刪、Delete、Remove、🗑、✕）或按了確認視窗，才算人按刪除；按其他按鈕後 8 秒內系統自己同步刪除，不再被當成人按的。
 *  · 點下方提示會打開清單：每一筆是哪個平台、誰按的、什麼時候、要刪哪些，可以直接按「打開核可」，或「放棄這個申請」（資料保留不刪）。
 */
(function (g) {
  'use strict';
  if (g.__delGuard) return; g.__delGuard = 3.0;
  var doc = g.document;
  var PSJHR_GAS = 'https://script.google.com/macros/s/AKfycbx9Pdt5vu_AcTHCrlLH4lcVONXS_VoE47SEjDUn7Iv27C2CRgoADRLpalVIJQHWBcqK/exec';
  var PSJHR_KEY = '12345';
  var APPROVE_PAGE = 'https://saintdou-weng.github.io/psjhr/#delok/';
  var path = String(g.location && g.location.pathname || '');
  var PLAT = /ac-gas-sec/i.test(path) ? 'SEC' : /ac-audit/i.test(path) ? 'Audit' : /vrt-prod/i.test(path) ? 'PROD' : /ac-admin/i.test(path) ? 'Admin OS' : /psjgas/i.test(path) ? 'PSJGA' : /ac-hra-pay/i.test(path) ? 'HRA-PAY' : /ac-hra-portal/i.test(path) ? 'HRA Portal' : /ac-gascheck/i.test(path) ? 'GASCheck' : /ac-ga-exp/i.test(path) ? 'GA-EXP' : /psjerp/i.test(path) ? 'VRT ERP' : /psjhr/i.test(path) ? 'VRT HR' : (g.location && g.location.hostname || 'web');
  var PAGE = (path.split('/').pop() || 'index.html') + (g.location && g.location.hash ? g.location.hash.split('?')[0].slice(0, 30) : '');
  var LS = { get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } }, set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} } };
  var realFetch = g.fetch ? g.fetch.bind(g) : null;
  if (!realFetch) return;
  /* v1 留下的待核可紀錄與提示全部清掉 */
  try { ['dg_req_v1', 'dg_man_v1'].forEach(function (k) { localStorage.removeItem(k); }); } catch (_) {}

  /* ---------- 人是不是剛按了東西（按鍵、確認視窗）---------- */
  var lastUser = 0;
  function markUser() { lastUser = Date.now(); }
  var DELWORD = /刪|删|delete|remove|🗑|✕|✖|×|លុប/i;
  function looksDelete(el) { for (var i = 0; el && i < 4; i++, el = el.parentElement) { var t = ((el.getAttribute && (el.getAttribute('title') || el.getAttribute('aria-label') || el.getAttribute('onclick') || el.getAttribute('data-act') || el.getAttribute('data-action'))) || '') + ' ' + (el.tagName === 'BUTTON' || el.tagName === 'A' || (el.getAttribute && el.getAttribute('role') === 'button') ? (el.textContent || '').slice(0, 40) : ''); if (DELWORD.test(t)) return true; } return false; }
  var lastDel = 0;
  function onTap(e) { if (looksDelete(e.target)) { markUser(); lastDel = Date.now(); } }
  if (doc) { doc.addEventListener('click', onTap, true); doc.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && looksDelete(e.target)) markUser(); }, true); doc.addEventListener('touchend', onTap, true); }
  if (typeof g.confirm === 'function') { var rc = g.confirm.bind(g); g.confirm = function (m) { var r = rc(m); if (r) { markUser(); if (DELWORD.test(String(m || ''))) lastDel = Date.now(); } return r; }; }
  function byUser() { return Date.now() - lastUser < 5000; }

  /* ---------- 小工具 ---------- */
  function hash(s) { var h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); }
  function parseBody(b) {
    if (b == null) return {};
    try {
      if (typeof b === 'string') { var s = b.trim(); if (s[0] === '{') return JSON.parse(s); var o = {}; new URLSearchParams(s).forEach(function (v, k) { o[k] = v; }); if (o.payload) { try { return JSON.parse(o.payload); } catch (_) {} } return o; }
      if (typeof URLSearchParams !== 'undefined' && b instanceof URLSearchParams) { var o2 = {}; b.forEach(function (v, k) { o2[k] = v; }); if (o2.payload) { try { return JSON.parse(o2.payload); } catch (_) {} } return o2; }
      if (typeof FormData !== 'undefined' && b instanceof FormData) { var o3 = {}; b.forEach(function (v, k) { if (typeof v === 'string') o3[k] = v; }); if (o3.payload) { try { return JSON.parse(o3.payload); } catch (_) {} } return o3; }
    } catch (_) {}
    return {};
  }
  function queryOf(url) { var o = {}; try { new URL(url, g.location.href).searchParams.forEach(function (v, k) { o[k] = v; }); } catch (_) {} return o; }
  function isGas(url) { return /script\.google(usercontent)?\.com\/macros\//.test(url); }
  function b64(s) { try { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); } catch (_) { return ''; } }
  function nowTxt() { var d = new Date(); function p(n) { return ('0' + n).slice(-2); } return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }

  /* ---------- 只認「刪除類」動作；hr_drop／erp_drop 是重新匯入時的替換，不算 ---------- */
  var USER_DEL = /^(delete|deletebatch|deleterecord|deleterow|tempdelete|warndelete|voidpo|recordarchive|img_del|hr_photo_del|remove|removerecord|purge|wipe)$/i;
  function idsOf(p) {
    var out = [];
    ['id', 'recordId', 'rowId', 'sk', 'key', 'no', 'empId', 'employeeId'].forEach(function (k) { if (p[k] != null && p[k] !== '' && typeof p[k] !== 'object') out.push(String(p[k])); });
    ['ids', 'keys', 'rows', 'items'].forEach(function (k) { var v = p[k]; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (_) { v = v.split(','); } } if (Array.isArray(v)) v.forEach(function (x) { out.push(String(x && typeof x === 'object' ? (x.id || x.key || x.sk || '') : x)); }); });
    return out.filter(Boolean).filter(function (x, i, a) { return a.indexOf(x) === i; });
  }

  /* ---------- 找出要刪的是誰／什麼（從頁面已載入的資料找）---------- */
  var NAME_KEYS = ['name', 'empName', 'employeeName', 'fullName', 'title', 'item', 'itemName', 'location'];
  var ID_KEYS = ['idNo', 'employeeId', 'empId', 'empNo', 'staffId', 'code', 'poNo', 'style'];
  var MORE_KEYS = ['roomNo', 'room', 'department', 'dept', 'type', 'reason', 'amount'];
  var DATE_KEYS = ['date', 'period', 'month', 'issueDate', 'createdAt', 'timestamp'];
  function summarize(r) {
    if (!r || typeof r !== 'object') return '';
    var bits = [];
    function first(keys) { for (var i = 0; i < keys.length; i++) { var v = r[keys[i]]; if (v != null && v !== '' && typeof v !== 'object') return String(v).slice(0, 40); } return ''; }
    var n = first(NAME_KEYS), id = first(ID_KEYS), more = first(MORE_KEYS), dt = first(DATE_KEYS);
    if (n) bits.push(n); if (id && id !== n) bits.push(id); if (more) bits.push(more); if (dt) bits.push(dt.slice(0, 10));
    return bits.join(' · ');
  }
  function findLocal(ids) {
    var want = {}; ids.forEach(function (x) { want[x] = 1; });
    var found = {}, roots = [];
    try { if (g.state && typeof g.state.db === 'function') roots.push(g.state.db()); } catch (_) {}
    ['DB', 'STATE', 'S', 'DATA', 'APP'].forEach(function (k) { try { if (g[k] && typeof g[k] === 'object') roots.push(g[k]); } catch (_) {} });
    var seen = 0;
    roots.forEach(function (root) {
      Object.keys(root).forEach(function (k) {
        var arr = root[k]; if (!Array.isArray(arr)) return;
        for (var i = 0; i < arr.length && seen < 200000; i++, seen++) {
          var r = arr[i]; if (!r || typeof r !== 'object') continue;
          var rid = String(r.id || r._id || r.key || r._k || r.sk || '');
          if (rid && want[rid] && !found[rid]) found[rid] = summarize(r);
        }
      });
    });
    return found;
  }
  /* v2.2 2026-12-01 Paul：「重複的就刪，不是重複的保留；我沒法一個個按核」。
     ① 要刪的那筆跟同一份清單裡另一筆內容一模一樣（不看編號、時間戳）→ 直接刪，不用問。
     ② Paul 自己的裝置（名字是 Paul，或在 PSJHR 核可頁標記過）→ 他自己按的刪除直接生效。
     ③ 其他（不是重複）→ 照舊等 Paul 核可，核可前雲端保留。 */
  var SKIP = /^(id|_id|key|_k|sk|uid|rowid|row|_row|_rev|_v|_ts|ts|createdat|updatedat|syncedat|synced_at|modifiedat|savedat|at|time|timestamp|recordedby|createdby|updatedby|lasteditedby|by|device|_src|src|source|source_file|import_key|_deleted|deleted|_recordkey|_deletedat|deletedat|history|photos?|photourl|_hash|hash)$/i;
  function normV(v) { if (v == null) return ''; if (typeof v === 'object') { try { return JSON.stringify(v); } catch (_) { return ''; } } var t = String(v).trim().toLowerCase().replace(/\s+/g, ' '); if (/^\d{4}[-\/.]\d{1,2}[-\/.]\d{1,2}/.test(t)) t = t.slice(0, 10).replace(/[\/.]/g, '-').replace(/-(\d)(?=-|$)/g, '-0$1'); return t; }
  function fp(r) { var ks = Object.keys(r).filter(function (k) { return !SKIP.test(k) && r[k] !== '' && r[k] != null; }).sort(); if (ks.length < 2) return ''; return ks.map(function (k) { return k.toLowerCase() + '=' + normV(r[k]); }).join('|'); }
  function findRecs(ids) {
    var want = {}; ids.forEach(function (x) { want[x] = 1; });
    var out = {}, roots = [];
    try { if (g.state && typeof g.state.db === 'function') roots.push(g.state.db()); } catch (_) {}
    ['DB', 'STATE', 'S', 'DATA', 'APP'].forEach(function (k) { try { if (g[k] && typeof g[k] === 'object') roots.push(g[k]); } catch (_) {} });
    roots.forEach(function (root) { Object.keys(root).forEach(function (k) { var arr = root[k]; if (!Array.isArray(arr) || arr.length > 200000) return;
      for (var i = 0; i < arr.length; i++) { var r = arr[i]; if (!r || typeof r !== 'object') continue; var rid = String(r.id || r._id || r.key || r._k || r.sk || ''); if (rid && want[rid] && !out[rid]) out[rid] = { rec: r, arr: arr }; } }); });
    return out;
  }
  function isDupOf(rec, arr) { var f = fp(rec); if (!f) return false; var rid = String(rec.id || rec._id || rec.key || rec._k || rec.sk || '');
    for (var i = 0; i < arr.length; i++) { var o = arr[i]; if (!o || o === rec || typeof o !== 'object' || o._deleted === true || o._deleted === 'true' || o.deleted === true) continue; var oid = String(o.id || o._id || o.key || o._k || o.sk || ''); if (oid && oid === rid) continue; if (fp(o) === f) return true; }
    return false; }
  /* 'dup'＝全部都是重複；'keep'＝至少一筆不是重複；'unknown'＝頁面上找不到那幾筆 */
  function dupState(ids) { if (!ids || !ids.length) return 'unknown'; var f = findRecs(ids), seen = 0; for (var i = 0; i < ids.length; i++) { var x = f[ids[i]]; if (!x) continue; seen++; if (!isDupOf(x.rec, x.arr)) return 'keep'; } return seen === ids.length ? 'dup' : 'unknown'; }
  /* v2.3 2026-12-01：申請是在別的平台按的（例如 GASCheck EHS），這一頁找不到那幾筆 → 到同網域各平台存在這台裝置的資料庫裡找，再判斷是不是重複 */
  var XDB = ['ac_gascheck_data_v1', 'ac_sec_data_v1', 'ga_proc_local', 'psjhr'];
  var XCACHE = null;
  function idbAll(name) { return new Promise(function (res) { try { var q = indexedDB.open(name); q.onerror = function () { res([]); }; q.onupgradeneeded = function () { try { q.transaction.abort(); } catch (_) {} res([]); };
    q.onsuccess = function () { var db = q.result, out = []; try { var names = [].slice.call(db.objectStoreNames); if (!names.length) return res([]); var left = names.length; names.forEach(function (st) { var t = db.transaction(st).objectStore(st).getAll(); t.onsuccess = function () { out = out.concat(t.result || []); if (!--left) res(out); }; t.onerror = function () { if (!--left) res(out); }; }); } catch (_) { res(out); } }; } catch (_) { res([]); } }); }
  function arraysIn(v, out, depth) { if (depth > 4 || v == null) return; if (typeof v === 'string') { var t = v.trim(); if (t[0] === '[' || t[0] === '{') { try { arraysIn(JSON.parse(t), out, depth + 1); } catch (_) {} } return; }
    if (Array.isArray(v)) { if (v.length && typeof v[0] === 'object') out.push(v); v.slice(0, 50).forEach(function (x) { if (x && typeof x === 'object' && !Array.isArray(x)) Object.keys(x).forEach(function (k) { if (Array.isArray(x[k]) || typeof x[k] === 'string' && x[k].length > 20) arraysIn(x[k], out, depth + 1); }); }); return; }
    if (typeof v === 'object') Object.keys(v).forEach(function (k) { arraysIn(v[k], out, depth + 1); }); }
  function xArrays() { if (XCACHE) return XCACHE; XCACHE = Promise.all(XDB.map(idbAll)).then(function (all) { var out = []; all.forEach(function (rows) { rows.forEach(function (r) { arraysIn(r, out, 0); }); }); return out; }); setTimeout(function () { XCACHE = null; }, 60000); return XCACHE; }
  function dupStateAsync(ids) { var st = dupState(ids); if (st !== 'unknown' || !ids || !ids.length) return Promise.resolve(st);
    return xArrays().then(function (arrs) { var want = {}; ids.forEach(function (x) { want[x] = 1; }); var found = {};
      arrs.forEach(function (arr) { for (var i = 0; i < arr.length; i++) { var r = arr[i]; if (!r || typeof r !== 'object') continue; var rid = String(r.id || r._id || r.key || r._k || r.sk || ''); if (rid && want[rid] && !found[rid]) found[rid] = { rec: r, arr: arr }; } });
      var seen = 0; for (var j = 0; j < ids.length; j++) { var x = found[ids[j]]; if (!x) continue; seen++; if (x.rec._deleted === true || x.rec._deleted === 'true') continue; if (!isDupOf(x.rec, x.arr)) return 'keep'; }
      return seen === ids.length ? 'dup' : (seen ? 'keep' : 'gone'); }); }
  function isOwner() { if (LS.get('dg_owner', 0) === 1) return true; var w = String(LS.get('dg_who', '') || ''); return /^(paul\b|paul weng|翁聖儒|聖儒|翁)/i.test(w.trim()); }
  var AUTO = LS.get('dg_auto_v1', []);
  function logAuto(kind, c, items) { AUTO.unshift({ at: nowTxt(), kind: kind, plat: PLAT, page: PAGE, a: c.action, n: (c.ids || []).length, w: (items || []).slice(0, 3).join('；').slice(0, 160) }); AUTO = AUTO.slice(0, 200); LS.set('dg_auto_v1', AUTO); }
  function describe(p, ids) {
    var loc = findLocal(ids), lines = [];
    ids.forEach(function (id) { lines.push(loc[id] ? loc[id] : '（編號 ' + id + '）'); });
    if (!ids.length) { var s = summarize(p); lines.push(s || '（沒有帶編號）'); }
    return lines;
  }

  /* ---------- 誰按的：每台裝置第一次刪除時問一次名字 ---------- */
  function who() {
    var w = LS.get('dg_who', '');
    if (!w) { try { w = (g.prompt && g.prompt('刪除要 Paul 核可，請輸入你的名字（之後這台裝置不會再問）\nYour name (asked once on this device):', '') || '').trim(); } catch (_) { w = ''; } if (w) LS.set('dg_who', w); }
    return w || ('未具名裝置 ' + (LS.get('dg_dev', '') || (function () { var d = Math.random().toString(36).slice(2, 6).toUpperCase(); LS.set('dg_dev', d); return d; })()));
  }

  /* ---------- 判斷 ---------- */
  function classify(url, method, p) {
    var a = String(p.action || p.type || p.op || '').trim();
    if (!a || !USER_DEL.test(a)) return null;
    if (!byUser()) return null;                                   // 不是人按的（自動去重、排程、同步）→ 不攔
    var tool = String(p.tool || p.module || p.sheet || '');
    var ids = idsOf(p);
    var sig = hash(PLAT + '|' + a + '|' + tool + '|' + ids.slice().sort().join(',') + '|' + (ids.length ? '' : JSON.stringify(p).slice(0, 300)));
    return { sig: sig, action: a, tool: tool, ids: ids };
  }

  /* ---------- 核可狀態：讀 VRT HR 雲端設定裡 Paul 的決定 ---------- */
  var OK = LS.get('dg_ok_v1', { at: 0, map: {} });
  var refreshing = null;
  function refreshOK(force) {
    if (!force && Date.now() - (OK.at || 0) < 90000) return Promise.resolve(OK.map);
    if (refreshing) return refreshing;
    refreshing = realFetch(PSJHR_GAS + '?k=' + PSJHR_KEY + '&action=hr_get&key=config&offset=0&limit=5', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      var rows = (j && j.rows) || []; var map = {};
      rows.forEach(function (a) { var data = Array.isArray(a) ? a[3] : a && a.data; try { var c = JSON.parse(data || '{}'); if (c && c.delok) map = c.delok; } catch (_) {} });
      OK = { at: Date.now(), map: map }; LS.set('dg_ok_v1', OK); return map;
    }).catch(function () { return OK.map; }).then(function (m) { refreshing = null; settle(); return m; });
    return refreshing;
  }
  /* v2.5 2026-12-01 Paul：「83 個刪除到哪個平台都會出現，按了幾次還在」→ 原因：申請存在同一個網域的本機（所有平台共用），
     別的分頁（舊版、還開著）在記憶體裡還留著舊清單，一存檔又把它寫回來。
     修法：拿掉的申請記在「已處理清單」dg_req_drop_v1，任何分頁存檔、讀檔都會先扣掉；其他分頁改了會即時同步；
     2026-12-02 以前留下的舊申請一律拿掉（資料保留），因為 Paul 已經按過放棄。 */
  var DROP = LS.get('dg_req_drop_v1', {});
  var PURGE_BEFORE = 1796144400000; /* 2026-12-02 00:00 柬埔寨時間 */
  function dropSig(k) { DROP[k] = Date.now(); }
  function cleanDrop() { var cut = Date.now() - 45 * 864e5; Object.keys(DROP).forEach(function (k) { if (DROP[k] < cut) delete DROP[k]; }); }
  function readReq() { var r = LS.get('dg_req_v2', {}) || {}, d = LS.get('dg_req_drop_v1', {}) || {}; Object.keys(d).forEach(function (k) { DROP[k] = Math.max(DROP[k] || 0, d[k]); });
    Object.keys(r).forEach(function (k) { if (DROP[k] || !r[k] || (r[k].at || 0) < PURGE_BEFORE) { if (r[k] && !DROP[k]) DROP[k] = Date.now(); delete r[k]; } }); return r; }
  var REQ = readReq();   // sig → {at, ids, tool, action, url, method, body, who, items}
  function saveReq() { var cut = Date.now() - 30 * 864e5, cur = LS.get('dg_req_v2', {}) || {};
    /* 本頁拿掉的 → 記進已處理；別的分頁新加的 → 合併進來 */
    Object.keys(LAST).forEach(function (k) { if (!REQ[k]) dropSig(k); });
    Object.keys(cur).forEach(function (k) { if (!REQ[k] && !LAST[k] && !DROP[k] && cur[k]) REQ[k] = cur[k]; });
    Object.keys(REQ).forEach(function (k) { if ((REQ[k].at || 0) < cut || (REQ[k].at || 0) < PURGE_BEFORE || DROP[k]) delete REQ[k]; });
    cleanDrop(); LS.set('dg_req_drop_v1', DROP); LS.set('dg_req_v2', REQ); snap(); }
  var LAST = {}; function snap() { LAST = {}; Object.keys(REQ).forEach(function (k) { LAST[k] = 1; }); } snap();
  if (Object.keys(LS.get('dg_req_v2', {}) || {}).length !== Object.keys(REQ).length) { LS.set('dg_req_drop_v1', DROP); LS.set('dg_req_v2', REQ); }
  try { g.addEventListener('storage', function (e) { if (e.key === 'dg_req_v2' || e.key === 'dg_req_drop_v1') { REQ = readReq(); snap(); try { banner(); } catch (_) {} } }); } catch (_) {}
  function pendingIds() { var s = {}; Object.keys(REQ).forEach(function (k) { var d = OK.map[k]; if (d && d.st === 'ok') return; (REQ[k].ids || []).forEach(function (id) { s[id] = 1; }); }); return s; }

  /* 核可了 → 把當時那次刪除重送；不核可 → 留著（刪除記號一直不上雲） */
  function settle() {
    Object.keys(REQ).forEach(function (sig) {
      var r = REQ[sig], d = OK.map[sig];
      if (r.kind === 'tomb') { if (d && d.st === 'ok') { (r.ids || []).forEach(function (k) { SENT[(r.tool || '') + '|' + k] = Date.now(); }); saveTomb(); delete REQ[sig]; saveReq(); } else if (d && d.st === 'no') { keepTomb(r); delete REQ[sig]; saveReq(); } return; }
      if (!d || d.st !== 'ok' || r.replayed) return;
      r.replayed = Date.now(); saveReq();
      var init = { method: r.method || 'POST', redirect: 'follow' }; if (r.body != null && init.method !== 'GET') { init.body = r.body; init.headers = { 'Content-Type': r.ct || 'text/plain;charset=utf-8' }; }
      realFetch(r.url, init).then(function () { delete REQ[sig]; saveReq(); banner(); }).catch(function () { r.replayed = 0; saveReq(); });
    });
    banner();
  }

  /* v3.0 核可卡：總數先、一行一筆、中英；底部 Dashboard／Main／Portal */
  function homeOf() { try { var seg = (g.location.pathname.split('/').filter(Boolean)[0] || ''); return g.location.origin + '/' + (seg ? seg + '/' : ''); } catch (_) { return APPROVE_PAGE; } }
  function sendCard(o) {
    var items = o.items || [], n = items.length;
    var text = '🗑 刪除申請｜Delete request（待你核可 Pending）\n' +
      '━━━━━━━━━━\n' +
      '共 ' + n + ' 筆 Total ' + n + ' item' + (n === 1 ? '' : 's') + ' · ' + PLAT + '\n' +
      '頁面 Page：' + PAGE + (o.tool ? ' · ' + o.tool : '') + '\n' +
      '誰按的 By：' + o.by + '　時間 Time：' + o.at + '\n' +
      '━━━━━━━━━━\n' +
      items.slice(0, 15).map(function (x, i) { return (i + 1) + '. ' + x; }).join('\n') + (n > 15 ? '\n…另 ' + (n - 15) + ' 筆 (+' + (n - 15) + ' more)' : '') +
      '\n\n🟢 核可前雲端資料保留不動 Cloud data is kept until you approve.\n' + (o.soft ? '核可後下次同步才刪除 Deleted at the next sync after approval.' : '核可後自動刪除 Deleted automatically after approval.');
    var page = ''; try { page = g.location.origin + g.location.pathname; } catch (_) {}
    realFetch(PSJHR_GAS, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ api: 'psjhr', k: PSJHR_KEY, action: 'hr_tg', to: 'paul', text: text,
      buttons: [[['✅／❌ 核可 Approve', o.link]], [['Dashboard', APPROVE_PAGE.replace(/\/$/, '')], ['Main', page || homeOf()], ['Portal', homeOf()]]] }) }).catch(function () {});
  }

  function ask(c, url, method, body) {
    var items = describe(c.p || {}, c.ids), by = who(), at = nowTxt();
    var sb = null, ct = 'text/plain;charset=utf-8';
    if (typeof body === 'string') sb = body;
    else if (body != null && typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) { sb = body.toString(); ct = 'application/x-www-form-urlencoded'; }
    else if (body != null && typeof FormData !== 'undefined' && body instanceof FormData) { var u = new URLSearchParams(); body.forEach(function (v, k) { if (typeof v === 'string') u.append(k, v); }); sb = u.toString(); ct = 'application/x-www-form-urlencoded'; }
    else if (body != null) sb = JSON.stringify(c.p);
    var w = by + ' 要刪 ' + items.length + ' 筆：' + items.slice(0, 4).join('；') + (items.length > 4 ? '…' : '');
    var info = { sig: c.sig, p: PLAT, pg: PAGE, a: c.action, t: c.tool, w: w.slice(0, 200), at: at };
    var link = APPROVE_PAGE + b64(JSON.stringify(info));
    REQ[c.sig] = { at: Date.now(), ids: c.ids, tool: c.tool, action: c.action, url: url, method: method, body: sb, ct: ct, who: by, items: items, plat: PLAT, page: PAGE, link: link };
    saveReq();
    sendCard({ items: items, by: by, at: at, tool: c.tool, link: link, soft: false });
    try { (g.toast || g.showToast || function (m) { console.warn(m); })('🗑 已送 Paul 核可，核可後自動刪除；核可前雲端保留'); } catch (_) {}
  }
  function fakeResponse(c, st) {
    var msg = st === 'no' ? 'Paul 不核可刪除，雲端資料保留' : '刪除要 Paul 核可（已私訊），核可後自動刪除；核可前雲端保留';
    var body = JSON.stringify({ ok: false, success: false, pendingApproval: true, approval: st || 'pending', error: msg, message: msg, msg: msg, sig: c.sig });
    try { return new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } }); } catch (_) { return { ok: true, status: 200, json: function () { return Promise.resolve(JSON.parse(body)); }, text: function () { return Promise.resolve(body); } }; }
  }

  /* ---------- v3.0 軟刪除（墓碑 _deleted）：人剛按刪除 → 先不上雲，等 Paul 核可 ---------- */
  function tk(r) { return String(r && (r._recordKey || r.id || r._id || r.key || r._k || r.sk) || ''); }
  function isTomb(r) { return !!(r && (r._deleted === true || r._deleted === 'true' || r.deleted === true)); }
  function tombAt(r) { var v = r && (r._deletedAt || r.deletedAt || r.updatedAt || r._ts || r.ts); var t = typeof v === 'number' ? v : Date.parse(v || ''); return isFinite(t) ? t : 0; }
  var SENT = LS.get('dg_tomb_sent_v1', {}), KEEP = LS.get('dg_tomb_keep_v1', {});
  function saveTomb() { var cut = Date.now() - 60 * 864e5, ks = Object.keys(SENT); if (ks.length > 6000) ks.sort(function (a, b) { return SENT[a] - SENT[b]; }).slice(0, ks.length - 5000).forEach(function (k) { delete SENT[k]; });
    Object.keys(SENT).forEach(function (k) { if (SENT[k] < cut) delete SENT[k]; }); LS.set('dg_tomb_sent_v1', SENT); LS.set('dg_tomb_keep_v1', KEEP); }
  function arraysOf(p) { var out = []; function f(b) { if (!b || typeof b !== 'object') return; ['records', 'rows', 'items'].forEach(function (k) { if (Array.isArray(b[k])) out.push(b[k]); }); }
    if (Array.isArray(p.buckets)) p.buckets.forEach(f); f(p); return out; }
  function tombIsDup(t, arrs) { var f = fp(t); if (!f) return false; for (var a = 0; a < arrs.length; a++) for (var i = 0; i < arrs[a].length; i++) { var o = arrs[a][i]; if (!o || o === t || isTomb(o)) continue; if (fp(o) === f) return true; } return false; }
  function watchTombs(p) {
    var tool = String(p.tool || p.module || p.sheet || ''), arrs = arraysOf(p), fresh = [], now = Date.now(), pend = pendingIds();
    arrs.forEach(function (arr) { arr.forEach(function (r) { if (!isTomb(r)) return; var k = tk(r); if (!k || pend[k] || KEEP[k] || SENT[tool + '|' + k]) return; fresh.push(r); }); });
    if (!fresh.length) return;
    var userDel = now - lastDel < 180000 && !isOwner(), ask = [];
    fresh.forEach(function (r) { var k = tk(r), t = tombAt(r);
      if (userDel && t && now - t < 600000 && !tombIsDup(r, arrs)) ask.push(r); else SENT[tool + '|' + k] = now; });
    saveTomb();
    if (!ask.length) return;
    var ids = ask.map(tk), items = ask.map(function (r) { return summarize(r) || ('（編號 ' + tk(r) + '）'); });
    var sig = hash(PLAT + '|tomb|' + tool + '|' + ids.slice().sort().join(','));
    if (REQ[sig]) return;
    var by = who(), at = nowTxt(), w = by + ' 要刪 ' + items.length + ' 筆：' + items.slice(0, 4).join('；');
    var link = APPROVE_PAGE + b64(JSON.stringify({ sig: sig, p: PLAT, pg: PAGE, a: 'softDelete', t: tool, w: w.slice(0, 200), at: at }));
    REQ[sig] = { at: now, ids: ids, tool: tool, action: 'softDelete', kind: 'tomb', who: by, items: items, plat: PLAT, page: PAGE, link: link };
    saveReq();
    sendCard({ items: items, by: by, at: at, tool: tool, link: link, soft: true });
    try { (g.toast || g.showToast || function (m) { console.warn(m); })('🗑 刪除已送 Paul 核可；核可前雲端資料保留 · Sent to Paul for approval'); } catch (_) {}
    setTimeout(banner, 50);
  }
  function keepTomb(r) { (r.ids || []).forEach(function (k) { KEEP[k] = Date.now(); }); saveTomb(); }

  /* ---------- 等核可期間：同步上傳時，把那幾筆的刪除記號先拿掉（雲端保留原資料）---------- */
  function stripPending(p) {
    var pend = pendingIds(); Object.keys(KEEP).forEach(function (k) { pend[k] = 1; }); if (!Object.keys(pend).length) return null;
    var changed = false;
    function fix(b) {
      if (!b || typeof b !== 'object') return;
      ['records', 'rows', 'items'].forEach(function (k) {
        if (!Array.isArray(b[k])) return;
        var keep = b[k].filter(function (r) { var del = r && (r._deleted === true || r._deleted === 'true' || r.deleted === true); var id = r && String(r.id || r._id || r.key || r._k || ''); return !(del && (pend[id] || pend[tk(r)])); });
        if (keep.length !== b[k].length) { b[k] = keep; changed = true; if (b.count != null) b.count = keep.length; }
      });
    }
    if (Array.isArray(p.buckets)) p.buckets.forEach(fix); else fix(p);
    return changed ? p : null;
  }

  /* ---------- 畫面提示（只算真的有人按刪除、還沒核可的）---------- */
  function banner() {
    if (!doc || !doc.body) return;
    var pend = Object.keys(REQ).filter(function (k) { var d = OK.map[k]; return !d || d.st !== 'ok'; });
    var el = doc.getElementById('dg-banner');
    if (!pend.length) { if (el) el.remove(); return; }
    if (!el) { el = doc.createElement('div'); el.id = 'dg-banner'; el.style.cssText = 'position:fixed;left:8px;bottom:62px;z-index:2147482999;max-width:min(520px,calc(100vw - 16px));background:#fff7ed;color:#7c2d12;border:1px solid #fdba74;border-radius:12px;padding:8px 10px;font:13px/1.4 system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.15)'; doc.body.appendChild(el); el.onclick = function () { el.style.display = 'none'; setTimeout(function () { el.style.display = ''; }, 600000); }; }
    var no = pend.filter(function (k) { return OK.map[k] && OK.map[k].st === 'no'; }).length;
    el.textContent = '🗑 ' + (pend.length - no) + ' 個刪除等 Paul 核可（核可前雲端保留）' + (no ? '；' + no + ' 個 Paul 不核可' : '') + '（點一下看是哪些）';
    el.onclick = function (ev) { ev.stopPropagation(); listPanel(); };
  }

  /* ---------- 清單：這台裝置等核可的刪除 ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function listPanel() {
    var old = doc.getElementById('dg-list'); if (old) { old.remove(); return; }
    var keys = Object.keys(REQ).sort(function (a, b) { return (REQ[b].at || 0) - (REQ[a].at || 0); });
    var box = doc.createElement('div'); box.id = 'dg-list';
    box.style.cssText = 'position:fixed;inset:8% 8px auto 8px;max-height:80vh;overflow:auto;z-index:2147483000;background:#fff;color:#1f2937;border:1px solid #fdba74;border-radius:14px;padding:10px 12px;font:13px/1.45 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.25)';
    var h = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px"><b>🗑 這台裝置等 Paul 核可的刪除（' + keys.length + '）<small style="font-weight:400;color:#94a3b8"> v3.0</small></b><button data-x style="border:0;background:#f1f5f9;border-radius:8px;padding:4px 10px">✕</button></div>' +
      '<div style="color:#64748b;font-size:12px;margin-bottom:8px">重複的資料會自動刪；不是重複的才等 Paul 核可，核可前雲端資料都還在。「放棄」＝不刪了，只是把這個申請從這台裝置拿掉。</div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px"><button data-sweep style="border:0;background:#0f766e;color:#fff;border-radius:8px;padding:4px 10px">🧹 重複的刪、其餘保留</button><button data-dropall style="border:1px solid #e2e8f0;background:#fff;border-radius:8px;padding:4px 10px">全部放棄（資料保留）</button></div>';
    keys.forEach(function (k) { var r = REQ[k], d = OK.map[k]; var st = d && d.st === 'ok' ? '✅ 已核可' : d && d.st === 'no' ? '❌ 不核可' : '⏳ 等核可';
      var dt = new Date(r.at || 0); var when = dt.getFullYear() ? (dt.getMonth() + 1) + '/' + dt.getDate() + ' ' + String(dt.getHours()).padStart(2, '0') + ':' + String(dt.getMinutes()).padStart(2, '0') : '';
      var link = r.link || (APPROVE_PAGE + b64(JSON.stringify({ sig: k, p: r.plat || PLAT, pg: r.page || '', a: r.action, t: r.tool, w: ((r.who || '') + ' 要刪 ' + (r.items || []).length + ' 筆：' + (r.items || []).slice(0, 4).join('；')).slice(0, 200), at: when })));
      h += '<div style="border-top:1px solid #f1f5f9;padding:6px 0"><div><b>' + esc(r.plat || PLAT) + '</b> · ' + esc(r.page || r.tool || '') + ' · ' + esc(when) + ' · ' + esc(r.who || '') + ' · ' + st + '</div>' +
        '<div style="color:#475569">' + esc(r.action) + '：' + esc((r.items || []).slice(0, 5).join('；') || (r.ids || []).slice(0, 5).join('、')) + ((r.items || r.ids || []).length > 5 ? '…共 ' + (r.items || r.ids).length + ' 筆' : '') + '</div>' +
        '<div style="display:flex;gap:6px;margin-top:4px"><a href="' + esc(link) + '" target="_blank" rel="noopener" style="background:#0f766e;color:#fff;border-radius:8px;padding:3px 10px;text-decoration:none">✅／❌ 打開核可</a><button data-drop="' + esc(k) + '" style="border:1px solid #e2e8f0;background:#fff;border-radius:8px;padding:3px 10px">放棄這個申請（資料保留）</button></div></div>'; });
    box.innerHTML = h; doc.body.appendChild(box);
    box.addEventListener('click', function (e) { if (e.target.closest('[data-x]')) { box.remove(); return; } if (e.target.closest('[data-sweep]')) { var bt = e.target.closest('[data-sweep]'); bt.disabled = true; bt.textContent = '⏳ 判斷中…'; cleanAll().then(function (n) { box.remove(); banner(); try { (g.toast || g.showToast || function (m) { alert(m); })('🧹 已處理：重複刪除 ' + n.dup + ' 筆、不是重複（資料保留）' + n.keep + ' 筆'); } catch (_) {} }); return; }
      if (e.target.closest('[data-dropall]')) { Object.keys(REQ).forEach(function (k) { if (REQ[k] && REQ[k].kind === 'tomb') keepTomb(REQ[k]); delete REQ[k]; }); saveReq(); banner(); box.remove(); return; }
      var b = e.target.closest('[data-drop]'); if (b) { var dk = b.getAttribute('data-drop'); if (REQ[dk] && REQ[dk].kind === 'tomb') keepTomb(REQ[dk]); delete REQ[dk]; saveReq(); banner(); box.remove(); listPanel(); } });
  }

  /* ---------- 攔截 fetch ---------- */
  g.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!isGas(url) || url.indexOf(PSJHR_GAS) === 0 && !/hr_photo_del/.test(String(init && init.body || ''))) return realFetch(input, init);
    var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    var body = init && init.body;
    var p = Object.assign({}, queryOf(url), method === 'GET' ? {} : parseBody(body));
    var c = null; try { c = classify(url, method, p); } catch (_) { c = null; }
    if (!c) {
      /* 同步上傳：拿掉等核可那幾筆的刪除記號 */
      if (method !== 'GET' && typeof body === 'string' && /"_deleted"\s*:\s*(true|"true")/.test(body)) {
        try { watchTombs(p); } catch (_) {}
        try { var np = stripPending(p); if (np) init = Object.assign({}, init, { body: JSON.stringify(np) }); } catch (_) {}
      }
      return realFetch(input, init);
    }
    c.p = p;
    var ds = 'unknown'; try { ds = dupState(c.ids); } catch (_) {}
    if (ds === 'dup' || isOwner()) {
      try { logAuto(ds === 'dup' ? '重複自動刪' : 'Paul 本人刪', c, describe(p, c.ids)); } catch (_) {}
      return realFetch(input, init).then(function (res) { if (REQ[c.sig]) { delete REQ[c.sig]; saveReq(); banner(); } return res; });
    }
    return refreshOK(false).then(function (map) {
      var d = map[c.sig];
      if (d && d.st === 'ok') return realFetch(input, init).then(function (res) { delete REQ[c.sig]; saveReq(); banner(); return res; });
      if (!(d && d.st === 'no') && !REQ[c.sig]) ask(c, url, method, body);
      setTimeout(banner, 50);
      return fakeResponse(c, d && d.st);
    });
  };

  /* 只有這台裝置真的有等核可的刪除，才去讀 Paul 的決定（平常不多打任何請求） */
  function replay(sig) { var r = REQ[sig]; if (!r || r.replayed) return; r.replayed = Date.now(); saveReq();
    var init = { method: r.method || 'POST', redirect: 'follow' }; if (r.body != null && init.method !== 'GET') { init.body = r.body; init.headers = { 'Content-Type': r.ct || 'text/plain;charset=utf-8' }; }
    realFetch(r.url, init).then(function () { delete REQ[sig]; saveReq(); banner(); }).catch(function () { if (REQ[sig]) { REQ[sig].replayed = 0; saveReq(); } }); }
  /* 舊的待核可：重複的直接刪；Paul 本人裝置上「不是重複」的申請＝誤抓，拿掉申請、資料保留；同一筆重複申請只留一個 */
  function sweep() {
    var own = isOwner(), seenKey = {}, done = 0;
    Object.keys(REQ).sort(function (a, b) { return (REQ[b].at || 0) - (REQ[a].at || 0); }).forEach(function (sig) {
      var r = REQ[sig]; if (!r || r.replayed || r.kind === 'tomb') return; var d = OK.map[sig]; if (d && d.st === 'ok') return;
      var k = (r.plat || '') + '|' + r.action + '|' + (r.tool || '') + '|' + (r.ids || []).slice().sort().join(',');
      if ((r.ids || []).length && seenKey[k]) { delete REQ[sig]; done++; return; } seenKey[k] = 1;
      var st = 'unknown'; try { st = dupState(r.ids || []); } catch (_) {}
      if (st === 'unknown' && (r.ids || []).length) { dupStateAsync(r.ids).then(function (s2) { if (!REQ[sig]) return; if (s2 === 'dup') { logAuto('重複自動刪（舊申請）', r, r.items); replay(sig); } else if (own || s2 === 'gone') { delete REQ[sig]; saveReq(); banner(); } }); return; }
      if (st === 'dup') { logAuto('重複自動刪（舊申請）', r, r.items); replay(sig); done++; }
      else if (own) { logAuto(st === 'keep' ? '不是重複→保留（舊申請拿掉）' : '判斷不了是否重複→保留資料（舊申請拿掉）', r, r.items); delete REQ[sig]; done++; }
      else if (d && d.st === 'no') { delete REQ[sig]; done++; }
    });
    if (done) { saveReq(); banner(); }
    return done;
  }
  /* 一次處理全部：重複→刪；不是重複、或資料已經不在→拿掉申請（資料保留）；同一筆的重複申請合併 */
  /* v2.4：重複的刪除在背景送出；申請先從清單拿掉，畫面上的訊息立刻消失（送不出去會記在 dg_auto_v1，不再擋畫面） */
  function replayBg(r) { var init = { method: r.method || 'POST', redirect: 'follow' }; if (r.body != null && init.method !== 'GET') { init.body = r.body; init.headers = { 'Content-Type': r.ct || 'text/plain;charset=utf-8' }; }
    try { realFetch(r.url, init).catch(function (e) { logAuto('重複刪除送出失敗', r, [String(e && e.message || e)]); }); } catch (e) { logAuto('重複刪除送出失敗', r, [String(e)]); } }
  function cleanAll() {
    var keys = Object.keys(REQ), n = { dup: 0, keep: 0 }, seenKey = {};
    return keys.reduce(function (p, sig) { return p.then(function () { var r = REQ[sig]; if (!r || r.kind === 'tomb') return;
      var k = (r.plat || '') + '|' + r.action + '|' + (r.tool || '') + '|' + (r.ids || []).slice().sort().join(',');
      if ((r.ids || []).length && seenKey[k]) { delete REQ[sig]; return; } seenKey[k] = 1;
      return dupStateAsync(r.ids || []).then(function (st) { if (st === 'dup') { logAuto('重複→刪', r, r.items); n.dup++; replayBg(r); } else { logAuto(st === 'gone' ? '資料已不在→拿掉申請' : '不是重複→保留', r, r.items); n.keep++; } delete REQ[sig]; }, function () { delete REQ[sig]; n.keep++; }); }); }, Promise.resolve()).then(function () { saveReq(); banner(); return n; });
  }
  function autoClean() { var ks = Object.keys(REQ); if (!ks.length) return; ks.forEach(function (sig) { var r = REQ[sig]; if (!r || r.kind === 'tomb' || !(r.ids || []).length) return; dupStateAsync(r.ids).then(function (st) { if (!REQ[sig]) return; if (st === 'dup') { logAuto('重複自動刪', r, r.items); replayBg(r); delete REQ[sig]; } else if (st === 'gone' || isOwner()) { delete REQ[sig]; } else return; saveReq(); banner(); }); }); }
  function boot() { setTimeout(sweep, 12000); setTimeout(autoClean, 15000); setTimeout(sweep, 45000); if (Object.keys(REQ).length) refreshOK(true); else banner(); setInterval(function () { if (Object.keys(REQ).length) refreshOK(false); }, 120000); }
  if (doc && doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
  g.DelGuard = { cleanAll: cleanAll, dupStateAsync: dupStateAsync, sweep: sweep, isOwner: isOwner, dupState: dupState, auto: function () { return AUTO; }, markOwner: function (on) { LS.set('dg_owner', on ? 1 : 0); }, classify: classify, refresh: function () { return refreshOK(true); }, pending: function () { return REQ; }, list: listPanel, platform: PLAT, version: 2.5 };
})(window);
/* DEL-GUARD END */
/* AC-HRA-PAY 平台入口密碼 v1.0（2026-10-24）
 * 每一頁最先載入：沒輸入過密碼的瀏覽器先看到密碼畫面，輸入正確後這台裝置記住 30 天。
 * 程式碼只存密碼的 SHA-256，不存明碼。這是「門鎖」：擋住一般拿到網址的人，不是銀行等級的保護。
 */
(function (g) {
  'use strict';
  var doc = g.document, KEY = 'hrpay_gate_v1', DAYS = 30;
  var HASH = '6051fc84a7a0d74c225fb18a496b09952da5642e60723ecae543298edd7d82d6';
  function ok() {
    try { var v = JSON.parse(localStorage.getItem(KEY) || 'null'); return !!(v && v.h === HASH && v.exp > Date.now()); } catch (_) { return false; }
  }
  function lang() { try { var l = localStorage.getItem('hrpay_lang'); return l === 'en' || l === 'km' ? l : 'tc'; } catch (_) { return 'tc'; } }
  function L(tc, en, km) { var l = lang(); return l === 'en' ? en : l === 'km' ? km : tc; }
  async function sha(t) {
    var d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
    return Array.prototype.map.call(new Uint8Array(d), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  g.HRPayGate = {
    lock: function () { try { localStorage.removeItem(KEY); } catch (_) {} location.reload(); },
    unlocked: ok
  };
  if (ok()) return;
  doc.documentElement.classList.add('hrpay-locked');
  var st = doc.createElement('style');
  st.textContent = 'html.hrpay-locked body>*:not(#hrpay-gate){visibility:hidden!important}' +
    '#hrpay-gate{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#0f2a4a,#16375e);font:15px/1.5 system-ui,"Noto Sans TC",sans-serif;padding:16px}' +
    '#hrpay-gate form{background:#fff;color:#0f172a;border-radius:16px;padding:26px 24px;width:min(360px,100%);box-shadow:0 20px 50px rgba(0,0,0,.35);text-align:center}' +
    '#hrpay-gate h1{font-size:20px;margin:0 0 4px}#hrpay-gate p{color:#64748b;font-size:13px;margin:0 0 16px}' +
    '#hrpay-gate input{width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:10px;padding:11px 12px;font-size:16px;text-align:center;letter-spacing:2px}' +
    '#hrpay-gate button{margin-top:12px;width:100%;border:0;border-radius:10px;padding:11px;background:#c9a227;color:#132;font-weight:800;font-size:15px;cursor:pointer}' +
    '#hrpay-gate .err{color:#b91c1c;font-size:13px;min-height:18px;margin-top:8px}';
  (doc.head || doc.documentElement).appendChild(st);
  function show() {
    if (doc.getElementById('hrpay-gate') || ok()) return;
    var box = doc.createElement('div'); box.id = 'hrpay-gate';
    box.innerHTML = '<form autocomplete="off"><h1>💼 PSJ HRA-PAY</h1><p>' + L('請輸入平台密碼', 'Enter the platform password', 'សូមបញ្ចូលពាក្យសម្ងាត់') + '</p>' +
      '<input type="password" name="pw" autofocus aria-label="password"><button type="submit">' + L('進入', 'Enter', 'ចូល') + '</button><div class="err" role="alert"></div></form>';
    doc.body.appendChild(box);
    var f = box.querySelector('form'), inp = f.querySelector('input'), err = f.querySelector('.err');
    setTimeout(function () { try { inp.focus(); } catch (_) {} }, 50);
    f.addEventListener('submit', async function (e) {
      e.preventDefault();
      var h = '';
      try { h = await sha(String(inp.value || '').trim()); } catch (_) {}
      if (h !== HASH) { err.textContent = L('密碼不對，請再試一次', 'Wrong password, please try again', 'ពាក្យសម្ងាត់មិនត្រឹមត្រូវ'); inp.select(); return; }
      try { localStorage.setItem(KEY, JSON.stringify({ h: HASH, exp: Date.now() + DAYS * 86400000 })); } catch (_) {}
      box.remove(); doc.documentElement.classList.remove('hrpay-locked');
    });
  }
  if (doc.body) show(); else doc.addEventListener('DOMContentLoaded', show);
  // a page that rebuilds <body> (language switch) must not drop the gate
  setInterval(function () { if (!ok() && doc.body && !doc.getElementById('hrpay-gate')) show(); }, 800);
})(window);

/* 表格搜尋＋手機排版（每頁都會載入閘門，所以從這裡帶進來） */
(function(){try{var d=document,s=d.createElement("script");s.src=(d.currentScript&&d.currentScript.src?d.currentScript.src.replace(/[^\/]*$/,""):"shared/")+"table-find.js?v=4";s.defer=true;(d.head||d.documentElement).appendChild(s)}catch(e){}})();
