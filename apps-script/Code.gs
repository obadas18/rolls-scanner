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
const WH_TAB = 'المخازن';         // أسماء المخازن: غيّر الاسم من هون
const README_TAB = 'اقرأني';
const VOID = 'ملغي';
const T_SET = 'رصيد أول', T_IN = 'وارد';

// الأعمدة بتنعرف من عنوانها، فإذا زدت عمود من عندك أو غيّرت الترتيب ما بيخرب شي
const COL = { at: 'التاريخ', b: 'الباركود', c: 'الكود', col: 'اللون', n: 'عدد التوبات', kg: 'الوزن (كغ)', k: 'العميل',
  note: 'ملاحظات', wn: 'محل / مخزن', t: 'النوع', who: 'سجّله', m: 'طريقة التسجيل', st: 'الحالة', w: 'رقم المخزن', id: 'رقم الحركة' };
const TABS = {
  in:  { name: 'وارد',  cols: ['at', 'c', 'col', 'n', 'kg', 'note', 'wn', 't', 'who', 'st', 'w', 'id'] },
  out: { name: 'صادر',  cols: ['at', 'b', 'c', 'kg', 'k', 'wn', 'col', 'n', 'who', 'm', 'st', 'w', 'id'] },
  ret: { name: 'مرتجع', cols: ['at', 'b', 'c', 'kg', 'k', 'wn', 'col', 'n', 'who', 'm', 'st', 'w', 'id'] }
};
const HOW = { cam: 'كاميرا', kb: 'سكنر بلوتوث', photo: 'صورة', man: 'يدوي' };

function doGet() { return out_({ ok: true, app: 'jotex-warehouse', v: 1, ready: PASSWORD.length >= MIN_PASS }); }

function doPost(e) {
  let body = null;
  try { body = JSON.parse(e.postData.contents); } catch (err) {}
  if (!body || typeof body !== 'object') return out_({ ok: false, error: 'body' });
  if (PASSWORD.length < MIN_PASS) return out_({ ok: false, error: 'setpass' });
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('fails') || 0);
  if (fails >= MAX_FAILS) return out_({ ok: false, error: 'locked' });
  if (String(body.pin || '') !== PASSWORD) {
    cache.put('fails', String(fails + 1), 300);
    Utilities.sleep(1000);
    return out_({ ok: false, error: 'pin' });
  }
  try { return out_(handle_(body)); }
  catch (err) { return out_({ ok: false, error: 'server', msg: String(err && err.message || err).slice(0, 200) }); }
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function handle_(body) {
  const ops = Array.isArray(body.ops) ? body.ops.slice(0, 200) : [];
  const ss = SpreadsheetApp.getActive();
  let lock = null;
  try {
    let db = null;
    if (!ops.length && ss.getSheetByName(README_TAB)) {           // قراءة بس: بدون قفل، إلا إذا في أسطر مكتوبة بالإيد لسا ما ترقّمت
      db = open_(ss);
      if (db.loose) db = null;
    }
    if (!db) {
      lock = LockService.getScriptLock();
      if (!lock.tryLock(25000)) { lock = null; return { ok: false, error: 'busy' }; }
      db = open_(ss);
    }
    if (lock) stamp_(db);
    const res = apply_(db, ops, skew_(body.now));
    if (lock) commit_(db);
    const bal = balances_(db);
    if (lock || ops.length) writeBalance_(ss, db, bal);
    return { ok: true, now: Date.now(), names: db.names, bal: bal, done: res.done, bad: res.bad, warn: db.warn,
      log: body.log ? log_(db, body.log) : null };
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
  const db = { tabs: {}, warn: [], loose: 0, ids: {} };
  let wt = ss.getSheetByName(WH_TAB);
  if (!wt) {
    wt = ss.insertSheet(WH_TAB, ss.getSheets().length); wt.setRightToLeft(true);
    wt.getRange(1, 1, 3, 2).setValues([['رقم المخزن', 'اسم المخزن'], [1, 'المخزن الأول'], [2, 'المخزن الثاني']]);
    wt.getRange(1, 1, 1, 2).setFontWeight('bold'); wt.setFrozenRows(1);
  }
  db.names = wt.getDataRange().getValues().slice(1).map(function (r) { return [num_(r[0]), text_(r[1])]; })
    .filter(function (r) { return Number.isInteger(r[0]) && r[0] > 0 && r[1]; });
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
      f('at', 'yyyy-mm-dd hh:mm:ss'); f('b', '@'); f('id', '@'); f('kg', '#,##0.000');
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
  const byNum = num_(r[tab.at.w]);
  if (byNum !== null) return db.names.some(function (n) { return n[0] === byNum; }) ? byNum : null;
  const s = norm_(r[tab.at.wn]);
  for (let i = 0; i < db.names.length; i++) if (norm_(db.names[i][1]) === s || String(db.names[i][0]) === digits_(s)) return db.names[i][0];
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
      r[a.id] = id; r[a.at] = at; r[a.w] = m.w;
      if (t === 'in' && !text_(r[a.t])) r[a.t] = T_IN;
      if (t !== 'in' && !text_(r[a.n])) r[a.n] = 1;
      db.ids[id] = [t, i]; tab.dirty[i] = true;
    });
  });
  db.loose = 0;
}

/* ================= تسجيل الحركات ================= */

function apply_(db, ops, skew) {
  const done = [], bad = [];
  ops.forEach(function (op) {
    const q = String(op && op.q || '');
    let err = '';
    if (!op || !q) err = 'شكل الحركة غلط';
    else if (op.op === 'add') err = add_(db, op, skew);
    else if (op.op === 'void' || op.op === 'back') err = each_(db, op.ids, function (tab, r) { r[tab.at.st] = op.op === 'void' ? VOID : ''; });
    else if (op.op === 'edit') {
      const nm = op.w ? name_(db, op.w) : '';
      if (op.w && !nm) err = 'المخزن مش معروف';
      else err = each_(db, op.ids, function (tab, r) {
        if (op.k !== undefined && tab.at.k !== undefined) r[tab.at.k] = safe_(op.k);
        if (op.w) { r[tab.at.w] = Number(op.w); r[tab.at.wn] = nm; }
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
  if (!nm) return 'المخزن مش معروف';
  let at = Number(op.at) + skew;
  if (!isFinite(at) || at > Date.now()) at = Date.now();
  const tab = db.tabs[t], a = tab.at, r = [];
  for (let i = 0; i < tab.w; i++) r.push('');
  const put = function (k, v) { if (a[k] !== undefined && a[k] >= 0) r[a[k]] = v; };
  put('at', new Date(at)); put('c', c); put('col', safe_(op.col)); put('n', n); put('kg', g / 1000); put('note', safe_(op.note));
  put('wn', nm); put('w', Number(op.w)); put('t', op.t === 'set' ? T_SET : T_IN); put('who', safe_(op.who)); put('k', safe_(op.k));
  put('b', /^\d{13}$/.test(String(op.b || '')) ? String(op.b) : ''); put('m', HOW[op.m] || ''); put('id', id);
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
        if (['st', 'w', 'wn', 'k', 'id', 'at', 't', 'n'].indexOf(k) >= 0) sh.getRange(i + 2, tab.at[k] + 1).setValue(r[tab.at[k]]);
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
 * لكل كود بكل مخزن: آخر "رصيد أول" هو البداية، وكل شي بعدو بيزيد أو بينقص.
 * الحركات اللي قبلو بتضل مسجّلة بس ما بتنحسب، لأنها داخلة بالعدّ.
 * bal[كود][مخزن] = [وقت الرصيد الأول، توبات، غرام]، أو [0، توبات دخلت، توبات طلعت] إذا لسا ما انجرد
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
    if (!b) { const x = o[m.w] = o[m.w] || [0, 0, 0]; x[m.t === 'out' ? 2 : 1] += m.n; return; }
    if (m.s < b.s) return;
    const sg = m.t === 'out' ? -1 : 1;
    o[m.w][1] += sg * m.n; o[m.w][2] += sg * m.g;
  });
  return bal;
}

function log_(db, q) {
  const lim = Math.min(Number(q.lim) || 30, 100), a = db.tabs;
  return db.moves.filter(function (m) { return (!q.c || m.c === Number(q.c)) && (!q.t || m.tab === q.t); })
    .sort(function (x, y) { return y.s - x.s || y.i - x.i; }).slice(0, lim).map(function (m) {
      const at = a[m.tab].at;
      return { id: text_(m.r[at.id]), t: m.t, at: m.s * 1000, c: m.c, w: m.w, n: m.n, g: m.g, off: m.off ? 1 : 0,
        k: at.k === undefined ? '' : text_(m.r[at.k]), who: text_(m.r[at.who]), note: at.note === undefined ? '' : text_(m.r[at.note]) };
    });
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
  const rows = codes.map(function (x) {
    const b = bal[x[0]] || {}, r = [x[0], safe_(x[1])];
    let n = 0, g = 0, k = 0;
    db.names.forEach(function (w) {
      const v = b[w[0]];
      if (v && v[0]) { r.push(v[1], v[2] / 1000); n += v[1]; g += v[2]; k++; } else r.push('ما انجرد', '');
    });
    r.push(k ? n : '', k ? g / 1000 : '', !k ? 'ما انجرد' : (k < db.names.length ? 'انجرد جزء' : 'مجرود') + (n < 0 ? ' · ناقص، راجعه' : ''));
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
    'المخازن: من هون بتغيّر اسم المخزن. غيّر الاسم بس، واترك الرقم متل ما هو.',
    'الأكواد: قائمة الألوان، متل ما هي.', '',
    'اللون اللي ما إلو "رصيد أول" بيضل مكتوب جنبو "ما انجرد". إذا انسحب منو شي قبل ما تعدّو، بيتسجّل بس ما بينقص من شي.',
    'بس تدخّل رصيدو الأول، كل حركة بعد هالوقت بتزيد أو بتنقص منو.',
    'الحركة الغلط ما منمسحها، منكتب بخانة الحالة "ملغي" وما بتنحسب.',
    'فيك تكتب سطر وارد بإيدك: التاريخ والكود وعدد التوبات والوزن واسم المخزن. الباقي بيتعبّى لحالو.', '',
    'مهم: لا تنشر هاد الجدول كلو على الويب. المنشور تبويب الأكواد وبس.'];
  sh.getRange(1, 1, t.length, 1).setValues(t.map(function (x) { return [x]; })).setWrap(true);
  sh.setColumnWidth(1, 640);
}
