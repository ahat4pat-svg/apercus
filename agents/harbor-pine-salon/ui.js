(function () {
  "use strict";
  var kb = window.AGENT_KB, C = window.Connectors, G = window.Guide, M = window.Mascot, HPL = window.HPL;
  var agent = new window.SalonAgent(kb);
  var $ = function (id) { return document.getElementById(id); };
  var msgs = $("msgs"), chipsEl = $("chips"), input = $("input");
  function P(en, fr) { return HPL.lang === "fr" ? fr : en; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  /* ---- hero tools (the built-in demo tools; they are NOT the visitor's accounts) ---- */
  var TOOLS = [
    { id: "calendar", icon: "📅", label: ["Demo calendar", "Calendrier démo"], cmd: "Check my calendar" },
    { id: "email", icon: "✉️", label: ["Email demo", "Courriel démo"], cmd: "Send a test notification" },
    { id: "sheet", icon: "📋", label: ["Client list", "Liste clients"], cmd: "Show my client list" },
    { id: "push", icon: "🔔", label: ["Phone alert", "Alerte tél."], cmd: "Send a test notification" },
    { id: "memory", icon: "🧠", label: ["Memory", "Mémoire"], cmd: "What do you remember?" },
    { id: "code", icon: "📈", label: ["Dashboard", "Tableau de bord"], cmd: "Show my dashboard" }
  ];
  var COMMANDS = [
    ["📅 Book me Thursday 2pm", "📅 Réserve-moi jeudi 14 h", "Book me a women's cut Thursday at 2pm. My name is Alex Demo, alex.demo@example.com"],
    ["🔎 Check availability", "🔎 Disponibilités", "Check availability"],
    ["🧠 Remember: Mrs. Lee…", "🧠 Retiens : Mme Lee…", "Remember that Mrs. Lee is allergic to ammonia dyes"],
    ["📋 Client list + CSV", "📋 Liste de clients + CSV", "Show my client list"],
    ["📈 Show my dashboard", "📈 Mon tableau de bord", "Show my dashboard"],
    ["🧾 Invoice Alex", "🧾 Facture pour Alex", "Invoice Alex for a men's cut"],
    ["🔔 Test notification + email", "🔔 Notification + courriel test", "Send a test notification"],
    ["🔌 Connect your tools", "🔌 Connecter mes outils", "Connect your tools"]
  ];
  var DEMO = [
    { id: "calendar", icon: "📅", name: ["Demo calendar", "Calendrier de démo"], d: ["Books clients, checks free slots, gives an .ics file and a Google link. Shared demo calendar, not yours.", "Prend les rendez-vous, vérifie les plages libres, donne un fichier .ics et un lien Google. Calendrier de démo partagé, pas le tien."], cmd: "Check my calendar" },
    { id: "sheet", icon: "📋", name: ["Client list + CSV", "Liste de clients + CSV"], d: ["Every booking becomes a row you can download. Shared demo list, contacts masked.", "Chaque réservation devient une ligne à télécharger. Liste de démo partagée, contacts masqués."], cmd: "Show my client list" },
    { id: "memory", icon: "🧠", name: ["Reminders & memory", "Rappels et mémoire"], d: ["Remembers notes and flags reminders. Saved in this browser only.", "Retient des notes et signale les rappels. Gardé dans ce navigateur seulement."], cmd: "Remind me to call the supplier tomorrow at 9am" },
    { id: "code", icon: "📈", name: ["Dashboard & invoice", "Tableau de bord et facture"], d: ["Built live in code, no image: charts, tiles, invoices. Sample numbers are labeled.", "Construits en code sur le moment, sans image : graphiques, tuiles, factures. Les chiffres d'exemple sont indiqués."], cmd: "Show my dashboard" },
    { id: "push", icon: "🔔", name: ["Notification + email demo", "Notification + courriel (démo)"], d: ["A test buzz and email. They go to the demo owner (Patrick's team), not to you.", "Une alerte et un courriel de test. Ils vont au propriétaire de la démo (l'équipe de Patrick), pas à toi."], cmd: "Send a test notification" }
  ];
  var SKILLS = [
    { id: "booking", icon: "📅", name: ["Booking", "Réservation"], d: ["Books clients into your calendar, no double-booking.", "Place les clients dans ton calendrier, sans double réservation."], cmd: COMMANDS[0][2] },
    { id: "memory", icon: "🧠", name: ["Memory & reminders", "Mémoire et rappels"], d: ["Remembers notes, reminds you on time.", "Retient des notes, te rappelle à temps."], cmd: COMMANDS[2][2] },
    { id: "followup", icon: "📞", name: ["Lead follow-up", "Relance de contacts"], d: ["Drafts a nudge for every cold lead.", "Rédige une relance pour chaque contact refroidi."], cmd: "Follow up with my leads" },
    { id: "reviews", icon: "⭐", name: ["Review replies", "Réponses aux avis"], d: ["Writes the reply to each review.", "Écrit la réponse à chaque avis."], cmd: "Reply to this review: Loved my balayage, Priya is amazing!" },
    { id: "invoices", icon: "🧾", name: ["Invoices", "Factures"], d: ["One line in, one invoice out.", "Une ligne en entrée, une facture en sortie."], cmd: COMMANDS[5][2] },
    { id: "report", icon: "📈", name: ["Daily report", "Rapport du jour"], d: ["A live dashboard whenever you ask.", "Un tableau de bord en direct quand tu veux."], cmd: COMMANDS[4][2] },
    { id: "other", icon: "🧩", name: ["Something else?", "Autre chose ?"], d: ["Tell us what you need in the trial form.", "Dis-nous ce qu'il te faut dans le formulaire d'essai."], cmd: "What can you do?" }
  ];
  var picked = {};

  /* ---- static translation ---- */
  function applyStatic() {
    var fr = HPL.lang === "fr";
    [].forEach.call(document.querySelectorAll("[data-fr]"), function (n) {
      if (n.dataset.en === undefined) n.dataset.en = n.innerHTML;
      n.innerHTML = fr ? n.getAttribute("data-fr") : n.dataset.en;
    });
    [].forEach.call(document.querySelectorAll("[data-fr-placeholder]"), function (n) {
      if (n.dataset.enPh === undefined) n.dataset.enPh = n.getAttribute("placeholder");
      n.setAttribute("placeholder", fr ? n.getAttribute("data-fr-placeholder") : n.dataset.enPh);
    });
    document.title = fr ? "Démo en direct — un agent qui travaille sur ton ordi · AHat4Pat" : "Live demo — an AI agent that works your computer · AHat4Pat";
    $("lang").textContent = fr ? "EN" : "FR";
    $("lang").setAttribute("aria-label", fr ? "Switch to English" : "Passer en français");
  }

  /* ---- builders ---- */
  function buildTools() {
    var toolsEl = $("tools"); toolsEl.innerHTML = "";
    var i = HPL.lang === "fr" ? 1 : 0;
    TOOLS.forEach(function (t) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "tool c-" + t.id; b.id = "tool-" + t.id;
      b.innerHTML = '<span class="bw"><span class="bubble">' + t.icon + '</span></span>' + t.label[i];
      b.addEventListener("click", function () { send(t.cmd, null, HPL.lang); jumpToConsole(); });
      toolsEl.appendChild(b);
    });
  }
  function buildCommands() {
    var cmdsEl = $("cmds"); cmdsEl.innerHTML = "";
    var i = HPL.lang === "fr" ? 1 : 0;
    COMMANDS.forEach(function (c) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "cmd"; b.textContent = c[i];
      b.addEventListener("click", function () { send(c[2], c[i], HPL.lang); jumpToConsole(); });
      cmdsEl.appendChild(b);
    });
  }
  function jumpToConsole() { var c = $("console"); if (c) window.scrollTo({ top: Math.max(0, c.offsetTop - 12), behavior: "smooth" }); }

  function buildDemoTools() {
    var grid = $("demo-grid"); grid.innerHTML = "";
    var i = HPL.lang === "fr" ? 1 : 0;
    DEMO.forEach(function (c) {
      var d = document.createElement("div");
      d.className = "card demo"; d.setAttribute("role", "button"); d.tabIndex = 0; d.id = "dcard-" + c.id;
      d.innerHTML = '<span class="ic">' + c.icon + '</span><b>' + c.name[i] + '</b><span class="d">' + c.d[i] + '</span><span class="st"><span class="sd2 ready"></span><span>' + (i ? "Fonctionne dans cette démo" : "Works in this demo") + '</span></span>';
      var run = function () { send(c.cmd, null, HPL.lang); jumpToConsole(); };
      d.addEventListener("click", run);
      d.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); run(); } });
      grid.appendChild(d);
    });
  }

  function buildSkills() {
    var sgrid = $("skill-grid"); sgrid.innerHTML = "";
    var i = HPL.lang === "fr" ? 1 : 0;
    SKILLS.forEach(function (s) {
      var d = document.createElement("div");
      d.className = "card skill" + (picked[s.id] ? " on" : ""); d.setAttribute("role", "checkbox"); d.setAttribute("aria-checked", picked[s.id] ? "true" : "false"); d.tabIndex = 0;
      d.innerHTML = '<span class="pick">✓</span><span class="ic">' + s.icon + '</span><b>' + s.name[i] + '</b><span class="d">' + s.d[i] + '</span><button type="button" class="try">▶ ' + (i ? "essayer" : "try it") + '</button>';
      d.addEventListener("click", function (e) {
        if (e.target.className === "try") { e.stopPropagation(); send(s.cmd, null, HPL.lang); jumpToConsole(); return; }
        picked[s.id] = !picked[s.id]; d.classList.toggle("on", !!picked[s.id]); d.setAttribute("aria-checked", picked[s.id] ? "true" : "false"); updateCta();
      });
      d.addEventListener("keydown", function (e) { if (e.key === " " && e.target === d) { e.preventDefault(); d.click(); } });
      sgrid.appendChild(d);
    });
  }
  function updateCta() {
    var ids = Object.keys(picked).filter(function (k) { return picked[k]; });
    var fr = HPL.lang === "fr";
    $("cta-text").textContent = ids.length ? ids.length + (fr ? " compétence" + (ids.length > 1 ? "s" : "") + " choisie" + (ids.length > 1 ? "s" : "") + " ✓" : " skill" + (ids.length > 1 ? "s" : "") + " picked ✓") : (fr ? "Choisis tes compétences, puis démarre ton essai de 7 jours" : "Pick skills, then get your 7-day trial");
    $("cta-link").textContent = fr ? "Mon essai →" : "Get my trial →";
    $("cta-link").href = G.trialHref() + (ids.length ? "#skills=" + ids.join(",") : "");
  }

  /* ---- Connect your tools: cards + stepper ---- */
  var cur = "gcal";
  function buildConnect() {
    var fr = HPL.lang === "fr", grid = $("gcards"); grid.innerHTML = "";
    G.items.forEach(function (it) {
      var p = G.pill(it.id);
      var b = document.createElement("button");
      b.type = "button"; b.className = "card gcard" + (cur === it.id ? " sel" : "") + (G.connected(it.id) ? " conn" : ""); b.id = "gcard-" + it.id;
      b.setAttribute("aria-expanded", cur === it.id ? "true" : "false");
      b.innerHTML = '<span class="ic">' + it.icon + '</span><b>' + it.name[fr ? 1 : 0] + '</b><span class="pill ' + p.cls + '">' + p.text + '</span><span class="d">' + (fr ? "Touche pour voir les étapes" : "Tap to see the steps") + '</span>';
      b.addEventListener("click", function () { cur = it.id; G.open(it.id); });
      grid.appendChild(b);
    });
    var n = G.nConnected(), tot = G.items.length;
    $("cprog-t").textContent = fr ? n + " sur " + tot + " outils connectés (démo)" : n + " of " + tot + " tools connected (demo)";
    $("cbar-fill").style.width = Math.round(n / tot * 100) + "%";
    var gp = $("gpanel"); gp.innerHTML = ""; gp.appendChild(G.panel(cur));
  }

  G.on(function (ev) {
    if (ev.type === "open") { cur = ev.id; buildConnect(); if (M) M.nudge("connect", 1800); return; }
    buildConnect();
    var it = G.item(ev.id); if (!it) return;
    var i = HPL.lang === "fr" ? 1 : 0;
    if (ev.type === "step") {
      var d = G.done(ev.id), tot = it.steps.length;
      M.log("🔌 " + it.name[i] + (i ? " : étape " : ": step ") + (ev.index + 1) + "/" + tot + (ev.on ? " ✅" : (i ? " décochée" : " unticked")), ev.on);
      M.go($("gcard-" + ev.id), { key: "g-" + ev.id, say: ev.justConnected ? P(it.name[0] + " connected (demo)! 🎉 The real hookup happens in your trial.", it.name[1] + " connecté (démo) ! 🎉 Le vrai branchement se fait pendant l'essai.") : (ev.on ? P("Nice, " + d + "/" + tot + " ✅", "Bravo, " + d + "/" + tot + " ✅") : null) });
    }
  });

  /* ---- chat ---- */
  var current = null, busy = false, hasUser = false;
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
    (list || []).forEach(function (c) {
      var label = typeof c === "string" ? c : c.label, cmd = typeof c === "string" ? c : c.cmd;
      var b = document.createElement("button"); b.type = "button"; b.textContent = label;
      b.addEventListener("click", function () { send(cmd, label, HPL.chatLang); });
      chipsEl.appendChild(b);
    });
  }
  function send(text, label, lang) {
    text = String(text || "").trim(); if (!text || busy) return;
    busy = true; hasUser = true;
    if (M) M.userActed();
    bubble("you", label || text); setChips([]); input.value = "";
    var typing = bubble("bot", "…");
    current = [];
    var step = M ? M.logStart(P("🧭 Reading your message…", "🧭 Je lis ton message…")) : null;
    var ctx = { kb: kb, agent: agent, send: send, lang: lang };
    window.Chat.handle(text, ctx).then(function (res) {
      if (step) { step.done(true, "🧭 " + (HPL.chatLang === "fr" ? "Compris : " : "Understood: ") + window.Chat.label(res.intent)); }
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
      if (res.point && M) M.point("Tap a button 👇", "Touche un bouton 👇");
      if (res.gid && M && res.gid !== "all") M.go($("gcard-" + res.gid), { key: "g-" + res.gid, say: P("Same steps are on the page below ⬇", "Les mêmes étapes sont plus bas sur la page ⬇") });
    }).catch(function (e) {
      if (step) step.done(false, "⚠️ " + (e && e.message || e));
      typing.textContent = P("Something went wrong on my side (", "Quelque chose a mal tourné de mon bord (") + (e && e.message || e) + P("). Nothing was changed. Try again or tap a button.", "). Rien n'a été modifié. Réessaie ou touche un bouton.");
      setChips(window.Chat.capsChips());
    }).then(function () { busy = false; current = null; msgs.scrollTop = msgs.scrollHeight; });
  }
  $("form").addEventListener("submit", function (e) { e.preventDefault(); send(input.value); input.blur && 0; });
  // iPad / iPhone: keep the field visible above the keyboard
  input.addEventListener("blur", function () { document.body.classList.remove("typing"); });
  input.addEventListener("focus", function () {
    document.body.classList.add("typing");
    setTimeout(function () { try { $("form").scrollIntoView({ block: "end", behavior: "smooth" }); } catch (e) { $("form").scrollIntoView(false); } }, 320);
  });

  C.on(function (ev) {
    if (ev.type !== "call") return;
    var t = $("tool-" + ev.connector), tr = $("tray-" + ev.connector);
    [t, tr].forEach(function (n) {
      if (!n) return;
      if (ev.state === "start") { n.classList.remove("done", "fail"); n.classList.add("fire"); }
      else { n.classList.remove("fire"); n.classList.add(ev.state === "ok" ? "done" : "fail"); setTimeout(function () { n.classList.remove("done", "fail"); }, 4500); }
    });
    if (current) current.push(ev);
    var idle = $("activity").querySelector(".aidle"); if (idle) idle.style.display = "none";
  });
  C.on(function (ev) {
    if (ev.type !== "status") return;
    var card = $("dcard-" + ev.id); if (!card) return;
    var st = card.querySelector(".st"), dot = card.querySelector(".sd2"), fr = HPL.lang === "fr";
    if (ev.state === "down") { dot.className = "sd2 down"; st.lastChild.textContent = fr ? "Service de démo injoignable pour l'instant" : "Demo service unreachable right now"; }
    else { dot.className = "sd2 ready"; st.lastChild.textContent = fr ? "Fonctionne dans cette démo" : "Works in this demo"; }
  });

  /* ---- first message ---- */
  function greet() {
    msgs.innerHTML = "";
    HPL.chatLang = HPL.lang;
    bubble("bot", P("Hi! I'm the Harbor & Pine agent. Ask me anything: what I can do, hours, prices, booking, or how to connect your tools. I'm a demo, so nothing here is connected to your own accounts yet. Tap a button or type below.", "Salut ! Je suis l'agent de Harbor & Pine. Demande-moi ce que tu veux : ce que je peux faire, les heures, les prix, une réservation, ou comment connecter tes outils. Je suis une démo : rien n'est encore branché à tes propres comptes. Touche un bouton ou écris en bas."));
    setChips(window.Chat.capsChips());
  }

  /* ---- controls ---- */
  $("lang").addEventListener("click", function () { HPL.set(HPL.lang === "fr" ? "en" : "fr"); });
  $("pat-toggle").addEventListener("click", function () { M.setHidden(!M.prefs.hidden); });
  $("pat-mute").addEventListener("click", function () { M.setQuiet(!M.prefs.quiet); });

  function renderAll() {
    applyStatic(); buildTools(); buildCommands(); buildConnect(); buildDemoTools(); buildSkills(); updateCta();
    if (M) M.applyPrefs();
    if (!hasUser) greet();
  }
  HPL.on(function () { renderAll(); });
  renderAll();

  C.pingAll();
  var due = window.Commands.memoryDue();
  if (due.length) bubble("bot", P("⏰ Reminder due: ", "⏰ Rappel à l'échéance : ") + due.map(function (m) { return m.text; }).join(" · "));
})();
