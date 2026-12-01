# Dhallers International

A private monthly group newsletter for a group of college friends who met at Skidmore College (Saratoga Springs). Inspired by Letterloop. Separate project from Field Notes (ai-projects).

- Repo: `emilioschris/dhallers` (PUBLIC). Site: https://emilioschris.github.io/dhallers/ (GitHub Pages, main branch, root).
- Owner is a beginner: explain each step briefly in plain language; walk through anything they must click, one step at a time.

## Hard rules

- **Privacy:** the repo is public. Never commit member names, emails, answers, tokens, the invite code, the admin token, the Sheet ID or the script ID. Secrets live in Apps Script **Script Properties** (`SHEET_ID`, `ADMIN_TOKEN`, `INVITE_CODE`, `ADMIN_EMAIL`, `SITE_URL`). Before every commit, scan staged files for emails, tokens and personal data and report the result.
- Never commit or push without asking. Short clear commit messages, `git pull --rebase`, never force push.
- Test every email by sending it to the owner first.
- **No em dashes (or en dashes) anywhere**: pages, emails, copy, docs.
- No official Skidmore logo, seal, wordmark or mascot.
- No paid services. No frameworks, no build step.

## Architecture

- **Frontend:** plain HTML/CSS/JS on GitHub Pages. `assets/config.js` holds the public web app URL. `assets/app.js` has `Dhallers.api(action, data)`, which POSTs JSON as `text/plain` (avoids the CORS preflight Apps Script can't answer).
- **Backend:** Google Apps Script web app in `apps-script/`, run as the owner (`executeAs: USER_DEPLOYING`, access `ANYONE_ANONYMOUS`). Data in a private Google Sheet the script creates in `setup()`. Email via `MailApp` (send-only scope `script.send_mail`, chosen over `GmailApp` so the script can never read or delete mail) from the owner's Gmail (consumer quota about 100 recipients/day). Keep scopes minimal: spreadsheets, script.send_mail, script.scriptapp, userinfo.email. Time zone `America/New_York`.
- **Auth:** no passwords. Members use a magic link `answer.html?t=TOKEN` (token in Members tab). Admin uses `admin.html?t=ADMIN_TOKEN`. Signup needs `signup.html?k=INVITE_CODE`. All checked server side.
- **Deploy:** `.clasp.json` (git-ignored, holds the script ID, `rootDir: apps-script`). `clasp push` then `clasp update-deployment <DEPLOYMENT_ID>` to keep the same web app URL (the deployment ID is in `.deployment-id`, also git-ignored). Never `clasp deploy` a fresh deployment unless the URL in `config.js` is updated too.

## How it works (Stage 2)

- **Test mode** (Script Property `TEST_MODE`, on unless set to "off"; toggle in admin Settings): question emails, reminders and the newsletter go only to the member whose email is `ADMIN_EMAIL`, and sending the newsletter does not mark the issue delivered. Signup, approval and welcome emails are not affected.
- **Current issue:** the open issue, else the draft for the working month (created automatically on first admin load; after a month's delivery the working month is the next one). Issue id `i_YYYY-MM`. Number = previous + 1. Main question = `QUESTION_BANK[(number-1) % 12]`.
- **Question keys:** `main`, `s<suggestion row>` for member questions (stable even if swapped), `anything_else`, `where`. Member questions are stored as JSON in Issues.member_questions.
- **Sent records:** Log rows with event `sent` and detail `kind:issue_id:member_id` (kinds: question, reminder72/48/24, newsletter) so bulk sends never double up and can resume.
- **Strings** are written to the Sheet with a leading apostrophe so answers are never parsed as formulas, numbers or dates. Columns added to `TABS` are appended automatically (`ensureSchema_`, bump `SCHEMA_VERSION`).
- **Admin page** keeps the admin token in sessionStorage and strips it from the address bar.

## Sheet tabs

- Members: id, name, email, home, city, token, status (pending/active/removed), is_admin, joined, created_at
- Issues: id, number, month, title, status (draft/open/delivered), open_date, delivery_datetime, main_question, member_questions, auto_send, approved_at, delivered_at
- Answers: issue_id, member_id, question_key, text, updated_at
- Suggestions: issue_id, member_id, question, used, created_at
- Photos (TODO, unused): issue_id, member_id, drive_file_id, caption, uploaded_at. Plan: uploads saved to a private Drive folder owned by the owner; add the `drive.file` scope only when photos are built (owner re-authorizes once).
- Log: at, event, detail. Also used to make scheduled sends idempotent.

## Pages

1. `signup.html?k=CODE`: name, email, home (USA, Romania, Hawaii, Cyprus, Zimbabwe, Denmark, China, Other), city now (optional). New signups are pending; owner gets an email with one-click Approve (`approve.html`). On approval the member gets a welcome email with their magic link. Signing up again with an active email resends the link.
2. `answer.html?t=TOKEN`: this month's big question, up to 2 member questions, "Anything else going on?", "Where are you this month?". All optional, autosave drafts, editable until delivery, shows names (not answers) of who has replied.
3. `suggest.html?t=TOKEN`: suggest a question for next month. Suggestions go into a pool; admin picks up to 2 unused ones for the next issue.
4. `admin.html?t=ADMIN_TOKEN`: members (approve, remove), issue status (who replied), edit or swap the big question, pick up to 2 member questions, preview, "Send reminder now", "Open issue", "Approve and send", auto-send toggle, big "Send newsletter".
5. `index.html`: short warm public landing page. No member info.

## Schedule (America/New_York)

- Issue opens on the 1st at 9:00 (December 2026: opened manually from admin). Issue No. 1 = December 2026.
- Delivery: last Sunday of the month at 18:00. Dec 2026 = Sunday 27 Dec.
- Reminders to non-repliers at 72, 48, 24 hours before delivery (Thu, Fri, Sat 18:00). Warm, short, not naggy.
- 24 hours before: preview email to owner with admin link.
- At 18:00 delivery day: send ONLY if owner pressed "Approve and send", or auto-send is ticked. Default: owner approves.
- 1 day after delivery: everyone gets "Ask the group a question for next month" with their suggest link.
- Members who answer nothing don't appear in that issue.
- Implementation (`apps-script/triggers.js`): one time-driven trigger every 15 minutes runs `tick()`, which does whatever is due and records it in Log so nothing sends twice. Reminders fire within a 12-hour window after each mark and never within 12 hours of the issue opening. If not approved at delivery time, the admin gets one "waiting for you" email. Errors email the admin once per step per day. In test mode an approved/auto-send delivery sends one test copy to the admin only.
- Admin Settings: Automation switch (creates/deletes the `tick` trigger), "Send me a test of an email" picker for every automatic email, Test mode switch.

## Newsletter email

HTML, inline CSS, mobile first, good in Gmail and Apple Mail. Masthead "Dhallers International", issue number and month, a one-line "where everyone is" strip (names and cities, using "Where are you this month?" if answered, else Members city), each question as a section with everyone's answers and names, then "Anything else going on?". Footer links to answer next month. Email only, no web archive yet.

## Design

Warm editorial, Letterloop-like calm, homage to Skidmore / Saratoga Springs.
- Palette: paper #F4EFE6, ink #1E1E1A, deep green #1F4D3A (primary), gold #D4A72C (accent, sparing).
- Fonts: Newsreader (headings), DM Sans (body). Email falls back to Georgia / Helvetica.
- Motifs: newspaper masthead, small-caps "Est. Saratoga Springs", home labels as small-caps text chips (no emoji flags: Hawaii has none and Windows doesn't render them), long dining-table line art (`assets/table.svg`, original).
- Accessible, keyboard friendly, good contrast, fast on phones.

## Question bank

In `apps-script/questions.js`, one per month in order starting December 2026. Admin can swap any.

## Stages

1. Repo, Pages, Sheet, Apps Script deployed, signup + approve + magic link working. Test with owner only.
2. Answer page, admin page, newsletter preview and send. Owner sends a test issue to themself.
3. Triggers (open, 3 reminders, preview, suggestion email). Then the owner posts the signup link in WhatsApp.
