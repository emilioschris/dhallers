// Admin-only actions. Every one checks the admin token first.

function requireAdmin_(b) {
  if (!isAdmin_(b.t)) throw { adminDenied: true };
}

function actionAdminState_(b) {
  requireAdmin_(b);
  var issue = ensureCurrentIssue_();
  var members = readTable_("Members").filter(function (m) { return m.status !== "removed"; });
  var answers = answersFor_(issue.id);
  var replied = replierIds_(answers);
  var suggestions = readTable_("Suggestions").filter(function (s) { return !s.used || s.used === issue.id; });
  var byId = {};
  readTable_("Members").forEach(function (m) { byId[m.id] = m; });
  return {
    ok: true,
    testMode: isTestMode_(),
    automation: automationOn_(),
    quota: MailApp.getRemainingDailyQuota(),
    issue: {
      id: issue.id, number: issue.number, title: issue.title, status: issue.status,
      delivery_label: deliveryLabel_(issue), editable: isEditable_(issue),
      main_question: issue.main_question, member_questions: issue.member_questions,
      auto_send: issue.auto_send, approved: !!issue.approved_at,
      answer_count: answers.length
    },
    members: members.map(function (m) {
      return {
        id: m.id, name: m.name, email: m.email, home: m.home, city: m.city, status: m.status,
        replied: !!replied[m.id], got_question: wasSent_("question", issue.id, m.id)
      };
    }),
    suggestions: suggestions.map(function (s) {
      var who = byId[s.member_id];
      return { key: "s" + s._row, question: String(s.question), by: who ? who.name : "Someone", used: s.used === issue.id };
    }),
    bank: QUESTION_BANK
  };
}

function actionAdminUpdateIssue_(b) {
  requireAdmin_(b);
  var issue = issueById_(b.issue_id);
  if (!issue || issue.status === "delivered") return { ok: false, error: "This issue has already been sent." };
  var changes = {};
  if (b.main_question !== undefined) {
    var q = clean_(b.main_question, 500);
    if (!q) return { ok: false, error: "The big question can't be empty." };
    changes.main_question = q;
  }
  if (b.suggestion_keys !== undefined) {
    var keys = (b.suggestion_keys || []).slice(0, 2);
    var sugg = readTable_("Suggestions");
    var byId = {};
    readTable_("Members").forEach(function (m) { byId[m.id] = m; });
    var picked = [];
    sugg.forEach(function (s) {
      var key = "s" + s._row;
      var want = keys.indexOf(key) >= 0;
      if (want) {
        picked.push({ key: key, text: String(s.question), by: byId[s.member_id] ? byId[s.member_id].name : "" });
        if (s.used !== issue.id) updateRow_("Suggestions", s._row, { used: issue.id });
      } else if (s.used === issue.id) {
        updateRow_("Suggestions", s._row, { used: "" });
      }
    });
    changes.member_questions = JSON.stringify(picked);
  }
  if (b.auto_send !== undefined) changes.auto_send = !!b.auto_send;
  if (b.approved !== undefined) changes.approved_at = b.approved ? new Date() : "";
  updateRow_("Issues", issue._row, changes);
  log_("issue_updated", issue.id + " " + Object.keys(changes).join(","));
  return { ok: true };
}

// Opens the issue (if needed) and emails the question to anyone who hasn't had it yet.
function actionAdminOpen_(b) {
  requireAdmin_(b);
  var issue = issueById_(b.issue_id);
  if (!issue || issue.status === "delivered") return { ok: false, error: "This issue has already been sent." };
  if (issue.status !== "open") {
    updateRow_("Issues", issue._row, { status: "open", open_date: new Date() });
    issue.status = "open";
    log_("issue_opened", issue.id);
  }
  var n = sendQuestionEmails_(issue);
  return { ok: true, sent: n, testMode: isTestMode_() };
}

function sendQuestionEmails_(issue) {
  var n = 0;
  issueRecipients_(activeMembers_()).forEach(function (m) {
    if (wasSent_("question", issue.id, m.id)) return;
    sendQuestionEmail_(m, issue);
    markSent_("question", issue.id, m.id);
    n++;
  });
  return n;
}

function actionAdminRemind_(b) {
  requireAdmin_(b);
  var issue = issueById_(b.issue_id);
  if (!issue || !isEditable_(issue)) return { ok: false, error: "Reminders only work while the issue is open." };
  return { ok: true, sent: sendReminders_(issue, null), testMode: isTestMode_() };
}

// stage: "72", "48", "24" for scheduled reminders, or null for a manual one.
function sendReminders_(issue, stage) {
  var replied = replierIds_(answersFor_(issue.id));
  var count = Object.keys(replied).length;
  var n = 0;
  issueRecipients_(activeMembers_()).forEach(function (m) {
    if (replied[m.id]) return;
    if (stage && wasSent_("reminder" + stage, issue.id, m.id)) return;
    sendReminderEmail_(m, issue, count, stage);
    if (stage) markSent_("reminder" + stage, issue.id, m.id);
    n++;
  });
  return n;
}

function actionAdminPreview_(b) {
  requireAdmin_(b);
  var issue = issueById_(b.issue_id);
  if (!issue) return { ok: false, error: "No issue found." };
  var nl = buildNewsletter_(issue);
  return { ok: true, html: nl.render(null, true).html, repliers: nl.repliers.length };
}

function actionAdminPreviewEmail_(b) {
  requireAdmin_(b);
  var issue = issueById_(b.issue_id);
  if (!issue) return { ok: false, error: "No issue found." };
  sendPreviewEmail_(issue);
  return { ok: true };
}

function actionAdminSend_(b) {
  requireAdmin_(b);
  var issue = issueById_(b.issue_id);
  if (!issue) return { ok: false, error: "No issue found." };
  if (issue.status === "delivered") return { ok: false, error: "This issue has already been sent." };
  if (issue.status !== "open") return { ok: false, error: "Open the issue first." };
  return sendNewsletter_(issue);
}

// Sends the newsletter. In test mode it goes only to the admin and the issue stays open.
function sendNewsletter_(issue) {
  var nl = buildNewsletter_(issue);
  if (!nl.repliers.length) return { ok: false, error: "Nobody has answered yet, so there's nothing to send." };
  var test = isTestMode_();
  var recipients = issueRecipients_(activeMembers_());
  if (!test) {
    var todo = recipients.filter(function (m) { return !wasSent_("newsletter", issue.id, m.id); });
    if (MailApp.getRemainingDailyQuota() < todo.length) {
      return { ok: false, error: "Not enough Gmail sending quota left today (" + MailApp.getRemainingDailyQuota() + "). Try again tomorrow." };
    }
  }
  var n = 0;
  recipients.forEach(function (m) {
    if (!test && wasSent_("newsletter", issue.id, m.id)) return;
    var out = nl.render(m, false);
    send_(m.email, (test ? "[Test] " : "") + out.subject, out.html, out.text);
    if (!test) markSent_("newsletter", issue.id, m.id);
    n++;
  });
  if (!test) {
    updateRow_("Issues", issue._row, { status: "delivered", delivered_at: new Date() });
    log_("issue_delivered", issue.id + " to " + n);
  }
  return { ok: true, sent: n, testMode: test };
}

function actionAdminSetTestMode_(b) {
  requireAdmin_(b);
  setProp_("TEST_MODE", b.on ? "on" : "off");
  log_("test_mode", b.on ? "on" : "off");
  return { ok: true, testMode: isTestMode_() };
}

function memberRow_(id) {
  return readTable_("Members").filter(function (x) { return x.id === id; })[0] || null;
}

function actionAdminRemoveMember_(b) {
  requireAdmin_(b);
  var m = memberRow_(b.m);
  if (!m) return { ok: false, error: "Member not found." };
  updateRow_("Members", m._row, { status: "removed", token: newToken_() });
  log_("member_removed", m.id);
  return { ok: true };
}

function actionAdminResetLink_(b) {
  requireAdmin_(b);
  var m = memberRow_(b.m);
  if (!m || m.status !== "active") return { ok: false, error: "Only active members have a link." };
  m.token = newToken_();
  updateRow_("Members", m._row, { token: m.token });
  sendWelcomeEmail_(m);
  log_("link_reset", m.id);
  return { ok: true };
}

function actionAdminResetAdmin_(b) {
  requireAdmin_(b);
  var t = newToken_();
  setProp_("ADMIN_TOKEN", t);
  var link = siteUrl_() + "admin.html?t=" + t;
  sendAdminLinkEmail_(link);
  log_("admin_token_reset", "");
  return { ok: true, t: t };
}
