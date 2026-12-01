// Small helpers for reading and writing the private Google Sheet.
// The Sheet ID lives in Script Properties (SHEET_ID), never in the repo.

var TABS = {
  Members: ["id", "name", "email", "home", "city", "token", "status", "is_admin", "joined", "created_at"],
  Issues: ["id", "number", "month", "title", "status", "open_date", "delivery_datetime", "main_question",
           "member_questions", "auto_send", "approved_at", "delivered_at"],
  Answers: ["issue_id", "member_id", "question_key", "text", "updated_at"],
  Suggestions: ["issue_id", "member_id", "question", "used", "created_at"],
  // TODO (photos, later): uploads go to a private Drive folder; one row per photo.
  Photos: ["issue_id", "member_id", "drive_file_id", "caption", "uploaded_at"],
  Log: ["at", "event", "detail"]
};

function prop_(key) {
  return PropertiesService.getScriptProperties().getProperty(key);
}

function setProp_(key, value) {
  PropertiesService.getScriptProperties().setProperty(key, value);
}

function ss_() {
  var id = prop_("SHEET_ID");
  if (!id) throw new Error("Not set up yet. Run setup() in the Apps Script editor.");
  return SpreadsheetApp.openById(id);
}

function sheet_(name) {
  return ss_().getSheetByName(name);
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

// Stops a typed value being treated as a spreadsheet formula.
function safeCell_(v) {
  if (typeof v === "string" && /^[=+\-@]/.test(v)) return "'" + v;
  return v;
}

function appendRow_(name, obj) {
  var row = TABS[name].map(function (h) { return obj[h] === undefined ? "" : safeCell_(obj[h]); });
  sheet_(name).appendRow(row);
}

function updateRow_(name, rowNum, changes) {
  var sh = sheet_(name);
  var headers = TABS[name];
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

function newToken_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "").slice(0, 40);
}

function newId_(prefix) {
  return prefix + Utilities.getUuid().replace(/-/g, "").slice(0, 10);
}
