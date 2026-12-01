// Small helpers for reading and writing the private Google Sheet.
// The Sheet ID lives in Script Properties (SHEET_ID), never in the repo.

var TZ = "America/New_York";
var SCHEMA_VERSION = "2";

var TABS = {
  Members: ["id", "name", "email", "home", "city", "token", "status", "is_admin", "joined", "created_at"],
  Issues: ["id", "number", "month", "title", "status", "open_date", "delivery_datetime", "main_question",
           "member_questions", "auto_send", "approved_at", "delivered_at"],
  Answers: ["issue_id", "member_id", "question_key", "text", "updated_at"],
  Suggestions: ["issue_id", "member_id", "question", "used", "created_at"],
  // TODO (photos, later): uploads go to a private Drive folder; one row per photo.
  // Needs the drive.file scope added to appsscript.json and one re-authorization.
  Photos: ["issue_id", "member_id", "drive_file_id", "caption", "uploaded_at"],
  Log: ["at", "event", "detail"]
};

function prop_(key) {
  return PropertiesService.getScriptProperties().getProperty(key);
}

function setProp_(key, value) {
  PropertiesService.getScriptProperties().setProperty(key, value);
}

var ss_cache_ = null;
function ss_() {
  if (ss_cache_) return ss_cache_;
  var id = prop_("SHEET_ID");
  if (!id) throw new Error("Not set up yet. Run setup() in the Apps Script editor.");
  ss_cache_ = SpreadsheetApp.openById(id);
  return ss_cache_;
}

function sheet_(name) {
  return ss_().getSheetByName(name);
}

var headers_cache_ = {};
function headers_(name) {
  if (!headers_cache_[name]) {
    var sh = sheet_(name);
    headers_cache_[name] = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  }
  return headers_cache_[name];
}

// Adds any missing columns or tabs. Runs automatically once per schema version.
function ensureSchema_() {
  if (prop_("SCHEMA_VERSION") === SCHEMA_VERSION) return;
  var ss = ss_();
  ss.setSpreadsheetTimeZone(TZ);
  Object.keys(TABS).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.appendRow(TABS[name]);
      sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, TABS[name].length).setFontWeight("bold");
      return;
    }
    var have = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    TABS[name].forEach(function (h) {
      if (have.indexOf(h) < 0) {
        sh.getRange(1, sh.getLastColumn() + 1).setValue(h).setFontWeight("bold");
        have.push(h);
      }
    });
  });
  headers_cache_ = {};
  setProp_("SCHEMA_VERSION", SCHEMA_VERSION);
}

// Returns rows as objects. Each object has _row, its 1-based sheet row number.
function readTable_(name) {
  var values = sheet_(name).getDataRange().getValues();
  var headers = values.shift() || [];
  return values.map(function (r, i) {
    var o = { _row: i + 2 };
    headers.forEach(function (h, j) { o[h] = r[j]; });
    return o;
  });
}

// Strings are stored as literal text (leading apostrophe) so Sheets never turns
// an answer like "=1+1", "1/2" or "-ish" into a formula, date or number.
function safeCell_(v) {
  if (typeof v === "string" && v !== "") return "'" + v;
  return v;
}

function appendRow_(name, obj) {
  var row = headers_(name).map(function (h) { return obj[h] === undefined ? "" : safeCell_(obj[h]); });
  sheet_(name).appendRow(row);
}

function updateRow_(name, rowNum, changes) {
  var sh = sheet_(name);
  var headers = headers_(name);
  Object.keys(changes).forEach(function (k) {
    var col = headers.indexOf(k);
    if (col >= 0) sh.getRange(rowNum, col + 1).setValue(safeCell_(changes[k]));
  });
}

function log_(event, detail) {
  try {
    appendRow_("Log", { at: new Date(), event: event, detail: detail || "" });
  } catch (e) { console.error(e); }
}

// "Sent" records make every bulk email safe to retry: nobody gets the same one twice.
var sent_cache_ = null;
function sentSet_() {
  if (!sent_cache_) {
    sent_cache_ = {};
    readTable_("Log").forEach(function (r) {
      if (r.event === "sent") sent_cache_[r.detail] = true;
    });
  }
  return sent_cache_;
}
function wasSent_(kind, issueId, memberId) {
  return !!sentSet_()[kind + ":" + issueId + ":" + memberId];
}
function markSent_(kind, issueId, memberId) {
  var key = kind + ":" + issueId + ":" + memberId;
  sentSet_()[key] = true;
  log_("sent", key);
}

function newToken_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "").slice(0, 40);
}

function newId_(prefix) {
  return prefix + Utilities.getUuid().replace(/-/g, "").slice(0, 10);
}

function isTrue_(v) {
  return v === true || String(v).toUpperCase() === "TRUE";
}

function fmt_(d, pattern) {
  return Utilities.formatDate(new Date(d), TZ, pattern);
}
