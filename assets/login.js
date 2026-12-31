/* Used only by the public copy: emails a 6-digit code, then unlocks the perks. The Google script sends and checks the codes. */
(function () {
  "use strict";
  var me = document.currentScript, STORE = "viola-perks-login", url = window.PERKS_CONFIG.loginUrl;
  var $ = function (id) { return document.getElementById(id); };
  var form = $("loginForm"), input = $("loginEmail"), who = $("loginName"), code = $("loginCode"), firm = $("joinCompany"), msg = $("loginMsg"), btn = $("loginBtn");
  var person = null, joining = false; /* person: set while waiting for the code */
  var saved = {
    get: function () { try { return JSON.parse(localStorage.getItem(STORE)); } catch (e) { return null; } },
    set: function (v) { try { localStorage.setItem(STORE, JSON.stringify(v)); } catch (e) { /* private window */ } },
    clear: function () { try { localStorage.removeItem(STORE); } catch (e) { /* private window */ } }
  };
  var WORDS = {
    list: "We don’t recognize this email. Try your work email, or ask to join below.",
    already: "This email already has access. You can log in with it.",
    busy: "We already got a request like this. Please try again in an hour.",
    wait: "Too many codes were requested. Please try again in an hour.",
    full: "We can’t send more codes today. Please try again tomorrow.",
    wrong: "That code isn’t right. Please check it and try again.",
    expired: "This code no longer works. Click “Send a new code”.",
    login: "Please log in again."
  };
  function bytes(b64) { return Uint8Array.from(atob(b64), function (c) { return c.charCodeAt(0); }); }
  function busy(text) {
    [btn, $("resend"), $("otherEmail"), $("askJoin")].forEach(function (b) { b.disabled = !!text; });
    input.readOnly = who.readOnly = code.readOnly = firm.readOnly = !!text;
    btn.textContent = text || (person ? "Log in" : joining ? "Send request" : "Continue");
  }
  function say(text, field, good) {
    busy("");
    msg.textContent = text;
    msg.classList.toggle("good", !!good);
    if (!field) return;
    if (!good) field.setAttribute("aria-invalid", "true");
    field.focus();
  }
  function clean() {
    msg.textContent = "";
    [who, input, code, firm].forEach(function (i) { i.removeAttribute("aria-invalid"); });
  }
  function step(p) {
    person = p;
    joining = false;
    layout();
    $("sentTo").textContent = p ? p.email : "";
    code.value = "";
    clean();
    busy("");
    show(p);
  }
  function show(p) {
    $("stepEmail").hidden = $("loginIntro").hidden = $("askJoin").hidden = !!p;
    $("stepCode").hidden = $("again").hidden = !p;
    if (!p) form.style.minHeight = "";
    else even();
  }
  /* the card keeps the size of the first step, so it doesn't jump */
  function even() {
    var text = msg.textContent;
    msg.textContent = "";
    show(null);
    var h = form.getBoundingClientRect().height;
    $("stepEmail").hidden = $("loginIntro").hidden = $("askJoin").hidden = true;
    $("stepCode").hidden = $("again").hidden = false;
    form.style.minHeight = h + "px";
    msg.textContent = text;
  }
  window.addEventListener("resize", function () { if (person && form.isConnected) { var f = document.activeElement; even(); if (f === code) code.focus(); } });
  function layout() {
    $("loginTitle").textContent = joining ? "Ask to join" : "Log in";
    $("loginIntro").textContent = joining ? "We’ll check your details and reply by email." : "Enter your details and we’ll email you a code.";
    $("askJoin").textContent = joining ? "Back to log in" : "New here? Ask to join";
    $("stepJoin").hidden = !joining;
  }
  function join(name, email) {
    var company = firm.value.replace(/\s+/g, " ").trim();
    if (!company) { say("Please enter your company name.", firm); return; }
    busy("Sending…");
    ask({ action: "join", name: name, email: email, company: company }).then(function (d) {
      if (d.reason === "already") { step(null); problem(d); return; }
      if (!d.success) { problem(d); return; }
      firm.value = "";
      step(null);
      say("Thank you. We got your request and will reply to " + email + ".", null, true);
    }, offline);
  }
  function ask(data) {
    var stop = new AbortController(), wait = setTimeout(function () { stop.abort(); }, 40000);
    data.version = window.PERKS_LOCKED.id;
    return fetch(url, { method: "POST", signal: stop.signal, referrerPolicy: "no-referrer", body: JSON.stringify(data) }).then(function (r) {
      if (!r.ok) throw new Error("no answer");
      return r.json();
    }).finally(function () { clearTimeout(wait); });
  }
  function problem(d, field) { say(WORDS[d.reason] || "Something went wrong. Please try again in a minute.", field); }
  function offline() { say("We couldn’t connect. Please check your internet and try again."); }
  function script(src) {
    return new Promise(function (done, failed) {
      var s = document.createElement("script");
      s.src = src; s.onload = done; s.onerror = failed;
      document.body.append(s);
    });
  }
  function unlock(d) {
    var box = window.PERKS_LOCKED;
    return crypto.subtle.importKey("raw", bytes(d.key), "AES-GCM", false, ["decrypt"]).then(function (k) {
      return crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(box.iv) }, k, bytes(box.data));
    }).then(function (buf) { return JSON.parse(new TextDecoder().decode(buf)); });
  }
  /* d: { name, email, token, until, id, key, company } */
  function open(d) {
    /* the site was updated after this page was loaded: get the perks that match the key */
    var ready = d.id === window.PERKS_LOCKED.id ? Promise.resolve() : script("assets/perks.js?v=" + d.id);
    return ready.then(function () { return unlock(d); }).then(function (data) {
      saved.set(d);
      window.PERKS = data.perks;
      window.PERKS_CONFIG.sender = { url: url, email: d.email, token: d.token };
      return script(me.dataset.app);
    }).then(function () {
      document.documentElement.classList.remove("locked");
      $("reqForm").elements.name.value = d.name;
      $("login").remove();
      if (d.company) {
        $("company").textContent = d.company;
        $("reqForm").elements.company.value = d.company;
      } else $("accountText").textContent = "You are logged in";
      $("account").hidden = false;
      $("results").focus({ preventScroll: true });
    });
  }
  function failedToOpen() { say("The website was just updated. Please refresh the page and try again."); }

  function sendCode(p, again) {
    busy("Sending your code…");
    ask({ action: "code", email: p.email }).then(function (d) {
      if (!d.success) { problem(d, again ? null : d.reason === "list" ? input : null); return; }
      step(p);
      say(again ? "We sent it again." : "", code, true);
    }, offline);
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (btn.disabled) return;
    clean();
    if (!person) {
      var name = who.value.replace(/\s+/g, " ").trim(), email = input.value.trim().toLowerCase();
      if (!/\S \S/.test(name)) { say("Please enter your first and last name.", who); return; }
      if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) { say("Please enter your full work email, like name@company.com.", input); return; }
      if (joining) join(name, email); else sendCode({ name: name, email: email });
      return;
    }
    var typed = code.value.replace(/\D/g, ""), p = person;
    if (typed.length !== 6) { say("Please enter the 6 digits from the email.", code); return; }
    busy("Checking…");
    ask({ action: "login", email: p.email, code: typed }).then(function (d) {
      if (!d.success) { problem(d, code); return; }
      return open({ name: p.name, email: p.email, token: d.token, id: d.id, key: d.key, company: d.company, until: Date.now() + 30 * 86400000 }).catch(failedToOpen);
    }, offline);
  });
  $("resend").addEventListener("click", function () { clean(); sendCode(person, true); });
  $("otherEmail").addEventListener("click", function () { step(null); input.focus(); });
  $("askJoin").addEventListener("click", function () {
    joining = !joining;
    clean();
    layout();
    busy("");
    (!who.value ? who : !input.value ? input : joining ? firm : btn).focus();
  });
  $("logOut").addEventListener("click", function () { saved.clear(); location.reload(); });

  /* coming back: same version opens at once; after an update, the script checks that the email is still on the list */
  var last = saved.get();
  if (!last || !last.email) { saved.clear(); return; }
  input.value = last.email; who.value = last.name || "";
  if (!last.token || !(last.until > Date.now())) { saved.clear(); return; }
  busy("Opening…");
  (last.id === window.PERKS_LOCKED.id ? open(last) : Promise.reject()).catch(function () {
    return ask({ action: "return", token: last.token }).then(function (d) {
      if (!d.success) {
        if (d.reason === "list" || d.reason === "login") saved.clear();
        problem(d);
        return;
      }
      last.id = d.id; last.key = d.key; last.company = d.company;
      return open(last).catch(failedToOpen);
    }, offline);
  });
})();
