// Dhallers International backend.
// The website sends POST requests (as text/plain, to avoid CORS preflight)
// with a JSON body like {"action": "signup", ...}. Every reply is JSON.

var SITE_URL_DEFAULT = "https://emilioschris.github.io/dhallers/";

var ACTIONS = {
  // Public (invite code)
  signup: actionSignup_,
  // Members (personal token)
  me: actionMe_,
  page: actionPage_,
  save: actionSave_,
  suggestions: actionSuggestions_,
  suggest: actionSuggest_,
  // Admin (admin token)
  approve: actionApprove_,
  adminState: actionAdminState_,
  adminUpdateIssue: actionAdminUpdateIssue_,
  adminOpen: actionAdminOpen_,
  adminRemind: actionAdminRemind_,
  adminPreview: actionAdminPreview_,
  adminPreviewEmail: actionAdminPreviewEmail_,
  adminSend: actionAdminSend_,
  adminSetTestMode: actionAdminSetTestMode_,
  adminRemoveMember: actionAdminRemoveMember_,
  adminResetLink: actionAdminResetLink_,
  adminResetAdmin: actionAdminResetAdmin_,
  adminSetAutomation: actionAdminSetAutomation_,
  adminTestEmail: actionAdminTestEmail_
};

function doPost(e) {
  var body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
  } catch (err) {
    return json_({ ok: false, error: "Bad request." });
  }
  var fn = ACTIONS[body.action];
  if (!fn) return json_({ ok: false, error: "Unknown action." });
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    ensureSchema_();
    return json_(fn(body));
  } catch (err) {
    if (err && err.adminDenied) return json_({ ok: false, denied: true, error: "Not authorised." });
    console.error(err);
    log_("error", body.action + ": " + (err && err.message));
    return json_({ ok: false, error: "Something went wrong. Please try again." });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return json_({ ok: true, service: "Dhallers International" });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function siteUrl_() {
  return prop_("SITE_URL") || SITE_URL_DEFAULT;
}

function isAdmin_(t) {
  var admin = prop_("ADMIN_TOKEN");
  return !!admin && typeof t === "string" && t === admin;
}

function clean_(v, max) {
  return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max);
}

/**
 * Run this ONCE from the Apps Script editor (select "setup", press Run).
 * It creates the private Sheet and the secret codes, then emails you the links.
 * Safe to run again: it never overwrites anything that already exists.
 */
function setup() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty("SHEET_ID")) {
    var ss = SpreadsheetApp.create("Dhallers International (private data)");
    props.setProperty("SHEET_ID", ss.getId());
  }
  var ss2 = ss_();
  props.deleteProperty("SCHEMA_VERSION");
  ensureSchema_();
  var blank = ss2.getSheetByName("Sheet1");
  if (blank && ss2.getSheets().length > 1) ss2.deleteSheet(blank);

  if (!props.getProperty("ADMIN_TOKEN")) props.setProperty("ADMIN_TOKEN", newToken_());
  if (!props.getProperty("INVITE_CODE")) props.setProperty("INVITE_CODE", newToken_().slice(0, 12));
  if (!props.getProperty("ADMIN_EMAIL")) props.setProperty("ADMIN_EMAIL", Session.getEffectiveUser().getEmail());
  if (!props.getProperty("SITE_URL")) props.setProperty("SITE_URL", SITE_URL_DEFAULT);

  var signupLink = siteUrl_() + "signup.html?k=" + prop_("INVITE_CODE");
  var adminLink = siteUrl_() + "admin.html?t=" + prop_("ADMIN_TOKEN");
  console.log("Sheet: " + ss2.getUrl());
  console.log("Signup link (for WhatsApp): " + signupLink);
  console.log("Admin link (keep private): " + adminLink);
  sendSetupEmail_(ss2.getUrl(), signupLink, adminLink);
  log_("setup", "ok");
}

// ---------- Actions ----------

function actionSignup_(b) {
  if (!b.k || b.k !== prop_("INVITE_CODE")) {
    return { ok: false, error: "This invite link is not valid. Ask in the group for the current link." };
  }
  var name = clean_(b.name, 60);
  var email = clean_(b.email, 120).toLowerCase();
  var home = clean_(b.home, 20);
  var city = clean_(b.city, 60);
  if (!name) return { ok: false, error: "Please add your name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Please check your email address." };
  if (HOMES.indexOf(home) < 0) return { ok: false, error: "Please pick a home." };

  var members = readTable_("Members");
  var existing = members.filter(function (m) { return String(m.email).toLowerCase() === email; })[0];
  if (existing) {
    if (existing.status === "active") {
      sendWelcomeEmail_(existing); // doubles as "I lost my link"
      log_("signup_existing", existing.id);
      return { ok: true, status: "active" };
    }
    return { ok: true, status: "pending" };
  }
  var pendingCount = members.filter(function (m) { return m.status === "pending"; }).length;
  if (pendingCount >= 40) return { ok: false, error: "Too many pending signups right now. Try again later." };

  var member = {
    id: newId_("m_"), name: name, email: email, home: home, city: city,
    token: newToken_(), status: "pending", is_admin: email === String(prop_("ADMIN_EMAIL")).toLowerCase(),
    joined: "", created_at: new Date()
  };
  appendRow_("Members", member);
  sendApprovalRequestEmail_(member);
  log_("signup", member.id);
  return { ok: true, status: "pending" };
}

function actionApprove_(b) {
  if (!isAdmin_(b.t)) return { ok: false, error: "Not authorised." };
  var m = readTable_("Members").filter(function (x) { return x.id === b.m; })[0];
  if (!m) return { ok: false, error: "No signup found. It may have been removed." };
  if (m.status === "active") return { ok: true, name: m.name, already: true };
  updateRow_("Members", m._row, { status: "active", joined: new Date() });
  m.status = "active";
  sendWelcomeEmail_(m);
  log_("approve", m.id);
  return { ok: true, name: m.name };
}
