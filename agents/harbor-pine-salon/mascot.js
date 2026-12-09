/* "petit Pat" — the on-screen helper. Pure SVG + CSS + a little JS (no image files).
   It idles, blinks, walks around, talks in bubbles, and walks/flies to the tool or card the agent is using.
   A live activity log shows every step the agent takes. Never blocks taps (pointer-events: none), can be hidden or muted,
   respects prefers-reduced-motion. */
(function (root) {
  "use strict";
  var HPL = root.HPL, C = root.Connectors, doc = root.document;
  function P(en, fr) { return HPL.lang === "fr" ? fr : en; }
  function $(id) { return doc.getElementById(id); }
  var reduceMQ = root.matchMedia ? root.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  function reduced() { return !!reduceMQ.matches; }

  var prefs = { hidden: false, quiet: false };
  try { var sv = JSON.parse(root.localStorage.getItem("hp-pat") || "{}"); if (sv && typeof sv === "object") { prefs.hidden = !!sv.hidden; prefs.quiet = !!sv.quiet; } } catch (e) {}
  function savePrefs() { try { root.localStorage.setItem("hp-pat", JSON.stringify(prefs)); } catch (e) {} }

  /* ---------- build the character ---------- */
  var SVG = '' +
    '<svg viewBox="0 0 64 76" width="100%" height="100%" role="img" aria-hidden="true" focusable="false">' +
    '<ellipse class="pat-shadow" cx="32" cy="72.5" rx="17" ry="3" fill="rgba(27,27,58,.22)"/>' +
    '<g class="pat-keys"><rect x="12" y="64" width="40" height="8" rx="2.5" fill="#1b1b3a"/><g fill="#fff7e8"><rect x="15" y="66" width="5" height="2" rx="1"/><rect x="22" y="66" width="5" height="2" rx="1"/><rect x="29" y="66" width="5" height="2" rx="1"/><rect x="36" y="66" width="5" height="2" rx="1"/><rect x="43" y="66" width="5" height="2" rx="1"/></g></g>' +
    '<g class="pat-legs"><g class="pat-legL"><rect x="21" y="57" width="8" height="12" rx="4" fill="#5a3fd6" stroke="#1b1b3a" stroke-width="2.5"/><ellipse cx="23.5" cy="69.5" rx="6" ry="3" fill="#ffc93c" stroke="#1b1b3a" stroke-width="2.5"/></g>' +
    '<g class="pat-legR"><rect x="35" y="57" width="8" height="12" rx="4" fill="#5a3fd6" stroke="#1b1b3a" stroke-width="2.5"/><ellipse cx="40.5" cy="69.5" rx="6" ry="3" fill="#ffc93c" stroke="#1b1b3a" stroke-width="2.5"/></g></g>' +
    '<g class="pat-armL"><rect x="6" y="40" width="8" height="17" rx="4" fill="#7b5cff" stroke="#1b1b3a" stroke-width="2.5"/><circle cx="10" cy="57" r="4" fill="#4cc9f0" stroke="#1b1b3a" stroke-width="2.5"/></g>' +
    '<g class="pat-armR"><rect x="50" y="40" width="8" height="17" rx="4" fill="#7b5cff" stroke="#1b1b3a" stroke-width="2.5"/><circle cx="54" cy="57" r="4" fill="#4cc9f0" stroke="#1b1b3a" stroke-width="2.5"/></g>' +
    '<g class="pat-body"><ellipse cx="32" cy="47" rx="19" ry="17" fill="#7b5cff" stroke="#1b1b3a" stroke-width="2.5"/><ellipse cx="32" cy="51" rx="10" ry="9" fill="#d9ccff"/><path d="M28 47h8M32 43v8" stroke="#7b5cff" stroke-width="2" stroke-linecap="round" opacity=".0"/><text x="32" y="55" text-anchor="middle" font-size="12" font-weight="900" fill="#7b5cff" font-family="Trebuchet MS,Arial,sans-serif">♪</text></g>' +
    '<g class="pat-head"><circle cx="32" cy="26" r="20" fill="#4cc9f0" stroke="#1b1b3a" stroke-width="2.5"/>' +
    '<path d="M13 22a19 19 0 0 1 38 0" fill="none" stroke="#1b1b3a" stroke-width="4.5" stroke-linecap="round"/>' +
    '<rect x="6.5" y="20" width="10" height="16" rx="5" fill="#ff5a5f" stroke="#1b1b3a" stroke-width="2.5"/><rect x="47.5" y="20" width="10" height="16" rx="5" fill="#ff5a5f" stroke="#1b1b3a" stroke-width="2.5"/>' +
    '<g class="pat-eyes"><ellipse class="pat-eye" cx="25" cy="27" rx="3.2" ry="4.4" fill="#1b1b3a"/><ellipse class="pat-eye" cx="39" cy="27" rx="3.2" ry="4.4" fill="#1b1b3a"/><circle cx="26.2" cy="25.3" r="1.2" fill="#fff"/><circle cx="40.2" cy="25.3" r="1.2" fill="#fff"/></g>' +
    '<circle cx="19.5" cy="33" r="3" fill="#ff8f94" opacity=".8"/><circle cx="44.5" cy="33" r="3" fill="#ff8f94" opacity=".8"/>' +
    '<path class="pat-smile" d="M26 34q6 5.5 12 0" fill="none" stroke="#1b1b3a" stroke-width="2.5" stroke-linecap="round"/></g>' +
    '<g class="pat-dots" fill="#1b1b3a"><circle cx="24" cy="3" r="2"/><circle cx="32" cy="3" r="2"/><circle cx="40" cy="3" r="2"/></g>' +
    '</svg>';

  var el = doc.createElement("div");
  el.id = "pat"; el.className = "pat idle"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = '<div class="pat-bubble" id="pat-bubble"></div><div class="pat-fig"><div class="pat-flip">' + SVG + '</div><div class="pat-badge" id="pat-badge"></div></div>';
  doc.body.appendChild(el);
  var bubble = $("pat-bubble"), badge = $("pat-badge");

  var S = 62, H = 74, pos = { x: 10, y: 400 }, facing = 1;
  function measure() { S = root.innerWidth < 560 ? 46 : 62; H = Math.round(S * 76 / 64); el.style.width = S + "px"; el.style.height = H + "px"; }
  function floorY() {
    var cta = $("cta"), y = root.innerHeight - H - 6;
    if (cta) { var r = cta.getBoundingClientRect(); if (r.height && r.top < root.innerHeight) y = r.top - H + 8; }
    return Math.max(4, y);
  }
  function clampX(x) { return Math.max(4, Math.min(root.innerWidth - S - 4, x)); }
  function place(x, y, ms) {
    pos = { x: x, y: y };
    el.style.transition = ms > 0 ? "transform " + ms + "ms cubic-bezier(.45,.05,.3,1)" : "none";
    el.style.transform = "translate3d(" + Math.round(x) + "px," + Math.round(y) + "px,0)";
  }
  function face(dir) { if (dir !== facing) { facing = dir; el.style.setProperty("--f", dir); } }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  var moving = false, moveTimer = null;
  function walkTo(x, y) {
    x = clampX(x); y = Math.max(4, Math.min(root.innerHeight - H - 4, y));
    var dx = x - pos.x, dy = y - pos.y, dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 4) return Promise.resolve();
    if (Math.abs(dx) > 8) face(dx >= 0 ? 1 : -1);
    if (reduced()) { place(x, y, 0); repositionBubble(); return Promise.resolve(); }
    var fly = dist > 320 || Math.abs(dy) > 120;
    var dur = Math.round(Math.max(380, Math.min(2300, dist / (fly ? 0.75 : 0.26))));
    el.classList.remove("idle"); el.classList.add(fly ? "flying" : "walking"); moving = true;
    place(x, y, dur);
    return new Promise(function (res) {
      clearTimeout(moveTimer);
      moveTimer = setTimeout(function () { el.classList.remove("walking", "flying"); el.classList.add("idle"); moving = false; repositionBubble(); res(); }, dur + 40);
    });
  }

  /* ---------- speech bubble ---------- */
  var bubbleTimer = null, raf = null, lastSay = 0;
  function repositionBubble() {
    if (!bubble.classList.contains("show")) return;
    var r = el.getBoundingClientRect(), bw = bubble.offsetWidth, bh = bubble.offsetHeight;
    var abs = r.left + S / 2 - bw / 2; abs = Math.max(6, Math.min(root.innerWidth - bw - 6, abs));
    bubble.style.left = Math.round(abs - r.left) + "px";
    var below = r.top < bh + 14;
    bubble.classList.toggle("below", below);
    var tail = Math.max(10, Math.min(bw - 10, r.left + S / 2 - abs));
    bubble.style.setProperty("--tail", Math.round(tail) + "px");
  }
  function trackBubble() { cancelAnimationFrame(raf); (function loop() { repositionBubble(); if (bubble.classList.contains("show")) raf = requestAnimationFrame(loop); })(); }
  function say(text, opts) {
    opts = opts || {};
    if (prefs.hidden || (prefs.quiet && !opts.force)) return;
    if (hush && !opts.force) return;
    bubble.textContent = text; bubble.classList.add("show"); lastSay = Date.now();
    repositionBubble(); trackBubble();
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(function () { bubble.classList.remove("show"); }, opts.ms || Math.min(7000, 2600 + text.length * 45));
  }
  function nudge(id, ms) { var n = $(id); if (!n) return; n.classList.add("nudge"); setTimeout(function () { n.classList.remove("nudge"); }, ms || 3800); }

  /* ---------- activity log ---------- */
  var MAP = {
    "calendar.list_events": ["📅 Checking the calendar…", "✅ Calendar checked", "📅 Je regarde le calendrier…", "✅ Calendrier vérifié"],
    "calendar.create_event": ["✍️ Creating the event…", "✅ Event created", "✍️ Je crée l'événement…", "✅ Événement créé"],
    "calendar.read_back": ["🔎 Reading it back to be sure…", "✅ Confirmed: it's really there", "🔎 Je le relis pour être sûr…", "✅ Confirmé : c'est bien là"],
    "sheet.read_rows": ["📋 Opening the client list…", "✅ Client list read", "📋 J'ouvre la liste de clients…", "✅ Liste de clients lue"],
    "sheet.append_row": ["➕ Adding a row to the client list…", "✅ Row added", "➕ J'ajoute une ligne à la liste de clients…", "✅ Ligne ajoutée"],
    "email.send_to_owner": ["✉️ Writing the email to the demo owner…", "✅ Email sent", "✉️ J'écris le courriel au propriétaire de la démo…", "✅ Courriel envoyé"],
    "push.notify_owner": ["🔔 Sending the phone notification…", "✅ Notification delivered", "🔔 J'envoie la notification…", "✅ Notification livrée"],
    "memory.remember": ["🧠 Saving it to memory…", "✅ Saved in this browser", "🧠 Je l'enregistre en mémoire…", "✅ Enregistré dans ce navigateur"],
    "memory.recall": ["🧠 Looking through memory…", "✅ Memory read", "🧠 Je fouille la mémoire…", "✅ Mémoire lue"],
    "code.built_in": ["📈 Building it in code…", "✅ Built", "📈 Je le construis en code…", "✅ Construit"]
  };
  var SAY = { calendar: ["Checking the calendar…", "Je regarde le calendrier…"], sheet: ["Opening the client list…", "J'ouvre la liste de clients…"], email: ["Writing the email…", "J'écris le courriel…"], push: ["Sending the buzz…", "J'envoie la notification…"], memory: ["Noting that down…", "Je note ça…"], code: ["Building it in code…", "Je construis ça en code…"] };
  var pending = {}, logEl = null;
  function logList() { return logEl || (logEl = $("alog")); }
  function addLine(text, cls) {
    var ol = logList(); if (!ol) return null;
    var li = doc.createElement("li"); li.className = cls || "run";
    var ic = doc.createElement("span"); ic.className = "lg-i"; var tx = doc.createElement("span"); tx.className = "lg-t"; tx.textContent = text;
    li.appendChild(ic); li.appendChild(tx); ol.appendChild(li);
    while (ol.children.length > 60) ol.removeChild(ol.firstChild);
    var box = ol.parentNode; if (box) box.scrollTop = box.scrollHeight;
    var act = $("activity"); if (act) act.classList.add("has");
    return li;
  }
  function finishLine(li, ok, text) { if (!li) return; li.className = ok ? "ok" : "bad"; li.querySelector(".lg-t").textContent = text; var ol = logList(); if (ol && ol.parentNode) ol.parentNode.scrollTop = ol.parentNode.scrollHeight; }
  function log(text, ok) { var li = addLine(text, ok === false ? "bad" : "ok"); return li; }
  function logStart(text) { var li = addLine(text, "run"); return { done: function (ok, msg) { finishLine(li, ok, msg); } }; }
  function clearLog() { var ol = logList(); if (ol) ol.innerHTML = ""; var act = $("activity"); if (act) act.classList.remove("has"); }

  /* ---------- go to a tool / card and work ---------- */
  var TARGETS = {
    calendar: ["#tray-calendar", "#tool-calendar"], sheet: ["#tray-sheet", "#tool-sheet"], email: ["#tray-email", "#tool-email"],
    push: ["#tray-push", "#tool-push"], memory: ["#tray-memory", "#tool-memory"], code: ["#tray-code", "#tool-code"]
  };
  function visible(n) {
    if (!n || !n.getBoundingClientRect) return false;
    var r = n.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    return cx > 4 && cx < root.innerWidth - 4 && cy > 10 && cy < root.innerHeight - 4;
  }
  function pickTarget(list) {
    for (var i = 0; i < list.length; i++) { var n = typeof list[i] === "string" ? doc.querySelector(list[i]) : list[i]; if (visible(n)) return n; }
    return null;
  }
  function walkToEl(n) {
    var r = n.getBoundingClientRect();
    var x = r.left + r.width / 2 - S / 2, y = r.top - H + 10;
    if (y < 4) y = r.bottom - 6;
    return walkTo(x, y);
  }
  var q = [], running = false, current = null, active = {}, failed = {};
  function setWork(on) { el.classList.toggle("working", !!on); }
  function showBadge(ok) {
    badge.textContent = ok ? "✓" : "!"; badge.className = "pat-badge show " + (ok ? "ok" : "bad");
    setTimeout(function () { badge.className = "pat-badge"; }, reduced() ? 900 : 1100);
  }
  function waitUntil(fn, min, max) {
    return new Promise(function (res) {
      var t0 = Date.now();
      (function chk() { var el2 = Date.now() - t0; if ((el2 >= min && fn()) || el2 >= max) return res(); setTimeout(chk, 90); })();
    });
  }
  function enqueue(job) {
    if (prefs.hidden) return;
    if (current && current.key === job.key) return;
    for (var i = 0; i < q.length; i++) if (q[i].key === job.key) return;
    q.push(job); pump();
  }
  function pump() {
    if (running) return;
    var job = q.shift();
    if (!job) { restSoon(); return; }
    running = true; current = job; clearTimeout(restTimer);
    var tgt = pickTarget(job.targets || []);
    var p = tgt ? walkToEl(tgt) : Promise.resolve();
    p.then(function () {
      setWork(true);
      if (job.say && !prefs.quiet) say(job.say, { ms: 2200 });
      return waitUntil(job.until || function () { return true; }, job.min || 800, job.max || 7000);
    }).then(function () {
      setWork(false); showBadge(!(job.failed && job.failed()));
      return sleep(reduced() ? 250 : 650);
    }).then(function () { running = false; current = null; pump(); }, function () { running = false; current = null; setWork(false); pump(); });
  }
  var restTimer = null;
  function restSoon() {
    clearTimeout(restTimer);
    restTimer = setTimeout(function () { if (!running && !q.length && !prefs.hidden) walkTo(clampX(pos.x), floorY()); }, 1600);
  }
  // for the guide / other cards: go to an element, work, show a check
  function go(target, o) {
    o = o || {};
    var n = typeof target === "string" ? doc.querySelector(target) : target;
    var done = false;
    enqueue({ key: o.key || ("go-" + Date.now()), targets: n ? [n] : [], say: o.say, min: o.min || 900, until: function () { return true; } });
  }

  /* ---------- connector events → log + mascot ---------- */
  var lang = function () { return HPL.lang === "fr" ? 2 : 0; };
  C.on(function (ev) {
    if (ev.type !== "call") return;
    var key = ev.connector + "." + ev.action, m = MAP[key], i = lang();
    var label = m ? m[i] : "⚙️ " + key + "…";
    if (ev.state === "start") {
      (pending[key] = pending[key] || []).push(addLine(label, "run"));
      active[ev.connector] = (active[ev.connector] || 0) + 1;
      var sy = SAY[ev.connector];
      enqueue({ key: ev.connector, targets: TARGETS[ev.connector] || [], say: sy ? sy[HPL.lang === "fr" ? 1 : 0] : null, until: function () { return !(active[ev.connector] > 0); }, failed: function () { var f = failed[ev.connector]; failed[ev.connector] = false; return f; } });
    } else {
      var li = (pending[key] || []).shift();
      active[ev.connector] = Math.max(0, (active[ev.connector] || 1) - 1);
      var ms = ev.ms ? " · " + ev.ms + " ms" : "";
      if (ev.state === "ok") finishLine(li, true, (m ? m[i + 1] : "✅ " + key) + ms);
      else { failed[ev.connector] = true; finishLine(li, false, "⚠️ " + (m ? m[i].replace("…", "") : key) + (HPL.lang === "fr" ? " n'a pas fonctionné" : " didn't work") + (ev.error ? " (" + String(ev.error).slice(0, 60) + ")" : "")); say(P("Oops, that one didn't go through 😅", "Oups, celle-là n'est pas passée 😅")); }
    }
  });

  /* ---------- idle life: wander + unsolicited questions ---------- */
  var hush = false, lastUser = Date.now(), asked = 0, wanderTimer = null, askTimer = null;
  function wander() {
    clearTimeout(wanderTimer);
    wanderTimer = setTimeout(function () {
      if (!prefs.hidden && !hush && !running && !q.length && !moving && !reduced() && !doc.hidden) {
        var span = root.innerWidth - S - 8, x = 4 + Math.random() * span;
        walkTo(x, floorY());
      }
      wander();
    }, 7000 + Math.random() * 6000);
  }
  var ASKS = [
    function () { say(P("Want me to book something? 📅", "Je te réserve quelque chose ? 📅")); nudge("chips"); nudge("cmds"); },
    function () { say(P("Shall we connect your calendar? 🔌", "On connecte ton calendrier ? 🔌")); nudge("connect"); },
    function () { say(P("Not sure where to start? Tap a button 👇", "Pas certain par où commencer ? Touche un bouton 👇")); nudge("chips"); }
  ];
  function scheduleAsk() {
    clearTimeout(askTimer);
    askTimer = setTimeout(function () {
      var quiet = Date.now() - lastUser > 18000 && Date.now() - lastSay > 12000;
      if (quiet && !hush && !prefs.hidden && !prefs.quiet && !running && asked < ASKS.length + 1 && !doc.hidden) { ASKS[asked % ASKS.length](); asked++; }
      if (asked < 4) scheduleAsk();
    }, 24000);
  }

  /* ---------- public API ---------- */
  function applyPrefs() {
    el.classList.toggle("off", prefs.hidden);
    var a = $("pat-toggle"), b = $("pat-mute");
    if (a) { a.setAttribute("aria-pressed", String(!prefs.hidden)); a.textContent = prefs.hidden ? P("🎧 Show petit Pat", "🎧 Montrer petit Pat") : P("🎧 Hide petit Pat", "🎧 Cacher petit Pat"); }
    if (b) { b.setAttribute("aria-pressed", String(prefs.quiet)); b.textContent = prefs.quiet ? P("🔇 Bubbles off", "🔇 Bulles coupées") : P("💬 Bubbles on", "💬 Bulles actives"); }
    if (prefs.hidden) bubble.classList.remove("show");
  }
  function setHidden(b) { prefs.hidden = !!b; savePrefs(); applyPrefs(); if (!b) { place(pos.x, floorY(), 0); say(P("I'm back! 🎧", "Me revoilà ! 🎧"), { force: true }); } }
  function setQuiet(b) { prefs.quiet = !!b; savePrefs(); applyPrefs(); if (b) bubble.classList.remove("show"); }

  function init() {
    measure();
    place(10, floorY(), 0); face(1);
    applyPrefs();
    root.addEventListener("resize", function () { measure(); place(clampX(pos.x), floorY(), 0); repositionBubble(); });
    root.addEventListener("orientationchange", function () { setTimeout(function () { measure(); place(clampX(pos.x), floorY(), 0); }, 250); });
    root.addEventListener("scroll", function () { if (!moving && !running) place(clampX(pos.x), floorY(), 0); }, { passive: true });
    doc.addEventListener("focusin", function (e) { if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { hush = true; bubble.classList.remove("show"); } });
    doc.addEventListener("focusout", function () { hush = false; lastUser = Date.now(); });
    ["pointerdown", "keydown", "touchstart"].forEach(function (n) { doc.addEventListener(n, function () { lastUser = Date.now(); }, { passive: true }); });
    if (reduceMQ.addEventListener) reduceMQ.addEventListener("change", function () { if (reduced()) { place(pos.x, floorY(), 0); el.classList.remove("walking", "flying"); } });
    setTimeout(function () { say(P("Hi! I'm petit Pat 🎧 Ask me anything, or tap a button.", "Salut ! Moi c'est petit Pat 🎧 Pose-moi une question, ou touche un bouton."), { ms: 5200 }); nudge("chips", 4200); }, 1400);
    wander(); scheduleAsk();
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init); else init();

  root.Mascot = {
    say: say, log: log, logStart: logStart, clearLog: clearLog, go: go, nudge: nudge,
    setHidden: setHidden, setQuiet: setQuiet, prefs: prefs, applyPrefs: applyPrefs,
    point: function (en, fr) { say(P(en, fr)); nudge("chips"); },
    userActed: function () { lastUser = Date.now(); },
    _state: function () { return { pos: pos, moving: moving, running: running, hidden: prefs.hidden, quiet: prefs.quiet, queue: q.length }; }
  };
})(window);
