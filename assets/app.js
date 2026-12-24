(function () {
  "use strict";
  var PAGE = 48;
  var perks = window.PERKS || [];
  var email = (window.PERKS_CONFIG || {}).requestEmail || "";
  var $ = function (id) { return document.getElementById(id); };
  var KEYS = ["category", "access", "partner"];
  var state = { q: "", sort: "az", category: new Set(), access: new Set(), partner: new Set(), shown: PAGE };
  var ACCESS = { direct: "Apply directly", ours: "Viola offer", viola: "Through Viola", soon: "Coming soon through Viola" };
  var narrow = window.matchMedia("(max-width:960px)");
  var usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function fold(s) { return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function byName(a, b) { return a.localeCompare(b, "en", { sensitivity: "base" }); }
  function plural(n) { return n + (n === 1 ? " perk" : " perks"); }
  function fill(node, items) { node.replaceChildren.apply(node, items); }

  perks.forEach(function (p) {
    p.access = p.direct ? (p.vc === "viola" ? "ours" : "direct") : p.soon ? "soon" : "viola";
    p.text = fold([p.partner, p.perk, p.offer, p.description, p.category].join(" "));
  });

  /* ---------- filtering ---------- */
  function matches(p, skip) {
    return fold(state.q).split(/\s+/).every(function (w) { return p.text.indexOf(w) > -1; }) &&
      KEYS.every(function (k) { return k === skip || !state[k].size || state[k].has(p[k]); });
  }
  function sorted(list) {
    return list.slice().sort(function (a, b) {
      return (state.sort === "value" && b.value - a.value) || byName(a.partner, b.partner) || byName(a.perk, b.perk);
    });
  }

  /* ---------- cards ---------- */
  function logo(p) {
    var box = el("span", "logo"), letter = p.partner.charAt(0).toUpperCase();
    box.setAttribute("aria-hidden", "true");
    if (!p.logo) { box.textContent = letter; return box; }
    var img = el("img");
    img.alt = ""; img.loading = "lazy"; img.width = img.height = 48;
    img.onerror = function () { box.textContent = letter; };
    img.src = "assets/logos/" + encodeURIComponent(p.logo);
    box.append(img);
    return box;
  }
  function action(p) {
    var b;
    if (p.direct) {
      var label = p.vc === "viola" ? "Claim your Viola offer" : "Go to offer";
      b = el("a", p.vc === "viola" ? "btn ours-btn" : "btn", label);
      b.href = p.link; b.target = "_blank"; b.rel = "noopener";
      b.setAttribute("aria-label", label + ": " + p.partner + " (opens in a new tab)");
    } else if (p.soon) {
      b = el("p", "soon", "Coming soon through Viola");
    } else {
      b = el("button", "btn ghost", "Get access through Viola");
      b.type = "button";
      b.setAttribute("aria-label", "Get access through Viola: " + p.partner);
      b.addEventListener("click", function () { openRequest(p); });
    }
    return b;
  }
  function flag(p, text) {
    var b = el("button", text ? "flag wide" : "flag");
    b.type = "button";
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V4M6 4.5h11.5l-2.5 4 2.5 4H6"/></svg>';
    if (text) b.append(text);
    else { b.title = "Report a problem"; b.setAttribute("aria-label", "Report a problem with " + p.partner + ", " + p.perk); }
    b.addEventListener("click", function () { openRequest(p, true); });
    return b;
  }
  function card(p) {
    var li = el("li", "card"), id = el("div", "id"), names = el("div"), h = el("h3"), open = el("button", "open", p.partner);
    open.type = "button";
    open.addEventListener("click", function () { openPerk(p); });
    h.append(open);
    names.append(h, el("p", "", p.perk));
    id.append(logo(p), names, flag(p));
    li.append(id);
    if (p.offer) li.append(el("p", "offer", p.offer));
    if (p.description) li.append(el("p", "desc", p.description));
    if (p.code) {
      var tag = el("p", "peek", p.vc === "viola" ? "Viola code: " : "Code: ");
      tag.append(el("code", "", p.code));
      li.append(tag);
    }
    var end = el("div", "end");
    end.append(action(p));
    li.append(end);
    return li;
  }

  /* ---------- filter lists ---------- */
  var groups = { category: $("fCategory"), access: $("fAccess"), partner: $("fPartner") };
  var controls = [];
  function buildFilters() {
    KEYS.forEach(function (k) {
      Array.from(new Set(perks.map(function (p) { return p[k]; }))).sort(byName).forEach(function (v) {
        var label = el("label", "opt"), box = el("input"), num = el("b");
        box.type = "checkbox";
        box.addEventListener("change", function () {
          if (box.checked) state[k].add(v); else state[k].delete(v);
          reset();
        });
        label.append(box, el("span", "", k === "access" ? ACCESS[v] : v), num);
        groups[k].append(label);
        controls.push({ k: k, v: v, box: box, num: num, label: label });
      });
    });
  }

  /* ---------- render ---------- */
  function reset() { state.shown = PAGE; render(); }
  function clearAll() {
    state.q = ""; $("q").value = "";
    KEYS.forEach(function (k) { state[k].clear(); });
    reset();
    $("q").focus({ preventScroll: true });
  }
  function render() {
    var list = sorted(perks.filter(function (p) { return matches(p); }));
    var n = state.category.size + state.access.size + state.partner.size;
    var browsing = !n && !state.q.trim();
    var feat = browsing ? sorted(perks.filter(function (p) { return p.featured; })) : [];
    $("featured").hidden = !feat.length;
    fill($("gridF"), feat.map(card));
    fill($("grid"), list.slice(0, state.shown).map(card));
    $("hA").textContent = browsing ? "All perks" : "Results";
    $("count").textContent = plural(list.length);
    $("empty").hidden = list.length > 0;
    $("more").hidden = list.length <= state.shown;
    $("filterCount").textContent = n ? " (" + n + ")" : "";
    $("applyFilters").textContent = "Show " + plural(list.length);

    var counts = {};
    KEYS.forEach(function (k) {
      counts[k] = new Map();
      perks.forEach(function (p) { if (matches(p, k)) counts[k].set(p[k], (counts[k].get(p[k]) || 0) + 1); });
    });
    controls.forEach(function (c) {
      var x = counts[c.k].get(c.v) || 0;
      c.box.checked = state[c.k].has(c.v);
      c.num.textContent = x;
      c.label.classList.toggle("none", !x);
    });

    var chips = [];
    KEYS.forEach(function (k) {
      state[k].forEach(function (v) {
        var name = k === "access" ? ACCESS[v] : v, b = el("button", "chip", name);
        b.type = "button";
        b.setAttribute("aria-label", "Remove filter: " + name);
        b.addEventListener("click", function () { state[k].delete(v); reset(); $("results").focus({ preventScroll: true }); });
        chips.push(b);
      });
    });
    if (chips.length) {
      var all = el("button", "chip all", "Clear all");
      all.type = "button";
      all.addEventListener("click", clearAll);
      chips.push(all);
    }
    fill($("active"), chips);
  }

  /* ---------- dialogs ---------- */
  var perkDlg = $("perkDialog"), reqDlg = $("reqDialog"), form = $("reqForm"), current = null, reporting = false;
  function show(d) { if (!d.open) d.showModal(); document.body.classList.add("lock"); }
  [perkDlg, reqDlg].forEach(function (d) {
    d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
    d.addEventListener("close", function () { if (!perkDlg.open && !reqDlg.open) document.body.classList.remove("lock"); });
  });
  perkDlg.addEventListener("close", function () { if (location.hash) history.replaceState(null, "", location.pathname + location.search); });

  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (ok, fail) {
      var t = el("textarea");
      t.value = text; t.style.position = "fixed"; t.style.opacity = "0";
      (document.querySelector("dialog[open]") || document.body).append(t);
      t.select();
      var done = document.execCommand("copy");
      t.remove();
      if (done) ok(); else fail(new Error("copy failed"));
    });
  }
  function row(dl, name, value) {
    var d = el("div"), dd = el("dd");
    dd.append(value);
    d.append(el("dt", "", name), dd);
    dl.append(d);
  }
  function openPerk(p) {
    var body = $("perkBody"), close = reqDlg.querySelector(".close").cloneNode(true);
    close.addEventListener("click", function () { perkDlg.close(); });
    var id = el("div", "id"), names = el("div"), h = el("h2", "", p.partner);
    h.id = "dTitle";
    names.append(h, el("p", "", p.perk));
    id.append(logo(p), names);
    body.replaceChildren(id);
    if (p.offer) body.append(el("p", "offer", p.offer));
    if (p.description) body.append(el("p", "body", p.description));
    var dl = el("dl");
    if (p.value) row(dl, "Worth up to", usd.format(p.value));
    if (p.eligibility) row(dl, "Who qualifies", p.eligibility);
    row(dl, "Category", p.category);
    row(dl, "How to get it", p.vc === "viola" ? "This offer is for Viola portfolio companies. Claim it on the provider’s site." : p.direct ? "Apply on the provider’s site." : p.soon ? "This offer comes through a VC partnership, and Viola is arranging access. There is nothing to apply for yet." : "Send Viola a request and we’ll reply with the next step.");
    if (p.code) {
      var wrap = el("div", "code"), b = el("button", "btn ghost", "Copy code");
      b.type = "button";
      b.addEventListener("click", function () {
        copy(p.code).then(function () { b.textContent = "Copied"; }, function () { b.textContent = "Select the code to copy"; });
      });
      wrap.append(el("code", "", p.code), b);
      row(dl, "Code", wrap);
    }
    if (p.steps) {
      var ol = el("ol", "steps");
      [].concat(p.steps).forEach(function (s) { ol.append(el("li", "", s)); });
      row(dl, "How to apply", ol);
    }
    var acts = el("div", "acts");
    acts.append(action(p), flag(p, "Report a problem"));
    body.append(dl, acts, close);
    history.replaceState(null, "", "#" + p.id);
    show(perkDlg);
    perkDlg.scrollTop = 0;
  }

  function openRequest(p, report) {
    current = p || null;
    reporting = !!report;
    if (perkDlg.open) perkDlg.close();
    $("rTitle").textContent = report ? "Report a problem with " + p.partner : p ? "Get " + p.partner + " through Viola" : "Request a new perk";
    $("rIntro").textContent = report ? "Tell us what went wrong with " + p.perk + " and we’ll look into it." : p ? "Send us your details and we’ll reply with the next step." : "Tell us which tool you need and we’ll look into it.";
    $("rWhy").textContent = p ? "Anything we should know?" : "How would you use it?";
    $("newOnly").hidden = !!p;
    $("reportOnly").hidden = !report;
    $("whyBox").hidden = !!report;
    form.elements.problem.value = "";
    form.elements.tool.value = p ? "" : state.q.trim();
    form.elements.site.value = "";
    form.elements.why.value = "";
    form.querySelectorAll("[aria-invalid]").forEach(function (i) { i.removeAttribute("aria-invalid"); });
    $("rErr").textContent = "";
    $("rHint").textContent = "Your email app will open with the message ready. Press send there to finish.";
    show(reqDlg);
  }
  function compose() {
    var f = form.elements, names = { name: "your name", company: "your company", tool: "the tool or service", problem: "what’s wrong" };
    var missing = [f.name, f.company].concat(reporting ? [f.problem] : current ? [] : [f.tool]).filter(function (i) {
      var bad = !i.value.trim();
      if (bad) i.setAttribute("aria-invalid", "true"); else i.removeAttribute("aria-invalid");
      return bad;
    });
    $("rErr").textContent = missing.length ? "Please add " + missing.map(function (i) { return names[i.name]; }).join(", ") + "." : "";
    if (missing.length) { missing[0].focus(); return null; }
    var v = function (k) { return f[k].value.trim(); };
    var tool = current ? current.partner + " (" + current.perk + ")" : v("tool");
    if (reporting) {
      var report = ["I'd like to report a problem with a perk.", "", "Name: " + v("name"), "Company: " + v("company"), "Perk: " + tool, "Problem: " + v("problem")];
      if (current.link) report.push("Link: " + current.link);
      return { subject: "Perk problem: " + current.partner + " - " + v("problem"), body: report.join("\r\n") };
    }
    var lines = [current ? "I'd like access to this perk through Viola." : "I'd like to request a new perk.", "",
      "Name: " + v("name"), "Company: " + v("company"), (current ? "Perk: " : "Tool or service: ") + tool];
    if (!current && v("site")) lines.push("Website: " + v("site"));
    if (v("why")) lines.push("", v("why"));
    return { subject: (current ? "Perk access: " + current.partner : "New perk request: " + tool) + " - " + v("company"), body: lines.join("\r\n") };
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var m = compose();
    if (!m) return;
    location.href = "mailto:" + email + "?subject=" + encodeURIComponent(m.subject) + "&body=" + encodeURIComponent(m.body);
    $("rHint").textContent = "Press send in your email app to finish. " + (email ? "If nothing opened, email us at " + email + "." : "Add your Viola contact as the recipient.");
  });
  reqDlg.querySelector("[data-close]").addEventListener("click", function () { reqDlg.close(); });
  document.querySelectorAll("[data-request]").forEach(function (b) { b.addEventListener("click", function () { openRequest(null); }); });

  /* ---------- controls ---------- */
  function drawer(on) {
    $("filters").classList.toggle("on", on);
    document.body.classList.toggle("lock", on);
    $("openFilters").setAttribute("aria-expanded", String(on));
    document.querySelectorAll("header,.hero,main,footer").forEach(function (n) { n.inert = on; });
    (on ? $("closeFilters") : $("openFilters")).focus({ preventScroll: true });
  }
  $("openFilters").addEventListener("click", function () { drawer(true); });
  $("closeFilters").addEventListener("click", function () { drawer(false); });
  $("applyFilters").addEventListener("click", function () { drawer(false); $("results").scrollIntoView(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && $("filters").classList.contains("on")) drawer(false); });
  narrow.addEventListener("change", function () { if ($("filters").classList.contains("on")) drawer(false); });
  if (narrow.matches) $("partnerBox").open = false;

  $("q").addEventListener("input", function () { state.q = this.value.trim() ? this.value : ""; reset(); });
  $("sort").addEventListener("change", function () { state.sort = this.value; reset(); });
  $("more").addEventListener("click", function () {
    var from = state.shown;
    state.shown += PAGE;
    render();
    var next = $("grid").children[from];
    if (next) next.querySelector(".open").focus();
  });
  $("clearEmpty").addEventListener("click", clearAll);

  function fromHash() {
    var id = location.hash.slice(1), p = perks.find(function (x) { return x.id === id; });
    if (p) openPerk(p);
  }
  window.addEventListener("hashchange", fromHash);
  buildFilters();
  render();
  fromHash();
})();
