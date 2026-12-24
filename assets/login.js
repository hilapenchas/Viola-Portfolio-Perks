/* Used only by the public copy: asks for a name and email, then unlocks the perks. */
(function () {
  "use strict";
  var me = document.currentScript, STORE = "viola-perks-login";
  var $ = function (id) { return document.getElementById(id); };
  var form = $("loginForm"), input = $("loginEmail"), who = $("loginName"), msg = $("loginMsg"), btn = $("loginBtn");
  var saved = {
    get: function () { try { return localStorage.getItem(STORE); } catch (e) { return null; } },
    set: function (v) { try { localStorage.setItem(STORE, v); } catch (e) { /* private window */ } },
    clear: function () { try { localStorage.removeItem(STORE); } catch (e) { /* private window */ } }
  };
  function bytes(b64) { return Uint8Array.from(atob(b64), function (c) { return c.charCodeAt(0); }); }
  function busy(on) {
    btn.disabled = input.readOnly = who.readOnly = on;
    btn.textContent = on ? "Checking…" : "Continue";
  }
  function fail(text, field) {
    busy(false);
    msg.textContent = text;
    if (!field) return;
    field.setAttribute("aria-invalid", "true");
    field.focus();
  }
  /* Each allowed email or @domain has its own scrambled copy of the key in PERKS_LOCKED. */
  function tryEntry(entry) {
    var box = window.PERKS_LOCKED;
    return crypto.subtle.importKey("raw", new TextEncoder().encode(entry), "PBKDF2", false, ["deriveBits"]).then(function (k) {
      return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: bytes(box.salt), iterations: box.rounds }, k, 384);
    }).then(function (bits) {
      var id = btoa(String.fromCharCode.apply(null, new Uint8Array(bits, 0, 16))), slot = box.slots[id];
      if (!slot) return null;
      return crypto.subtle.importKey("raw", new Uint8Array(bits, 16, 32), "AES-GCM", false, ["decrypt"]).then(function (k) {
        return crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(slot[0]) }, k, bytes(slot[1]));
      }).then(function (key) {
        return crypto.subtle.importKey("raw", key, "AES-GCM", false, ["decrypt"]);
      }).then(function (k) {
        return crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(box.iv) }, k, bytes(box.data));
      }).then(function (buf) { return JSON.parse(new TextDecoder().decode(buf)); });
    });
  }
  function unlock(email) {
    return tryEntry(email.slice(email.lastIndexOf("@"))).then(function (perks) { return perks || tryEntry(email); });
  }
  function open(perks, name) {
    window.PERKS = perks;
    var s = document.createElement("script");
    s.src = me.dataset.app;
    s.onload = function () {
      document.documentElement.classList.remove("locked");
      $("reqForm").elements.name.value = name;
      $("login").remove();
      $("signOut").hidden = false;
      $("results").focus({ preventScroll: true });
    };
    s.onerror = function () { fail("The page didn’t load fully. Please refresh and try again."); };
    document.body.append(s);
  }
  function check(email, name) {
    msg.textContent = "";
    [who, input].forEach(function (i) { i.removeAttribute("aria-invalid"); });
    busy(true);
    unlock(email).then(function (perks) {
      if (!perks) {
        saved.clear();
        fail("This email isn’t on the list. Try your work email, or ask your Viola contact to add you.", input);
        return;
      }
      saved.set(JSON.stringify({ email: email, name: name }));
      open(perks, name);
    }).catch(function () { fail("Something went wrong. Please refresh the page and try again."); });
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (btn.disabled) return;
    [who, input].forEach(function (i) { i.removeAttribute("aria-invalid"); });
    var name = who.value.replace(/\s+/g, " ").trim(), email = input.value.trim().toLowerCase();
    if (!/\S \S/.test(name)) { fail("Please enter your first and last name.", who); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { fail("Please enter your full work email, like name@company.com.", input); return; }
    check(email, name);
  });
  $("signOut").addEventListener("click", function () { saved.clear(); location.reload(); });
  var last = null;
  try { last = JSON.parse(saved.get()); } catch (e) { saved.clear(); }
  if (last && last.email) {
    input.value = last.email; who.value = last.name || "";
    check(last.email, last.name || "");
  }
})();
