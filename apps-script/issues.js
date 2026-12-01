// Issues: one per month. Delivered on the last Sunday at 18:00 New York time.

// Last Sunday of the month at 18:00 in New York, as a real moment in time.
function deliveryFor_(year, month0) {
  var last = new Date(Date.UTC(year, month0 + 1, 0));
  var day = last.getUTCDate() - last.getUTCDay();
  var s = year + "-" + ("0" + (month0 + 1)).slice(-2) + "-" + ("0" + day).slice(-2) + " 18:00";
  return Utilities.parseDate(s, TZ, "yyyy-MM-dd HH:mm");
}

// The month the group is currently working on. After this month's delivery, that's next month.
function workingMonth_(now) {
  now = now || new Date();
  var y = Number(fmt_(now, "yyyy")), m0 = Number(fmt_(now, "M")) - 1;
  if (now.getTime() > deliveryFor_(y, m0).getTime()) {
    m0 += 1;
    if (m0 > 11) { m0 = 0; y += 1; }
  }
  return { year: y, month0: m0 };
}

function parseIssue_(r) {
  var mq = [];
  try { mq = JSON.parse(r.member_questions || "[]"); } catch (e) { mq = []; }
  return {
    _row: r._row, id: r.id, number: Number(r.number), month: r.month, title: r.title, status: r.status,
    open_date: r.open_date, delivery: new Date(r.delivery_datetime), main_question: r.main_question,
    member_questions: mq, auto_send: isTrue_(r.auto_send), approved_at: r.approved_at, delivered_at: r.delivered_at
  };
}

function allIssues_() {
  return readTable_("Issues").filter(function (r) { return r.id; }).map(parseIssue_)
    .sort(function (a, b) { return a.number - b.number; });
}

function issueById_(id) {
  return allIssues_().filter(function (i) { return i.id === id; })[0] || null;
}

function openIssue_() {
  var open = allIssues_().filter(function (i) { return i.status === "open"; });
  return open.length ? open[open.length - 1] : null;
}

// Finds (or creates as a draft) the issue for the month the group is working on.
function ensureCurrentIssue_() {
  var open = openIssue_();
  if (open) return open;
  var wm = workingMonth_();
  var monthKey = wm.year + "-" + ("0" + (wm.month0 + 1)).slice(-2);
  var issues = allIssues_();
  var found = issues.filter(function (i) { return i.month === monthKey; })[0];
  if (found) return found;
  var number = issues.length ? issues[issues.length - 1].number + 1 : 1;
  var delivery = deliveryFor_(wm.year, wm.month0);
  appendRow_("Issues", {
    id: "i_" + monthKey, number: number, month: monthKey, title: fmt_(delivery, "MMMM yyyy"),
    status: "draft", open_date: "", delivery_datetime: delivery,
    main_question: QUESTION_BANK[(number - 1) % QUESTION_BANK.length],
    member_questions: "[]", auto_send: false, approved_at: "", delivered_at: ""
  });
  log_("issue_created", "i_" + monthKey);
  return allIssues_().filter(function (i) { return i.month === monthKey; })[0];
}

// Every question in an issue, in the order they appear.
function questionsFor_(issue) {
  var qs = [{ key: "main", text: issue.main_question, kind: "main" }];
  issue.member_questions.forEach(function (q) {
    qs.push({ key: q.key, text: q.text, kind: "member", by: q.by });
  });
  qs.push({ key: "anything_else", text: FIXED_QUESTIONS.anything_else, kind: "fixed" });
  qs.push({ key: "where", text: FIXED_QUESTIONS.where, kind: "line" });
  return qs;
}

function answersFor_(issueId) {
  return readTable_("Answers").filter(function (a) {
    return a.issue_id === issueId && String(a.text).trim() !== "";
  });
}

// Member ids with at least one non-empty answer.
function replierIds_(answers) {
  var ids = {};
  answers.forEach(function (a) { ids[a.member_id] = true; });
  return ids;
}

function activeMembers_() {
  return readTable_("Members").filter(function (m) { return m.status === "active"; });
}

function isEditable_(issue) {
  return issue.status === "open" && Date.now() < issue.delivery.getTime();
}

function deliveryLabel_(issue) {
  var h = Number(fmt_(issue.delivery, "H"));
  var time = h === 18 ? "6pm" : fmt_(issue.delivery, "h:mm a");
  return fmt_(issue.delivery, "EEEE d MMMM") + " at " + time + " New York time";
}

function firstName_(name) {
  return String(name).trim().split(/\s+/)[0];
}

// While test mode is on, issue emails (question, reminders, newsletter) go only to the admin.
function isTestMode_() {
  return prop_("TEST_MODE") !== "off";
}

function issueRecipients_(members) {
  if (!isTestMode_()) return members;
  var adminEmail = String(prop_("ADMIN_EMAIL")).toLowerCase();
  return members.filter(function (m) { return String(m.email).toLowerCase() === adminEmail; });
}
