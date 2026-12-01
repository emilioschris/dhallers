// Builds the monthly newsletter email. Body is shared; the footer links are personal.

function paras_(text) {
  return String(text).split(/\n{2,}/).map(function (p) {
    return '<p style="margin:0 0 12px 0;">' + esc_(p).replace(/\n/g, "<br>") + "</p>";
  }).join("");
}

function buildNewsletter_(issue) {
  var members = readTable_("Members").filter(function (m) { return m.status === "active"; });
  var answers = answersFor_(issue.id);
  var byMember = {};
  answers.forEach(function (a) {
    (byMember[a.member_id] = byMember[a.member_id] || {})[a.question_key] = String(a.text).trim();
  });
  // Members who answered nothing don't appear. "Where are you" alone doesn't count as nothing.
  var repliers = members.filter(function (m) { return byMember[m.id]; })
    .sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });

  var whereList = repliers.map(function (m) {
    var place = byMember[m.id].where || m.city || m.home;
    return { name: m.name, place: place };
  });

  var sections = questionsFor_(issue).filter(function (q) { return q.kind !== "line"; }).map(function (q) {
    var items = repliers.filter(function (m) { return byMember[m.id][q.key]; })
      .map(function (m) { return { name: m.name, home: m.home, text: byMember[m.id][q.key] }; });
    var label = q.kind === "main" ? "This month's question" : q.kind === "member" ? "Asked by " + (q.by || "a Dhaller") : "And finally";
    return { label: label, question: q.text, items: items };
  }).filter(function (s) { return s.items.length; });

  var kicker = "No. " + issue.number + " · " + issue.title;
  var subject = "Dhallers International No. " + issue.number + ": " + issue.title;

  function bodyHtml() {
    var h = "";
    if (whereList.length) {
      h += '<div style="font-family:' + SANS + ';font-size:13px;line-height:1.6;color:' + C.muted + ';text-align:center;border-bottom:1px solid ' + C.rule + ';padding:0 0 18px 0;margin:0 0 8px 0;">' +
        '<span style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:' + C.green + ';">Where everyone is</span><br>' +
        whereList.map(function (w) {
          return '<span style="white-space:nowrap;"><strong style="color:' + C.ink + ';font-weight:500;">' + esc_(w.name) + "</strong>, " + esc_(w.place) + "</span>";
        }).join(" &nbsp;·&nbsp; ") +
        "</div>";
    }
    sections.forEach(function (s) {
      h += '<div style="padding:28px 0 4px 0;">' +
        '<div style="font-family:' + SANS + ';font-size:11px;letter-spacing:2px;text-transform:uppercase;color:' + C.green + ';margin:0 0 8px 0;">' + esc_(s.label) + "</div>" +
        '<div style="font-family:' + SERIF + ';font-size:24px;line-height:1.3;color:' + C.ink + ';font-weight:600;margin:0 0 20px 0;">' + esc_(s.question) + "</div>";
      s.items.forEach(function (it) {
        h += '<div style="margin:0 0 22px 0;padding:0 0 0 14px;border-left:2px solid ' + C.rule + ';">' +
          '<div style="font-family:' + SANS + ';font-size:14px;font-weight:500;color:' + C.green + ';margin:0 0 6px 0;">' + esc_(it.name) +
          ' <span style="font-size:10px;letter-spacing:1.5px;text-transform:uppercase;color:' + C.muted + ';border:1px solid ' + C.rule + ';border-radius:10px;padding:1px 7px;margin-left:4px;">' + esc_(it.home) + "</span></div>" +
          '<div style="font-family:' + SERIF + ';font-size:17px;line-height:1.6;color:' + C.ink + ';">' + paras_(it.text) + "</div>" +
          "</div>";
      });
      h += '<div style="width:40px;height:2px;background:' + C.gold + ';margin:8px 0 0 0;font-size:0;line-height:0;">&nbsp;</div></div>';
    });
    return h;
  }
  var body = bodyHtml();

  function bodyText() {
    var t = subject + "\n\n";
    if (whereList.length) t += "Where everyone is: " + whereList.map(function (w) { return w.name + ", " + w.place; }).join(" / ") + "\n\n";
    sections.forEach(function (s) {
      t += s.label.toUpperCase() + "\n" + s.question + "\n\n";
      s.items.forEach(function (it) { t += it.name + ":\n" + it.text + "\n\n"; });
    });
    return t;
  }
  var text = bodyText();

  // member: the recipient (for personal links), or null. preview: add a banner for the admin.
  function render(member, preview) {
    var answerLink = member ? siteUrl_() + "answer.html?t=" + encodeURIComponent(member.token) : siteUrl_();
    var suggestLink = member ? siteUrl_() + "suggest.html?t=" + encodeURIComponent(member.token) : siteUrl_();
    var banner = preview
      ? '<div style="background:' + C.paper + ';border:1px dashed ' + C.gold + ';padding:10px 14px;margin:0 0 16px 0;font-family:' + SANS + ';font-size:13px;color:' + C.ink + ';">Preview. Only you can see this.</div>'
      : "";
    var footer = '<div style="padding-top:16px;">' +
      'Next month\'s question arrives on the 1st. <a href="' + esc_(answerLink) + '" style="color:' + C.green + ';">Your page</a><br>' +
      'Got a question for the group? <a href="' + esc_(suggestLink) + '" style="color:' + C.green + ';">Suggest one</a></div>' +
      '<div style="padding-top:12px;">A private newsletter for old friends. Please don\'t forward.</div>';
    return {
      subject: subject,
      html: shell_(kicker, banner + body, whereList.length + " of us wrote in this month", footer),
      text: text + "Your page: " + answerLink + "\nSuggest a question: " + suggestLink + "\n"
    };
  }

  return { repliers: repliers, render: render };
}
