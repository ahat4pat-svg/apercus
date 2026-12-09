/* Harbor & Pine demo — command router: "do things" commands that use the connectors.
   Anything that is not a command falls through to the FAQ/booking agent. */
(function (root) {
  "use strict";
  var C = function () { return root.Connectors; };
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’]/g, "'"); }
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "class") el.className = attrs[k]; else if (k === "text") el.textContent = attrs[k]; else if (k === "html") el.innerHTML = attrs[k]; else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }
  function fire(id, state) { C().emit({ type: "call", connector: id, action: "built_in", state: state || "start" }); }
  var DAYNAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function priceNum(p) { var m = String(p || "").match(/(\d+)/); return m ? +m[1] : 0; }
  var PRICES = { "cut-women": 65, "cut-men": 40, "blowout": 45, "color": 120, "highlights": 160, "treatment": 35 };
  function svcFromId(kb, id) { return kb.services.filter(function (s) { return s.id === id; })[0]; }

  /* ---- demo baseline (clearly labelled "demo data") ---- */
  var DEMO_WEEK = { 2: 6, 3: 7, 4: 8, 5: 9, 6: 5 };            // appointments per weekday, sample shop
  var DEMO_MIX = [["Cuts", 38], ["Color", 27], ["Highlights", 20], ["Blowout", 15]];

  function badge(text, cls) { return h("span", { class: "badge " + (cls || ""), text: text }); }

  /* ---- widgets ---- */
  function calendarWidget(evs) {
    var upcoming = evs.filter(function (e) { return C().fromWall(e.end) > new Date(); });
    var w = h("div", { class: "widget" }, [h("div", { class: "wtitle" }, ["📅 Calendar ", badge("works in this demo · shared demo calendar", "live")])]);
    if (!upcoming.length) { w.appendChild(h("p", { class: "muted", text: "No upcoming bookings yet. Say “book me a women's cut Thursday 2pm”." })); return w; }
    var cur = "";
    upcoming.slice(0, 12).forEach(function (e) {
      var d = C().fromWall(e.start);
      var day = d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
      if (day !== cur) { cur = day; w.appendChild(h("div", { class: "cal-day", text: day })); }
      w.appendChild(h("div", { class: "cal-row" }, [
        h("b", { text: d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) }),
        h("span", { text: " " + e.service + " · " + (e.first || "") + " · " + (e.stylist || "") }),
        h("a", { class: "mini", href: C().calendar.icsUrl(e), download: "harbor-pine-" + e.id + ".ics", text: ".ics" })
      ]));
    });
    if (upcoming.length > 12) w.appendChild(h("p", { class: "muted", text: "+ " + (upcoming.length - 12) + " more" }));
    return w;
  }

  function leadsWidget(rows) {
    var w = h("div", { class: "widget" }, [h("div", { class: "wtitle" }, ["📊 Client list ", badge("works in this demo · shared demo list", "live")])]);
    if (!rows.length) { w.appendChild(h("p", { class: "muted", text: "The list is empty so far. Every booking or message adds a row. Book something and it shows up here." })); w.appendChild(h("a", { class: "btn-lite", href: "data:text/csv;charset=utf-8," + encodeURIComponent(C().leads.csv(rows)), download: "harbor-pine-leads.csv", text: "⬇ Download CSV (empty)" })); return w; }
    var t = h("table", { class: "sheet" });
    t.appendChild(h("tr", {}, ["Created", "First name", "Source", "Interest", "Contact*"].map(function (x) { return h("th", { text: x }); })));
    rows.slice(0, 10).forEach(function (r) {
      t.appendChild(h("tr", {}, [new Date(r.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }), r.name, r.source, r.interest, r.contact].map(function (x) { return h("td", { text: x }); })));
    });
    w.appendChild(h("div", { class: "scroll" }, [t]));
    w.appendChild(h("p", { class: "muted small", text: "*Masked on this public demo. Your own list would live in your Google Sheet once connected during your trial." }));
    w.appendChild(h("a", { class: "btn-lite", href: "data:text/csv;charset=utf-8," + encodeURIComponent(C().leads.csv(rows)), download: "harbor-pine-leads.csv", text: "⬇ Download CSV" }));
    return w;
  }

  function dashboardWidget(evs, rows) {
    fire("code");
    var live = evs.filter(function (e) { return C().fromWall(e.end) > new Date(Date.now() - 86400000); });
    var week = []; // next 7 days
    var base = new Date(); base.setHours(0, 0, 0, 0);
    var maxv = 1;
    for (var i = 0; i < 7; i++) {
      var d = new Date(base.getTime() + i * 86400000);
      var dkey = C().wall(d).slice(0, 10);
      var nLive = live.filter(function (e) { return e.start.slice(0, 10) === dkey; }).length;
      var nDemo = DEMO_WEEK[d.getDay()] || 0;
      week.push({ label: DAYNAMES[d.getDay()], live: nLive, demo: nDemo });
      maxv = Math.max(maxv, nLive + nDemo);
    }
    var liveRev = live.reduce(function (a, e) { return a + (PRICES[e.serviceId] || 0); }, 0);
    var demoCount = week.reduce(function (a, x) { return a + x.demo; }, 0);
    var demoRev = demoCount * 78;
    var w = h("div", { class: "widget dash" }, [h("div", { class: "wtitle" }, ["📈 Weekly dashboard ", badge("built live in code", "live"), " ", badge("sample shop data", "demo")])]);
    var tiles = h("div", { class: "tiles" });
    function tile(icon, big, label, tag, color) {
      return h("div", { class: "tile t-" + color }, [h("div", { class: "ti", text: icon }), h("div", { class: "tv", text: big }), h("div", { class: "tl", text: label }), tag ? badge(tag, tag === "live" ? "live" : "demo") : null]);
    }
    tiles.appendChild(tile("📅", String(live.length), "bookings made in this demo", "live", "coral"));
    tiles.appendChild(tile("🧲", String(rows.length), "leads in the demo list", "live", "mint"));
    tiles.appendChild(tile("💵", "$" + liveRev, "booked from demo bookings", "live", "sun"));
    tiles.appendChild(tile("🔁", "62%", "repeat clients", "demo data", "violet"));
    w.appendChild(tiles);
    // bar chart (inline SVG)
    var W = 320, H = 130, bw = 28, gap = 16, x0 = 14;
    var svg = '<svg viewBox="0 0 ' + W + ' ' + (H + 22) + '" class="chart" role="img" aria-label="Appointments per day">';
    svg += '<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#ffe9a8"/><line x1="0" y1="0" x2="0" y2="6" stroke="#ffc93c" stroke-width="2"/></pattern></defs>';
    week.forEach(function (d, i) {
      var x = x0 + i * (bw + gap);
      var hd = Math.round(d.demo / maxv * H), hl = Math.round(d.live / maxv * H);
      svg += '<rect x="' + x + '" y="' + (H - hd) + '" width="' + bw + '" height="' + hd + '" rx="6" fill="url(#hatch)" stroke="#1b1b3a" stroke-width="2"/>';
      if (hl) svg += '<rect x="' + x + '" y="' + (H - hd - hl) + '" width="' + bw + '" height="' + hl + '" rx="6" fill="#ff5a5f" stroke="#1b1b3a" stroke-width="2"/>';
      svg += '<text x="' + (x + bw / 2) + '" y="' + (H + 16) + '" text-anchor="middle" font-size="12" font-weight="700" fill="#1b1b3a">' + d.label + '</text>';
    });
    svg += "</svg>";
    var ch = h("div", { class: "chartbox" });
    ch.innerHTML = svg;
    ch.appendChild(h("div", { class: "legend" }, [h("span", { class: "dot hatch" }), " sample shop (demo data)  ", h("span", { class: "dot red" }), " bookings made in this demo (live)"]));
    w.appendChild(ch);
    // service mix donut
    var tot = DEMO_MIX.reduce(function (a, x) { return a + x[1]; }, 0), acc = 0, cols = ["#4cc9f0", "#7b5cff", "#ffc93c", "#2ec4b6"];
    var stops = DEMO_MIX.map(function (x, i) { var a = acc / tot * 360; acc += x[1]; return cols[i] + " " + a + "deg " + (acc / tot * 360) + "deg"; }).join(",");
    var mix = h("div", { class: "mix" }, [h("div", { class: "donut", style: "background:conic-gradient(" + stops + ")" }, [h("div", { class: "hole", text: "mix" })]),
      h("ul", {}, DEMO_MIX.map(function (x, i) { return h("li", {}, [h("span", { class: "dot", style: "background:" + cols[i] }), " " + x[0] + " " + Math.round(x[1] / tot * 100) + "%"]); }))]);
    w.appendChild(mix);
    w.appendChild(h("p", { class: "muted small", text: "Real part: bookings and leads come from the shared demo calendar and client list. Hatched bars and the mix are sample data for the fictional salon. Estimated revenue of the sample week: $" + demoRev + " (demo data)." }));
    setTimeout(function () { fire("code", "ok"); }, 400);
    return w;
  }

  function invoiceWidget(kb, name, svc) {
    fire("code");
    var num = "HP-INV-" + C().rid();
    var date = new Date().toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
    var price = PRICES[svc.id] || priceNum(svc.price);
    var html = '<!doctype html><meta charset="utf-8"><title>' + num + '</title><body style="font-family:Arial,sans-serif;max-width:560px;margin:30px auto;color:#1b1b3a"><h1 style="margin:0">Harbor &amp; Pine Salon</h1><p style="margin:2px 0 18px">88 Harbor Street, Portland, ME (example)</p><h2>Invoice ' + num + '</h2><p>Date: ' + date + '<br>Bill to: ' + name.replace(/</g, "") + '</p><table style="width:100%;border-collapse:collapse"><tr style="background:#ffc93c"><th align="left" style="padding:8px">Service</th><th align="right" style="padding:8px">Amount</th></tr><tr><td style="padding:8px;border-bottom:1px solid #ddd">' + svc.name + '</td><td align="right" style="padding:8px;border-bottom:1px solid #ddd">$' + price.toFixed(2) + '</td></tr><tr><td style="padding:8px"><b>Total due</b></td><td align="right" style="padding:8px"><b>$' + price.toFixed(2) + '</b></td></tr></table><p style="font-size:12px;color:#666;margin-top:24px">Demo invoice generated by the AHat4Pat agent. Example business.</p></body>';
    var w = h("div", { class: "widget invoice" }, [
      h("div", { class: "wtitle" }, ["🧾 Invoice ", badge("generated in code", "live"), " ", badge("demo data", "demo")]),
      h("div", { class: "inv-head" }, [h("b", { text: num }), h("span", { text: date })]),
      h("div", { class: "inv-line" }, [h("span", { text: "Bill to" }), h("b", { text: name })]),
      h("div", { class: "inv-line" }, [h("span", { text: svc.name }), h("b", { text: "$" + price.toFixed(2) })]),
      h("div", { class: "inv-total" }, [h("span", { text: "Total due" }), h("b", { text: "$" + price.toFixed(2) })]),
      h("div", { class: "btnrow" }, [
        h("a", { class: "btn-lite", href: "data:text/html;charset=utf-8," + encodeURIComponent(html), download: num + ".html", text: "⬇ Download" }),
        (function () { var b = h("button", { class: "btn-lite", type: "button", text: "🖨 Print / save PDF" }); b.addEventListener("click", function () { var win = window.open("", "_blank"); if (win) { win.document.write(html); win.document.close(); win.print(); } }); return b; })()
      ]),
      h("p", { class: "muted small", text: "A “Pay now” link needs your Stripe or Square account — not connected in this demo." })
    ]);
    setTimeout(function () { fire("code", "ok"); }, 300);
    return w;
  }

  function draftsWidget(title, items, note) {
    var w = h("div", { class: "widget" }, [h("div", { class: "wtitle" }, [title + " ", badge("drafts — nothing sent", "demo")])]);
    items.forEach(function (it) { w.appendChild(h("div", { class: "draft" }, [h("div", { class: "dto", text: it.to }), h("p", { text: it.body })])); });
    w.appendChild(h("p", { class: "muted small", text: note }));
    return w;
  }

  function statusWidget() {
    var fr = window.HPL && window.HPL.chatLang === "fr";
    var G = window.Guide;
    var w = h("div", { class: "widget" }, [h("div", { class: "wtitle", text: fr ? "🔌 Où on en est" : "🔌 Where things stand" })]);
    w.appendChild(h("p", { class: "muted small", text: fr ? "Outils intégrés de la démo (ça marche ici, ce ne sont pas tes comptes) :" : "Built-in demo tools (they work here, they are not your accounts):" }));
    [["📅", fr ? "Calendrier de démo" : "Demo calendar"], ["📋", fr ? "Liste de clients et export CSV" : "Client list + CSV export"], ["🧠", fr ? "Rappels et mémoire (dans ce navigateur)" : "Reminders & memory (in this browser)"], ["📈", fr ? "Tableau de bord" : "Dashboard"], ["🧾", fr ? "Facture" : "Invoice"], ["🔔", fr ? "Notification et courriel de test (vers le propriétaire de la démo)" : "Test notification + email (to the demo owner)"]].forEach(function (r) {
      w.appendChild(h("div", { class: "st-row" }, [h("span", { class: "sdot ready" }), h("b", { text: r[0] + " " + r[1] }), h("span", { class: "muted", text: " — " + (fr ? "fonctionne dans cette démo" : "works in this demo") })]));
    });
    w.appendChild(h("p", { class: "muted small", text: fr ? "Tes comptes (pas branchés tant que tu ne les branches pas) :" : "Your accounts (not connected until you connect them):" }));
    if (G) G.items.forEach(function (it) {
      var p = G.pill(it.id);
      w.appendChild(h("div", { class: "st-row" }, [h("span", { class: "sdot " + (G.connected(it.id) ? "ready" : "idle") }), h("b", { text: it.icon + " " + G.name(it.id) }), h("span", { class: "muted", text: " — " + (G.connected(it.id) ? (fr ? "connecté (démo) : répétition seulement" : "connected (demo): rehearsal only") : G.done(it.id) ? (fr ? "en cours " : "in progress ") + G.done(it.id) + "/" + it.steps.length : (fr ? "non connecté" : "not connected")) })]));
    });
    return w;
  }

  function memoryWidget(list, label) {
    var w = h("div", { class: "widget" }, [h("div", { class: "wtitle" }, ["🧠 " + label + " ", badge("saved in this browser", "live")])]);
    if (!list.length) w.appendChild(h("p", { class: "muted", text: "Nothing matching yet." }));
    list.slice(-8).forEach(function (m) {
      w.appendChild(h("div", { class: "mem" }, [h("span", { text: m.text }), m.due ? h("span", { class: "due", text: "⏰ " + new Date(m.due).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) }) : null]));
    });
    return w;
  }

  /* ---- parsing helpers ---- */
  function when(t) {
    var base = new Date();
    var d = null;
    if (/\btomorrow\b|\bdemain\b/.test(t)) d = new Date(base.getTime() + 86400000);
    else if (/\btoday\b|\baujourd/.test(t)) d = base;
    else {
      var names = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
      for (var i = 0; i < 7; i++) if (new RegExp("\\b" + names[i] + "\\b").test(t)) { d = new Date(base.getTime()); var add = (i - d.getDay() + 7) % 7 || 7; d.setDate(d.getDate() + add); }
    }
    if (!d) return null;
    var tm = t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/); var hh = 9, mm = 0;
    if (tm) { hh = +tm[1]; mm = +(tm[2] || 0); if (tm[3] === "pm" && hh < 12) hh += 12; if (tm[3] === "am" && hh === 12) hh = 0; }
    d.setHours(hh, mm, 0, 0);
    return d.toISOString();
  }

  var reviews = {
    pos: /(love|great|amazing|best|perfect|wonderful|fantastic|friendly|beautiful)/i,
    neg: /(bad|late|rude|wait|waited|terrible|worst|disappointed|overpriced|wrong|dirty)/i
  };

  /* ---- router ---- */
  function handle(text, ctx) {
    var raw = String(text || "").trim(), t = norm(raw), kb = ctx.kb;
    var m;

    // remember / remind
    if ((m = t.match(/^(?:please\s+)?(?:remind me(?: to)?|rappelle[- ]moi(?: de| d')?)\s+(.+)/))) {
      var due = when(t) || new Date(Date.now() + 86400000).toISOString();
      var body = raw.replace(/^(?:please\s+)?(?:remind me(?: to)?|rappelle[- ]moi(?: de| d')?)\s*/i, "");
      return C().memory.add("Reminder: " + body, due).then(function (r) {
        return { text: r.ok ? "Done ✅ I'll remember that and flag it when it's due." : "I couldn't save that (" + r.error + ").", widget: r.ok ? memoryWidget(C().memory.all(), "Memory & reminders") : null, chips: ["What do you remember?", "Check my calendar"] };
      });
    }
    if ((m = t.match(/^(?:please\s+)?(?:remember|rappelle[- ]toi|note|keep in mind|don'?t forget)(?: that| que)?[:,]?\s+(.+)/))) {
      var note = raw.replace(/^(?:please\s+)?(?:remember|rappelle[- ]toi|note|keep in mind|don'?t forget)(?: that| que)?[:,]?\s*/i, "");
      return C().memory.add(note).then(function (r) {
        return { text: r.ok ? "Got it ✅ Saved. Ask me “what do you remember about …?” any time." : "I couldn't save that (" + r.error + ").", widget: r.ok ? memoryWidget(C().memory.all(), "Memory") : null, chips: ["What do you remember?", "Show my dashboard"] };
      });
    }
    if (/(what do you (remember|know)|what did i (tell|say)|recall|check (my )?(memory|notes|reminders)|my notes|my reminders|qu'?est[- ]ce que tu (te rappelles|sais))/.test(t)) {
      var q = (t.match(/(?:about|on|de|sur)\s+(.+?)\??$/) || [])[1] || "";
      return C().memory.search(q).then(function (r) {
        return { text: r.data.length ? "Here's what I have" + (q ? " about “" + q + "”" : "") + ":" : "I don't have anything" + (q ? " about “" + q + "”" : "") + " yet. Tell me: “remember that …”.", widget: memoryWidget(r.data, q ? "Memory · " + q : "Memory"), chips: ["Remind me to call the supplier tomorrow 9am", "Check my calendar"] };
      });
    }

    // check / show calendar
    if (/(calendar|agenda|schedule|bookings|appointments)/.test(t) && /(check|show|open|look|what'?s|see|list|regarde|verifie|montre|ouvre|view)/.test(t) && !/\bbook\b/.test(t)) {
      return C().calendar.list().then(function (evs) {
        return { text: evs.length ? "I just read the demo calendar — " + evs.length + " event" + (evs.length > 1 ? "s" : "") + ":" : "I read the demo calendar: nothing booked yet.", widget: calendarWidget(evs), chips: ["Show my dashboard", "Check my leads sheet"] };
      });
    }
    // leads sheet
    if (/(leads|sheet|spreadsheet|customers|clients|crm)/.test(t) && /(check|show|open|look|list|see|view|regarde|verifie|montre|ouvre)/.test(t)) {
      return C().leads.list().then(function (rows) {
        return { text: rows.length ? "I opened the demo client list — " + rows.length + " row" + (rows.length > 1 ? "s" : "") + ", newest first:" : "The demo client list is empty so far.", widget: leadsWidget(rows), chips: ["Follow up with my leads", "Show my dashboard"] };
      });
    }
    // email check
    if (/(check|read|open|look).*(email|mail|inbox|gmail)/.test(t) || /(email|inbox|gmail).*(check|read)/.test(t)) {
      return Promise.resolve({ text: "Your Gmail is not connected, so I can't read any inbox here. In this demo I can only send a test email to the demo owner (Patrick's team). To connect your own Gmail, tap “Connect your tools”: the real hookup is done with you during the 7-day trial.", chips: ["Connect my Gmail", "Send a test notification"] });
    }
    // connectors
    if (/(connected|connectors?|integrations?|plug ?ins?|what (tools|apps) )/.test(t) || /^status\b/.test(t)) {
      C().pingAll();
      return new Promise(function (res) { setTimeout(function () { res({ text: "Live check of my tools:", widget: statusWidget(), chips: ["Check my calendar", "Show my dashboard"] }); }, 1400); });
    }
    // dashboard / report
    if (/(dashboard|daily report|weekly report|report|stats|statistics|numbers|how('?s| is) (the )?(business|week|shop)|rapport|tableau de bord)/.test(t)) {
      return Promise.all([C().calendar.list(), C().leads.list()]).then(function (r) {
        return { text: "Here's your dashboard, built just now from the demo calendar and client list:", widget: dashboardWidget(r[0], r[1]), chips: ["Check my calendar", "Invoice Alex for a men's cut"] };
      });
    }
    // invoice
    if (/(invoice|bill\b|facture)/.test(t)) {
      var svc = null;
      kb.services.forEach(function (s) { if (!svc && (t.indexOf(s.name.toLowerCase().replace(/'/g, "")) !== -1 || (s.keywords || []).some(function (k) { return k.length > 4 && t.indexOf(k) !== -1; }))) svc = s; });
      if (/men'?s? cut|men cut|barber/.test(t)) svc = svcFromId(kb, "cut-men");
      if (/women'?s? cut/.test(t)) svc = svcFromId(kb, "cut-women");
      svc = svc || svcFromId(kb, "cut-women");
      var nm = (raw.match(/(?:for|pour)\s+([A-Z][\w'-]+(?: [A-Z][\w'-]+)?)/) || [])[1] || "Alex Demo";
      return Promise.resolve({ text: "Invoice created for " + nm + " — " + svc.name + ".", widget: invoiceWidget(kb, nm, svc), chips: ["Show my dashboard", "Check my leads sheet"] });
    }
    // follow-up
    if (/(follow[- ]?up|relance|chase|nudge)/.test(t)) {
      return C().leads.list().then(function (rows) {
        var items = rows.slice(0, 4).map(function (r) {
          return { to: "To: " + r.name + " (" + r.contact + ")", body: "Hi " + r.name + "! It's Harbor & Pine. You asked about " + String(r.interest).toLowerCase() + (r.slot ? " (" + r.slot + ")" : "") + ". Still keen? Reply YES and I'll hold a spot for you this week." };
        });
        if (!items.length) items = [{ to: "To: (no leads yet)", body: "Book something first — then I'll draft a follow-up for each lead in the sheet." }];
        return { text: "I read the demo client list and drafted a follow-up for each lead:", widget: draftsWidget("📞 Lead follow-up", items, "Sending needs your Gmail or SMS connected — not in this demo, so these are drafts."), chips: ["Check my leads sheet", "Show my dashboard"] };
      });
    }
    // review reply
    if (/(review|avis)/.test(t)) {
      var txt = raw.replace(/^.*?(?:review|avis)[^:]*[:\-]?\s*/i, "");
      var good = reviews.pos.test(txt) && !reviews.neg.test(txt);
      var bad = reviews.neg.test(txt);
      var reply = bad
        ? "Thank you for telling us, and I'm sorry we missed the mark. That's not the experience we want you to have. Please email hello@harborandpine.example and Maya will make it right."
        : "Thank you so much for the kind words! The whole team will be thrilled. We'd love to see you back soon.";
      if (!txt || txt.length < 4) { txt = "“Loved my balayage, Priya is amazing!”"; reply = "Thank you so much for the kind words! I'll pass it on to Priya. We'd love to see you back soon."; good = true; }
      return Promise.resolve({ text: "Drafted a public reply (" + (bad ? "careful tone" : "warm tone") + "):", widget: draftsWidget("⭐ Review reply", [{ to: "Review: " + txt.slice(0, 90), body: reply }], "Posting needs your Google Business sign-in — not connected in the demo, so this stays a draft."), chips: ["Show my dashboard"] });
    }
    // skills
    if (/^(help|skills?|what can you do|plugins?|menu)\b/.test(t) || /what can you do/.test(t)) {
      return Promise.resolve({ text: "I act like your own computer. Try:\n• “Book me a women's cut Thursday 2pm”\n• “Remember that Mrs. Lee is allergic to ammonia”\n• “Check my calendar” / “Check my leads sheet”\n• “Show my dashboard”\n• “Invoice Alex for a men's cut”\n• “Follow up with my leads”\n• “Reply to this review: …”", chips: ["Check my calendar", "Show my dashboard", "Remember that Mrs. Lee is allergic to ammonia dyes"] });
    }
    return null;
  }

  root.Commands = { handle: handle, statusWidget: statusWidget, memoryDue: function () { return C().memory.due(); } };
})(window);
