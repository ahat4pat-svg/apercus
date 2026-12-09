(function (root) {
  "use strict";

  var DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  var DAY_ALIASES = {
    sun: 0, sunday: 0,
    mon: 1, monday: 1,
    tue: 2, tues: 2, tuesday: 2,
    wed: 3, wednesday: 3,
    thu: 4, thur: 4, thurs: 4, thursday: 4,
    fri: 5, friday: 5,
    sat: 6, saturday: 6,
    weekend: 6, tomorrow: -1, today: -2
  };

  function T(en, fr) { return root.HPL && root.HPL.chatLang === "fr" ? fr : en; }
  function frBad(bad) {
    if (!bad || !(root.HPL && root.HPL.chatLang === "fr")) return bad;
    if (/closed/.test(bad)) return "Nous sommes fermés ce jour-là (fermé le dimanche et le lundi).";
    if (/outside opening/.test(bad)) return "C'est en dehors des heures d'ouverture (mardi–vendredi 9 h à 19 h, samedi 9 h à 16 h).";
    if (/past/.test(bad)) return "Cette heure est déjà passée.";
    return bad;
  }
  var SVC_FR = { "cut-women": ["Coupe et coiffure femme", "65 $", "45 min"], "cut-men": ["Coupe homme", "40 $", "30 min"], blowout: ["Brushing", "45 $", "30 min"], color: ["Couleur (un seul procédé)", "dès 120 $", "90–120 min"], highlights: ["Mèches ou balayage", "dès 160 $", "environ 2 h"], treatment: ["Soin profond", "35 $", "20 min"] };
  function fr() { return root.HPL && root.HPL.chatLang === "fr"; }
  function sn(s) { return fr() && SVC_FR[s.id] ? SVC_FR[s.id][0] : s.name; }
  function sp(s) { return fr() && SVC_FR[s.id] ? SVC_FR[s.id][1] + ", " + SVC_FR[s.id][2] : s.price + ", " + s.duration; }
  var DAY_FR = { Sunday: "dimanche", Monday: "lundi", Tuesday: "mardi", Wednesday: "mercredi", Thursday: "jeudi", Friday: "vendredi", Saturday: "samedi" };
  var MON_FR = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  function dayTxt(d) {
    if (!d || !fr()) return d;
    var m = String(d).match(/^(\w+), (\d+)\/(\d+)/);
    return m && DAY_FR[m[1]] ? DAY_FR[m[1]] + " " + m[3] + " " + MON_FR[+m[2] - 1] : d;
  }
  function timeTxt(t) {
    if (!t) return t;
    var m = String(t).match(/^(\d{1,2}):(\d{2}) ([ap])\.m\.$/);
    if (fr() && m) { var h = +m[1] % 12 + (m[3] === "p" ? 12 : 0); return h + " h" + (m[2] !== "00" ? " " + m[2] : ""); }
    return String(t).replace(/\.$/, "");
  }
  function norm(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[’']/g, "'")
      .replace(/[^a-z0-9'+$]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function tokens(s) {
    return norm(s).split(" ").filter(function (w) { return w.length > 1 || w === "i"; });
  }

  function includesAny(text, arr) {
    var t = " " + norm(text) + " ";
    return arr.some(function (p) { return t.indexOf(" " + norm(p) + " ") !== -1 || t.indexOf(norm(p)) !== -1; });
  }

  function extractEmail(text) {
    var m = String(text).match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    return m ? m[0] : null;
  }

  function extractPhone(text) {
    var m = String(text).match(/(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}/);
    return m ? m[0].trim() : null;
  }

  function extractTime(text) {
    var t = String(text || "").toLowerCase().replace(/(\d)\s*([ap])\.\s?m\.?/g, "$1 $2m").replace(/[’']/g, "'");
    var m = t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
    if (m) {
      var h = parseInt(m[1], 10);
      var min = m[2] || "00";
      var ap = String(m[3]||"").toLowerCase();
      if (ap==="am") ap="a.m."; else if (ap==="pm") ap="p.m.";
      return h + ":" + min + " " + ap;
    }
    m = t.match(/\b(\d{1,2}):(\d{2})\b/);
    if (m) return m[1] + ":" + m[2];
    m = t.match(/\b(noon|midday|morning|afternoon|evening|lunch)\b/);
    if (m) {
      var map = { noon: "12:00 p.m.", midday: "12:00 p.m.", morning: "in the morning", afternoon: "in the afternoon", evening: "in the evening", lunch: "around lunchtime" };
      return map[m[1]];
    }
    return null;
  }

  function extractDay(text, now) {
    var t = norm(text);
    now = now || new Date();
    if (/\btoday\b/.test(t)) return formatDay(now);
    if (/\btomorrow\b/.test(t)) {
      var d = new Date(now.getTime() + 86400000);
      return formatDay(d);
    }
    var keys = Object.keys(DAY_ALIASES);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (k === "today" || k === "tomorrow" || k === "weekend") continue;
      if (new RegExp("\\b" + k + "\\b").test(t)) {
        return nextWeekday(now, DAY_ALIASES[k]);
      }
    }
    if (/\bweekend\b/.test(t)) return nextWeekday(now, 6);
    return null;
  }

  function formatDay(d) {
    var name = DAYS[d.getDay()];
    name = name.charAt(0).toUpperCase() + name.slice(1);
    return name + ", " + (d.getMonth() + 1) + "/" + d.getDate();
  }

  function nextWeekday(from, weekday) {
    var d = new Date(from.getTime());
    var add = (weekday - d.getDay() + 7) % 7;
    if (add === 0) add = 7;
    d.setDate(d.getDate() + add);
    return formatDay(d);
  }

  function hasPhrase(t, phrase) {
    var p = norm(phrase);
    if (!p) return false;
    var esc = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp("(^| )" + esc + "( |$)").test(t);
  }

  function findService(kb, text) {
    var t = norm(text);
    var best = null;
    var bestScore = 0;
    if (/\b(women'?s?|ladies|lady)\b/.test(t) && /\b(cut|haircut|trim|style)\b/.test(t)) {
      return kb.services.filter(function (s) { return s.id === "cut-women"; })[0] || null;
    }
    if (/\b(men'?s?|man'?s?|barber)\b/.test(t) && /\b(cut|haircut|trim)\b/.test(t)) {
      return kb.services.filter(function (s) { return s.id === "cut-men"; })[0] || null;
    }
    (kb.services || []).forEach(function (s) {
      var score = 0;
      (s.keywords || []).forEach(function (k) {
        if (hasPhrase(t, k)) score += (norm(k).split(" ").length >= 2 ? 3 : 1);
      });
      if (hasPhrase(t, s.name) || t.indexOf(norm(s.name)) !== -1) score += 5;
      if (score > bestScore) { bestScore = score; best = s; }
    });
    if (bestScore >= 2) return best;
    if (/\b(balayage|highlights|foils)\b/.test(t)) return kb.services.filter(function (s) { return s.id === "highlights"; })[0] || best;
    if (/\b(color|colour|dye|roots?)\b/.test(t)) return kb.services.filter(function (s) { return s.id === "color"; })[0] || best;
    if (/\b(blowout|blow dry|blow-dry)\b/.test(t)) return kb.services.filter(function (s) { return s.id === "blowout"; })[0] || best;
    if (/\b(cut|haircut|trim)\b/.test(t)) return { ambiguous: "cut" };
    return bestScore > 0 ? best : null;
  }

  function findStylist(kb, text) {
    var t = norm(text);
    var found = null;
    (kb.stylists || []).forEach(function (s) {
      if (t.indexOf(norm(s.name)) !== -1) found = s;
    });
    return found;
  }

  function scoreFaq(faq, text) {
    var t = norm(text);
    var score = 0;
    (faq.keywords || []).forEach(function (k) {
      if (t.indexOf(norm(k)) !== -1) score += (norm(k).split(" ").length >= 2 ? 3 : 2);
    });
    tokens(faq.q).forEach(function (w) {
      if (w.length > 3 && t.indexOf(w) !== -1) score += 1;
    });
    return score;
  }

  function bestFaq(kb, text) {
    var best = null;
    var bestScore = 0;
    (kb.faqs || []).forEach(function (f) {
      var s = scoreFaq(f, text);
      if (s > bestScore) { bestScore = s; best = f; }
    });
    return bestScore >= 3 ? { faq: best, score: bestScore } : null;
  }

  function intent(text, booking) {
    var t = norm(text);
    if (!t) return "empty";
    if (booking && booking.stage && booking.stage !== "idle") return "booking_continue";
    if (/^(hi|hey|hello|good morning|good afternoon|good evening|howdy)\b/.test(t) && t.split(" ").length <= 4) return "greet";
    if (/^(thanks|thank you|thx|cheers|perfect|great|awesome|ok|okay|cool)\b/.test(t) && t.split(" ").length <= 5) return "thanks";
    if (/\b(bye|goodbye|see you|that'?s all|nothing else)\b/.test(t)) return "bye";
    if (/\b(human|person|someone real|manager|owner|speak to|talk to a|call me|leave a message|take a message|pass a message|pass this on|contact the desk|message for)\b/.test(t)) return "handoff";
    if (/\b(book|booking|appointment|reserve|schedule|availab|have time|can i come|set up a|book moi|reserve moi|rendez vous|rdv)\b/.test(t)) return "book";
    if (/\b(cancel|reschedule|move my|change my appointment)\b/.test(t)) return "cancel";
    if (/\b(price|prices|pricing|cost|how much|rate|rates|fee)\b/.test(t)) return "prices";
    if (/\b(services?|menu|what do you (do|offer)|options)\b/.test(t)) return "services";
    if (/\b(hours?|open|close|closing|opening|today)\b/.test(t)) return "hours";
    if (/\b(where|address|location|directions|park|parking)\b/.test(t)) return "place";
    return "other";
  }

  function listServices(kb) {
    return (kb.services || []).map(function (s) {
      return "• " + sn(s) + " — " + (fr() ? SVC_FR[s.id][1] + " (" + SVC_FR[s.id][2] + ")" : s.price + " (" + s.duration + ")");
    }).join("\n");
  }

  function requestId() {
    return "HP-" + Date.now().toString(36).toUpperCase().slice(-6);
  }

  // email can take a few seconds: wait up to 7 s, then report "sending…" and update the line when it finishes
  function raceEmail(p) {
    return Promise.race([p, new Promise(function (res) { setTimeout(function () { res({ pending: true }); }, 7000); })]);
  }
  function emailLine(r, pendingP) {
    var wait = T("✉️ Email to the demo owner: sending… (this one takes a few seconds)", "✉️ Courriel au propriétaire de la démo : envoi… (ça prend quelques secondes)");
    var okT = T("✉️ Email to the demo owner: sent ✓", "✉️ Courriel au propriétaire de la démo : envoyé ✓");
    var koT = T("✉️ Email to the demo owner: not sent (", "✉️ Courriel au propriétaire de la démo : non envoyé (");
    if (r.pending) return { text: wait, late: { from: wait, promise: pendingP.then(function (x) { return x.ok ? okT : koT + x.error + ")"; }) } };
    return { text: r.ok ? okT : koT + r.error + ")" };
  }

  function Agent(kb) {
    this.kb = kb;
    this.history = [];
    this.booking = { stage: "idle" };
    this.inbox = [];
    this.llmUrl = (typeof window !== "undefined" && window.AGENT_API) ? window.AGENT_API : "";
  }

  Agent.prototype.resetBooking = function () {
    this.booking = { stage: "idle" };
  };

  Agent.prototype.reply = function (userText) {
    var self = this;
    var text = String(userText || "").trim();
    var result = this._localReply(text);
    this.history.push({ role: "user", content: text });
    if (result.run) {
      return result.run.call(this).then(function (res) {
        self.history.push({ role: "assistant", content: res.text });
        return res;
      });
    }
    this.history.push({ role: "assistant", content: result.text });
    return Promise.resolve(result);
  };

  Agent.prototype._localReply = function (text) {
    var kb = this.kb;
    var t = norm(text);
    var kind = intent(text, this.booking);
    var chipsDefault = ["Book an appointment", "Hours", "Services & prices", "Leave a message"];

    if (kind === "empty") {
      return { text: "Go ahead — hours, prices, or a booking, whenever you're ready.", chips: chipsDefault };
    }

    if (kind === "greet") {
      return { text: kb.greeting, chips: chipsDefault };
    }

    if (kind === "thanks") {
      return { text: "You're welcome. If you'd like to book, or you have another question, I'm here.", chips: chipsDefault };
    }

    if (kind === "bye") {
      this.resetBooking();
      return { text: "Thanks for stopping by " + kb.name + ". We hope to see you soon.", chips: [] };
    }

    if (kind === "handoff") {
      this.booking = { stage: "message", topic: "desk" };
      return { text: T(kb.handoff, "Bien sûr. Je prends un court message pour le comptoir et quelqu'un te répondra. Qu'est-ce que je transmets, et quel est le meilleur téléphone ou courriel ?"), chips: [] };
    }

    if (this.booking.stage === "message") {
      return this._captureMessage(text);
    }

    if (kind === "booking_continue" || (this.booking.stage && this.booking.stage !== "idle" && kind === "book")) {
      return this._advanceBooking(text);
    }

    if (kind === "book") {
      return this._startBooking(text);
    }

    if (kind === "cancel") {
      this.booking = { stage: "message", topic: "cancellation" };
      return {
        text: kb.policies.cancellation + " Tell me the name on the appointment and the day, and I'll pass it to the desk.",
        chips: []
      };
    }

    if (kind === "hours") {
      var today = DAYS[new Date().getDay()];
      var todayHours = kb.hours.days[today];
      return {
        text: kb.hours.summary + " Today (" + today.charAt(0).toUpperCase() + today.slice(1) + "): " + todayHours + " Would you like to book?",
        chips: ["Book an appointment", "Services & prices"]
      };
    }

    if (kind === "services" || kind === "prices") {
      var svc = findService(kb, text);
      if (svc && !svc.ambiguous) {
        return {
          text: svc.name + " is " + svc.price + ", " + svc.duration + ". Would you like me to take a booking request for that?",
          chips: ["Book " + svc.name, "See all services"]
        };
      }
      if (svc && svc.ambiguous === "cut") {
        return {
          text: "For a cut, we have a women's cut and style at $65 (45 min) and a men's cut at $40 (30 min). Which one should I book, or would you like the full list?",
          chips: ["Women's cut and style", "Men's cut", "See all services"]
        };
      }
      return {
        text: "Here's what we offer right now:\n" + listServices(kb) + "\nI can take a booking request whenever you're ready.",
        chips: ["Book an appointment", "Hours"]
      };
    }

    if (kind === "place") {
      var hit = bestFaq(kb, text);
      var ans = hit ? hit.faq.a : ("We're at " + kb.address + " " + kb.policies.parking);
      if (/\bpark/.test(t)) ans = kb.policies.parking;
      return { text: ans, chips: ["Book an appointment", "Hours"] };
    }

    var svcDirect = findService(kb, text);
    if (svcDirect && !svcDirect.ambiguous && (/\b(how much|price|cost|do you do|do you offer|can you)\b/.test(t) || t.split(" ").length <= 6)) {
      return {
        text: "Yes — " + svcDirect.name + " is " + svcDirect.price + ", " + svcDirect.duration + ". Shall I take a booking request?",
        chips: ["Book " + svcDirect.name, "See all services"]
      };
    }

    var faq = bestFaq(kb, text);
    if (faq) {
      return { text: faq.faq.a, chips: chipsDefault };
    }

    if (svcDirect && !svcDirect.ambiguous) {
      return {
        text: "Yes, we do " + svcDirect.name.toLowerCase() + " (" + svcDirect.price + ", " + svcDirect.duration + "). I can book that, or answer another question.",
        chips: ["Book " + svcDirect.name, "Hours"]
      };
    }

    return { text: kb.outOfScope, chips: chipsDefault, fallback: true };
  };

  Agent.prototype._startBooking = function (text) {
    var kb = this.kb;
    var svc = findService(kb, text);
    var whenDay = extractDay(text);
    var whenTime = extractTime(text);
    var stylist = findStylist(kb, text);
    this.booking = {
      stage: "service",
      service: (svc && !svc.ambiguous) ? svc : null,
      day: whenDay,
      time: whenTime,
      stylist: stylist,
      name: null,
      phone: extractPhone(text),
      email: extractEmail(text)
    };
    var nm = String(text).match(/(?:my name is|i'?m|i am|this is|name:?)\s+([A-Za-z][A-Za-z'-]+(?: [A-Za-z][A-Za-z'-]+)?)/i);
    if (nm && !/^(free|looking|interested|wondering|hoping|trying|available|thinking|on|in|at|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today)\b/i.test(nm[1])) this.booking.name = nm[1];

    if (svc && svc.ambiguous === "cut") {
      this.booking.stage = "service";
      return {
        text: T("Happy to book a cut. Women's cut and style is $65 (45 min); men's cut is $40 (30 min). Which one is it?", "Avec plaisir. Coupe et coiffure femme : 65 $ (45 min); coupe homme : 40 $ (30 min). Laquelle ?"),
        chips: ["Women's cut and style", "Men's cut"]
      };
    }
    return this._advanceBooking(text, true);
  };

  Agent.prototype._advanceBooking = function (text, justStarted) {
    var b = this.booking;
    var kb = this.kb;
    var t = norm(text);

    if (/\b(stop|never mind|cancel that|forget it|start over|laisse tomber|oublie ca|annule ca|recommence)\b/.test(t)) {
      this.resetBooking();
      return { text: T("No problem — I cancelled that booking request. What else can I help with?", "Pas de problème, j'ai annulé cette demande de rendez-vous. Je peux faire autre chose pour toi ?"), chips: T(["Hours", "Services & prices", "Leave a message"], ["Heures d'ouverture", "Services et prix", "Laisser un message"]) };
    }

    if (!justStarted) {
      var svc = findService(kb, text);
      if (svc && !svc.ambiguous) b.service = svc;
      var d = extractDay(text);
      if (d) b.day = d;
      var tm = extractTime(text);
      if (tm) b.time = tm;
      var st = findStylist(kb, text);
      if (st) b.stylist = st;
      var em = extractEmail(text);
      if (em) b.email = em;
      var ph = extractPhone(text);
      if (ph) b.phone = ph;
      if (!b.name && b.stage === "contact") {
        var nameGuess = text.replace(em || "", "").replace(ph || "", "").replace(/[,.]/g, " ").trim();
        nameGuess = nameGuess.replace(/^(my name is|i'm|i am|this is|it's|name is)\s+/i, "").trim();
        if (nameGuess && nameGuess.split(" ").length <= 5 && !extractTime(nameGuess)) b.name = nameGuess;
      }
    }

    if (!b.service) {
      b.stage = "service";
      return {
        text: T("Sure — I can take an appointment request. Which service would you like?\n", "Avec plaisir ! Quel service veux-tu ?\n") + listServices(kb),
        chips: (kb.services || []).slice(0, 4).map(function (s) { return sn(s); })
      };
    }

    if (!b.day || !b.time) {
      b.stage = "when";
      var missing = !b.day && !b.time ? "a day and a time" : (!b.day ? "which day" : "about what time");
      return {
        text: T("Great, " + b.service.name + " (" + b.service.price + ", " + b.service.duration + "). What " + missing + " works for you? We're open Tuesday–Friday 9 to 7, Saturday 9 to 4, closed Sunday and Monday.",
          "Parfait, " + sn(b.service) + " (" + sp(b.service) + "). " + (!b.day && !b.time ? "Quel jour et quelle heure te conviennent" : (!b.day ? "Quel jour te convient" : "À peu près à quelle heure")) + " ? On est ouvert du mardi au vendredi de 9 h à 19 h, le samedi de 9 h à 16 h, fermé le dimanche et le lundi."),
        chips: b.day ? T(["10:00 a.m.", "1:00 p.m.", "4:00 p.m."], ["10 h", "13 h", "16 h"]) : T(["Thursday morning", "Friday afternoon", "Saturday morning"], ["Jeudi matin", "Vendredi après-midi", "Samedi matin"])
      };
    }

    if (!b.name || !(b.phone || b.email)) {
      b.stage = "contact";
      return {
        text: T("I have " + b.service.name + " on " + b.day + " at " + timeTxt(b.time) + (b.stylist ? " with " + b.stylist.name : "") + ". What's your name, and a phone number or email the desk can use to confirm?\n(Demo note: your details go to the demo owner only, to prove the email and phone alerts work.)",
          "J'ai " + sn(b.service) + " le " + dayTxt(b.day) + " à " + timeTxt(b.time) + (b.stylist ? " avec " + b.stylist.name : "") + ". Quel est ton nom, et un téléphone ou un courriel pour confirmer ?\n(Note de démo : tes coordonnées vont seulement au propriétaire de la démo, pour prouver que les alertes courriel et téléphone fonctionnent.)"),
        chips: []
      };
    }

    return this._confirmBooking();
  };

  Agent.prototype._confirmBooking = function () {
    var self = this;
    var b = this.booking;
    return {
      text: "On it…",
      chips: [],
      run: function () {
        var C = root.Connectors;
        var sl = C && C.slot(b.day, b.time, b.service.id);
        if (!sl) {
          b.time = null;
          return Promise.resolve({ text: T("I couldn't read that time. Which exact time works (for example 2:00 p.m.)?", "Je n'ai pas compris l'heure. Quelle heure exacte (par exemple 14 h) ?"), chips: T(["10:00 a.m.", "1:00 p.m.", "4:00 p.m."], ["10 h", "13 h", "16 h"]) });
        }
        var bad = C.openCheck(sl);
        if (bad) {
          if (/closed/.test(bad)) b.day = null; b.time = null;
          return Promise.resolve({ text: frBad(bad) + T(" Which other day and time works?", " Quel autre jour et quelle heure te conviennent ?"), chips: T(["Thursday morning", "Friday afternoon", "Saturday morning"], ["Jeudi matin", "Vendredi après-midi", "Samedi matin"]) });
        }
        return C.calendar.list().then(function (evs) {
          var clash = evs.filter(function (e) { return C.fromWall(e.start) < sl.end && C.fromWall(e.end) > sl.start; });
          if (clash.length) {
            // find the next free half-hour the same day
            var alt = null;
            for (var i = 1; i <= 12 && !alt; i++) {
              var st = new Date(sl.start.getTime() + i * 1800000), en = new Date(st.getTime() + sl.mins * 60000);
              var probe = { start: st, end: en };
              if (C.openCheck(probe)) continue;
              if (!evs.some(function (e) { return C.fromWall(e.start) < en && C.fromWall(e.end) > st; })) alt = probe;
            }
            b.time = null;
            return { text: T("I checked the calendar: " + C.fmtSlot(sl) + " is already taken (another booking)." + (alt ? " The next free time that day is " + alt.start.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) + "." : " Which other time works?"),
              "J'ai vérifié le calendrier : " + C.fmtSlot(sl) + " est déjà pris (une autre réservation)." + (alt ? " Le prochain moment libre ce jour-là est " + alt.start.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) + "." : " Quelle autre heure te convient ?")), chips: alt ? [alt.start.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }), "Another day"] : ["Another day"] };
          }
          var id = requestId();
          var contact = b.email || b.phone || "";
          var ev = { id: id, title: b.service.name + " — " + b.name, start: sl.key, end: C.wall(sl.end), service: b.service.name, serviceId: b.service.id, price: b.service.price, first: String(b.name).split(" ")[0], stylist: b.stylist ? b.stylist.name : "first available" };
          return C.calendar.create(ev).then(function (cr) {
            if (!cr.ok) {
              return { text: T("I could not write to the calendar (" + cr.error + "), so nothing is booked. Please try again in a minute.", "Je n'ai pas pu écrire dans le calendrier (" + cr.error + "), donc rien n'est réservé. Réessaie dans une minute."), chips: T(["Try again", "Leave a message"], ["Réessayer", "Laisser un message"]) };
            }
            var item = { id: id, type: "appointment_request", service: b.service.name, price: b.service.price, duration: b.service.duration, day: b.day, time: b.time, stylist: ev.stylist, name: b.name, phone: b.phone || "", email: b.email || "", createdAt: new Date().toISOString() };
            self.inbox.push(item);
            self.resetBooking();
            var slotTxt = C.fmtSlot(sl);
            var emailP;
            return Promise.all([
              C.calendar.verify(ev),
              C.leads.add({ id: id, at: new Date().toISOString(), name: item.name, source: "chat booking", interest: b.service.name, slot: slotTxt, contact: contact }),
              (emailP = C.email.send("New booking " + id + " — " + b.service.name, { reference: id, service: b.service.name, when: slotTxt, name: item.name, phone: item.phone, email: item.email, note: "Demo booking made by a visitor on the Harbor & Pine demo page." }), raceEmail(emailP)),
              C.push.send("New booking " + id, b.service.name + " · " + slotTxt + " · " + item.name)
            ]).then(function (r) {
              var lines = [
                T("Booked ✅ ", "Réservé ✅ ") + sn(b.service) + " — " + slotTxt + " (ref " + id + ")",
                (r[0].ok ? T("📅 Demo calendar: event saved and read back ✓", "📅 Calendrier de démo : événement enregistré et relu ✓") : T("📅 Demo calendar: saved, but the read-back check failed", "📅 Calendrier de démo : enregistré, mais la relecture a échoué")),
                (r[1].ok ? T("📊 Demo client list: new row added ✓", "📊 Liste de clients (démo) : nouvelle ligne ajoutée ✓") : T("📊 Demo client list: could not add the row (", "📊 Liste de clients (démo) : ligne non ajoutée (") + r[1].error + ")"),
                emailLine(r[2], emailP).text,
                (r[3].ok ? T("🔔 Phone push to the demo owner: delivered ✓", "🔔 Notification sur le téléphone du propriétaire de la démo : livrée ✓") : T("🔔 Phone push: not sent (", "🔔 Notification : non envoyée (") + r[3].error + ")"),
                T("ℹ️ Demo only: this used the shared demo calendar, not your Google Calendar.", "ℹ️ Démo seulement : ça utilise le calendrier de démo partagé, pas ton Google Agenda.")
              ];
              return {
                text: lines.join("\n"),
                chips: T(["Show my dashboard", "Check calendar", "That's all"], ["Montre mon tableau de bord", "Voir le calendrier", "C'est tout"]),
                actions: [{ label: T("➕ Add to my calendar (.ics)", "➕ Ajouter à mon calendrier (.ics)"), href: C.calendar.icsUrl(ev), download: "harbor-pine-" + id + ".ics" }, { label: "Google Calendar", href: C.calendar.gcalUrl(ev), target: "_blank" }],
                inboxItem: item, bookedEvent: ev, late: emailLine(r[2], emailP).late
              };
            });
          });
        });
      }
    };
  };

  Agent.prototype._captureMessage = function (text) {
    var self = this;
    var em = extractEmail(text);
    var ph = extractPhone(text);
    if (!this.booking.body) this.booking.body = "";
    if (em) this.booking.email = em;
    if (ph) this.booking.phone = ph;
    this.booking.body = (this.booking.body ? this.booking.body + " " : "") + text;
    if (!(this.booking.phone || this.booking.email)) {
      return { text: T("Got it. What's the best phone or email so the desk can get back to you?", "C'est noté. Quel est le meilleur téléphone ou courriel pour te répondre ?"), chips: [] };
    }
    var bk = this.booking;
    return {
      text: "On it…",
      chips: [],
      run: function () {
        var C = root.Connectors;
        var id = requestId();
        var item = { id: id, type: bk.topic || "message", body: bk.body, phone: bk.phone || "", email: bk.email || "", createdAt: new Date().toISOString() };
        self.inbox.push(item);
        self.resetBooking();
        var emailP2;
        return Promise.all([
          C.leads.add({ id: id, at: item.createdAt, name: "Visitor", source: "message", interest: String(item.body).slice(0, 60), contact: item.email || item.phone }),
          (emailP2 = C.email.send("Message for the desk " + id, { reference: id, message: item.body, phone: item.phone, email: item.email }), raceEmail(emailP2)),
          C.push.send("Message " + id, String(item.body).slice(0, 120))
        ]).then(function (r) {
          return {
            text: T("Passed to the desk (ref ", "Transmis au comptoir (réf ") + id + ").\n" + (r[0].ok ? T("📊 Demo client list: row added ✓", "📊 Liste de clients (démo) : ligne ajoutée ✓") : T("📊 Demo client list: not added", "📊 Liste de clients (démo) : non ajoutée")) + "\n" + emailLine(r[1], emailP2).text + "\n" + (r[2].ok ? T("🔔 Phone push to the demo owner: delivered ✓", "🔔 Notification au propriétaire de la démo : livrée ✓") : T("🔔 Push: not sent", "🔔 Notification : non envoyée")),
            chips: T(["Book an appointment", "Hours", "That's all"], ["Prendre rendez-vous", "Heures d'ouverture", "C'est tout"]),
            inboxItem: item, late: emailLine(r[1], emailP2).late
          };
        });
      }
    };
  };

  root.SalonAgent = Agent;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { Agent: Agent, findService: findService, intent: intent, extractDay: extractDay, extractTime: extractTime };
  }
})(typeof window !== "undefined" ? window : global);
