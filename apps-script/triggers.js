// Automation. One time-driven trigger runs tick() every 15 minutes.
// tick() looks at the calendar and does whatever is due. "Sent" records in the
// Log tab make every step safe to repeat, so nobody gets the same email twice.
//
// Schedule (America/New_York):
//   1st of the month 9:00        open the issue, email the question
//   72 / 48 / 24 hours before    reminder to people who haven't written in
//   24 hours before              preview email to the admin
//   delivery (last Sunday 18:00) send, only if approved or auto-send is on;
//                                otherwise one "waiting for you" email to the admin
//   day after delivery, 9:00     "ask the group a question" email

var HOUR = 3600000;

function tick() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    ensureSchema_();
    var now = new Date();
    step_("open", function () { autoOpen_(now); });
    var issue = openIssue_();
    if (issue) {
      step_("reminders", function () { autoReminders_(issue, now); });
      step_("preview", function () { autoPreview_(issue, now); });
      step_("deliver", function () { autoDeliver_(issue, now); });
    }
    step_("suggest", function () { autoSuggest_(now); });
  } finally {
    lock.releaseLock();
  }
}

// Runs one step; if it fails, logs it and tells the admin (once per step per day).
function step_(name, fn) {
  try {
    fn();
  } catch (err) {
    console.error(err);
    log_("error", "tick " + name + ": " + (err && err.message));
    var key = "alert:" + name + ":" + fmt_(new Date(), "yyyy-MM-dd");
    if (!sentSet_()[key]) {
      sentSet_()[key] = true;
      log_("sent", key);
      sendAlertEmail_("Something went wrong with the automatic \"" + name + "\" step: " + (err && err.message) +
        ". It will try again in 15 minutes. You can also do it by hand from admin.");
    }
  }
}

function autoOpen_(now) {
  if (openIssue_()) return;
  var issue = ensureCurrentIssue_();
  if (issue.status !== "draft") return;
  var opensAt = Utilities.parseDate(issue.month + "-01 09:00", TZ, "yyyy-MM-dd HH:mm");
  if (now.getTime() < opensAt.getTime() || now.getTime() >= issue.delivery.getTime()) return;
  updateRow_("Issues", issue._row, { status: "open", open_date: now });
  issue.status = "open";
  log_("issue_opened", issue.id + " (auto)");
  sendQuestionEmails_(issue);
}

function autoReminders_(issue, now) {
  var hoursLeft = (issue.delivery.getTime() - now.getTime()) / HOUR;
  var openedHoursAgo = issue.open_date ? (now.getTime() - new Date(issue.open_date).getTime()) / HOUR : 999;
  if (openedHoursAgo < 12) return; // don't nag right after the question went out
  [72, 48, 24].forEach(function (stage) {
    // A 12-hour window, so a late run still sends but an old reminder never fires late.
    if (hoursLeft <= stage && hoursLeft > stage - 12) sendReminders_(issue, String(stage));
  });
}

function autoPreview_(issue, now) {
  var hoursLeft = (issue.delivery.getTime() - now.getTime()) / HOUR;
  if (hoursLeft > 24 || hoursLeft <= 0) return;
  if (wasSent_("preview", issue.id, "admin")) return;
  sendPreviewEmail_(issue);
  markSent_("preview", issue.id, "admin");
}

function autoDeliver_(issue, now) {
  if (now.getTime() < issue.delivery.getTime()) return;
  if (!issue.approved_at && !issue.auto_send) {
    if (!wasSent_("waiting", issue.id, "admin")) {
      sendWaitingEmail_(issue);
      markSent_("waiting", issue.id, "admin");
    }
    return;
  }
  // In test mode the newsletter goes only to the admin and the issue stays open,
  // so only do that once.
  if (isTestMode_()) {
    if (wasSent_("newsletter_test", issue.id, "admin")) return;
    var r = sendNewsletter_(issue);
    markSent_("newsletter_test", issue.id, "admin");
    if (!r.ok) sendAlertEmail_("The newsletter couldn't be sent: " + r.error);
    return;
  }
  var res = sendNewsletter_(issue);
  if (!res.ok && !wasSent_("deliver_failed", issue.id, "admin")) {
    markSent_("deliver_failed", issue.id, "admin");
    sendAlertEmail_("The newsletter couldn't be sent: " + res.error + " Open admin to sort it out.");
  }
}

function autoSuggest_(now) {
  var delivered = allIssues_().filter(function (i) { return i.status === "delivered" && i.delivered_at; });
  if (!delivered.length) return;
  var issue = delivered[delivered.length - 1];
  var dayAfter = new Date(new Date(issue.delivered_at).getTime() + 24 * HOUR);
  var sendAt = Utilities.parseDate(fmt_(dayAfter, "yyyy-MM-dd") + " 09:00", TZ, "yyyy-MM-dd HH:mm");
  if (now.getTime() < sendAt.getTime() || now.getTime() > sendAt.getTime() + 5 * 24 * HOUR) return;
  issueRecipients_(activeMembers_()).forEach(function (m) {
    if (wasSent_("suggest", issue.id, m.id)) return;
    sendSuggestEmail_(m, issue);
    markSent_("suggest", issue.id, m.id);
  });
}

// ---------- Turning automation on and off ----------

function automationOn_() {
  return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === "tick"; });
}

function setAutomation_(on) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "tick") ScriptApp.deleteTrigger(t);
  });
  if (on) ScriptApp.newTrigger("tick").timeBased().everyMinutes(15).create();
  log_("automation", on ? "on" : "off");
}

function actionAdminSetAutomation_(b) {
  requireAdmin_(b);
  setAutomation_(!!b.on);
  return { ok: true, automation: automationOn_() };
}

// Sends one of each automatic email to the admin only, for checking how they look.
function actionAdminTestEmail_(b) {
  requireAdmin_(b);
  var issue = openIssue_() || ensureCurrentIssue_();
  var adminEmail = String(prop_("ADMIN_EMAIL")).toLowerCase();
  var me = readTable_("Members").filter(function (m) { return String(m.email).toLowerCase() === adminEmail && m.status === "active"; })[0];
  if (!me && b.kind !== "preview" && b.kind !== "waiting") return { ok: false, error: "You need to be an active member to test member emails." };
  var count = Object.keys(replierIds_(answersFor_(issue.id))).length;
  switch (b.kind) {
    case "question": sendQuestionEmail_(me, issue); break;
    case "reminder72": sendReminderEmail_(me, issue, count, "72"); break;
    case "reminder48": sendReminderEmail_(me, issue, count, "48"); break;
    case "reminder24": sendReminderEmail_(me, issue, count, "24"); break;
    case "preview": sendPreviewEmail_(issue); break;
    case "waiting": sendWaitingEmail_(issue); break;
    case "suggest": sendSuggestEmail_(me, issue); break;
    default: return { ok: false, error: "Unknown email." };
  }
  return { ok: true };
}
