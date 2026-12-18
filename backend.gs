/**
 * 鞋廠培訓紀錄追蹤站 — 後端（Google Apps Script＋Google Sheet＋Google Drive）
 * 部署：網頁應用程式，執行身分「我」，存取「所有人」。
 * 存取碼放在指令碼屬性 KEY（setup 會自動產生並寫到「設定」分頁 B2），不寫在程式碼裡。
 */
const SHEET_NAME = '鞋廠培訓紀錄 資料庫';
const FOLDER_NAME = '鞋廠培訓紀錄 照片';
const COLS = {
  cats:     ['id','n','ic','c','o'],
  sessions: ['id','cat','title','date','start','end','trainer','place','note','roster','created'],
  emps:     ['id','no','name','dept'],
  attend:   ['id','sid','empId','name','no','dept','time'],
  sigs:     ['id','sig'],
  photos:   ['id','sid','fileId','thumb','at']
};
const TAB = {cats:'種類',sessions:'培訓場次',emps:'員工名冊',attend:'簽到',sigs:'簽名',photos:'照片'};
const WRITABLE = ['cats','sessions','emps','attend','sigs'];
const MAXLEN = {sig:30000, thumb:48000, roster:40000, note:600};

function setup() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('SHEET_ID'), ss;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) { ss = SpreadsheetApp.create(SHEET_NAME); props.setProperty('SHEET_ID', ss.getId()); }
  ss.setSpreadsheetTimeZone('Asia/Taipei');
  Object.keys(COLS).forEach(function (k) {
    let sh = ss.getSheetByName(TAB[k]);
    if (!sh) sh = ss.insertSheet(TAB[k]);
    sh.getRange(1, 1, 1, COLS[k].length).setValues([COLS[k]]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  let cfg = ss.getSheetByName('設定');
  if (!cfg) cfg = ss.insertSheet('設定', 0);
  if (!props.getProperty('KEY')) props.setProperty('KEY', Utilities.getUuid().replace(/-/g, '').slice(0, 10));
  cfg.getRange('A1:B4').setValues([
    ['項目', '值'],
    ['存取碼（給工廠內部使用者，不要公開）', props.getProperty('KEY')],
    ['說明', '請在網站上操作，不要直接改這份試算表。'],
    ['照片資料夾', folder_().getUrl()]
  ]);
  const d = ss.getSheetByName('工作表1') || ss.getSheetByName('Sheet1');
  if (d && ss.getSheets().length > 1) ss.deleteSheet(d);
  Logger.log('Sheet: ' + ss.getUrl());
}

function folder_() {
  const props = PropertiesService.getScriptProperties();
  const fid = props.getProperty('FOLDER_ID');
  if (fid) { try { return DriveApp.getFolderById(fid); } catch (e) {} }
  const f = DriveApp.createFolder(FOLDER_NAME);
  props.setProperty('FOLDER_ID', f.getId());
  return f;
}
function ss_() { return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID')); }
function sh_(k) { return ss_().getSheetByName(TAB[k]); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function clean_(v, field) {
  let s = v == null ? '' : String(v);
  const max = MAXLEN[field] || 200;
  if (s.length > max) throw new Error('欄位太長：' + field);
  if (/^[=+\-@]/.test(s) && field !== 'sig' && field !== 'thumb') s = "'" + s;
  return s;
}
function okId_(id) { return typeof id === 'string' && /^[A-Za-z0-9_\-.~:@+]{1,120}$/.test(id); }

function rows_(k) {
  const sh = sh_(k), n = sh.getLastRow();
  if (n < 2) return [];
  const cols = COLS[k];
  return sh.getRange(2, 1, n - 1, cols.length).getValues().map(function (r) {
    const o = {}; cols.forEach(function (c, i) { o[c] = (r[i] instanceof Date) ? Utilities.formatDate(r[i], 'Asia/Taipei', c === 'date' ? 'yyyy-MM-dd' : 'HH:mm') : String(r[i]); });
    if (typeof o.id === 'string' && o.id.charAt(0) === "'") o.id = o.id.slice(1);
    return o;
  });
}
function findRow_(sh, id) {
  const n = sh.getLastRow(); if (n < 2) return -1;
  const ids = sh.getRange(2, 1, n - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return i + 2;
  return -1;
}
function put_(k, id, data) {
  if (WRITABLE.indexOf(k) < 0 || !okId_(id)) throw new Error('bad target');
  const sh = sh_(k), cols = COLS[k];
  const row = cols.map(function (c) { return c === 'id' ? id : clean_(c === 'roster' ? JSON.stringify(data[c] || []) : data[c], c); });
  const r = findRow_(sh, id);
  const rng = r > 0 ? sh.getRange(r, 1, 1, cols.length) : sh.getRange(sh.getLastRow() + 1, 1, 1, cols.length);
  rng.setNumberFormat('@').setValues([row]);
}
function del_(k, id) {
  const sh = sh_(k), r = findRow_(sh, id);
  if (r > 0) sh.deleteRow(r);
}
function state_() {
  const pc = {};
  rows_('photos').forEach(function (p) { pc[p.sid] = (pc[p.sid] || 0) + 1; });
  return {
    cats: rows_('cats'),
    sessions: rows_('sessions').map(function (s) { try { s.roster = JSON.parse(s.roster || '[]'); } catch (e) { s.roster = []; } s.pc = pc[s.id] || 0; return s; }),
    emps: rows_('emps'),
    attend: rows_('attend')
  };
}

function doGet() { return out_({ ok: true, app: 'training-log' }); }

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false, error: 'bad json' }); }
  if (!b || b.key !== PropertiesService.getScriptProperties().getProperty('KEY')) return out_({ ok: false, error: 'key' });
  if (b.action === 'ping') return out_({ ok: true });
  if (b.test) return out_({ ok: true, test: true });
  const lock = LockService.getScriptLock();
  try {
    const read = ['load', 'sig', 'photos', 'photo'].indexOf(b.action) >= 0;
    if (!read) lock.waitLock(20000);
    switch (b.action) {
      case 'load': return out_({ ok: true, state: state_() });
      case 'sig': {
        const r = rows_('sigs').filter(function (x) { return x.id === b.id; })[0];
        return out_({ ok: true, sig: r ? r.sig : '' });
      }
      case 'photos': return out_({ ok: true, photos: rows_('photos').filter(function (p) { return p.sid === b.sid; }).map(function (p) { return { id: p.id, thumb: p.thumb, at: p.at }; }) });
      case 'photo': {
        const p = rows_('photos').filter(function (x) { return x.id === b.id; })[0];
        if (!p) return out_({ ok: false, error: 'not found' });
        const blob = DriveApp.getFileById(p.fileId).getBlob();
        return out_({ ok: true, data: 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes()) });
      }
      case 'put': put_(b.col, b.id, b.data || {}); break;
      case 'bulk': (b.rows || []).slice(0, 2000).forEach(function (r) { put_(b.col, r.id, r); }); break;
      case 'del':
        if (WRITABLE.indexOf(b.col) < 0 || !okId_(b.id)) throw new Error('bad target');
        if (b.col === 'sessions') {
          rows_('attend').filter(function (a) { return a.sid === b.id; }).forEach(function (a) { del_('attend', a.id); del_('sigs', a.id); });
          rows_('photos').filter(function (p) { return p.sid === b.id; }).forEach(function (p) { try { DriveApp.getFileById(p.fileId).setTrashed(true); } catch (x) {} del_('photos', p.id); });
        }
        if (b.col === 'attend') del_('sigs', b.id);
        del_(b.col, b.id);
        break;
      case 'upload': {
        if (!okId_(b.sid)) throw new Error('bad sid');
        const m = String(b.full || '').match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
        if (!m || m[2].length > 8000000) throw new Error('bad image');
        const f = folder_().createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], b.sid + '_' + Date.now() + '.jpg'));
        const id = 'p_' + Utilities.getUuid().slice(0, 12);
        const sh = sh_('photos');
        sh.getRange(sh.getLastRow() + 1, 1, 1, 5).setNumberFormat('@').setValues([[id, b.sid, f.getId(), clean_(b.thumb, 'thumb'), new Date().toISOString()]]);
        break;
      }
      case 'delPhoto': {
        const p = rows_('photos').filter(function (x) { return x.id === b.id; })[0];
        if (p) { try { DriveApp.getFileById(p.fileId).setTrashed(true); } catch (x) {} del_('photos', p.id); }
        break;
      }
      default: return out_({ ok: false, error: 'unknown action' });
    }
    return out_({ ok: true, state: state_() });
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}
