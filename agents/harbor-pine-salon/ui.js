(function () {
  "use strict";
  var kb = window.AGENT_KB, C = window.Connectors;
  var agent = new window.SalonAgent(kb);
  var $ = function (id) { return document.getElementById(id); };
  var msgs = $("msgs"), chipsEl = $("chips"), input = $("input");

  var TOOLS = [
    { id: "calendar", icon: "📅", label: "Calendar", cmd: "Check my calendar" },
    { id: "email", icon: "✉️", label: "Email", cmd: "What are you connected to?" },
    { id: "sheet", icon: "📊", label: "Sheet", cmd: "Check my leads sheet" },
    { id: "push", icon: "🔔", label: "Phone", cmd: "What are you connected to?" },
    { id: "memory", icon: "🧠", label: "Memory", cmd: "What do you remember?" },
    { id: "code", icon: "📈", label: "Dashboards", cmd: "Show my dashboard" }
  ];
  var COMMANDS = [
    ["📅 Book me Thursday 2pm", "Book me a women's cut Thursday at 2pm. My name is Alex Demo, alex.demo@example.com"],
    ["🧠 Remember: Mrs. Lee…", "Remember that Mrs. Lee is allergic to ammonia dyes"],
    ["🔎 What about Mrs. Lee?", "What do you remember about Mrs. Lee?"],
    ["🗓️ Check my calendar", "Check my calendar"],
    ["📈 Show my dashboard", "Show my dashboard"],
    ["🧾 Invoice Alex", "Invoice Alex for a men's cut"],
    ["📊 Check my leads", "Check my leads sheet"],
    ["⭐ Reply to a review", "Reply to this review: Loved my balayage, Priya is amazing!"]
  ];
  var CONNECTORS = [
    { id: "calendar", icon: "📅", name: "Calendar", d: "Books clients, checks free slots, gives .ics + Google link. Demo: shared calendar. Trial: yours.", cmd: "Check my calendar" },
    { id: "email", icon: "✉️", name: "Email", d: "Emails the owner every booking and message.", cmd: "Check my email" },
    { id: "sheet", icon: "📊", name: "Leads sheet", d: "Every lead becomes a row you can download.", cmd: "Check my leads sheet" },
    { id: "push", icon: "🔔", name: "Phone push", d: "A buzz on the owner's phone for each booking.", cmd: "What are you connected to?" },
    { id: "memory", icon: "🧠", name: "Memory", d: "Remembers clients, notes and reminders.", cmd: "What do you remember?" },
    { id: "code", icon: "📈", name: "Dashboards & invoices", d: "Built live in code, no image: charts, tiles, invoices.", cmd: "Show my dashboard", fixed: "Built in" },
    { locked: true, icon: "🗓️", name: "Your Google Calendar", d: "Connected in your trial." },
    { locked: true, icon: "📬", name: "Your Gmail", d: "Reads and sorts your inbox." },
    { locked: true, icon: "📑", name: "Your Google Sheet", d: "Leads land in your own sheet." },
    { locked: true, icon: "💳", name: "Stripe / Square", d: "Pay-now links on invoices." },
    { locked: true, icon: "💬", name: "SMS & WhatsApp", d: "Texts your clients back." }
  ];
  var SKILLS = [
    { id: "booking", icon: "📅", name: "Booking", d: "Books clients into your calendar, no double-booking.", cmd: COMMANDS[0][1] },
    { id: "memory", icon: "🧠", name: "Memory & reminders", d: "Remembers notes, reminds you on time.", cmd: COMMANDS[1][1] },
    { id: "followup", icon: "📞", name: "Lead follow-up", d: "Drafts a nudge for every cold lead.", cmd: "Follow up with my leads" },
    { id: "reviews", icon: "⭐", name: "Review replies", d: "Writes the reply to each review.", cmd: COMMANDS[7][1] },
    { id: "invoices", icon: "🧾", name: "Invoices", d: "One line in, one invoice out.", cmd: COMMANDS[5][1] },
    { id: "report", icon: "📈", name: "Daily report", d: "A live dashboard whenever you ask.", cmd: COMMANDS[4][1] },
    { id: "other", icon: "🧩", name: "Something else?", d: "Tell us what you need in the trial form.", cmd: "What can you do?" }
  ];
  var picked = {};

  /* ----- stage tools ----- */
  var toolsEl = $("tools");
  TOOLS.forEach(function (t) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "tool c-" + t.id; b.id = "tool-" + t.id;
    b.innerHTML = '<span class="bw"><span class="bubble">' + t.icon + '</span><span class="sd" id="sd-' + t.id + '"></span></span>' + t.label;
    b.addEventListener("click", function () { send(t.cmd); });
    toolsEl.appendChild(b);
  });
  var cmdsEl = $("cmds");
  COMMANDS.forEach(function (c) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "cmd"; b.textContent = c[0];
    b.addEventListener("click", function () { send(c[1]); window.scrollTo({ top: $("console").offsetTop - 12, behavior: "smooth" }); });
    cmdsEl.appendChild(b);
  });

  /* ----- connector + skill cards ----- */
  var grid = $("conn-grid");
  CONNECTORS.forEach(function (c) {
    var el = document.createElement("div");
    el.className = "card" + (c.locked ? " locked" : "");
    el.innerHTML = '<span class="ic">' + c.icon + '</span><b>' + c.name + '</b><span class="d">' + c.d + '</span>' +
      (c.locked ? '<span class="st"><span class="sd2"></span>Not connected in the demo</span>' : '<span class="st"><span class="sd2" id="cd-' + c.id + '"></span><span id="ct-' + c.id + '">' + (c.fixed || "checking…") + '</span></span>');
    if (!c.locked) {
      el.setAttribute("role", "button"); el.tabIndex = 0;
      el.addEventListener("click", function () { send(c.cmd); window.scrollTo({ top: $("console").offsetTop - 12, behavior: "smooth" }); });
    }
    if (c.fixed) setTimeout(function () { var d = $("cd-" + c.id); if (d) d.className = "sd2 live"; }, 0);
    grid.appendChild(el);
  });
  var sgrid = $("skill-grid");
  SKILLS.forEach(function (s) {
    var el = document.createElement("div");
    el.className = "card skill"; el.setAttribute("role", "checkbox"); el.setAttribute("aria-checked", "false"); el.tabIndex = 0;
    el.innerHTML = '<span class="pick">✓</span><span class="ic">' + s.icon + '</span><b>' + s.name + '</b><span class="d">' + s.d + '</span><span class="try">▶ try it</span>';
    el.addEventListener("click", function (e) {
      if (e.target.className === "try") { send(s.cmd); window.scrollTo({ top: $("console").offsetTop - 12, behavior: "smooth" }); return; }
      picked[s.id] = !picked[s.id]; el.classList.toggle("on", !!picked[s.id]); el.setAttribute("aria-checked", picked[s.id] ? "true" : "false"); updateCta();
    });
    sgrid.appendChild(el);
  });
  function updateCta() {
    var ids = Object.keys(picked).filter(function (k) { return picked[k]; });
    $("cta-text").textContent = ids.length ? ids.length + " skill" + (ids.length > 1 ? "s" : "") + " picked ✓" : "Pick skills, then get your 7-day trial";
    $("cta-link").href = "../../essai-7-jours/en/" + (ids.length ? "#skills=" + ids.join(",") : "");
  }

  /* ----- live status wiring ----- */
  var fireTimers = {};
  C.on(function (ev) {
    if (ev.type === "status") {
      var sd = $("sd-" + ev.id); if (sd) sd.className = "sd " + ev.state;
      var cd = $("cd-" + ev.id); if (cd) cd.className = "sd2 " + ev.state;
      var ct = $("ct-" + ev.id); if (ct) ct.textContent = ev.text;
      var live = Object.keys(C.status).filter(function (k) { return C.status[k].state === "live" || C.status[k].state === "ready"; }).length;
      $("led").textContent = "● " + live + " tools online";
    }
    if (ev.type === "call") {
      var t = $("tool-" + ev.connector); if (!t) return;
      if (ev.state === "start") { clearTimeout(fireTimers[ev.connector]); t.classList.remove("done", "fail"); t.classList.add("fire"); }
      else { t.classList.remove("fire"); t.classList.add(ev.state === "ok" ? "done" : "fail"); clearTimeout(fireTimers[ev.connector]); fireTimers[ev.connector] = setTimeout(function () { t.classList.remove("done", "fail"); }, 4500); }
      if (current) current.push(ev);
    }
  });

  /* ----- chat ----- */
  var current = null;
  function bubble(role, text) {
    var d = document.createElement("div"); d.className = "m " + (role === "you" ? "you" : "bot");
    if (text) d.appendChild(document.createTextNode(text));
    msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight; return d;
  }
  function traceRow(events) {
    var done = {}; var order = [];
    events.forEach(function (e) { var k = e.connector + "." + e.action; if (!done[k]) { done[k] = { name: k, state: "start" }; order.push(k); } if (e.state !== "start") { done[k].state = e.state; done[k].ms = e.ms; } });
    var row = document.createElement("div"); row.className = "trace";
    order.forEach(function (k) { var x = done[k]; if (x.name.indexOf("built_in") !== -1 && x.state === "start") return; var s = document.createElement("span"); s.className = "tr " + x.state; s.textContent = "🔧 " + x.name + (x.state === "ok" ? " ✓ " + (x.ms || "") + (x.ms ? "ms" : "") : x.state === "fail" ? " ✗" : " …"); row.appendChild(s); });
    return row;
  }
  function setChips(list) {
    chipsEl.innerHTML = "";
    (list || []).forEach(function (c) { var b = document.createElement("button"); b.type = "button"; b.textContent = c; b.addEventListener("click", function () { send(c); }); chipsEl.appendChild(b); });
  }
  var busy = false;
  function send(text) {
    text = String(text || "").trim(); if (!text || busy) return;
    busy = true; bubble("you", text); setChips([]); input.value = "";
    var typing = bubble("bot", "…");
    current = [];
    var p = window.Commands.handle(text, { kb: kb, agent: agent });
    if (!p) p = agent.reply(text);
    p.then(function (res) {
      typing.textContent = "";
      var tr = traceRow(current); if (tr.childNodes.length) typing.appendChild(tr);
      var txt = document.createElement("span"); txt.textContent = res.text; typing.appendChild(txt);
      if (res.late) res.late.promise.then(function (nt) { txt.textContent = txt.textContent.replace(res.late.from, nt); });
      if (res.widget) typing.appendChild(res.widget);
      if (res.actions && res.actions.length) {
        var a = document.createElement("div"); a.className = "actions";
        res.actions.forEach(function (x) { var l = document.createElement("a"); l.href = x.href; l.textContent = x.label; if (x.download) l.setAttribute("download", x.download); if (x.target) { l.target = x.target; l.rel = "noopener"; } a.appendChild(l); });
        typing.appendChild(a);
      }
      setChips(res.chips);
    }).catch(function (e) { typing.textContent = "Something went wrong on my side (" + (e && e.message || e) + "). Nothing was changed."; })
      .then(function () { busy = false; current = null; msgs.scrollTop = msgs.scrollHeight; });
  }
  $("form").addEventListener("submit", function (e) { e.preventDefault(); send(input.value); });

  bubble("bot", "Hi! I'm the Harbor & Pine agent. I don't just chat: I act on real tools. Tap a colored command above, or type one.");
  setChips(["Book me a women's cut Thursday at 2pm", "Check my calendar", "Show my dashboard", "What can you do?"]);
  C.pingAll();
  C.setStatus("code", "live", "built in code");
  var due = window.Commands.memoryDue();
  if (due.length) bubble("bot", "⏰ Reminder due: " + due.map(function (m) { return m.text; }).join(" · "));
})();
