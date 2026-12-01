// Actions a member can take with their personal link (token).

function memberByToken_(t) {
  if (!t || typeof t !== "string" || t.length < 20) return null;
  return readTable_("Members").filter(function (x) { return x.token === t && x.status === "active"; })[0] || null;
}

// Keeps line breaks; trims and caps length.
function cleanText_(v, max) {
  return String(v == null ? "" : v).replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").trim().slice(0, max);
}

function actionMe_(b) {
  var m = memberByToken_(b.t);
  if (!m) return { ok: false, error: "This link is not valid or has expired." };
  return { ok: true, me: { name: m.name, home: m.home, city: m.city } };
}

function repliersPayload_(issue) {
  var ids = replierIds_(answersFor_(issue.id));
  return activeMembers_().filter(function (m) { return ids[m.id]; })
    .map(function (m) { return m.name; }).sort();
}

function actionPage_(b) {
  var m = memberByToken_(b.t);
  if (!m) return { ok: false, error: "This link is not valid or has expired." };
  var me = { name: m.name, first: firstName_(m.name), home: m.home, city: m.city };
  var issue = openIssue_();
  if (!issue) {
    var last = allIssues_().filter(function (i) { return i.status === "delivered"; }).pop();
    return { ok: true, me: me, issue: null, lastTitle: last ? last.title : "" };
  }
  var mine = {};
  readTable_("Answers").forEach(function (a) {
    if (a.issue_id === issue.id && a.member_id === m.id) mine[a.question_key] = String(a.text);
  });
  return {
    ok: true, me: me,
    issue: {
      id: issue.id, number: issue.number, title: issue.title,
      delivery_label: deliveryLabel_(issue), editable: isEditable_(issue),
      questions: questionsFor_(issue)
    },
    answers: mine,
    repliers: repliersPayload_(issue)
  };
}

function actionSave_(b) {
  var m = memberByToken_(b.t);
  if (!m) return { ok: false, error: "This link is not valid or has expired." };
  var issue = issueById_(b.issue_id);
  if (!issue || !isEditable_(issue)) return { ok: false, closed: true, error: "This issue is closed for answers." };
  var valid = {};
  questionsFor_(issue).forEach(function (q) { valid[q.key] = q.kind; });
  var incoming = b.answers || {};
  var rows = readTable_("Answers");
  var now = new Date();
  Object.keys(incoming).forEach(function (key) {
    if (!valid[key]) return;
    var text = valid[key] === "line" ? clean_(incoming[key], 120) : cleanText_(incoming[key], 8000);
    var row = rows.filter(function (a) {
      return a.issue_id === issue.id && a.member_id === m.id && a.question_key === key;
    })[0];
    if (row) updateRow_("Answers", row._row, { text: text, updated_at: now });
    else if (text) appendRow_("Answers", { issue_id: issue.id, member_id: m.id, question_key: key, text: text, updated_at: now });
  });
  return { ok: true, saved_at: fmt_(now, "h:mm a"), repliers: repliersPayload_(issue) };
}

function mySuggestions_(m) {
  return readTable_("Suggestions").filter(function (s) {
    return s.member_id === m.id && !s.used;
  }).map(function (s) { return String(s.question); });
}

function actionSuggestions_(b) {
  var m = memberByToken_(b.t);
  if (!m) return { ok: false, error: "This link is not valid or has expired." };
  return { ok: true, me: { first: firstName_(m.name) }, mine: mySuggestions_(m) };
}

function actionSuggest_(b) {
  var m = memberByToken_(b.t);
  if (!m) return { ok: false, error: "This link is not valid or has expired." };
  var q = clean_(b.question, 300);
  if (q.length < 5) return { ok: false, error: "Please write a question first." };
  if (mySuggestions_(m).length >= 3) return { ok: false, error: "You already have 3 questions waiting. Thank you! Try again next month." };
  var current = openIssue_() || ensureCurrentIssue_();
  appendRow_("Suggestions", { issue_id: current.id, member_id: m.id, question: q, used: "", created_at: new Date() });
  log_("suggestion", m.id);
  return { ok: true, mine: mySuggestions_(m) };
}
