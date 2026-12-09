/* "Connect your tools" — guided onboarding.
   Nothing is connected by default. The visitor ticks each step; progress is kept in localStorage.
   When every step is ticked the tool flips to "connected (demo)": a rehearsal only, no real account is linked. */
(function (root) {
  "use strict";
  var KEY = "hp-connect-v1";
  var TRIAL_EN = "../../essai-7-jours/en/", TRIAL_FR = "../../essai-7-jours/";
  var MAIL = "cabinet-patrick@mail.grokbot.com";
  function P(en, fr) { return root.HPL.lang === "fr" ? fr : en; }
  function T(en, fr) { return root.HPL.chatLang === "fr" ? fr : en; }

  var ITEMS = [
    { id: "gcal", icon: "📅", name: ["Google Calendar", "Google Agenda"], demo: "calendar",
      needs: ["A Google account (Gmail or Workspace) that owns your business calendar.", "Un compte Google (Gmail ou Workspace) qui possède ton calendrier d'affaires."],
      access: ["Read your busy/free times and create or move events on ONE calendar you choose. Nothing else in your Google account. You can remove the access any time.", "Lire tes plages libres/occupées et créer ou déplacer des événements sur UN calendrier que tu choisis. Rien d'autre dans ton compte Google. Tu peux retirer l'accès en tout temps."],
      words: ["calendar", "calendrier", "agenda", "gcal", "google calendar", "rendez vous"],
      steps: [
        ["Pick the Google account that holds your business calendar.", "Choisis le compte Google qui contient ton calendrier d'affaires."],
        ["Create a calendar called “Bookings” (or choose the one you already use).", "Crée un calendrier « Réservations » (ou choisis celui que tu utilises déjà)."],
        ["Start the trial or book a setup call: Patrick's team sends you a Google sign-in link.", "Démarre l'essai ou réserve un appel de mise en route : l'équipe de Patrick t'envoie un lien de connexion Google."],
        ["On Google's own screen, approve access to that one calendar. We test a booking together and you watch it appear.", "Sur l'écran de Google, approuve l'accès à ce seul calendrier. On teste une réservation ensemble et tu la vois apparaître."]
      ] },
    { id: "gmail", icon: "📬", name: ["Gmail", "Gmail"], demo: "email",
      needs: ["The Google account of the inbox your clients write to.", "Le compte Google de la boîte où tes clients t'écrivent."],
      access: ["Read the messages you allow and write drafts. It sends only when you say so. You can limit it to one label, for example “Agent”.", "Lire les messages que tu autorises et écrire des brouillons. Il n'envoie que si tu le dis. Tu peux le limiter à une étiquette, par exemple « Agent »."],
      words: ["gmail", "email", "e mail", "mail", "courriel", "inbox", "boite"],
      steps: [
        ["Choose the address your clients write to.", "Choisis l'adresse à laquelle tes clients écrivent."],
        ["Optional: create a label “Agent” so it only sees the emails you put there.", "Facultatif : crée une étiquette « Agent » pour qu'il ne voie que les courriels que tu y mets."],
        ["Start the trial or book a setup call: Patrick's team sends you a Google sign-in link.", "Démarre l'essai ou réserve un appel de mise en route : l'équipe de Patrick t'envoie un lien de connexion Google."],
        ["Approve on Google's screen, then pick the rule: drafts only until you say go. We test with one email.", "Approuve sur l'écran de Google, puis choisis la règle : brouillons seulement jusqu'à ton feu vert. On teste avec un courriel."]
      ] },
    { id: "gsheets", icon: "📑", name: ["Google Sheets", "Google Sheets"], demo: "sheet",
      needs: ["A Google account and one spreadsheet for your clients.", "Un compte Google et un chiffrier pour tes clients."],
      access: ["Read and add rows in ONE spreadsheet you pick. No other file.", "Lire et ajouter des lignes dans UN chiffrier que tu choisis. Aucun autre fichier."],
      words: ["sheet", "sheets", "spreadsheet", "google sheets", "tableur", "chiffrier", "feuille", "liste clients", "crm"],
      steps: [
        ["Create a spreadsheet “Clients” with the columns Date, Name, Service, Contact.", "Crée un chiffrier « Clients » avec les colonnes Date, Nom, Service, Contact."],
        ["Start the trial or book a setup call: Patrick's team sends you a Google sign-in link.", "Démarre l'essai ou réserve un appel de mise en route : l'équipe de Patrick t'envoie un lien de connexion Google."],
        ["Approve access to that one spreadsheet on Google's screen.", "Approuve l'accès à ce seul chiffrier sur l'écran de Google."],
        ["Test: a demo client is booked and you see the new row in your own sheet.", "Test : un client de démo réserve et tu vois la nouvelle ligne dans ton propre chiffrier."]
      ] },
    { id: "pay", icon: "💳", name: ["Stripe / Square", "Stripe / Square"], demo: null,
      needs: ["Your own Stripe or Square business account (owner login).", "Ton propre compte d'affaires Stripe ou Square (accès propriétaire)."],
      access: ["Create payment links and invoices, and see their status. It cannot move money out to a bank account or change your settings. Never paste a key in a chat: it goes through a secure form.", "Créer des liens de paiement et des factures, et voir leur statut. Il ne peut pas retirer d'argent vers un compte bancaire ni changer tes réglages. Ne colle jamais une clé dans un clavardage : ça passe par un formulaire sécurisé."],
      words: ["stripe", "square", "payment", "payments", "pay", "paiement", "paiements", "payer", "carte", "card", "facturation"],
      steps: [
        ["Have your Stripe or Square login ready (owner role).", "Aie ton accès Stripe ou Square prêt (rôle propriétaire)."],
        ["Start the trial or book a setup call: we show you how to create a restricted key (payment links only).", "Démarre l'essai ou réserve un appel de mise en route : on te montre comment créer une clé restreinte (liens de paiement seulement)."],
        ["Enter it in the secure form we give you, never in the chat.", "Entre-la dans le formulaire sécurisé qu'on te donne, jamais dans le clavardage."],
        ["Test with a small payment link that you refund yourself.", "Test avec un petit lien de paiement que tu rembourses toi-même."]
      ] },
    { id: "sms", icon: "💬", name: ["SMS & WhatsApp", "SMS et WhatsApp"], demo: null,
      needs: ["A phone number your clients can text, and for WhatsApp a Meta business account.", "Un numéro de téléphone où tes clients peuvent écrire et, pour WhatsApp, un compte d'affaires Meta."],
      access: ["Send and receive texts on that one number. The messaging provider charges per message: we tell you the price before you agree. Opt-out rules apply.", "Envoyer et recevoir des textos sur ce seul numéro. Le fournisseur facture au message : on te dit le prix avant que tu acceptes. Les règles de désabonnement s'appliquent."],
      words: ["sms", "text", "texts", "texto", "textos", "whatsapp", "texting", "cellulaire", "message texte"],
      steps: [
        ["Decide the number: a new one, or your existing business number.", "Décide du numéro : un nouveau, ou ton numéro d'affaires actuel."],
        ["For WhatsApp: have your Meta (Facebook) business account ready.", "Pour WhatsApp : aie ton compte d'affaires Meta (Facebook) prêt."],
        ["Start the trial or book a setup call: the team sets up the provider with you. Some carriers need a few days to approve a number.", "Démarre l'essai ou réserve un appel de mise en route : l'équipe configure le fournisseur avec toi. Certains transporteurs prennent quelques jours pour approuver un numéro."],
        ["Test: the agent texts your own phone.", "Test : l'agent envoie un texto à ton propre téléphone."]
      ] }
  ];

  var state = {};
  try { state = JSON.parse(root.localStorage.getItem(KEY) || "{}") || {}; } catch (e) { state = {}; }
  var current = null, listeners = [];
  function save() { try { root.localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function item(id) { return ITEMS.filter(function (x) { return x.id === id; })[0]; }
  function done(id) { var a = state[id] || [], it = item(id), n = 0; for (var i = 0; i < it.steps.length; i++) if (a[i]) n++; return n; }
  function connected(id) { return done(id) === item(id).steps.length; }
  function emit(ev) { listeners.forEach(function (f) { try { f(ev); } catch (e) {} }); }
  function nConnected() { return ITEMS.filter(function (x) { return connected(x.id); }).length; }

  function toggle(id, i) {
    var it = item(id); var a = state[id] || (state[id] = []);
    var was = connected(id);
    a[i] = !a[i]; save();
    var now = connected(id);
    emit({ type: "step", id: id, index: i, on: !!a[i], connected: now, justConnected: now && !was });
  }
  function reset(id) { delete state[id]; save(); emit({ type: "reset", id: id }); }
  function open(id) { current = id; emit({ type: "open", id: id }); }

  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function pill(id) {
    var d = done(id), n = item(id).steps.length;
    if (connected(id)) return { cls: "ok", text: P("Connected (demo) ✓", "Connecté (démo) ✓") };
    if (d) return { cls: "mid", text: P("In progress " + d + "/" + n, "En cours " + d + "/" + n) };
    return { cls: "off", text: P("Not connected", "Non connecté") };
  }

  function trialHref() { return root.HPL.lang === "fr" ? TRIAL_FR : TRIAL_EN; }
  function callHref(name) {
    var subj = root.HPL.lang === "fr" ? "Appel de mise en route" + (name ? " — " + name : "") : "Setup call" + (name ? " — " + name : "");
    var body = root.HPL.lang === "fr" ? "Bonjour Patrick, je veux réserver un appel de mise en route (15 min). Mes disponibilités : " : "Hi Patrick, I'd like to book a setup call (15 min). My availability: ";
    return "mailto:" + MAIL + "?subject=" + encodeURIComponent(subj) + "&body=" + encodeURIComponent(body);
  }

  /* one connector's stepper (used on the page and inside the chat) */
  function panel(id, opts) {
    opts = opts || {};
    var it = item(id), idx = root.HPL.lang === "fr" ? 1 : 0;
    var w = h("div", "gpanel" + (opts.compact ? " compact" : ""));
    w.setAttribute("data-gid", id);
    var p = pill(id);
    var head = h("div", "ghead");
    head.appendChild(h("span", "gic", it.icon));
    head.appendChild(h("b", "", it.name[idx]));
    head.appendChild(h("span", "pill " + p.cls, p.text));
    w.appendChild(head);
    var bar = h("div", "gbar"); var fill = h("i"); fill.style.width = Math.round(done(id) / it.steps.length * 100) + "%"; bar.appendChild(fill); w.appendChild(bar);
    var info = h("div", "ginfo");
    var a = h("p"); a.appendChild(h("b", "", P("You need: ", "Il te faut : "))); a.appendChild(document.createTextNode(it.needs[idx])); info.appendChild(a);
    var b = h("p"); b.appendChild(h("b", "", P("Access it gets: ", "Accès accordé : "))); b.appendChild(document.createTextNode(it.access[idx])); info.appendChild(b);
    w.appendChild(info);
    var ol = h("ol", "gsteps");
    it.steps.forEach(function (s, i) {
      var li = h("li"); var on = !!(state[id] && state[id][i]);
      var btn = h("button", "gtick" + (on ? " on" : "")); btn.type = "button";
      btn.setAttribute("role", "checkbox"); btn.setAttribute("aria-checked", on ? "true" : "false");
      btn.appendChild(h("span", "box", on ? "✓" : ""));
      btn.appendChild(h("span", "t", s[idx]));
      btn.addEventListener("click", function () { toggle(id, i); });
      li.appendChild(btn); ol.appendChild(li);
    });
    w.appendChild(ol);
    if (connected(id)) {
      w.appendChild(h("p", "gdone", P("🎉 Connected (demo). This was a rehearsal: nothing was linked to your real account. During your 7-day trial, Patrick's team does the real hookup with you.", "🎉 Connecté (démo). C'était une répétition : rien n'a été relié à ton vrai compte. Pendant ton essai de 7 jours, l'équipe de Patrick fait le vrai branchement avec toi.")));
    } else {
      w.appendChild(h("p", "gnote", P("Tick each step once you've done it. During the 7-day trial, Patrick's team does the real hookup with you. Nothing here touches your accounts.", "Coche chaque étape quand c'est fait. Pendant l'essai de 7 jours, l'équipe de Patrick fait le vrai branchement avec toi. Rien ici ne touche à tes comptes.")));
    }
    var cta = h("div", "gcta");
    var a1 = h("a", "gbtn go", P("Start my 7-day trial →", "Démarrer mon essai de 7 jours →")); a1.href = trialHref(); cta.appendChild(a1);
    var a2 = h("a", "gbtn", P("📞 Book a setup call", "📞 Réserver un appel de mise en route")); a2.href = callHref(it.name[idx]); cta.appendChild(a2);
    if (done(id)) { var r = h("button", "gbtn ghost", P("Reset", "Recommencer")); r.type = "button"; r.addEventListener("click", function () { reset(id); }); cta.appendChild(r); }
    w.appendChild(cta);
    return w;
  }

  /* chat-sized version that re-renders itself when progress changes */
  function chatWidget(id) {
    var holder = h("div", "gholder");
    function draw() { holder.innerHTML = ""; holder.appendChild(panel(id, { compact: true })); }
    draw();
    listeners.push(function (ev) { if (ev.type !== "open" && (ev.id === id) && document.body.contains(holder)) draw(); });
    return holder;
  }

  function findByText(text) {
    var t = " " + String(text || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ") + " ";
    var best = null, bs = 0;
    ITEMS.forEach(function (it) {
      var s = 0;
      it.words.forEach(function (w) { if (t.indexOf(" " + w + " ") !== -1) s += w.indexOf(" ") > 0 ? 3 : 2; });
      if (s > bs) { bs = s; best = it; }
    });
    return best;
  }

  root.Guide = {
    items: ITEMS, item: item, done: done, connected: connected, nConnected: nConnected, pill: pill,
    toggle: toggle, reset: reset, open: open, current: function () { return current; },
    panel: panel, chatWidget: chatWidget, findByText: findByText, on: function (fn) { listeners.push(fn); },
    name: function (id) { return item(id).name[root.HPL.chatLang === "fr" ? 1 : 0]; },
    trialHref: trialHref, callHref: callHref
  };
})(window);
