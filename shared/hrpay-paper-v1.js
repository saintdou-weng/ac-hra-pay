/* HRA-PAY paper forms v1 — 2026-12-16 (spec 03.01–03.07)
 * Photo / camera / PDF of paper OT forms and sign-off sheets (wage, allowance, bonus, meal, advance, other).
 * Entry: the existing Smart Import hub (no new page or menu).
 *
 * Rules kept here:
 * - Recognized rows are only a CHECK copy. Nothing is written into payroll, OT, meal or bonus records;
 *   numbers are compared with what the modules already hold and differences are listed for a person to fix there.
 * - Every row is reviewed in the dialog before it is saved; unsure fields are outlined; good rows save,
 *   rows that need checking stay (partial save).
 * - Signatures are never guessed: signed / not signed / unclear, as the reader marks it.
 * - Row serial numbers are never taken as employee IDs: an ID must be in the employee master when the master is loaded.
 * - Duplicate keys: OT = date + ID + start time; sign-off = period + pay type + ID. Same key again = update the
 *   same record (old value kept in history), never a second record.
 * - "Synced" is shown only after the cloud upload answered OK.
 */
(function (g) {
  'use strict';
  if (g.HRPayPaper) return;
  var doc = g.document;
  var KEY = 'paper:v1', TOOL = 'hrpay_paper', SCAN_SRC = 'shared/vrt-log-scan.js?v=20261216', SYNC_SRC = 'shared/hrpay-smart-sync.js?v=3.9.26';
  var DEFAULT_GAS = 'https://script.google.com/macros/s/AKfycbwmmRduvOe5RdnR_iALwEIi_6lQaTq4SXH88jmoIjiHwTsTrW5qnlPTr8PSmOT7C2rdGg/exec';

  function lang() {
    try { if (typeof LANG !== 'undefined' && LANG) return LANG === 'en' ? 'en' : LANG === 'km' ? 'km' : 'tc'; } catch (_) {}
    try { var l = localStorage.getItem('hrpay_lang'); if (l === 'en' || l === 'km') return l; } catch (_) {}
    return 'tc';
  }
  function L(zh, en, km) { var l = lang(); return l === 'en' ? en : l === 'km' ? (km || en) : zh; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function txt(v) { return String(v == null ? '' : v).normalize('NFKC').replace(/[០-៩]/g, function (c) { return String(c.charCodeAt(0) - 0x17e0); }).trim(); }
  function num(v) { var s = txt(v).replace(/[,\s$៛]/g, '').replace(/riel|usd|khr/ig, ''); if (s === '') return null; var n = Number(s); return isFinite(n) ? n : null; }
  function r2(n) { return Math.round(n * 100) / 100; }
  function gasUrl() { try { return (localStorage.getItem('hrpay_gas_url') || DEFAULT_GAS).trim(); } catch (_) { return DEFAULT_GAS; } }
  function h53(str) { var a = 0xdeadbeef, b = 0x41c6ce57; for (var i = 0; i < str.length; i++) { var c = str.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }
  function loadScript(src, test) {
    if (test()) return Promise.resolve();
    return new Promise(function (res, rej) { var s = doc.createElement('script'); s.src = src; s.onload = function () { test() ? res() : rej(new Error(src)); }; s.onerror = function () { rej(new Error(L('元件載入失敗：', 'Could not load: ') + src)); }; doc.head.appendChild(s); });
  }

  /* ── types ── */
  var PAY = [
    ['wage', '工資 Wage', 'Wage', 'ប្រាក់ខែ'], ['advance', '預支 Advance', 'Advance', 'ប្រាក់បុរេប្រទាន'],
    ['allowance', '津貼 Allowance', 'Allowance', 'ប្រាក់ឧបត្ថម្ភ'], ['bonus', '獎金／補助 Bonus', 'Bonus / subsidy', 'ប្រាក់រង្វាន់'],
    ['meal', '餐費 Meal fee', 'Meal fee', 'ថ្លៃអាហារ'], ['other', '其他 Other', 'Other', 'ផ្សេងៗ']
  ];
  var SIGN = [['signed', '已簽 Signed', 'Signed', 'បានចុះហត្ថលេខា'], ['unsigned', '未簽 Not signed', 'Not signed', 'មិនទាន់ចុះ'], ['unclear', '看不清 Unclear', 'Unclear', 'មិនច្បាស់']];
  var TYPES = {
    paper_ot: { ic: '📝', zh: '加班申請／加班名單（照片）', en: 'OT request / OT list (photo)', km: 'ពាក្យស្នើថែមម៉ោង (រូបថត)' },
    paper_sign: { ic: '✍', zh: '工資／津貼／獎金／餐費簽收表（照片）', en: 'Wage / allowance / bonus / meal sign-off (photo)', km: 'តារាងចុះហត្ថលេខាទទួល (រូបថត)' }
  };
  function typeName(t) { var x = TYPES[t]; return x ? x.ic + ' ' + L(x.zh, x.en, x.km) : t; }
  function optLabel(o) { return L(o[1], o[2], o[3]); }
  function payName(k) { var o = PAY.filter(function (x) { return x[0] === k; })[0]; return o ? optLabel(o) : k; }
  function guessType(name) {
    var n = String(name || '').toLowerCase();
    if (/(^|[^a-z])ot([^a-z]|$)|overtime|加班|ថែមម៉ោង/.test(n)) return 'paper_ot';
    if (/sign|receipt|簽收|簽名|wage|salary|工資|薪資|allowance|津貼|bonus|獎金|meal|餐|advance|預支|ហត្ថលេខា/.test(n)) return 'paper_sign';
    return '';
  }
  function guessPay(name) {
    var n = String(name || '').toLowerCase();
    if (/advance|預支/.test(n)) return 'advance';
    if (/meal|餐/.test(n)) return 'meal';
    if (/bonus|獎金|補助/.test(n)) return 'bonus';
    if (/allowance|津貼/.test(n)) return 'allowance';
    if (/wage|salary|payroll|工資|薪資/.test(n)) return 'wage';
    return '';
  }

  /* ── store (IndexedDB through HRPayKV) ── */
  var DB = null, SYNC = { state: 'local', at: 0, msg: '' }, listeners = [];
  function blank() { return { records: {}, sheets: {}, removed: {} }; }
  async function load() {
    if (DB) return DB;
    var v = null; try { v = g.HRPayKV ? await g.HRPayKV.get(KEY, null) : null; } catch (_) {}
    DB = v && typeof v === 'object' && v.records ? v : blank();
    if (!DB.removed) DB.removed = {};
    try { var s = g.HRPayKV ? await g.HRPayKV.get(KEY + ':sync', null) : null; if (s && s.state) SYNC = s; } catch (_) {}
    return DB;
  }
  async function save() { try { if (g.HRPayKV) await g.HRPayKV.set(KEY, DB); } catch (_) {} }
  async function setSync(state, msg) { SYNC = { state: state, at: Date.now(), msg: msg || '' }; try { if (g.HRPayKV) await g.HRPayKV.set(KEY + ':sync', SYNC); } catch (_) {} notify(); }
  function notify() { listeners.forEach(function (f) { try { f(); } catch (_) {} }); }

  /* ── reference data from the modules (read only) ── */
  async function kvGet(k) { try { var v = g.HRPayKV ? await g.HRPayKV.get(k, k) : null; return typeof v === 'string' ? JSON.parse(v) : v; } catch (_) { return null; } }
  async function refs() {
    var emp = await kvGet('hrpay:result:employee_hr'), pay = await kvGet('hrpay:result:payroll'), adv = await kvGet('hrpay:result:advance'),
      ot = await kvGet('hrpay:result:ot_bonus'), meal = await kvGet('hrpay:result:meal');
    var staff = {};
    // oldest snapshot first so the newest name/department wins; staff who left stay findable (spec 13.15)
    ((emp && emp.snapshots) || []).slice().sort(function (a, b) { return String(a.period).localeCompare(String(b.period)); }).forEach(function (s) {
      (s.rows || []).forEach(function (r) { var id = idKey(r.employeeId); if (id) staff[id] = { name: r.name || '', dept: r.dept || '', period: s.period }; });
    });
    return { staff: staff, hasStaff: Object.keys(staff).length > 0, pay: pay, adv: adv, ot: ot, meal: meal };
  }
  function idKey(v) { var s = txt(v).toUpperCase().replace(/\s+/g, ''); if (/^\d+$/.test(s)) s = String(+s); return s; }

  /* ── row rules ── */
  function monthOf(v) {
    var s = txt(v), m = s.match(/^(20\d{2})[-/.](\d{1,2})(?:$|[-/.]\d)/) || s.match(/^(\d{1,2})[-/.](20\d{2})$/);
    if (!m) { var d = g.VRTLogScan ? g.VRTLogScan.date(s) : ''; return d ? d.slice(0, 7) : ''; }
    var y = m[1].length === 4 ? m[1] : m[2], mo = m[1].length === 4 ? m[2] : m[1];
    return +mo >= 1 && +mo <= 12 ? y + '-' + ('0' + (+mo)).slice(-2) : '';
  }
  /* A year far from today on a photo (e.g. 2020 for a 2026 form) is a misread: keep years from two years ago
     to next year, otherwise take the latest year that is not more than a month ahead, and flag it for the reviewer. */
  function fixYear(v, today) {
    var s = txt(v), m = s.match(/^(\d{4})-(\d{2})(-(\d{2}))?$/);
    if (!m) return null;
    var now = today || new Date(), ty = now.getFullYear(), y = +m[1];
    if (y >= ty - 2 && y <= ty + 1) return null;
    var hi = now.getTime() + 31 * 86400000, mo = +m[2] - 1, day = m[4] ? +m[4] : 1;
    for (var yy = ty + 1; yy >= ty - 1; yy--) {
      var d = new Date(yy, mo, day);
      if (d.getMonth() === mo && d.getTime() <= hi) return { value: yy + '-' + m[2] + (m[3] || ''), from: y, to: yy };
    }
    return null;
  }
  function flag(row, key, hint) {
    var u = (row._uncertain || []).slice(); if (u.indexOf(key) < 0) u.push(key);
    Object.defineProperty(row, '_uncertain', { value: u, enumerable: false, writable: true, configurable: true });
    var h = Object.assign({}, row._hints || {}); h[key] = hint;
    Object.defineProperty(row, '_hints', { value: h, enumerable: false, writable: true, configurable: true });
  }
  function checkYear(out, key) {
    var f = fixYear(out[key]); if (!f) return;
    out[key] = f.value;
    flag(out, key, L('照片讀成 ' + f.from + ' 年，已改成 ' + f.to + ' 年，請確認', 'Read as ' + f.from + ', changed to ' + f.to + '; please check', 'ឆ្នាំ ' + f.from + ' → ' + f.to));
  }
  /* Handwritten IDs: an ID the roster does not have gets the roster IDs one digit away as hints; an ID the roster
     has, but in another department than the sheet says, is flagged too (a misread can land on a real person). */
  function tokens(v) { return (txt(v).toLowerCase().match(/[a-z]{3,}|\d+/g) || []); }
  function sameDept(a, b) { var A = tokens(a), B = tokens(b); if (!A.length || !B.length) return true; return A.some(function (t) { return B.indexOf(t) >= 0; }); }
  function nearIds(id, staff) {
    if (!/^\d{3,5}$/.test(id)) return [];
    return Object.keys(staff).filter(function (k) {
      if (k.length !== id.length) return false;
      var d = 0; for (var i = 0; i < k.length && d < 2; i++) if (k[i] !== id[i]) d++;
      return d === 1;
    }).slice(0, 4);
  }
  function checkId(out, ref, sheetDept) {
    var id = idKey(out.emp); if (!id || !ref.hasStaff) return;
    var st = ref.staff[id];
    if (!st) {
      var near = nearIds(id, ref.staff);
      flag(out, 'emp', L('名冊沒有 ' + id, 'Not in the roster: ' + id, id) + (near.length ? L('；相近：', '; close: ', ': ') + near.map(function (k) { return k + ' ' + (ref.staff[k].name || '') + (ref.staff[k].dept ? '／' + ref.staff[k].dept : ''); }).join('、') : ''));
    } else if (sheetDept && st.dept && !sameDept(sheetDept, st.dept)) {
      flag(out, 'emp', L('名冊上 ' + id + ' 是 ' + (st.name || '') + '／' + st.dept + '，表上是 ' + sheetDept + '，請確認工號', 'Roster: ' + id + ' is ' + (st.name || '') + ' / ' + st.dept + ', sheet says ' + sheetDept + ' — check the ID', id + ' ' + st.dept));
    }
  }
  /* A missing signature is the costly mistake, so "not signed" is never taken as final without a person looking. */
  function checkSign(out) {
    if (out.sign === 'unsigned') flag(out, 'sign', L('AI 判成未簽，請看原圖確認', 'Read as not signed; check the original', 'មិនចុះហត្ថលេខា? សូមពិនិត្យ'));
  }
  function sheetDeptOf(page) {
    var n = {}, best = '', top = 0;
    ((page && page.rows) || []).forEach(function (r) { var d = txt(r.dept); if (d) { n[d] = (n[d] || 0) + 1; if (n[d] > top) { top = n[d]; best = d; } } });
    return best;
  }
  /* The pay month is written once per sheet; rows the reader left blank take the sheet's month. */
  function sheetPeriod(page) {
    var n = {}, best = '', top = 0;
    ((page && page.rows) || []).forEach(function (r) { var p = monthOf(r.period) || monthOf(r.date); if (p) { n[p] = (n[p] || 0) + 1; if (n[p] > top) { top = n[p]; best = p; } } });
    return best;
  }
  function hoursOf(row) {
    var h = num(row.hours); if (h != null) return h;
    var S = g.VRTLogScan; if (!S) return null;
    var a = S.time(row.from), b = S.time(row.to); if (!a || !b) return null;
    var m = (+b.slice(0, 2) * 60 + +b.slice(3, 5)) - (+a.slice(0, 2) * 60 + +a.slice(3, 5)); if (m <= 0) m += 1440;
    return r2(m / 60);
  }
  function recKey(type, r) {
    return type === 'paper_ot' ? ['ot', r.date, idKey(r.emp), r.from || ''].join('|') : ['sign', r.period, r.payType, idKey(r.emp)].join('|');
  }
  /* why a row cannot be saved yet ('' = ok). Missing optional fields never block (spec 14 yellow). */
  function problem(type, r, ref) {
    var id = idKey(r.emp);
    if (!id) return L('缺工號', 'Employee ID missing', 'ខ្វះអត្តលេខ');
    if (ref && ref.hasStaff && !ref.staff[id]) return L('工號不在員工名冊（可能是列號），請核對', 'ID not in the employee master (maybe a row number) — check it', 'អត្តលេខមិនមានក្នុងបញ្ជី');
    if (!SIGN.some(function (s) { return s[0] === r.sign; })) return L('請選簽收狀態（已簽／未簽／看不清）', 'Choose the signature status', 'សូមជ្រើសស្ថានភាពហត្ថលេខា');
    if (type === 'paper_ot') {
      if (!r.date) return L('日期無效', 'Invalid date', 'កាលបរិច្ឆេទមិនត្រឹមត្រូវ');
      if (r.hours == null || r.hours <= 0 || r.hours > 16) return L('加班時數無效（或填起訖時間）', 'OT hours invalid (or give start/end)', 'ម៉ោងមិនត្រឹមត្រូវ');
    } else {
      if (!r.period) return L('期別無效（例 2026-12）', 'Invalid period (e.g. 2026-12)', 'រយៈពេលមិនត្រឹមត្រូវ');
      if (!PAY.some(function (p) { return p[0] === r.payType; })) return L('請選款項類型', 'Choose the payment type', 'សូមជ្រើសប្រភេទ');
      if (txt(r.amountRaw) !== '' && r.amount == null) return L('金額不是數字', 'Amount is not a number', 'ចំនួនមិនមែនជាលេខ');
    }
    return '';
  }

  function fields(type, ref) {
    var S = g.VRTLogScan, C = S.common;
    var staffList = function () { return Object.keys(ref.staff).slice(0, 3000); };
    var sign = { key: 'sign', label: L('簽收狀態', 'Signature', 'ហត្ថលេខា'), alias: ['Signature', 'Sign', '簽名', '簽收', '簽字', 'ហត្ថលេខា', 'ស្នាមមេដៃ'], options: SIGN.map(function (o) { return [o[0], optLabel(o)]; }) };
    var common = [
      { key: 'emp', label: L('工號', 'Employee ID', 'អត្តលេខ'), type: 'text', alias: C.emp.filter(function (a) { return a !== 'ID'; }).concat(['VRT Card', 'Card No', 'Staff No', 'ID No']), list: staffList },
      { key: 'name', label: L('姓名', 'Name', 'ឈ្មោះ'), type: 'text', alias: C.name },
      { key: 'dept', label: L('部門', 'Dept', 'ផ្នែក'), type: 'text', alias: C.dept }
    ];
    if (type === 'paper_ot') return [{ key: 'date', label: L('日期', 'Date', 'កាលបរិច្ឆេទ'), type: 'date', alias: C.date.concat(['OT Date', '加班日期']) }].concat(common, [
      { key: 'from', label: L('開始', 'From', 'ចាប់ពី'), type: 'time', alias: ['From', 'Start', 'Time From', '開始', '起', 'ពី'] },
      { key: 'to', label: L('結束', 'To', 'ដល់'), type: 'time', alias: ['To', 'End', 'Time To', '結束', '迄', 'ដល់'] },
      { key: 'hours', label: L('時數', 'Hours', 'ម៉ោង'), type: 'number', alias: ['Hours', 'OT Hours', 'Total Hours', 'Hrs', '時數', '加班時數', 'ចំនួនម៉ោង'] },
      sign,
      { key: 'note', label: L('備註（原文）', 'Note (original text)', 'កំណត់ចំណាំ'), type: 'text', alias: C.reason.concat(C.note) }
    ]);
    return [
      { key: 'period', label: L('期別（年-月）', 'Period (YYYY-MM)', 'ខែ'), type: 'text', alias: ['Period', 'Month', 'Pay Period', '期別', '月份', '工資月份', 'ខែ'] },
      { key: 'date', label: L('簽收日期', 'Sign date', 'ថ្ងៃចុះហត្ថលេខា'), type: 'date', alias: C.date },
      { key: 'payType', label: L('款項', 'Payment', 'ប្រភេទ'), alias: ['Type', 'Payment Type', '款項', '項目', 'ប្រភេទ'], options: PAY.map(function (o) { return [o[0], optLabel(o)]; }) }
    ].concat(common, [
      { key: 'amount', label: L('金額', 'Amount', 'ចំនួនទឹកប្រាក់'), type: 'number', alias: ['Amount', 'Net Pay', 'Total', 'Net', 'USD', 'Riel', '金額', '實發', '實領', 'ចំនួនទឹកប្រាក់', 'សរុប'] },
      { key: 'cur', label: L('幣別', 'Currency', 'រូបិយប័ណ្ណ'), alias: ['Currency', '幣別'], options: [['USD', 'USD $'], ['KHR', 'KHR ៛']] },
      sign,
      { key: 'note', label: L('備註（原文）', 'Note (original text)', 'កំណត់ចំណាំ'), type: 'text', alias: C.note }
    ]);
  }

  function hintFor(type) {
    return type === 'paper_ot'
      ? 'Cambodian garment factory overtime request / overtime list. One row per employee. Employee ID is the staff card number, NOT the row number (No.). Keep Khmer text as written. Signature column: report signed only when a mark is visible; never guess. A signature often starts above its row line or runs into the next row: give each row the mark that sits mostly inside its own signature cell; if a cell has any mark of its own, it is signed; if you cannot tell which row a mark belongs to, use unclear, not unsigned. Handwritten staff IDs: write exactly the digits you see; when a digit could be read two ways (1/4/7, 5/6/7, 3/8), list emp under uncertain. ' +
        'Date of each row: the form shows it either in full on the row or once in the header (e.g. Date 22.05.2026, or Month May with day numbers on each row); use the form\'s own year, which may be written with 2 digits (26 = 2026), e.g. in the signature date. These forms are from ' + (new Date().getFullYear() - 1) + ' or ' + new Date().getFullYear() + '.'
      : 'Cambodian garment factory payment sign-off sheet (wage, allowance, bonus, meal fee or advance). One row per employee. Employee ID is the staff card number, NOT the row number (No.). Amount as printed. Signature / thumbprint column: signed only when a mark is visible, otherwise unsigned or unclear; never guess; a mark that starts above the row line or runs into the next row belongs to the row it mostly sits in. Handwritten staff IDs: write exactly the digits you see; when a digit could be read two ways (1/4/7, 5/6/7, 3/8), list emp under uncertain. ' +
        'period = the pay month of the whole sheet as YYYY-MM, the same on every row: take it from the title (e.g. "Payroll, Oct \'26" = 2026-10) or from the day columns (e.g. 1-Sep to 15-Sep) with the year from the prepared/sign date on the sheet, or from the apply month / date written in the header (day.month.year, e.g. "Date Apply 1.3.25" = 2025-03). ' +
        'payType: a sheet with one column per day holding riel amounts (e.g. 3,000) and a dollar Total is a meal fee sheet (meal); then amount = the dollar Total and cur = USD.';
  }

  /* ── review (camera / photo / PDF) → check copy ── */
  async function review(file, type, opts) {
    opts = opts || {};
    await loadScript(SCAN_SRC, function () { return !!g.VRTLogScan; });
    await load();
    var ref = await refs(), S = g.VRTLogScan;
    var defPay = guessPay(file && file.name) || 'wage';
    var hint = hintFor(type);
    var stats = { added: 0, same: 0, updated: 0 };
    var options = {
      L: L, file: file, title: typeName(type), fields: fields(type, ref),
      identities: ['emp'], detailKeys: ['amount', 'hours'], dateOptional: type !== 'paper_ot', partialSave: true,
      smartModule: 'generic', smartHint: hint, rotatePaper: true, carry: type === 'paper_ot' ? ['date', 'dept'] : ['period', 'payType', 'cur', 'dept'],
      invalid: L('橘框的列還要核對：工號要在員工名冊、日期／期別、時數或簽收狀態要正確。', 'Rows outlined in orange need checking: ID in the employee master, date/period, hours, signature status.', 'ជួរស៊ុមពណ៌ទឹកក្រូចត្រូវពិនិត្យ។'),
      blank: function () { return type === 'paper_ot' ? { date: opts.date || '' } : { period: opts.period || '', payType: defPay, cur: defPay === 'meal' ? 'KHR' : 'USD' }; },
      prepare: function (row, page) {
        var out = Object.assign({}, row), id = idKey(row.emp), st = id && ref.staff[id];
        if (row._uncertain) Object.defineProperty(out, '_uncertain', { value: row._uncertain.slice(), enumerable: false, writable: true, configurable: true });
        checkId(out, ref, txt(row.dept) || sheetDeptOf(page));
        if (st) { if (!txt(out.name)) out.name = st.name; if (!txt(out.dept)) out.dept = st.dept; }
        if (type === 'paper_ot') checkYear(out, 'date');
        else {
          if (!out.payType) out.payType = defPay;
          if (!out.period) out.period = monthOf(row.date) || '';
          if (!out.period) { var sp = sheetPeriod(page); if (sp) { out.period = sp; flag(out, 'period', L('這列沒讀到月份，用同一張表的 ' + sp, 'Month taken from this sheet: ' + sp, sp)); } }
          if (!out.period) out.period = opts.period || '';
          checkYear(out, 'period'); checkYear(out, 'date');
          if (!out.cur) out.cur = out.payType === 'meal' ? 'KHR' : 'USD';
        }
        var sg = txt(row.sign).toLowerCase();
        out.sign = SIGN.some(function (s) { return s[0] === sg; }) ? sg : /^(✓|✔|v|y|yes|ok|signed|已簽|有)$/.test(sg) ? 'signed' : /^(✗|x|n|no|unsigned|未簽|無)$/.test(sg) ? 'unsigned' : sg ? 'unclear' : '';
        checkSign(out);
        return out;
      },
      normalize: function (d) {
        var o = { emp: idKey(d.emp), name: txt(d.name), dept: txt(d.dept), sign: d.sign || '', note: txt(d.note) };
        var st = ref.staff[o.emp]; if (st) { if (!o.name) o.name = st.name; if (!o.dept) o.dept = st.dept; }
        if (type === 'paper_ot') { o.date = S.date(d.date); o.from = S.time(d.from); o.to = S.time(d.to); o.hours = hoursOf(d); }
        else { o.period = monthOf(d.period) || monthOf(d.date); o.date = S.date(d.date); o.payType = d.payType || ''; o.amount = num(d.amount); o.amountRaw = txt(d.amount); o.cur = d.cur === 'KHR' ? 'KHR' : 'USD'; }
        return o;
      },
      valid: function (r) { return !problem(type, r, ref); },
      commit: async function (batch, name) {
        var r = await commit(type, batch.map(function (b) { return b.row; }), { name: name || (file && file.name) || '', hash: opts.hash || '', preview: (batch[0] && batch[0].page && batch[0].page.image) || '' });
        stats.added += r.added; stats.same += r.same; stats.updated += r.updated;
      }
    };
    var before = doc.querySelectorAll('dialog').length;
    await S.open(options, !!opts.camera);
    var dlg = doc.querySelectorAll('dialog')[before];
    if (dlg && dlg.isConnected) await new Promise(function (res) { dlg.addEventListener('close', res, { once: true }); });
    return stats;
  }

  /* exported for tests: rows → records (no dialog) */
  async function commit(type, rows, src) {
    await load(); src = src || {};
    var now = Date.now(), sheetId = src.hash || h53(type + '|' + (src.name || '') + '|' + now), res = { added: 0, same: 0, updated: 0, ids: [] };
    delete DB.removed['sheet:' + sheetId];
    var sheet = DB.sheets[sheetId] || (DB.sheets[sheetId] = { id: sheetId, type: type, name: src.name || '', savedAt: now, ids: [] });
    sheet.type = type; sheet.updatedAt = now; if (src.preview && !sheet.preview) sheet.preview = String(src.preview).slice(0, 400000);
    rows.forEach(function (r) {
      var k = recKey(type, r), id = h53(k), old = DB.records[id];
      var rec = Object.assign({ id: id, key: k, type: type, sheet: sheetId, source: 'photo', savedAt: now }, r);
      var core = function (x) { var c = Object.assign({}, x); ['id', 'key', 'sheet', 'source', 'savedAt', 'updatedAt', 'history', 'preview', 'amountRaw'].forEach(function (f) { delete c[f]; }); Object.keys(c).forEach(function (f) { if (c[f] === '' || c[f] == null) delete c[f]; }); return JSON.stringify(c, Object.keys(c).sort()); };
      if (old && core(old) === core(rec)) { res.same++; }
      else if (old) { rec.savedAt = old.savedAt; rec.updatedAt = now; rec.history = (old.history || []).concat([{ at: now, was: JSON.parse(core(old)), sheet: old.sheet }]).slice(-10); DB.records[id] = rec; res.updated++; }
      else { DB.records[id] = rec; res.added++; }
      delete DB.removed[id];
      if (sheet.ids.indexOf(id) < 0) sheet.ids.push(id);
      res.ids.push(id);
    });
    await save(); notify();
    if (res.added || res.updated) syncSoon();
    return res;
  }
  /* one sheet at a time (photo rule: no bulk deletes) */
  async function removeSheet(sheetId) {
    await load(); var s = DB.sheets[sheetId]; if (!s) return 0;
    var n = 0;
    s.ids.forEach(function (id) {
      var usedElsewhere = Object.keys(DB.sheets).some(function (k) { return k !== sheetId && DB.sheets[k].ids.indexOf(id) >= 0; });
      if (!usedElsewhere && DB.records[id]) { delete DB.records[id]; DB.removed[id] = Date.now(); n++; }
    });
    delete DB.sheets[sheetId]; DB.removed['sheet:' + sheetId] = Date.now(); await save(); notify(); syncSoon(); return n;
  }

  /* ── compare with module figures (read only) ── */
  function near(a, b) { return Math.abs(a - b) < 0.011; }
  function compare(ref) {
    var recs = Object.keys(DB.records).map(function (k) { return DB.records[k]; });
    var otBy = {}, otLoaded = {};
    ((ref.ot && ref.ot.groups) || []).forEach(function (gp) {
      if (gp.type === 'special') return;
      otLoaded[gp.period] = true;
      (gp.rows || []).forEach(function (r) { var id = idKey(r.empId); if (!id) return; var k = gp.period + '|' + id; otBy[k] = (otBy[k] || 0) + (Number(r.normalOtHours) || 0) + (Number(r.nightOtHours) || 0); });
    });
    var formSum = {};
    recs.forEach(function (r) { if (r.type === 'paper_ot' && r.date && r.hours != null) { var k = r.date.slice(0, 7) + '|' + r.emp; formSum[k] = r2((formSum[k] || 0) + r.hours); } });
    var payRows = {}, payPeriod = ref.pay && ref.pay.period, advRows = {}, advPeriod = ref.adv && ref.adv.period, mealRows = {}, mealLoaded = {};
    ((ref.pay && ref.pay.rows) || []).forEach(function (r) { payRows[idKey(r.employeeId)] = r; });
    ((ref.adv && ref.adv.rows) || []).forEach(function (r) { advRows[idKey(r.employeeId)] = r; });
    ((ref.meal && ref.meal.batches) || []).forEach(function (b) { mealLoaded[b.period] = true; (b.rows || []).forEach(function (r) { var k = b.period + '|' + idKey(r.employeeId); var x = mealRows[k] || (mealRows[k] = { usd: 0, riel: 0 }); x.usd = r2(x.usd + (Number(r.mealFee) || 0)); x.riel += Number(r.mealRiel) || 0; }); });
    var out = {};
    recs.forEach(function (r) {
      var c = { state: 'nodata', sys: null, paper: null, why: '' };
      if (r.type === 'paper_ot') {
        var p = r.date ? r.date.slice(0, 7) : '', k = p + '|' + r.emp; c.paper = formSum[k];
        if (!otLoaded[p]) { c.why = L('OT 模組沒有 ' + p + ' 資料', 'OT module has no ' + p, 'គ្មានទិន្នន័យ ' + p); }
        else if (otBy[k] == null) { c.state = 'missing'; c.why = L('OT 名單沒有此人', 'Not in the OT list', 'មិនមានក្នុងបញ្ជី OT'); }
        else { c.sys = r2(otBy[k]); c.state = near(c.sys, c.paper) ? 'ok' : 'diff'; c.why = L('全月加班單 ' + c.paper + ' 小時，OT 計 ' + c.sys + ' 小時', 'Month on forms ' + c.paper + ' h, OT paid ' + c.sys + ' h', c.paper + ' / ' + c.sys); }
      } else {
        c.paper = r.amount;
        var src = r.payType === 'wage' ? { rows: payRows, period: payPeriod, f: 'netPay', name: L('薪資', 'Payroll', 'ប្រាក់ខែ') }
          : r.payType === 'advance' ? { rows: advRows, period: advPeriod, f: 'netPay', name: L('預支', 'Advance', 'បុរេប្រទាន') }
          : r.payType === 'meal' ? { meal: true } : null;
        if (!src) { c.why = L('系統沒有這類金額可比對，只核簽收', 'No system amount for this type; signature only', 'ពិនិត្យតែហត្ថលេខា'); }
        else if (src.meal) {
          var m = mealRows[r.period + '|' + r.emp];
          if (!mealLoaded[r.period]) c.why = L('餐費模組沒有 ' + r.period + ' 資料', 'Meal module has no ' + r.period, 'គ្មានទិន្នន័យ');
          else if (!m) { c.state = 'missing'; c.why = L('餐費名單沒有此人', 'Not in the meal list', 'មិនមានក្នុងបញ្ជី'); }
          else { c.sys = r.cur === 'KHR' ? m.riel : m.usd; c.state = c.paper == null ? 'nodata' : (r.cur === 'KHR' ? Math.abs(c.sys - c.paper) < 1 : near(c.sys, c.paper)) ? 'ok' : 'diff'; c.why = c.paper == null ? L('單據沒有金額', 'No amount on the sheet', 'គ្មានចំនួន') : ''; }
        } else if (src.period !== r.period) {
          c.why = L('本機的' + src.name + '是 ' + (src.period || '—') + '，不是 ' + r.period + '（請先打開該期）', 'Local ' + src.name + ' is ' + (src.period || '—') + ', not ' + r.period, src.period || '—');
        } else {
          var row = src.rows[r.emp];
          if (!row) { c.state = 'missing'; c.why = L(src.name + '名單沒有此人', 'Not in ' + src.name, 'មិនមាន'); }
          else { c.sys = r2(Number(row[src.f]) || 0); c.state = c.paper == null ? 'nodata' : near(c.sys, c.paper) ? 'ok' : 'diff'; c.why = c.paper == null ? L('單據沒有金額', 'No amount on the sheet', 'គ្មានចំនួន') : ''; }
        }
      }
      out[r.id] = c;
    });
    return out;
  }
  async function summary() {
    await load(); var ref = await refs(), cmp = compare(ref);
    return Object.keys(DB.sheets).map(function (k) { return DB.sheets[k]; }).sort(function (a, b) { return (b.updatedAt || b.savedAt) - (a.updatedAt || a.savedAt); }).map(function (s) {
      var rows = s.ids.map(function (id) { return DB.records[id]; }).filter(Boolean), n = { ok: 0, diff: 0, missing: 0, nodata: 0, unsigned: 0, unclear: 0 };
      rows.forEach(function (r) { n[cmp[r.id].state]++; if (r.sign === 'unsigned') n.unsigned++; if (r.sign === 'unclear') n.unclear++; });
      var periods = {}; rows.forEach(function (r) { var p = r.period || (r.date || '').slice(0, 7); if (p) periods[p] = 1; });
      return { sheet: s, rows: rows, cmp: cmp, n: n, periods: Object.keys(periods).sort() };
    });
  }

  /* ── cloud (smart sync; "synced" only when the upload answered ok) ── */
  var syncTimer = null;
  function syncSoon() { clearTimeout(syncTimer); setSync('pending'); syncTimer = setTimeout(function () { push().catch(function () {}); }, 1500); }
  function cloudRecords() {
    return Object.keys(DB.records).map(function (k) { var r = Object.assign({}, DB.records[k]); delete r.preview; r._syncId = r.id; r._syncPeriod = r.period || (r.date || '').slice(0, 7) || 'na'; return r; });
  }
  async function ensureSync() { await loadScript(SYNC_SRC, function () { return !!g.HRPaySmartSync; }); }
  async function push() {
    await load();
    if (!(typeof navigator === 'undefined' || navigator.onLine !== false)) { await setSync('offline', L('離線，連線後再上傳', 'Offline — will upload later', 'គ្មានអ៊ីនធឺណិត')); return false; }
    try {
      await ensureSync(); await setSync('syncing');
      var res = await g.HRPaySmartSync.push({ url: gasUrl(), tool: TOOL, records: cloudRecords(), apply: applyCloud, meta: { sheets: sheetMeta() } });
      if (!res || res.ok !== true) throw new Error(L('雲端沒有確認', 'Cloud did not confirm', 'មិនបានបញ្ជាក់'));
      await setSync('synced'); return true;
    } catch (e) { await setSync('error', (e && e.message) || String(e)); return false; }
  }
  function sheetMeta() { var m = {}; Object.keys(DB.sheets).forEach(function (k) { var s = DB.sheets[k]; m[k] = { id: s.id, type: s.type, name: s.name, savedAt: s.savedAt, updatedAt: s.updatedAt, ids: s.ids }; }); return m; }
  async function applyCloud(rows, meta) {
    await load();
    (rows || []).forEach(function (x) { var r = Object.assign({}, x); delete r._syncId; delete r._syncPeriod; delete r._syncBucket; if (!r.id || DB.removed[r.id]) return; var o = DB.records[r.id]; if (!o || (r.updatedAt || r.savedAt || 0) >= (o.updatedAt || o.savedAt || 0)) DB.records[r.id] = Object.assign({}, r, o && o.preview ? { preview: o.preview } : {}); });
    var sm = (meta && meta.sheets) || {};
    Object.keys(sm).forEach(function (k) { var s = sm[k]; if (DB.removed['sheet:' + k]) return; if (!DB.sheets[k]) DB.sheets[k] = Object.assign({}, s); else s.ids.forEach(function (id) { if (DB.sheets[k].ids.indexOf(id) < 0) DB.sheets[k].ids.push(id); }); });
    await save(); notify();
  }
  async function pull() {
    await load();
    try { await ensureSync(); var res = await g.HRPaySmartSync.pull({ url: gasUrl(), tool: TOOL, localRecords: cloudRecords(), apply: applyCloud }); if (res && res.ok) await setSync(Object.keys(DB.records).length ? SYNC.state === 'pending' ? 'pending' : 'synced' : 'synced'); return res; }
    catch (e) { await setSync(Object.keys(DB.records).length ? 'error' : 'local', (e && e.message) || String(e)); return null; }
  }
  function syncLabel() {
    var s = SYNC.state;
    return s === 'synced' ? '☁ ' + L('已同步雲端', 'Synced to cloud', 'បានធ្វើសមកាលកម្ម')
      : s === 'syncing' ? '⏳ ' + L('上傳中…', 'Uploading…', 'កំពុងផ្ទុក…')
      : s === 'pending' ? '💾 ' + L('本機已存，等待上傳', 'Saved on this device, waiting to upload', 'រក្សាទុកក្នុងឧបករណ៍')
      : s === 'offline' ? '📴 ' + L('離線，本機已存', 'Offline, saved on this device', 'គ្មានអ៊ីនធឺណិត')
      : s === 'error' ? '⚠ ' + L('雲端未確認，資料只在本機', 'Cloud not confirmed — data only on this device', 'មិនទាន់បញ្ជាក់') + (SYNC.msg ? '（' + SYNC.msg + '）' : '')
      : '💾 ' + L('本機', 'This device', 'ឧបករណ៍');
  }

  /* ── panel inside the Smart Import hub ── */
  var STATE_UI = { ok: ['✅', '#15803d'], diff: ['⚠', '#b45309'], missing: ['❓', '#b91c1c'], nodata: ['—', '#64748b'] };
  function stateName(s) { return s === 'ok' ? L('相符', 'Match', 'ត្រូវគ្នា') : s === 'diff' ? L('不符', 'Different', 'មិនត្រូវ') : s === 'missing' ? L('系統沒有', 'Not in system', 'មិនមាន') : L('未比對', 'Not compared', 'មិនបានប្រៀបធៀប'); }
  function signName(s) { var o = SIGN.filter(function (x) { return x[0] === s; })[0]; return o ? optLabel(o) : '—'; }
  async function panelHtml() {
    var list = await summary();
    if (!list.length) return '';
    var h = '<div class="hph-sec">📄 ' + esc(L('紙本單據核對（只核對，不改薪資）', 'Paper form check (check only — payroll is not changed)', 'ពិនិត្យឯកសារក្រដាស')) + ' · ' + list.length + ' <small style="font-weight:400;color:#64748b">' + esc(syncLabel()) + '</small></div><div class="hph-list">';
    list.forEach(function (x) {
      var s = x.sheet, n = x.n;
      h += '<div class="hph-row" style="grid-template-columns:1fr auto"><span class="fn"><b>' + esc(typeName(s.type)) + ' · ' + esc(x.periods.join('、') || '—') + '</b><small>' + esc(s.name || '') + ' · ' + x.rows.length + L(' 人', ' rows', ' នាក់') + '</small>' +
        '<small style="white-space:normal">✅ ' + n.ok + ' · ⚠ ' + n.diff + ' · ❓ ' + n.missing + ' · ✍ ' + esc(L('未簽 ', 'not signed ', 'មិនចុះ ')) + n.unsigned + (n.unclear ? ' · ' + esc(L('看不清 ', 'unclear ', 'មិនច្បាស់ ')) + n.unclear : '') + '</small></span>' +
        '<span style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="hph-sub" data-paper-open="' + esc(s.id) + '">' + esc(L('明細', 'Details', 'លម្អិត')) + '</button><button type="button" class="hph-sub" data-paper-del="' + esc(s.id) + '" title="' + esc(L('只刪這一張的辨識結果', 'Delete this sheet only', 'លុបតែមួយ')) + '">🗑</button></span></div>' +
        '<div data-paper-detail="' + esc(s.id) + '" hidden style="padding:6px 10px;overflow:auto;max-height:60vh">' + detailHtml(x) + '</div>';
    });
    return h + '</div>';
  }
  function detailHtml(x) {
    var ot = x.sheet.type === 'paper_ot';
    var head = [L('工號', 'ID', 'អត្តលេខ'), L('姓名', 'Name', 'ឈ្មោះ'), L('部門', 'Dept', 'ផ្នែក')].concat(ot ? [L('日期', 'Date', 'ថ្ងៃ'), L('時數', 'Hours', 'ម៉ោង')] : [L('期別', 'Period', 'ខែ'), L('款項', 'Payment', 'ប្រភេទ'), L('單據金額', 'Sheet amount', 'ចំនួន')]).concat([L('系統', 'System', 'ប្រព័ន្ធ'), L('核對', 'Check', 'ពិនិត្យ'), L('簽收', 'Signed', 'ហត្ថលេខា'), L('備註', 'Note', 'កំណត់')]);
    var rows = x.rows.slice().sort(function (a, b) { var o = { diff: 0, missing: 1, nodata: 2, ok: 3 }; return (o[x.cmp[a.id].state] - o[x.cmp[b.id].state]) || String(a.emp).localeCompare(String(b.emp), undefined, { numeric: true }); });
    return '<table style="border-collapse:collapse;font-size:12px;min-width:640px;width:100%"><thead><tr>' + head.map(function (t, i) { return '<th style="text-align:left;padding:4px 6px;border-bottom:1px solid #cbd5e1;background:#f8fafc;position:sticky;top:0' + (i === 0 ? ';left:0;z-index:2' : '') + '">' + esc(t) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) {
        var c = x.cmp[r.id], ui = STATE_UI[c.state];
        var cells = [r.emp, r.name, r.dept].concat(ot ? [r.date, r.hours] : [r.period, payName(r.payType), r.amount == null ? (r.amountRaw || '') : (r.cur === 'KHR' ? '៛' : '$') + r.amount]).concat([c.sys == null ? '' : c.sys]);
        return '<tr>' + cells.map(function (v, i) { return '<td style="padding:4px 6px;border-bottom:1px solid #f1f5f9' + (i === 0 ? ';position:sticky;left:0;background:#fff;font-weight:700' : '') + '">' + esc(v) + '</td>'; }).join('') +
          '<td style="padding:4px 6px;border-bottom:1px solid #f1f5f9;color:' + ui[1] + '" title="' + esc(c.why) + '">' + ui[0] + ' ' + esc(stateName(c.state)) + (c.why ? '<br><small>' + esc(c.why) + '</small>' : '') + '</td>' +
          '<td style="padding:4px 6px;border-bottom:1px solid #f1f5f9' + (r.sign === 'signed' ? '' : ';color:#b91c1c;font-weight:700') + '">' + esc(signName(r.sign)) + '</td>' +
          '<td style="padding:4px 6px;border-bottom:1px solid #f1f5f9">' + esc(r.note || '') + (r.history && r.history.length ? ' <small style="color:#64748b">(' + esc(L('改過 ', 'edited ', 'កែ ')) + r.history.length + ')</small>' : '') + '</td></tr>';
      }).join('') + '</tbody></table>' +
      (x.sheet.preview ? '<details style="margin-top:6px"><summary>' + esc(L('檢視原始單據', 'View the original form', 'មើលឯកសារដើម')) + '</summary><img src="' + esc(x.sheet.preview) + '" alt="" style="max-width:100%"></details>' : '') +
      '<div style="margin-top:6px"><button type="button" class="hph-sub" data-paper-csv="' + esc(x.sheet.id) + '">⬇ CSV</button></div>';
  }
  async function csv(sheetId) {
    var list = await summary(), x = list.filter(function (y) { return y.sheet.id === sheetId; })[0]; if (!x) return;
    var ot = x.sheet.type === 'paper_ot', head = ['emp', 'name', 'dept'].concat(ot ? ['date', 'from', 'to', 'hours'] : ['period', 'payType', 'amount', 'currency']).concat(['system', 'check', 'signature', 'note']);
    var lines = [head.join(',')].concat(x.rows.map(function (r) { var c = x.cmp[r.id]; return [r.emp, r.name, r.dept].concat(ot ? [r.date, r.from, r.to, r.hours] : [r.period, r.payType, r.amount == null ? r.amountRaw : r.amount, r.cur]).concat([c.sys == null ? '' : c.sys, c.state, r.sign, r.note]).map(function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }));
    var a = doc.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' })); a.download = 'VRT_paper_check_' + (x.periods[0] || '') + '_' + x.sheet.type + '.csv'; doc.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  async function mountPanel(host) {
    if (!host) return;
    host.innerHTML = await panelHtml();
    host.querySelectorAll('[data-paper-open]').forEach(function (b) { b.onclick = function () { var d = host.querySelector('[data-paper-detail="' + b.dataset.paperOpen + '"]'); if (d) d.hidden = !d.hidden; }; });
    host.querySelectorAll('[data-paper-csv]').forEach(function (b) { b.onclick = function () { csv(b.dataset.paperCsv); }; });
    host.querySelectorAll('[data-paper-del]').forEach(function (b) { b.onclick = async function () { var s = DB.sheets[b.dataset.paperDel]; if (!s || !confirm(L('刪除這一張單據的辨識結果（' + s.ids.length + ' 列）？不影響薪資資料。', 'Delete the recognized rows of this one sheet (' + s.ids.length + ')? Payroll data is not affected.', 'លុប?'))) return; await removeSheet(s.id); mountPanel(host); }; });
  }

  g.HRPayPaper = {
    version: '1.0', TYPES: TYPES, PAY: PAY, guessType: guessType, guessPay: guessPay, typeName: typeName,
    review: review, commit: commit, removeSheet: removeSheet, summary: summary, compare: function () { return refs().then(compare); },
    mountPanel: mountPanel, push: push, pull: pull, syncLabel: syncLabel, onChange: function (f) { listeners.push(f); },
    has: async function (hash) { await load(); return !!(hash && DB.sheets[hash]); },
    _t: { checkId: checkId, checkSign: checkSign, nearIds: nearIds, sameDept: sameDept, hintFor: hintFor, fixYear: fixYear, sheetPeriod: sheetPeriod, problem: problem, recKey: recKey, monthOf: monthOf, hoursOf: hoursOf, idKey: idKey, refs: refs, reset: function () { DB = null; SYNC = { state: 'local', at: 0, msg: '' }; } }
  };
})(window);
