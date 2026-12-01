// Every email the app sends. Inline CSS only, mobile first,
// tested in Gmail and Apple Mail. No em dashes in any copy.

var C = {
  paper: "#F4EFE6", ink: "#1E1E1A", green: "#1F4D3A", gold: "#D4A72C",
  muted: "#5C5A52", rule: "#D9D1C3", white: "#FFFDF8"
};
var SERIF = "Newsreader, 'Libre Caslon Text', Georgia, 'Times New Roman', serif";
var SANS = "'DM Sans', -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

function esc_(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function send_(to, subject, html, text) {
  // MailApp can only send (it cannot read or delete mail), which keeps permissions small.
  MailApp.sendEmail(to, subject, text, { htmlBody: html, name: "Dhallers International" });
  log_("email", subject);
}

// The small newspaper masthead used at the top of every email.
function mastheadHtml_(kicker) {
  return '' +
    '<tr><td style="padding:28px 24px 0 24px;text-align:center;">' +
      '<div style="border-top:3px double ' + C.ink + ';border-bottom:1px solid ' + C.ink + ';padding:14px 0 12px 0;">' +
        '<div style="font-family:' + SERIF + ';font-size:30px;line-height:1.1;color:' + C.ink + ';font-weight:600;letter-spacing:0.2px;">Dhallers International</div>' +
        '<div style="font-family:' + SANS + ';font-size:11px;letter-spacing:2px;text-transform:uppercase;color:' + C.green + ';margin-top:6px;">' +
          esc_(kicker || "Est. Saratoga Springs") +
        '</div>' +
      '</div>' +
    '</td></tr>';
}

function shell_(kicker, innerHtml, preheader) {
  return '<!doctype html><html><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,600&family=DM+Sans:wght@400;500&display=swap" rel="stylesheet">' +
    '</head><body style="margin:0;padding:0;background:' + C.paper + ';">' +
    '<div style="display:none;max-height:0;overflow:hidden;opacity:0;">' + esc_(preheader || "") + '</div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' + C.paper + ';">' +
    '<tr><td align="center" style="padding:12px;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:' + C.white + ';border:1px solid ' + C.rule + ';">' +
      mastheadHtml_(kicker) +
      '<tr><td style="padding:24px 24px 32px 24px;font-family:' + SANS + ';font-size:16px;line-height:1.6;color:' + C.ink + ';">' +
        innerHtml +
      '</td></tr>' +
      '<tr><td style="padding:0 24px 24px 24px;font-family:' + SANS + ';font-size:12px;line-height:1.5;color:' + C.muted + ';text-align:center;border-top:1px solid ' + C.rule + ';">' +
        '<div style="padding-top:16px;">A private newsletter for old friends.</div>' +
      '</td></tr>' +
    '</table></td></tr></table></body></html>';
}

function button_(href, label) {
  return '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0;"><tr>' +
    '<td style="background:' + C.green + ';border-radius:4px;">' +
    '<a href="' + esc_(href) + '" style="display:inline-block;padding:14px 24px;font-family:' + SANS + ';font-size:16px;font-weight:500;color:#ffffff;text-decoration:none;">' +
    esc_(label) + '</a></td></tr></table>';
}

function p_(html) {
  return '<p style="margin:0 0 16px 0;">' + html + '</p>';
}

// ---------- To the admin ----------

function sendSetupEmail_(sheetUrl, signupLink, adminLink) {
  var html = shell_("Setup complete",
    p_("The backend is set up. Keep this email: it has your private links.") +
    p_('<strong>Signup link</strong> (this is the one you post in WhatsApp):<br><a href="' + esc_(signupLink) + '" style="color:' + C.green + ';word-break:break-all;">' + esc_(signupLink) + '</a>') +
    p_('<strong>Admin link</strong> (only for you, do not forward):<br><a href="' + esc_(adminLink) + '" style="color:' + C.green + ';word-break:break-all;">' + esc_(adminLink) + '</a>') +
    p_('<strong>Private data Sheet:</strong><br><a href="' + esc_(sheetUrl) + '" style="color:' + C.green + ';word-break:break-all;">' + esc_(sheetUrl) + '</a>'),
    "Your private links");
  var text = "The backend is set up.\n\nSignup link (post in WhatsApp): " + signupLink +
    "\n\nAdmin link (only for you): " + adminLink + "\n\nPrivate data Sheet: " + sheetUrl;
  send_(prop_("ADMIN_EMAIL"), "Dhallers International: setup complete", html, text);
}

function sendApprovalRequestEmail_(m) {
  var link = siteUrl_() + "approve.html?t=" + encodeURIComponent(prop_("ADMIN_TOKEN")) + "&m=" + encodeURIComponent(m.id);
  var details = esc_(m.name) + "<br>" + esc_(m.email) + "<br>Home: " + esc_(m.home) + (m.city ? "<br>Lives in: " + esc_(m.city) : "");
  var html = shell_("New signup",
    p_("Someone wants to join:") +
    '<div style="border-left:3px solid ' + C.gold + ';padding:4px 0 4px 14px;margin:0 0 8px 0;">' + details + '</div>' +
    button_(link, "Approve " + m.name) +
    p_('<span style="color:' + C.muted + ';font-size:14px;">Not someone you know? Just ignore this email. They stay pending and get nothing.</span>'),
    m.name + " wants to join");
  var text = m.name + " (" + m.email + ", home: " + m.home + (m.city ? ", lives in " + m.city : "") +
    ") wants to join.\n\nApprove: " + link + "\n\nNot someone you know? Ignore this email.";
  send_(prop_("ADMIN_EMAIL"), "New signup: " + m.name, html, text);
}

// ---------- To members ----------

function sendWelcomeEmail_(m) {
  var link = siteUrl_() + "answer.html?t=" + encodeURIComponent(m.token);
  var first = String(m.name).split(" ")[0];
  var html = shell_("Est. Saratoga Springs",
    p_("Hi " + esc_(first) + ",") +
    p_("You're in. Once a month you'll get one good question. Answer whenever you like, and on the last Sunday of the month everyone's answers arrive together in one email.") +
    p_("This is your personal link. No password needed, so keep it to yourself:") +
    button_(link, "Open my Dhallers page") +
    p_('<span style="color:' + C.muted + ';font-size:14px;">Lost this email? Sign up again with the same address and we will resend your link.</span>'),
    "Your personal link is inside");
  var text = "Hi " + first + ",\n\nYou're in. Once a month you'll get one good question. Answer whenever you like, " +
    "and on the last Sunday of the month everyone's answers arrive together in one email.\n\n" +
    "Your personal link (keep it to yourself): " + link;
  send_(m.email, "Welcome to Dhallers International", html, text);
}
