/**
 * JO TEX Scan · المخزن
 * هاد الكود بينلصق جوّا جدول جوجل "JO TEX - المخزن والأكواد" (Extensions ← Apps Script).
 *
 * السكنر بيبعت كل حركة (وارد، صادر، مرتجع) لهون، والكود بيسجّلها بالجدول وبيحسب الرصيد.
 * بدون كلمة السر ما بيرجّع ولا رقم.
 */
const PASSWORD = '';   // ← اكتب كلمة السر بين العلامتين، 6 أحرف أو أرقام على الأقل

const TZ = 'Africa/Cairo';
const MIN_PASS = 6;
const MAX_FAILS = 50;            // بعد 50 محاولة غلط بيوقف 5 دقايق
const CODES_TAB = 'الأكواد';      // منقراه بس، ما منغيّر فيه شي
const BAL_TAB = 'الرصيد';
const PLACES = [[1, 'مخزن'], [2, 'محل']];   // المكانين، نفس الزر اللي بالسكنر. كل واحد إلو رصيدو
const README_TAB = 'اقرأني';
const DEV_TAB = 'الموبايلات';     // مين مسموح إلو يشتغل. إنت بتغيّر عمود الحالة، والكود ما بيشيل ولا سطر
const ST_WAIT = 'ناطر موافقة', ST_OK = 'مسموح', ST_STOP = 'موقوف', ST_WIPE = 'مسح كل شيء';
const IN_REC = 'يسجّل', IN_VIEW = 'يشوف بس', IN_HIDE = 'مخفي';   // عمود الوارد: مين بيشوف خانة الوارد ومين بيسجّل فيها
const SEE = 'يشوف', SEE_NO = 'مخفي';      // عمود الرصيد: مين بيشوف أرقام الرصيد. المخفي بيضل يسحب عادي
const VOID = 'ملغي';
const T_SET = 'رصيد أول', T_IN = 'وارد';

// الأعمدة بتنعرف من عنوانها، فإذا زدت عمود من عندك أو غيّرت الترتيب ما بيخرب شي
const COL = { at: 'التاريخ', b: 'الباركود', c: 'الكود', col: 'اللون', n: 'عدد التوبات', kg: 'الوزن (كغ)', k: 'العميل',
  note: 'ملاحظات', wn: 'محل / مخزن', t: 'النوع', who: 'سجّله', m: 'طريقة التسجيل', st: 'الحالة', id: 'رقم الحركة',
  dy: 'المصبغة', pn: 'رقم الإذن', ms: 'رقم الرسالة', raw: 'خام (كغ)', pap: 'وزن الورقة (كغ)' };
const TABS = {
  in:  { name: 'وارد',  cols: ['at', 'c', 'col', 'n', 'kg', 'note', 'wn', 't', 'who', 'st', 'id', 'dy', 'pn', 'ms', 'raw', 'pap'] },
  out: { name: 'صادر',  cols: ['at', 'b', 'c', 'kg', 'k', 'wn', 'col', 'n', 'who', 'm', 'st', 'id'] },
  ret: { name: 'مرتجع', cols: ['at', 'b', 'c', 'kg', 'k', 'wn', 'col', 'n', 'who', 'm', 'st', 'id'] }
};
const DCOL = { who: 'الاسم', st: 'الحالة', can: 'الوارد', see: 'الرصيد', ph: 'الموبايل', note: 'ملاحظة', first: 'أول مرة', last: 'آخر مرة', id: 'رمز الموبايل' };
const HOW = { cam: 'كاميرا', kb: 'سكنر بلوتوث', photo: 'صورة', man: 'يدوي' };

function doGet() { return out_({ ok: true, app: 'jotex-warehouse', v: 7, ready: PASSWORD.length >= MIN_PASS }); }

function doPost(e) {
  let body = null;
  try { body = JSON.parse(e.postData.contents); } catch (err) {}
  if (!body || typeof body !== 'object') return out_({ ok: false, error: 'body' });
  if (PASSWORD.length < MIN_PASS) return out_({ ok: false, error: 'setpass' });
  if (body.chk) {                                                  // موبايل موقوف أو ممسوح: ما عاد عليه كلمة السر، بيسأل بس إذا لازم ينمسح
    try { return out_(chk_(SpreadsheetApp.getActive(), body)); } catch (err) { return out_({ ok: false, error: 'server' }); }
  }
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('fails') || 0);
  if (fails >= MAX_FAILS) return out_({ ok: false, error: 'locked' });
  if (String(body.pin || '') !== PASSWORD) {
    cache.put('fails', String(fails + 1), 300);
    Utilities.sleep(1000);
    return out_({ ok: false, error: 'pin' });
  }
  try {
    const p = gate_(SpreadsheetApp.getActive(), body);              // كلمة السر صح، بس الموبايل لازم يكون مسموح كمان
    if (p.no === 'wipe' && p.was && Array.isArray(body.ops) && body.ops.length) {   // قبل ما ينمسح، السحوبات اللي ناطرة عليه بتتسجّل حتى ما يخرب الرصيد
      const w = handle_(body, p.can, 0);
      return out_(w.ok ? { ok: false, error: 'wipe', done: w.done, bad: w.bad } : w);
    }
    return out_(p.no ? { ok: false, error: p.no } : handle_(body, p.can, p.see));
  }
  catch (err) { return out_({ ok: false, error: 'server', msg: String(err && err.message || err).slice(0, 200) }); }
}

function out_(o) { o.v = 7; return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ================= الموبايلات =================
 * كل موبايل إلو سطر: موبايل جديد أو اسم تغيّر = "ناطر موافقة"، وما بياخد ولا رقم لحد ما تكتب "مسموح".
 * "موقوف" بيوقّف هالموبايل لحالو وبيمسح المخزن من عليه أول ما يفتح ومعو نت. أي كلمة تانية بالحالة = ناطر.
 * عمود الوارد: "يسجّل" = بيسجّل أذونات ورصيد، "يشوف بس" = بيشوف بدون ما يسجّل، "مخفي" أو فاضي = ما بيوصلو شي عن الوارد.
 * عمود الرصيد: "يشوف" = بيوصلو الرصيد، "مخفي" أو فاضي = بيسحب وبيرجّع عادي وما بيوصلو ولا رقم رصيد.
 * "مسح كل شيء" بيمسح السكنر كلو من على الموبايل (طلبيات وزباين ومخزن) أول ما يفتح ومعو نت، وبعدها الحالة بتصير "موقوف" لحالها.
 * ليرجع يشتغل من جديد: "مسموح"، وبيكتب كلمة السر واسمو مرة تانية.
 * بترجّع { no: سبب الرفض } أو { no: '', can: 0 مخفي، 1 يشوف، 2 يسجّل، see: 0 أو 1 }. */
function gate_(ss, body) {
  const key = String(body.key || ''), who = text_(body.who).slice(0, 60);
  if (!/^[a-z0-9]{16,40}$/.test(key)) return { no: 'old' };                 // نسخة قديمة من السكنر
  if (!who) return { no: 'who' };
  const props = PropertiesService.getDocumentProperties(), pk = 'dev:' + key;
  let d = devs_(ss, key);
  const known = function () { const n = props.getProperty(pk); return n === null || n === norm_(who); };
  const answer = function () {
    if (d.st === ST_WIPE) return { no: 'wipe', can: d.can, was: props.getProperty('ok:' + key) === '1' };
    if (d.st !== ST_OK) return { no: d.st === ST_STOP ? 'stop' : 'wait' };
    if (props.getProperty('ok:' + key) !== '1') props.setProperty('ok:' + key, '1');    // انسمحلو مرة، فاللي سجّلو بيتصدّق وقت المسح
    return { no: '', can: d.can, see: d.see };
  };
  if (d.rows.length && (d.st === ST_STOP || d.st === ST_WIPE || known())) {
    if (d.fresh) return answer();
    const quick = LockService.getScriptLock();                      // بس لنكتب "آخر مرة"، وإذا مشغول مش مشكلة
    if (quick.tryLock(200)) {
      try {
        d = devs_(ss, key);
        d.rows.forEach(function (i) { d.sh.getRange(i + 1, d.at.last + 1).setValue(new Date()); });
        if (d.st === ST_OK && props.getProperty(pk) === null) props.setProperty(pk, norm_(who));
        SpreadsheetApp.flush();
      } finally { quick.releaseLock(); }
    }
    return d.rows.length ? answer() : { no: 'wait' };
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { no: 'busy' };
  try {
    d = devs_(ss, key, true);
    const now = new Date(), put = function (i, k, v) { d.sh.getRange(i + 1, d.at[k] + 1).setValue(v); };
    if (d.st === ST_STOP || d.st === ST_WIPE) return answer();
    if (d.rows.length) {
      if (known()) return answer();
      d.rows.forEach(function (i) {                                 // نفس الموبايل، اسم تاني
        const was = text_(d.data[i][d.at.who]);
        put(i, 'st', ST_WAIT); put(i, 'who', safe_(who)); put(i, 'note', safe_('غيّر اسمه، كان: ' + was)); put(i, 'last', now);
      });
    } else {
      if (d.waiting >= 100) return { no: 'wait' };                          // حتى ما ينعبّى الجدول بطلبات
      const r = d.head.map(function () { return ''; }), i = d.data.length;
      r[d.at.who] = safe_(who); r[d.at.st] = ST_WAIT; r[d.at.can] = IN_HIDE; r[d.at.see] = SEE_NO; r[d.at.ph] = safe_(text_(body.ph).slice(0, 40)); r[d.at.first] = now; r[d.at.last] = now; r[d.at.id] = key;
      if (d.sh.getMaxRows() < i + 1) d.sh.insertRowsAfter(d.sh.getMaxRows(), 50);
      d.sh.getRange(i + 1, 1, 1, r.length).setValues([r]);
      lists_(d.sh, d.at, i + 1, 1);
    }
    props.setProperty(pk, norm_(who));
    SpreadsheetApp.flush();
    return { no: 'wait' };
  } finally { lock.releaseLock(); }
}

/* بدون كلمة سر، برمز الموبايل السري بس، وما بترجّع غير "امسح" أو "لأ". chk 1 = سؤال، chk 2 = انمسح */
function chk_(ss, body) {
  const key = String(body.key || ''), no = { ok: false, error: 'no' };
  if (!/^[a-z0-9]{16,40}$/.test(key)) return no;
  let d = devs_(ss, key);
  if (d.st !== ST_WIPE) return no;
  if (body.chk !== 2) return { ok: false, error: 'wipe' };
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, error: 'busy' };
  try {
    d = devs_(ss, key);
    if (d.st !== ST_WIPE) return no;
    d.rows.forEach(function (i) {
      const was = text_(d.data[i][d.at.note]);
      d.sh.getRange(i + 1, d.at.st + 1).setValue(ST_STOP);
      d.sh.getRange(i + 1, d.at.note + 1).setValue(safe_((was ? was + ' · ' : '') + 'انمسح كل شيء ' + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd')));
      d.sh.getRange(i + 1, d.at.last + 1).setValue(new Date());
    });
    SpreadsheetApp.flush();
    return { ok: true };
  } finally { lock.releaseLock(); }
}

/* قوائم الاختيار لأسطر الموبايلات */
function lists_(sh, at, row, n) {
  sh.getRange(row, at.st + 1, n, 1).setDataValidation(pick_([ST_OK, ST_WAIT, ST_STOP, ST_WIPE]));
  sh.getRange(row, at.can + 1, n, 1).setDataValidation(pick_([IN_HIDE, IN_VIEW, IN_REC]));
  sh.getRange(row, at.see + 1, n, 1).setDataValidation(pick_([SEE_NO, SEE]));
}

function pick_(list) { return SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(true).build(); }

/* تبويب الموبايلات متل ما هو هلأ، وأسطر هالموبايل. make = اعمله إذا مش موجود */
function devs_(ss, key, make) {
  const keys = Object.keys(DCOL), none = { rows: [], st: '', can: 0, see: 0, fresh: false, waiting: 0 };
  let sh = ss.getSheetByName(DEV_TAB);
  if (!sh) {
    if (!make) return none;
    sh = ss.insertSheet(DEV_TAB, ss.getSheets().length); sh.setRightToLeft(true); sh.setFrozenRows(1);
  }
  let data = sh.getDataRange().getValues(), head = data[0].map(text_), at = {};
  if (make && head.indexOf(DCOL.see) < 0 && head.indexOf(DCOL.can) >= 0) {      // عمود الرصيد بيجي جنب الوارد
    const c = head.indexOf(DCOL.can) + 1;
    sh.insertColumnAfter(c); sh.getRange(1, c + 1).setValue(DCOL.see).setFontWeight('bold'); sh.setColumnWidth(c + 1, 130);
    data = sh.getDataRange().getValues(); head = data[0].map(text_); at.fill = true;
  }
  while (head.length && !head[head.length - 1]) head.pop();
  const miss = keys.filter(function (k) { return head.indexOf(DCOL[k]) < 0; });
  if (miss.length) {
    if (!make) return none;
    if (miss.indexOf('see') >= 0) at.fill = true;
    if (sh.getMaxColumns() < head.length + miss.length) sh.insertColumnsAfter(sh.getMaxColumns(), head.length + miss.length - sh.getMaxColumns());
    sh.getRange(1, head.length + 1, 1, miss.length).setValues([miss.map(function (k) { return DCOL[k]; })]).setFontWeight('bold');
    miss.forEach(function (k) {
      head.push(DCOL[k]);
      if (k === 'first' || k === 'last') sh.getRange(2, head.length, sh.getMaxRows() - 1, 1).setNumberFormat('yyyy-mm-dd hh:mm');
      if (k === 'id' || k === 'ph') sh.getRange(2, head.length, sh.getMaxRows() - 1, 1).setNumberFormat('@');
      if (k === 'st' || k === 'can' || k === 'see') sh.setColumnWidth(head.length, 130);
    });
  }
  keys.forEach(function (k) { at[k] = head.indexOf(DCOL[k]); });
  const out = { sh: sh, at: at, head: head, data: data, rows: [], st: '', can: 2, see: 1, fresh: true, waiting: 0 }, seen = {};
  const bare = function (v) { return norm_(v).replace(/[\u064B-\u0652]/g, ''); };      // "يسجل" متل "يسجّل"
  const right = function (v) { const x = bare(v); return x === bare(IN_REC) ? 2 : x === bare(IN_VIEW) || x === 'يشوف' ? 1 : 0; };
  const sees = function (v) { return /^يشوف/.test(bare(v)) ? 1 : 0; };
  const word = function (v) { const x = norm_(v); return /^مسح كل شي[ءئ]?$/.test(x) ? ST_WIPE : x === norm_(ST_OK) ? ST_OK : x === norm_(ST_STOP) ? ST_STOP : ST_WAIT; };
  if (at.fill && data.length > 1) {                                 // أول مرة بينضاف العمود: اللي إلو وارد بيشوف الرصيد، والباقي مخفي
    lists_(sh, at, 2, data.length - 1);
    data.forEach(function (r, i) {
      while (r.length < head.length) r.push('');
      if (i && text_(r[at.id]) && !text_(r[at.see])) { r[at.see] = right(r[at.can]) ? SEE : SEE_NO; sh.getRange(i + 1, at.see + 1).setValue(r[at.see]); }
    });
  }
  data.forEach(function (r, i) {
    if (!i) return;
    const st = word(r[at.st]);
    if (text_(r[at.id]) !== key) { if (st === ST_WAIT && text_(r[at.id])) out.waiting++; return; }
    out.rows.push(i); seen[st] = true; out.can = Math.min(out.can, right(r[at.can])); out.see = Math.min(out.see, sees(r[at.see]));
    const l = r[at.last];
    if (!(l instanceof Date) || Date.now() - l.getTime() > 600000) out.fresh = false;
  });
  if (!out.rows.length) out.can = out.see = 0;
  out.st = seen[ST_WIPE] ? ST_WIPE : seen[ST_STOP] ? ST_STOP : seen[ST_WAIT] ? ST_WAIT : seen[ST_OK] ? ST_OK : '';   // سطرين لنفس الموبايل: الأشد
  return out;
}

/* see 0 = الرصيد مخفي: الحركات بتتسجّل والجدول بيتحدّث، بس الجواب بيرجع بدون ولا رقم رصيد */
function handle_(body, can, see) {
  const ops = Array.isArray(body.ops) ? body.ops.slice(0, 200) : [];
  const ss = SpreadsheetApp.getActive(), xl = can && body.prm ? xl_(body) : undefined;
  const marked = can === 2 && markTake_(body.mk);
  let lock = null;
  try {
    let db = null;
    if (!ops.length && !marked && ss.getSheetByName(README_TAB)) {           // قراءة بس: بدون قفل، إلا إذا في أسطر مكتوبة بالإيد لسا ما ترقّمت
      db = open_(ss);
      if (db.loose) db = null;
    }
    if (!db) {
      lock = LockService.getScriptLock();
      if (!lock.tryLock(25000)) { lock = null; return { ok: false, error: 'busy' }; }
      db = open_(ss);
    }
    if (lock) stamp_(db);
    const res = apply_(db, ops, skew_(body.now), can);
    if (lock) commit_(db);
    const bal = balances_(db);
    if (lock || ops.length) writeBalance_(ss, db, bal);
    return { ok: true, now: Date.now(), bal: see ? bal : {}, mk: see ? marks_() : undefined, done: res.done, bad: res.bad, warn: db.warn, can: can, see: see ? 1 : 0,
      log: body.log && (see || (can && body.log.t === 'in')) ? log_(db, body.log, can) : null, prm: can && body.prm ? permits_(db, String(body.prm)) : null, xl: xl };
  } finally {
    if (lock) { SpreadsheetApp.flush(); lock.releaseLock(); }
  }
}

/* إذا ساعة الموبايل غلط (أكتر من دقيقتين) منصلّح وقت الحركة على ساعة جوجل */
function skew_(now) {
  const d = Date.now() - Number(now);
  return isFinite(d) && Math.abs(d) > 120000 ? d : 0;
}

/* ================= فتح الجدول ================= */

function text_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return String(v);
  return String(v).trim();
}
function digits_(s) {
  return text_(s).replace(/[٠-٩]/g, function (d) { return d.charCodeAt(0) - 1632; }).replace(/[۰-۹]/g, function (d) { return d.charCodeAt(0) - 1776; });
}
function num_(v) {                                                  // null = فاضي أو مش رقم
  if (typeof v === 'number') return isFinite(v) ? v : null;
  const s = digits_(v).replace(/[,٬]/g, '').replace('٫', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}
function norm_(s) { return text_(s).replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').toLowerCase(); }
function safe_(v) { const s = text_(v).slice(0, 200); return /^[=+\-@']/.test(s) ? "'" + s : s; }   // حتى ما ينقرا نص كمعادلة

function open_(ss) {
  const db = { names: PLACES, tabs: {}, warn: [], loose: 0, ids: {} };
  Object.keys(TABS).forEach(function (t) {
    const def = TABS[t];
    let sh = ss.getSheetByName(def.name);
    if (!sh) { sh = ss.insertSheet(def.name, ss.getSheets().length); sh.setRightToLeft(true); sh.setFrozenRows(1); }
    const data = sh.getDataRange().getValues();
    const head = (data[0] || []).map(text_), at = {};
    while (head.length && !head[head.length - 1]) head.pop();
    const miss = def.cols.filter(function (k) { return head.indexOf(COL[k]) < 0; });
    if (miss.length) {
      const from = head.length + 1;
      if (sh.getMaxColumns() < head.length + miss.length) sh.insertColumnsAfter(sh.getMaxColumns(), head.length + miss.length - sh.getMaxColumns());
      sh.getRange(1, from, 1, miss.length).setValues([miss.map(function (k) { return COL[k]; })]).setFontWeight('bold');
      miss.forEach(function (k) { head.push(COL[k]); });
    }
    def.cols.forEach(function (k) { at[k] = head.indexOf(COL[k]); });
    if (miss.length) {
      const f = function (k, fmt) { if (at[k] >= 0 && at[k] !== undefined) sh.getRange(2, at[k] + 1, sh.getMaxRows() - 1, 1).setNumberFormat(fmt); };
      f('at', 'yyyy-mm-dd hh:mm:ss'); f('b', '@'); f('id', '@'); f('kg', '#,##0.000'); f('raw', '#,##0.000'); f('pap', '#,##0.000');
    }
    const rows = data.slice(1).map(function (r) { r = r.slice(); while (r.length < head.length) r.push(''); return r; });
    db.tabs[t] = { sh: sh, at: at, w: head.length, rows: rows, old: rows.length, dirty: {} };
    rows.forEach(function (r, i) {
      const id = text_(r[at.id]);
      if (id) { db.ids[id] = [t, i]; return; }
      if (r.every(function (v) { return text_(v) === ''; })) return;
      if (parse_(db, t, i)) db.loose++; else db.warn.push(def.name + ' سطر ' + (i + 2));
    });
  });
  return db;
}

function whOf_(db, tab, r) {
  const s = norm_(text_(r[tab.at.wn]).replace(/[^\u0600-\u06FF0-9 ]/g, '')).trim().replace(/^ال/, '');   // "📦 مخزن" و"المخزن" متل "مخزن"
  for (let i = 0; i < db.names.length; i++) if (db.names[i][1] === s) return db.names[i][0];
  return null;
}

/* سطر ← حركة مفهومة، أو null */
function parse_(db, t, i) {
  const tab = db.tabs[t], r = tab.rows[i], a = tab.at;
  const c = num_(r[a.c]), w = whOf_(db, tab, r), n0 = num_(r[a.n]), kg = num_(r[a.kg]);
  if (!Number.isInteger(c) || c <= 0 || w === null) return null;
  if (t === 'in' ? (n0 === null && kg === null) : kg === null) return null;
  const n = n0 === null ? (t === 'in' ? 0 : 1) : n0;
  if (n < 0 || (kg || 0) < 0) return null;
  const kind = t !== 'in' ? t : (norm_(r[a.t]) === norm_(T_SET) || norm_(r[a.t]) === 'جرد' ? 'set' : 'in');
  let at = r[a.at];
  if (!(at instanceof Date)) {
    const m = digits_(at).match(/^(\d{4})[-\/](\d\d?)[-\/](\d\d?)(?:[ T]+(\d\d?):(\d\d)(?::(\d\d))?)?/);
    at = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0)) : null;
  }
  return { t: kind, c: c, w: w, n: n, g: Math.round((kg || 0) * 1000), at: at ? at.getTime() : null, off: norm_(r[a.st]) === norm_(VOID) };
}

/* أسطر مكتوبة بالإيد بالجدول (أو من اللابتوب): منعطيها رقم حركة ووقت */
function stamp_(db) {
  if (!db.loose) return;
  const now = new Date(), day = function (d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); };
  Object.keys(db.tabs).forEach(function (t) {
    const tab = db.tabs[t], a = tab.at;
    tab.rows.forEach(function (r, i) {
      if (text_(r[a.id])) return;
      const m = parse_(db, t, i);
      if (!m) return;
      let at = m.at === null ? now : new Date(m.at);
      if (m.at !== null && Utilities.formatDate(at, TZ, 'HH:mm:ss') === '00:00:00') {   // تاريخ بدون ساعة
        if (day(at) === day(now)) at = now;
        else if (m.t !== 'set') at = new Date(at.getTime() + 86399000);                  // الوارد القديم: آخر النهار
      }
      const id = 'x-' + Utilities.getUuid();
      r[a.id] = id; r[a.at] = at; r[a.wn] = name_(db, m.w);
      if (t === 'in' && !text_(r[a.t])) r[a.t] = T_IN;
      if (t !== 'in' && !text_(r[a.n])) r[a.n] = 1;
      db.ids[id] = [t, i]; tab.dirty[i] = true;
    });
  });
  db.loose = 0;
}

/* ================= تسجيل الحركات ================= */

function apply_(db, ops, skew, can) {
  const done = [], bad = [], NO = 'ما إلك صلاحية تسجّل وارد';
  const locked = function (op) { return can < 2 && (op.t === 'in' || op.t === 'set' || (Array.isArray(op.ids) && op.ids.some(function (id) { return db.ids[id] && db.ids[id][0] === 'in'; }))); };
  ops.forEach(function (op) {
    const q = String(op && op.q || '');
    let err = '';
    if (!op || !q) err = 'شكل الحركة غلط';
    else if (locked(op)) err = NO;
    else if (op.op === 'add') err = add_(db, op, skew);
    else if (op.op === 'void' || op.op === 'back') err = each_(db, op.ids, function (tab, r) { r[tab.at.st] = op.op === 'void' ? VOID : ''; });
    else if (op.op === 'edit') {
      const nm = op.w ? name_(db, op.w) : '';
      if (op.w && !nm) err = 'المكان مش معروف';
      else err = each_(db, op.ids, function (tab, r) {
        if (op.k !== undefined && tab.at.k !== undefined) r[tab.at.k] = safe_(op.k);
        if (op.w) r[tab.at.wn] = nm;
      });
    } else err = 'نوع الحركة مش معروف';
    if (err) bad.push([q, err]); else done.push(q);
  });
  return { done: done, bad: bad };
}

function name_(db, w) { for (let i = 0; i < db.names.length; i++) if (db.names[i][0] === Number(w)) return db.names[i][1]; return ''; }

function add_(db, op, skew) {
  const id = String(op.id || '');
  if (!/^w-[a-z0-9-]{8,60}$/.test(id)) return 'رقم الحركة غلط';
  if (db.ids[id]) return '';                                        // وصلت من قبل: ما بتتسجّل مرتين
  const t = op.t === 'set' ? 'in' : op.t;
  if (!TABS[t]) return 'نوع الحركة مش معروف';
  const c = Number(op.c), n = Number(op.n), g = Number(op.g), nm = name_(db, op.w);
  if (!Number.isInteger(c) || c <= 0 || c > 999999) return 'الكود غلط';
  if (!Number.isInteger(n) || n < 0 || n > 1000000 || !Number.isInteger(g) || g < 0 || g > 1e10) return 'العدد أو الوزن غلط';
  if (op.t !== 'set' && !n && !g) return 'العدد والوزن صفر';
  if (!nm) return 'المكان مش معروف';
  let at = Number(op.at) + skew;
  if (!isFinite(at) || at > Date.now()) at = Date.now();
  const tab = db.tabs[t], a = tab.at, r = [];
  for (let i = 0; i < tab.w; i++) r.push('');
  const put = function (k, v) { if (a[k] !== undefined && a[k] >= 0) r[a[k]] = v; };
  put('at', new Date(at)); put('c', c); put('col', safe_(op.col)); put('n', n); put('kg', g / 1000); put('note', safe_(op.note));
  put('wn', nm); put('t', op.t === 'set' ? T_SET : T_IN); put('who', safe_(op.who)); put('k', safe_(op.k));
  put('b', /^\d{13}$/.test(String(op.b || '')) ? String(op.b) : ''); put('m', HOW[op.m] || ''); put('id', id);
  if (t === 'in' && op.pn !== undefined) {                          // لون من إذن مصبغة. الخام ووزن الورقة للعلم بس، ما بيدخلوا بالرصيد
    const kg = function (v) { v = Number(v); return Number.isInteger(v) && v > 0 && v <= 1e10 ? v / 1000 : ''; };
    put('dy', safe_(text_(op.dy).slice(0, 40))); put('pn', safe_(text_(op.pn).slice(0, 20))); put('ms', safe_(text_(op.ms).slice(0, 20))); put('raw', kg(op.raw)); put('pap', kg(op.pap));
  }
  tab.rows.push(r);
  db.ids[id] = [t, tab.rows.length - 1];
  return '';
}

function each_(db, ids, fn) {
  if (!Array.isArray(ids) || !ids.length) return 'ما في حركة';
  const miss = ids.filter(function (id) { return !db.ids[id]; });
  ids.forEach(function (id) {
    const p = db.ids[id]; if (!p) return;
    const tab = db.tabs[p[0]]; fn(tab, tab.rows[p[1]]); tab.dirty[p[1]] = true;
  });
  return miss.length ? 'حركة مش موجودة بالجدول' : '';
}

function commit_(db) {
  Object.keys(db.tabs).forEach(function (t) {
    const tab = db.tabs[t], sh = tab.sh;
    Object.keys(tab.dirty).map(Number).filter(function (i) { return i < tab.old; }).forEach(function (i) {
      const r = tab.rows[i];                                         // بس أعمدتنا، حتى ما نلمس عمود إلك
      TABS[t].cols.forEach(function (k) {
        if (['st', 'wn', 'k', 'id', 'at', 't', 'n'].indexOf(k) >= 0) sh.getRange(i + 2, tab.at[k] + 1).setValue(r[tab.at[k]]);
      });
    });
    const add = tab.rows.slice(tab.old);
    if (add.length) {
      const need = tab.old + 1 + add.length - sh.getMaxRows();
      if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need + 200);
      sh.getRange(tab.old + 2, 1, add.length, tab.w).setValues(add);
    }
  });
}

/* ================= الرصيد =================
 * لكل كود بكل مكان (مخزن أو محل): آخر "رصيد أول" هو البداية، وكل شي بعدو بيزيد أو بينقص.
 * الحركات اللي قبلو بتضل مسجّلة بس ما بتنحسب، لأنها داخلة بالعدّ.
 * bal[كود][مكان] = [وقت الرصيد الأول، توبات، غرام]، أو [0، توبات دخلت، توبات طلعت، غرام دخل، غرام طلع] إذا لسا ما انجرد
 */
function moves_(db) {
  const list = [];
  Object.keys(db.tabs).forEach(function (t) {
    db.tabs[t].rows.forEach(function (r, i) {
      const m = parse_(db, t, i);
      if (!m) return;
      m.s = Math.floor((m.at === null ? Date.now() : m.at) / 1000); m.r = r; m.tab = t; m.i = i;
      list.push(m);
    });
  });
  return list;
}

function balances_(db) {
  const list = db.moves = moves_(db), base = {}, bal = {};
  list.forEach(function (m) {
    if (m.off || m.t !== 'set') return;
    const k = m.c + '|' + m.w;
    if (!base[k] || m.s >= base[k].s) base[k] = m;
  });
  Object.keys(base).forEach(function (k) {
    const m = base[k]; (bal[m.c] = bal[m.c] || {})[m.w] = [m.s * 1000, m.n, m.g];
  });
  list.forEach(function (m) {
    if (m.off || m.t === 'set') return;
    const b = base[m.c + '|' + m.w], o = bal[m.c] = bal[m.c] || {};
    if (!b) { const x = o[m.w] = o[m.w] || [0, 0, 0, 0, 0], j = m.t === 'out' ? 2 : 1; x[j] += m.n; x[j + 2] += m.g; return; }
    if (m.s < b.s) return;
    const sg = m.t === 'out' ? -1 : 1;
    o[m.w][1] += sg * m.n; o[m.w][2] += sg * m.g;
  });
  return bal;
}

function log_(db, q, can) {
  const lim = Math.min(Number(q.lim) || 30, 100), a = db.tabs;
  return db.moves.filter(function (m) { return (can || m.tab !== 'in') && (!q.c || m.c === Number(q.c)) && (!q.t || m.tab === q.t); })
    .sort(function (x, y) { return y.s - x.s || y.i - x.i; }).slice(0, lim).map(function (m) {
      const at = a[m.tab].at;
      return { id: text_(m.r[at.id]), t: m.t, at: m.s * 1000, c: m.c, w: m.w, n: m.n, g: m.g, off: m.off ? 1 : 0,
        k: at.k === undefined ? '' : text_(m.r[at.k]), who: text_(m.r[at.who]), note: at.note === undefined ? '' : text_(m.r[at.note]) };
    });
}

/* ليش الإذن ما انكتب بالإكسل: برنامج اللابتوب (رمزه بيبدا بـ ex) بيبعت حالته، والسكنر بيقراها مع الأذونات. ما بتلمس الجدول ولا الرصيد.
 * { at: وقتها، no: [[رمز الإذن، السبب]]، ok: [رموز اللي انكتبوا] }. كل مرة الحالة كاملة، وبتحل محل اللي قبلها */
function xl_(body) {
  try {
    const props = PropertiesService.getDocumentProperties(), cache = CacheService.getScriptCache(), x = body.xl;
    if (x && typeof x === 'object' && /^ex/.test(String(body.key || ''))) {
      const id = function (v) { return text_(v).slice(0, 120); };
      const v = JSON.stringify({ at: Number(x.at) || Date.now(),
        no: (Array.isArray(x.no) ? x.no : []).filter(Array.isArray).slice(0, 40).map(function (r) { return [id(r[0]), text_(r[1]).slice(0, 160)]; }),
        ok: (Array.isArray(x.ok) ? x.ok : []).slice(0, 150).map(id) });
      const put = { 'xl:n': String(Math.ceil(v.length / 3000)) };
      for (let i = 0; i * 3000 < v.length; i++) put['xl:' + i] = v.slice(i * 3000, (i + 1) * 3000);
      props.setProperties(put); cache.put('xl', v, 21600);
      return JSON.parse(v);
    }
    let v = cache.get('xl');
    if (!v) {
      const n = Number(props.getProperty('xl:n') || 0); v = '';
      for (let i = 0; i < n; i++) v += props.getProperty('xl:' + i) || '';
      v = v || 'null'; cache.put('xl', v, 21600);
    }
    return JSON.parse(v);
  } catch (err) { return null; }                                    // هالخانة زيادة: غلط فيها ما بيوقّف التسجيل
}

/* تم جرد (1)، جرد غلط (0)، أو ولا شي (2، يعني انشالت العلامة عن الكل) لكل كود بكل مكان ("الكود:المكان"، لأن المحل ممكن يكون مظبوط والمخزن غلط): صاحب الجرد بيختارها من سهم الرصيد، وكل الموبايلات اللي بتشوف الرصيد بتشوفها. ما بتلمس الرصيد ولا الحركات.
 * بتنحفظ بعيد عن التبويبات، وبتبويب الرصيد بيبيّن "جرد غلط" واسم المكان بعمود الحالة. الأحدث بيغلب */
function marks_() {
  const cache = CacheService.getScriptCache(), was = cache.get('mk');
  if (was) return JSON.parse(was);
  const all = PropertiesService.getDocumentProperties().getProperties(), out = {};
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('mk:') !== 0) return;
    try { out[k.slice(3)] = JSON.parse(all[k]); } catch (err) {}
  });
  const v = JSON.stringify(out);
  if (v.length < 30000) cache.put('mk', v, 21600);
  return out;
}

function markTake_(mk) {
  if (!mk || typeof mk !== 'object' || Array.isArray(mk)) return false;
  const now = marks_(), put = {};
  Object.keys(mk).slice(0, 600).forEach(function (c) {
    const x = mk[c];
    if (!/^[1-9]\d{0,5}:[1-9]$/.test(c) || !Array.isArray(x)) return;
    const at = Math.min(Number(x[1]) || Date.now(), Date.now());
    const st = [0, 1, 2].indexOf(Number(x[0]));
    if (st < 0 || now[c] && (now[c][1] > at || now[c][1] === at && now[c][0] === st)) return;
    put['mk:' + c] = JSON.stringify([st, at, text_(x[2]).slice(0, 40)]);
  });
  if (!Object.keys(put).length) return false;
  PropertiesService.getDocumentProperties().setProperties(put);
  CacheService.getScriptCache().remove('mk');
  return true;
}

/* أذونات الوارد: سطر لكل لون. was = بصمة آخر نسخة عند الموبايل، وإذا ما تغيّر شي ما منبعت القائمة مرة تانية */
function permits_(db, was) {
  const a = db.tabs['in'].at, g = function (v) { const n = num_(v); return n === null ? 0 : Math.round(n * 1000); };
  const l = db.moves.filter(function (m) { return m.tab === 'in' && !m.off && (text_(m.r[a.pn]) || text_(m.r[a.dy])); })
    .sort(function (x, y) { return y.s - x.s || x.i - y.i; }).slice(0, 3000).map(function (m) {
      return { id: text_(m.r[a.id]), at: m.s * 1000, c: m.c, col: text_(m.r[a.col]), w: m.w, n: m.n, g: m.g, dy: text_(m.r[a.dy]), pn: text_(m.r[a.pn]), ms: text_(m.r[a.ms]),
        raw: g(m.r[a.raw]), pap: g(m.r[a.pap]), note: text_(m.r[a.note]), who: text_(m.r[a.who]) };
    });
  const sig = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(l), Utilities.Charset.UTF_8));
  return sig === was ? { s: sig } : { s: sig, l: l };
}

/* رصيد المكان [توبات، غرام]: من "رصيد أول"، أو من الوارد والمرتجع إذا بيغطّوا اللي طلع. null = ما انجرد (متل السكنر تماماً) */
function has_(v) {
  if (!v) return null;
  if (v[0]) return [v[1], v[2]];
  const n = v[1] - v[2], g = v[3] - v[4];
  return n < 0 || g <= -50 ? null : [n, g];
}

function writeBalance_(ss, db, bal) {
  const codes = [], seen = {};
  const ct = ss.getSheetByName(CODES_TAB);
  if (ct) ct.getDataRange().getValues().slice(1).forEach(function (r) {
    const c = num_(r[0]); if (Number.isInteger(c) && c > 0 && !seen[c]) { seen[c] = true; codes.push([c, text_(r[1])]); }
  });
  Object.keys(bal).forEach(function (c) { if (!seen[c]) codes.push([Number(c), '']); });
  const head = ['الكود', 'اللون'];
  db.names.forEach(function (n) { head.push(n[1] + ' (توبات)', n[1] + ' (كغ)'); });
  head.push('المجموع (توبات)', 'المجموع (كغ)', 'الحالة');
  const mk = marks_();
  const rows = codes.map(function (x) {
    const b = bal[x[0]] || {}, r = [x[0], safe_(x[1])];
    let n = 0, g = 0, k = 0;
    db.names.forEach(function (w) {
      const v = b[w[0]];
      const x = has_(v);
      if (x) { r.push(x[0], x[1] / 1000); n += x[0]; g += x[1]; k++; } else r.push('ما انجرد', '');
    });
    const wrong = db.names.filter(function (w) { const m = mk[x[0] + ':' + w[0]]; return m && m[0] === 0; }).map(function (w) { return w[1]; });
    r.push(k ? n : '', k ? g / 1000 : '', (!k ? 'ما انجرد' : (k < db.names.length ? 'انجرد جزء' : 'مجرود') + (n < 0 ? ' · ناقص، راجعه' : '')) + (wrong.length ? ' · جرد غلط: ' + wrong.join('، ') : ''));
    return r;
  });
  const all = [head].concat(rows);
  const sig = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(all), Utilities.Charset.UTF_8));
  const props = PropertiesService.getDocumentProperties();
  let sh = ss.getSheetByName(BAL_TAB);
  writeReadme_(ss);
  if (sh && props.getProperty('balsig') === sig) return;
  if (!sh) { sh = ss.insertSheet(BAL_TAB, ss.getSheets().length); sh.setRightToLeft(true); }
  if (sh.getMaxColumns() < head.length) sh.insertColumnsAfter(sh.getMaxColumns(), head.length - sh.getMaxColumns());
  if (sh.getMaxRows() < all.length) sh.insertRowsAfter(sh.getMaxRows(), all.length - sh.getMaxRows());
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).clearContent();
  sh.getRange(1, 1, all.length, head.length).setValues(all);
  sh.getRange(1, 1, 1, head.length).setFontWeight('bold'); sh.setFrozenRows(1);
  props.setProperty('balsig', sig);
}

function writeReadme_(ss) {
  if (ss.getSheetByName(README_TAB)) return;
  const sh = ss.insertSheet(README_TAB, ss.getSheets().length); sh.setRightToLeft(true);
  const t = ['هاد جدول المخزن. السكنر بيكتب فيه لحالو.', '',
    'وارد: كل بضاعة دخلت بالإجمالي. النوع "رصيد أول" يعني عدّيت اللون وهاد كل الموجود، والنوع "وارد" يعني زيادة على الموجود.',
    'صادر ومرتجع: كل توب بسطر.',
    'الرصيد: بينحسب لحالو من التبويبات التلاتة. لا تكتب فيه، لأنو بينمسح وبينكتب من جديد.',
    'خانة "محل / مخزن": من وين طلع التوب أو وين دخل. بتقبل كلمتين بس: مخزن أو محل، وكل واحد إلو رصيدو.',
    'الأكواد: قائمة الألوان، متل ما هي.',
    'الموبايلات: كل موبايل بسطر. بتكتب بالحالة "مسموح" ليشتغل، أو "موقوف" ليوقف وينمسح المخزن من عليه أول ما يفتح ومعه نت. لا تمسح السطر، غيّر الحالة.',
    'وعمود الوارد جنبها: "يسجّل" أو "يشوف بس" أو "مخفي". المخفي ما بيوصل موبايله شي عن الوارد.',
    'وعمود الرصيد: "يشوف" أو "مخفي". المخفي بيسحب وبيرجّع عادي، بس ما بيشوف ولا رقم رصيد.',
    '"مسح كل شيء" بالحالة: بيمسح السكنر كله من على الموبايل أول ما يفتح ومعه نت، وبعدها الحالة بتصير موقوف. ليرجع العامل: مسموح، وبيكتب كلمة السر واسمه من جديد.', '',
    'اللون اللي ما إلو "رصيد أول": الوارد والمرتجع بينحسبوا رصيدو. وإذا انسحب منو أكتر من اللي دخل بيضل "ما انجرد"، والسحب بيتسجّل بس ما بينقص من شي.',
    'بس تدخّل رصيدو الأول، كل حركة بعد هالوقت بتزيد أو بتنقص منو.',
    'الحركة الغلط ما منمسحها، منكتب بخانة الحالة "ملغي" وما بتنحسب.',
    'فيك تكتب سطر وارد بإيدك: التاريخ والكود وعدد التوبات والوزن ومخزن أو محل. الباقي بيتعبّى لحالو.', '',
    'مهم: لا تنشر هاد الجدول كلو على الويب. المنشور تبويب الأكواد وبس.'];
  sh.getRange(1, 1, t.length, 1).setValues(t.map(function (x) { return [x]; })).setWrap(true);
  sh.setColumnWidth(1, 640);
}
