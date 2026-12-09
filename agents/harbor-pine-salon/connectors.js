/* Harbor & Pine demo — connectors layer.
   Every connector below is REAL (it really calls a free service, no card, no personal account).
   Anything not listed here is shown as "not connected in the demo". */
(function (root) {
  "use strict";
  var CFG = {
    store: "https://ntfy.sh/ahat4pat-hp-demo-58f5afe7b58a",          // shared demo store: append-only log per kind (kept 12 h by the server)
    form: "https://formsubmit.co/ajax/bf9095d00d78ac9e8f1f853e8e9c404f", // email to the demo owner inbox (ahat4pat@gmail.com, alias hides the address)
    ntfy: "https://ntfy.sh/ahat4pat-hp-demo-58f5afe7b58a-push",       // phone push notification topic (demo owner)
    tz: "America/New_York"
  };
  var listeners = [];
  var status = {};   // id -> {state:'live'|'ready'|'down'|'idle', text}
  function on(fn) { listeners.push(fn); }
  function emit(ev) { listeners.forEach(function (f) { try { f(ev); } catch (e) {} }); }
  function setStatus(id, state, text) { status[id] = { state: state, text: text }; emit({ type: "status", id: id, state: state, text: text }); }
  function now() { return (root.performance || Date).now(); }
  function rid() { return Math.random().toString(36).slice(2, 7).toUpperCase(); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }

  /* run a connector action with visible trace */
  function call(connector, action, fn) {
    var t0 = now();
    emit({ type: "call", connector: connector, action: action, state: "start" });
    return Promise.resolve().then(fn).then(function (res) {
      var ms = Math.round(now() - t0);
      emit({ type: "call", connector: connector, action: action, state: "ok", ms: ms });
      return { ok: true, ms: ms, data: res };
    }, function (err) {
      var ms = Math.round(now() - t0);
      emit({ type: "call", connector: connector, action: action, state: "fail", ms: ms, error: String(err && err.message || err) });
      return { ok: false, ms: ms, error: String(err && err.message || err) };
    });
  }
  function timeout(ms) { var c = new AbortController(); setTimeout(function () { c.abort(); }, ms); return c.signal; }

  /* ---------- shared store (ntfy.sh topics used as an append-only log, free, no account) ---------- */
  // one polite retry when the free service answers "slow down" (429)
  function f(url, opts) {
    return fetch(url, opts).then(function (r) {
      if (r.status !== 429) return r;
      return new Promise(function (res) { setTimeout(res, 3000); }).then(function () { return fetch(url, opts); });
    });
  }
  function kvPut(key, obj) {
    var kind = key.split(":")[0];
    return f(CFG.store + "-" + kind, { method: "POST", body: JSON.stringify(obj), signal: timeout(15000) })
      .then(function (r) { if (!r.ok) throw new Error("store " + r.status); return true; });
  }
  function kvList(prefix) {
    var kind = prefix.split(":")[0];
    return f(CFG.store + "-" + kind + "/json?poll=1&since=all", { signal: timeout(15000) })
      .then(function (r) { if (!r.ok) throw new Error("store " + r.status); return r.text(); })
      .then(function (txt) {
        var out = [];
        txt.split("\n").forEach(function (line) {
          if (!line.trim()) return;
          try { var m = JSON.parse(line); if (m.event === "message") out.push(JSON.parse(m.message)); } catch (e) {}
        });
        return out;
      });
  }

  /* ---------- slot helpers (salon wall-clock time, America/New_York) ---------- */
  var HOURS = { 2: [9, 19], 3: [9, 19], 4: [9, 19], 5: [9, 19], 6: [9, 16] }; // Tue–Sat; Sun, Mon closed
  var DUR = { "cut-women": 45, "cut-men": 30, "blowout": 30, "color": 105, "highlights": 120, "treatment": 20 };
  function parseTime(t) {
    t = String(t || "").toLowerCase();
    var m = t.match(/(\d{1,2}):(\d{2})\s*(a\.m\.|p\.m\.)?/);
    if (m) {
      var h = +m[1], mi = +m[2];
      if (m[3] === "p.m." && h < 12) h += 12;
      if (m[3] === "a.m." && h === 12) h = 0;
      return [h, mi];
    }
    if (/morning/.test(t)) return [10, 0];
    if (/afternoon/.test(t)) return [14, 0];
    if (/evening/.test(t)) return [17, 0];
    if (/lunch/.test(t)) return [12, 0];
    return null;
  }
  function parseDay(d) {
    var m = String(d || "").match(/(\d{1,2})\/(\d{1,2})/);
    if (!m) return null;
    var n = new Date(), y = n.getFullYear();
    var dt = new Date(y, +m[1] - 1, +m[2]);
    if (dt < new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1)) dt = new Date(y + 1, +m[1] - 1, +m[2]);
    return dt;
  }
  function slot(dayStr, timeStr, serviceId) {
    var d = parseDay(dayStr), t = parseTime(timeStr);
    if (!d || !t) return null;
    var start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), t[0], t[1]);
    var mins = DUR[serviceId] || 45;
    var end = new Date(start.getTime() + mins * 60000);
    return { start: start, end: end, mins: mins, key: wall(start) };
  }
  function wall(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function fromWall(s) { var m = s.match(/(\d+)-(\d+)-(\d+)T(\d+):(\d+)/); return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]); }
  function openCheck(s) {
    var h = HOURS[s.start.getDay()];
    if (!h) return "We're closed on " + ["Sundays", "Mondays"][s.start.getDay() === 0 ? 0 : 1] + ".";
    var o = s.start.getHours() + s.start.getMinutes() / 60, c = s.end.getHours() + s.end.getMinutes() / 60;
    if (o < h[0] || c > h[1]) return "That's outside opening hours (" + fmtH(h[0]) + "–" + fmtH(h[1]) + " that day).";
    if (s.start < new Date()) return "That time is already in the past.";
    return null;
  }
  function fmtH(h) { return (h > 12 ? h - 12 : h) + (h >= 12 ? " p.m." : " a.m."); }
  function fmtSlot(s) {
    return s.start.toLocaleString(root.HPL && root.HPL.chatLang === "fr" ? "fr-CA" : "en-US", { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }

  /* ---------- 📅 Calendar ---------- */
  var calendar = {
    list: function () {
      return call("calendar", "list_events", function () { return kvList("cal:"); }).then(function (r) {
        if (r.ok) { setStatus("calendar", "live", r.data.length + " events · " + r.ms + " ms"); return r.data.sort(function (a, b) { return a.start < b.start ? -1 : 1; }); }
        setStatus("calendar", "down", "unreachable"); return [];
      });
    },
    conflicts: function (s) {
      return calendar.list().then(function (evs) {
        return evs.filter(function (e) { return fromWall(e.start) < s.end && fromWall(e.end) > s.start; });
      });
    },
    create: function (ev) {
      return call("calendar", "create_event", function () { return kvPut("cal:" + ev.start + ":" + ev.id, ev); }).then(function (r) {
        setStatus("calendar", r.ok ? "live" : "down", r.ok ? "event saved · " + r.ms + " ms" : "write failed");
        return r;
      });
    },
    // proof that the event exists: read it back
    verify: function (ev) {
      return call("calendar", "read_back", function () {
        function attempt(n) {
          return kvList("cal:").then(function (rows) {
            if (rows.some(function (e) { return e.id === ev.id; })) return true;
            if (n >= 4) throw new Error("not found");
            return new Promise(function (res) { setTimeout(res, 900); }).then(function () { return attempt(n + 1); });
          });
        }
        return attempt(1);
      });
    },
    ics: function (ev) {
      var f = function (w) { return w.replace(/[-:]/g, "") + "00"; };
      return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AHat4Pat//Harbor Pine demo//EN", "BEGIN:VEVENT",
        "UID:" + ev.id + "@harbor-pine-demo", "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""),
        "DTSTART;TZID=" + CFG.tz + ":" + f(ev.start), "DTEND;TZID=" + CFG.tz + ":" + f(ev.end),
        "SUMMARY:" + ev.title, "LOCATION:88 Harbor Street, Portland, ME (demo)", "DESCRIPTION:Demo booking " + ev.id, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    },
    icsUrl: function (ev) { return "data:text/calendar;charset=utf-8," + encodeURIComponent(calendar.ics(ev)); },
    gcalUrl: function (ev) {
      var f = function (w) { return w.replace(/[-:]/g, "") + "00"; };
      return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(ev.title) +
        "&dates=" + f(ev.start) + "/" + f(ev.end) + "&ctz=" + CFG.tz + "&details=" + encodeURIComponent("Demo booking " + ev.id) +
        "&location=" + encodeURIComponent("88 Harbor Street, Portland, ME (demo)");
    }
  };

  /* ---------- 📊 Leads sheet ---------- */
  function maskContact(c) {
    c = String(c || "");
    var m = c.match(/^(.)[^@]*(@.+)$/);
    if (m) return m[1] + "•••" + m[2];
    var d = c.replace(/\D/g, "");
    return d.length >= 4 ? "•••• " + d.slice(-2) : "—";
  }
  var leads = {
    list: function () {
      return call("sheet", "read_rows", function () { return kvList("lead:"); }).then(function (r) {
        if (r.ok) { setStatus("sheet", "live", r.data.length + " rows · " + r.ms + " ms"); return r.data.sort(function (a, b) { return a.at < b.at ? 1 : -1; }); }
        setStatus("sheet", "down", "unreachable"); return [];
      });
    },
    add: function (row) {
      // contact details are masked: this demo sheet is public. The full details go only to the owner's email.
      var safe = { id: row.id, at: row.at, name: String(row.name || "").split(" ")[0], source: row.source, interest: row.interest, slot: row.slot || "", contact: maskContact(row.contact), status: row.status || "new" };
      return call("sheet", "append_row", function () { return kvPut("lead:" + row.at + ":" + row.id, safe); }).then(function (r) {
        setStatus("sheet", r.ok ? "live" : "down", r.ok ? "row added · " + r.ms + " ms" : "write failed");
        r.row = safe; return r;
      });
    },
    csv: function (rows) {
      var head = "id,created,first_name,source,interest,slot,contact(masked),status";
      return head + "\n" + rows.map(function (r) { return [r.id, r.at, r.name, r.source, r.interest, r.slot, r.contact, r.status].map(function (x) { return '"' + String(x || "").replace(/"/g, '""') + '"'; }).join(","); }).join("\n");
    }
  };

  /* ---------- rate limit for outbound notifications ---------- */
  function allowOutbound() {
    var k = "hp-out", a = [];
    try { a = JSON.parse(localStorage.getItem(k) || "[]"); } catch (e) {}
    var cut = Date.now() - 3600000;
    a = a.filter(function (x) { return x > cut; });
    if (a.length >= 4) return false;
    a.push(Date.now()); try { localStorage.setItem(k, JSON.stringify(a)); } catch (e) {}
    return true;
  }

  /* ---------- ✉️ Email to owner (FormSubmit) ---------- */
  var email = {
    send: function (subject, fields) {
      if (!allowOutbound()) { setStatus("email", "ready", "paused: 4 per hour in the demo"); return Promise.resolve({ ok: false, skipped: true, error: "demo rate limit (4/hour)" }); }
      var payload = { _subject: "[DEMO] " + subject, _template: "table", _captcha: "false" };
      Object.keys(fields).forEach(function (k) { payload[k] = fields[k]; });
      return call("email", "send_to_owner", function () {
        function once() {
          return fetch(CFG.form, { method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" }, body: JSON.stringify(payload), signal: timeout(90000) })
            .then(function (r) { return r.json(); }).then(function (d) { if (!(d.success === true || d.success === "true")) throw new Error(d.message || "not accepted"); return d; });
        }
        // the free form service is sometimes slow or answers "Server Error": try twice before reporting failure
        return once().catch(function () { return new Promise(function (res) { setTimeout(res, 4000); }).then(once); });
      }).then(function (r) {
        setStatus("email", r.ok ? "live" : "down", r.ok ? "last email sent ✓ " + new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "send failed");
        return r;
      });
    }
  };

  /* ---------- 🔔 Phone push (ntfy.sh) ---------- */
  var push = {
    send: function (title, msg) {
      if (!allowOutbound()) return Promise.resolve({ ok: false, skipped: true, error: "demo rate limit" });
      return call("push", "notify_owner", function () {
        return fetch(CFG.ntfy, { method: "POST", body: msg, headers: { "Title": title, "Tags": "scissors,calendar" }, signal: timeout(9000) })
          .then(function (r) { if (!r.ok) throw new Error("ntfy " + r.status); return r.json(); });
      }).then(function (r) { setStatus("push", r.ok ? "live" : "down", r.ok ? "push delivered ✓" : "failed"); return r; });
    }
  };

  /* ---------- 🧠 Memory (this browser) ---------- */
  var MK = "hp-memory-v1";
  function memRead() { try { return JSON.parse(localStorage.getItem(MK) || "[]"); } catch (e) { return []; } }
  var memory = {
    all: memRead,
    add: function (text, due) {
      return call("memory", "remember", function () {
        var a = memRead(); var it = { id: "M" + rid(), at: new Date().toISOString(), text: text, due: due || null };
        a.push(it); localStorage.setItem(MK, JSON.stringify(a)); return it;
      }).then(function (r) { setStatus("memory", "live", memRead().length + " notes in this browser"); return r; });
    },
    search: function (q) {
      return call("memory", "recall", function () {
        var words = String(q || "").toLowerCase().split(/\W+/).filter(function (w) { return w.length > 2; });
        var a = memRead();
        if (!words.length) return a;
        return a.filter(function (m) { var t = m.text.toLowerCase(); return words.some(function (w) { return t.indexOf(w) !== -1; }); });
      });
    },
    due: function () { var n = Date.now(); return memRead().filter(function (m) { return m.due && new Date(m.due).getTime() <= n && !m.done; }); }
  };

  /* ---------- status pings ---------- */
  function pingAll() {
    var t0 = now();
    fetch(CFG.store + "-cal/json?poll=1&since=1s", { signal: timeout(8000) }).then(function (r) {
      var ms = Math.round(now() - t0);
      if (r.ok) { setStatus("calendar", "live", "online · " + ms + " ms"); setStatus("sheet", "live", "online · " + ms + " ms"); }
      else { setStatus("calendar", "down", "store " + r.status); setStatus("sheet", "down", "store " + r.status); }
    }).catch(function () { setStatus("calendar", "down", "unreachable"); setStatus("sheet", "down", "unreachable"); });
    var t1 = now();
    fetch("https://ntfy.sh/v1/health", { signal: timeout(8000) }).then(function (r) { return r.json(); }).then(function (d) {
      setStatus("push", d.healthy ? "live" : "down", d.healthy ? "online · " + Math.round(now() - t1) + " ms" : "unhealthy");
    }).catch(function () { setStatus("push", "down", "unreachable"); });
    var t2 = now();
    fetch(CFG.form, { method: "OPTIONS", signal: timeout(8000) }).then(function () {
      setStatus("email", "ready", "ready · sends on each booking (" + Math.round(now() - t2) + " ms)");
    }).catch(function () { setStatus("email", "down", "unreachable"); });
    try { localStorage.setItem("hp-t", "1"); setStatus("memory", "live", memRead().length + " notes in this browser"); } catch (e) { setStatus("memory", "down", "storage blocked"); }
  }

  root.Connectors = {
    cfg: CFG, on: on, emit: emit, call: call, setStatus: setStatus, status: status, pingAll: pingAll,
    calendar: calendar, leads: leads, email: email, push: push, memory: memory,
    slot: slot, openCheck: openCheck, fmtSlot: fmtSlot, rid: rid, fromWall: fromWall, wall: wall, maskContact: maskContact
  };
})(window);
