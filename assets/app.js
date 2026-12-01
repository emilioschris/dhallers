// Shared helpers for every page.
(function () {
  var cfg = window.DHALLERS_CONFIG || {};

  // POST as text/plain so the browser skips the CORS preflight Apps Script can't answer.
  function api(action, data) {
    if (!cfg.API_URL) return Promise.resolve({ ok: false, error: "The site is not connected yet." });
    var body = Object.assign({ action: action }, data || {});
    return fetch(cfg.API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: "Could not reach the server. Check your connection and try again." }; });
  }

  function param(name) {
    return new URLSearchParams(location.search).get(name) || "";
  }

  // Keep secret tokens out of the address bar after reading them.
  function hideQuery() {
    if (history.replaceState) history.replaceState(null, "", location.pathname);
  }

  function show(id) {
    document.querySelectorAll("[data-view]").forEach(function (el) {
      el.hidden = el.getAttribute("data-view") !== id;
    });
    var shown = document.querySelector('[data-view="' + id + '"]');
    var focusTarget = shown && shown.querySelector("h1, h2");
    if (focusTarget) { focusTarget.setAttribute("tabindex", "-1"); focusTarget.focus(); }
  }

  window.Dhallers = { api: api, param: param, hideQuery: hideQuery, show: show };
})();
