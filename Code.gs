/**
 * Machine Learning Virtual Lab — grade collector (Google Apps Script)
 * ------------------------------------------------------------------
 * Paste this file into Extensions → Apps Script of a Google Sheet you own,
 * then Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone.
 * Copy the /exec URL into ENDPOINT in assets/js/gate.js.
 *
 * Sheets created automatically:
 *   Log     — every graded first submission and every completion (raw, append-only)
 *   Grades  — one row per student: marks per experiment, total, completed count, flags
 *
 * Marks are taken from the FIRST graded submission the server receives for each
 * student and experiment, so clearing the browser and retrying cannot raise them.
 */

// ===== settings: keep SALT identical to gate.js; choose your own FACULTY_KEY =====
var SALT = 'SIT-ETE-SETE10-EVEN-2025-26';
var FACULTY_KEY = 'change-this-faculty-key';
var EXPS = ['e01', 'e02', 'e03', 'e04', 'e05', 'e06', 'e07', 'e08', 'e09', 'e10', 'e11', 'e12', 'e13', 'e14'];
var MAXM = 10;
// ===============================================================================

var LOG_HEAD = ['Server time', 'USN', 'Name', 'Experiment', 'Event', 'First-attempt score', 'Items', 'Marks', 'Checks so far', 'Completion code', 'Code valid', 'Client time'];

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var d = JSON.parse(e.postData.contents);
    var usn = String(d.usn || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    var exp = String(d.exp || '');
    if (!usn || EXPS.indexOf(exp) < 0 || (d.type !== 'first' && d.type !== 'complete')) return json_({ ok: false, error: 'bad request' });
    var marks = Number(d.marks), valid = '';
    if (d.type === 'complete') valid = (d.code === codeFor_(usn, exp, marks)) ? 'yes' : 'NO';
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var log = sheet_(ss, 'Log', LOG_HEAD);
    log.appendRow([new Date(), usn, String(d.name || '').slice(0, 80), exp, d.type, Number(d.score), Number(d.items), marks, Number(d.tries), d.code || '', valid, d.t || '']);
    rebuildStudent_(ss, usn);
    return json_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (p.action === 'progress') {
    var usn = String(p.usn || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    var rows = logRows_(ss).filter(function (r) { return r.usn === usn && r.type === 'complete' && r.valid === 'yes'; });
    var seen = {}, items = [];
    rows.forEach(function (r) { if (!seen[r.exp]) { seen[r.exp] = 1; items.push({ exp: r.exp, marks: r.marks, code: r.code, t: r.ctime, tries: r.tries }); } });
    return json_({ ok: true, usn: usn, items: items });
  }
  if (p.action === 'grades') {
    if (p.key !== FACULTY_KEY) return json_({ ok: false, error: 'wrong faculty key' });
    var g = sheet_(ss, 'Grades', gradeHead_());
    var v = g.getDataRange().getValues();
    return json_({ ok: true, headers: v[0], rows: v.slice(1).map(function (r) { return r.map(function (c) { return c instanceof Date ? c.toISOString() : c; }); }) });
  }
  return json_({ ok: true, service: 'ML virtual lab grade collector' });
}

// ---------- helpers ----------
function gradeHead_() {
  return ['USN', 'Name'].concat(EXPS.map(function (x) { return 'E' + Number(x.slice(1)); }))
    .concat(['Completed', 'Total (/' + EXPS.length * MAXM + ')', 'Flags', 'Last activity']);
}
function logRows_(ss) {
  var v = sheet_(ss, 'Log', LOG_HEAD).getDataRange().getValues().slice(1);
  return v.map(function (r) { return { time: r[0], usn: String(r[1]), name: r[2], exp: r[3], type: r[4], score: r[5], items: r[6], marks: Number(r[7]), tries: r[8], code: r[9], valid: r[10], ctime: r[11] }; });
}
// recompute the Grades row of one student from the Log
function rebuildStudent_(ss, usn) {
  var rows = logRows_(ss).filter(function (r) { return r.usn === usn; });
  var name = '', firstMarks = {}, completed = {}, flags = [], last = null;
  rows.forEach(function (r) {
    name = r.name || name; last = r.time;
    if (r.type === 'first' && firstMarks[r.exp] === undefined) firstMarks[r.exp] = r.marks;
    if (r.type === 'complete') {
      if (r.valid === 'yes') completed[r.exp] = true; else flags.push('E' + Number(r.exp.slice(1)) + ': invalid code');
      if (firstMarks[r.exp] !== undefined && r.marks !== firstMarks[r.exp]) flags.push('E' + Number(r.exp.slice(1)) + ': client marks ' + r.marks + ' ≠ first ' + firstMarks[r.exp]);
    }
  });
  var cells = EXPS.map(function (x) { return completed[x] && firstMarks[x] !== undefined ? firstMarks[x] : (firstMarks[x] !== undefined ? 'attempted' : ''); });
  var tot = 0, nDone = 0;
  EXPS.forEach(function (x) { if (completed[x] && firstMarks[x] !== undefined) { tot += firstMarks[x]; nDone++; } });
  var row = [usn, name].concat(cells).concat([nDone, tot, uniq_(flags).join('; '), last]);
  var g = sheet_(ss, 'Grades', gradeHead_());
  var col = g.getRange(1, 1, Math.max(g.getLastRow(), 1), 1).getValues();
  for (var i = 1; i < col.length; i++) if (String(col[i][0]) === usn) { g.getRange(i + 1, 1, 1, row.length).setValues([row]); return; }
  g.appendRow(row);
}
function uniq_(a) { var s = {}, o = []; a.forEach(function (x) { if (!s[x]) { s[x] = 1; o.push(x); } }); return o; }
function sheet_(ss, name, head) {
  var s = ss.getSheetByName(name);
  if (!s) { s = ss.insertSheet(name); s.appendRow(head); s.setFrozenRows(1); s.getRange(1, 1, 1, head.length).setFontWeight('bold'); }
  return s;
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ---------- same completion-code hash as gate.js ----------
function h32_(str, seed) {
  var h = (0x811c9dc5 ^ (seed || 0)) >>> 0;
  for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; h ^= h >>> 15; return h >>> 0;
}
function codeFor_(usn, id, marks) {
  var ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var a = h32_(SALT + '|' + usn + '|' + id + '|' + marks, 1), b = h32_(SALT + '|' + id + '|' + marks + '|' + usn, 7);
  var s = '', x = a, i; for (i = 0; i < 4; i++) { s += ALPH[x % 32]; x = Math.floor(x / 32); }
  s += '-'; x = b; for (i = 0; i < 4; i++) { s += ALPH[x % 32]; x = Math.floor(x / 32); }
  return s;
}

// Run once from the editor (▶ setup) to create the two sheets and authorise the script.
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  sheet_(ss, 'Log', LOG_HEAD); sheet_(ss, 'Grades', gradeHead_());
}
