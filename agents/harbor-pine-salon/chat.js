/* Harbor & Pine demo — the chat brain.
   Bilingual (EN/FR), typo-tolerant intent matching. It answers by itself. It only offers to leave a message for Maya
   when someone asks for a human, or as a last resort after a few misses — and even then it lists what it can do first.
   Real actions (booking, calendar, client list, memory, dashboard, invoice, notifications) are run by commands.js / agent.js. */
(function (root) {
  "use strict";
  var HPL = root.HPL;
  function C() { return root.Connectors; }
  function T(en, fr) { return HPL.chatLang === "fr" ? fr : en; }

  /* ---------- text helpers ---------- */
  var ALIAS = { u: "you", ur: "your", r: "are", pls: "please", plz: "please", wat: "what", wut: "what", tmrw: "tomorrow", tmr: "tomorrow", cant: "can t", dont: "don t", whats: "what s", wheres: "where s",  hows: "how s", thx: "thanks", tks: "thanks", msg: "message", appt: "appointment", pic: "picture", qui: "qui", stp: "please", svp: "please", ya: "you", wanna: "want to", gonna: "going to", im: "i m", ive: "i ve", tu: "tu" };
  function nz(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘`´]/g, "'").replace(/œ/g, "oe").replace(/æ/g, "ae");
  }
  function toks(s) {
    var t = nz(s).replace(/[^a-z0-9$@.+]+/g, " ").replace(/\.(?=\s|$)/g, " ").trim();
    if (!t) return [];
    var out = [];
    t.split(/\s+/).forEach(function (w) { var a = ALIAS[w]; if (a && a !== w) a.split(" ").forEach(function (x) { out.push(x); }); else out.push(w); });
    return out;
  }
  function lev(a, b, max) {
    if (a === b) return 0;
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i]; var rowMin = i;
      for (j = 1; j <= b.length; j++) {
        var cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
        // adjacent transposition
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev[j - 2] + 1);
        if (cur[j] < rowMin) rowMin = cur[j];
      }
      if (rowMin > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }
  // how well does message-word w match keyword k? 0..1
  function q(w, k) {
    if (w === k) return 1;
    if (k.length < 4 || w.length < 4) return 0;
    if (k.length >= 5 && w.length > k.length && w.indexOf(k) === 0) return 0.9;   // stem (availab → availability)
    if (k.length <= 5 && w[0] !== k[0]) return 0;
    var max = k.length >= 8 ? 2 : 1;
    var d = lev(w, k, max);
    if (d <= max) return d === 1 ? 0.85 : 0.75;
    return 0;
  }
  function phraseScore(tk, phrase) {
    var pt = phrase.split(" "), last = -1, sum = 0;
    for (var i = 0; i < pt.length; i++) {
      var best = 0, at = -1;
      var lim = last < 0 ? tk.length - 1 : Math.min(tk.length - 1, last + 4);
      for (var j = last + 1; j <= lim; j++) {
        var s = q(tk[j], pt[i]);
        if (s > best) { best = s; at = j; if (s === 1) break; }
      }
      if (!best) return 0;
      sum += best; last = at;
    }
    return sum / pt.length;
  }

  /* ---------- language detection ---------- */
  var FRW = "le la les un une des du de je tu vous nous il elle mon ma mes ton ta tes votre vos est sont suis es etes ai as avez avons quoi comment quel quels quelle quelles pourquoi quand ou et pour avec sur dans peux peut pouvez veux veut voudrais aimerais aide bonjour bonsoir salut merci oui non combien prix heures heure horaire ouvert ouverts rendez rdv coupe couleur jeudi lundi mardi mercredi vendredi samedi dimanche demain aujourd svp stp pas ca c qu j m t s l d n ce cette que qui ici moi toi faire fait fais sais connecte connecter brancher branche calendrier agenda courriel meches soin enfant enfants adresse stationnement paiement carte cadeau annuler reporter deplacer disponibilite disponibles disponible place places tableau bord facture rappelle rappel memoire outils affaires parler humain proprietaire".split(" ");
  var ENW = "the a an of you your i my me we our is are am was do does did can could would should will what how when where why who which hours price prices book booking appointment hi hello hey thanks thank please yes no not it this that to for with on in at from and or but have has want need like help cost much open close cancel move tomorrow today connect calendar tools show check list client invoice dashboard remember remind there here about any some get make let tell".split(" ");
  var FRSET = {}, ENSET = {};
  FRW.forEach(function (w) { FRSET[w] = 1; }); ENW.forEach(function (w) { ENSET[w] = 1; });
  function detectLang(text, fallback) {
    var raw = String(text || "");
    var tk = toks(raw), f = 0, e = 0;
    if (/[àâçéèêëîïôùûüÿœ]/i.test(raw)) f += 2;
    tk.forEach(function (w) { if (FRSET[w]) f++; if (ENSET[w]) e++; });
    if (/\b\d{1,2}\s?h(\s?\d{2})?\b/i.test(raw)) f += 1;
    if (/\b(qu'?est|est-ce|c'est|j'ai|t'es|m'aide|j'peux)\b/i.test(raw)) f += 2;
    if (f > e) return "fr";
    if (e > f) return "en";
    return fallback || HPL.lang;
  }

  /* ---------- intents ---------- */
  // [phrase, weight]; phrases are accent-free, lowercase, single spaces
  var I = {};
  function def(id, list) { I[id] = list; }
  def("caps", [["what can you do", 7], ["what do you do", 6], ["what can i ask", 6], ["what are you able", 6], ["capabilities", 4], ["features", 3], ["what can you help", 7], ["how can you help", 7], ["can you help", 4], ["help me", 4], ["help", 3], ["need help", 4], ["what is this", 3], ["how does this work", 6], ["how do you work", 6], ["what now", 2], ["commands", 2], ["menu", 2], ["show me what you", 5], ["what are my options", 5], ["what can u do", 7], ["what you can do", 6], ["what you do", 4],
    ["qu est ce que tu peux faire", 7], ["qu est ce que vous pouvez faire", 7], ["que peux tu faire", 7], ["que sais tu faire", 7], ["tu peux faire quoi", 7], ["tu fais quoi", 7], ["vous faites quoi", 7], ["tu sais faire", 6], ["tu peux faire", 5], ["aide", 3], ["aide moi", 5], ["peux tu m aider", 6], ["tu peux m aider", 6], ["comment ca marche", 6], ["ca marche comment", 6], ["c est quoi", 3], ["fonctionnalites", 4], ["capacites", 4], ["commandes", 2], ["au secours", 4], ["je fais quoi", 3], ["comment peux tu m aider", 7], ["qu est ce que tu fais", 6], ["quoi faire", 3]]);
  def("who", [["who are you", 7], ["who is this", 4], ["what are you", 5], ["what s your name", 6], ["your name", 3], ["are you a bot", 7], ["are you human", 7], ["are you real", 6], ["are you a robot", 7], ["are you an ai", 7], ["are you ai", 6], ["is this a bot", 6], ["tell me about yourself", 7], ["introduce yourself", 7], ["who made you", 7], ["who built you", 7], ["who created you", 7], ["who made this", 7], ["who built this", 7],
    ["qui es tu", 7], ["tu es qui", 7], ["t es qui", 7], ["qui etes vous", 7], ["tu es quoi", 6], ["tu t appelles comment", 7], ["comment tu t appelles", 7], ["ton nom", 3], ["es tu un robot", 7], ["es tu un bot", 7], ["es tu humain", 7], ["tu es un robot", 6], ["tu es une ia", 6], ["presente toi", 7], ["parle moi de toi", 7], ["qui t a cree", 7], ["qui t a fait", 7], ["qui a fait", 4], ["qui a cree", 5]]);
  def("guide", [["how do i connect", 8], ["how to connect", 7], ["connect my", 6], ["connect your", 5], ["connect", 3], ["connecting", 3], ["setup", 3], ["set up", 3], ["integrate", 3], ["integrate with", 5], ["link my", 5], ["hook up", 5], ["plug in", 3], ["onboarding", 6], ["guide me", 7], ["walk me through", 7], ["step by step", 5], ["get started", 3], ["connect your tools", 8], ["connect tools", 7], ["how do i set up", 7], ["sync my", 5], ["work with", 3], ["connect to", 4],
    ["comment je connecte", 8], ["comment connecter", 8], ["comment brancher", 8], ["comment je branche", 8], ["connecter", 4], ["connecte mes", 7], ["connecte mon", 7], ["connecte ma", 7], ["brancher", 4], ["branche mes", 7], ["brancher mes", 7], ["brancher mon", 7], ["relier mes", 6], ["relier", 3], ["integrer", 3], ["guide moi", 7], ["guidez moi", 7], ["etape par etape", 6], ["me guider", 6], ["mise en route", 6], ["configurer", 4], ["configuration", 3], ["synchroniser", 4], ["travailles avec", 3], ["travaillez avec", 3], ["comment je connecte mes", 9], ["outils", 2], ["mes affaires", 2]]);
  def("conn_name", [["google calendar", 4], ["google agenda", 4], ["gmail", 4], ["google sheets", 4], ["google sheet", 4], ["stripe", 4], ["square", 3], ["sms", 4], ["whatsapp", 4], ["textos", 3], ["texto", 3]]);
  def("status", [["what are you connected to", 9], ["connected to", 6], ["are you connected", 7], ["is it connected", 7], ["what is connected", 7], ["which tools", 5], ["what tools", 5], ["what apps", 5], ["what integrations", 7], ["integrations", 3], ["connectors", 4], ["status", 3], ["is this real", 6], ["is it real", 6], ["is this fake", 6], ["is this a demo", 6], ["what is real", 6], ["what s real", 6], ["is this live", 5],
    ["connecte a quoi", 9], ["branche sur quoi", 9], ["branche a quoi", 9], ["relie a quoi", 9], ["es tu connecte", 7], ["tu es connecte", 7], ["etes vous connecte", 7], ["quels outils", 7], ["quelles integrations", 7], ["connecteurs", 4], ["statut", 3], ["est ce reel", 6], ["est ce que c est reel", 7], ["c est reel", 5], ["c est un faux", 5], ["c est une demo", 6], ["c est vrai", 3], ["tu es branche", 6]]);
  def("skills", [["skills", 4], ["skill", 4], ["plugins", 3], ["plugin", 3], ["what skills", 7], ["your skills", 7], ["competences", 4], ["habiletes", 4], ["quelles competences", 7], ["tes competences", 7], ["talents", 2], ["dictionary", 3], ["dictionnaire", 3]]);
  def("hours", [["hours", 4], ["opening hours", 7], ["business hours", 7], ["what time", 3], ["what time do you open", 8], ["what time do you close", 8], ["open", 2], ["close", 2], ["closing", 3], ["opening", 3], ["are you open", 7], ["open today", 7], ["open tonight", 7], ["open on", 3], ["weekend", 2], ["when are you open", 8],
    ["horaire", 4], ["horaires", 4], ["heures d ouverture", 8], ["heures", 3], ["ouvert", 3], ["ouverts", 3], ["ouvre", 3], ["ouvrez", 3], ["ferme", 3], ["fermez", 3], ["etes vous ouvert", 7], ["a quelle heure", 5], ["vous ouvrez", 5], ["ouvert aujourd hui", 8], ["fin de semaine", 2], ["quand etes vous ouverts", 8]]);
  def("prices", [["price", 4], ["prices", 4], ["pricing", 4], ["how much", 6], ["cost", 4], ["costs", 4], ["rates", 3], ["services", 4], ["service", 2], ["what do you offer", 7], ["what services", 7], ["list of services", 7], ["haircut", 3], ["balayage", 3], ["highlights", 3], ["color", 3], ["colour", 3], ["blowout", 3], ["treatment", 2], ["trim", 3], ["perm", 2],
    ["tarif", 4], ["tarifs", 4], ["prix", 4], ["combien", 5], ["ca coute", 7], ["coute", 3], ["coutent", 3], ["quels services", 7], ["vos services", 5], ["offrez", 4], ["offrez vous", 5], ["coupe", 2], ["couleur", 3], ["meches", 3], ["brushing", 3], ["soin", 2], ["coloration", 3], ["teinture", 3]]);
  def("trial", [["trial", 5], ["free trial", 7], ["7 day", 5], ["seven day", 5], ["sign up", 5], ["buy", 4], ["how much does the agent", 9], ["agent cost", 7], ["agent price", 7], ["cost of the agent", 8], ["price of the agent", 8], ["your price", 5], ["how much is the agent", 9], ["how much does this cost", 8], ["how much is this", 6], ["pricing for the agent", 8], ["get this for my", 6], ["for my business", 5], ["for my salon", 5], ["for my shop", 5],
    ["essai", 5], ["essai gratuit", 7], ["m inscrire", 5], ["acheter", 4], ["combien coute l agent", 9], ["prix de l agent", 9], ["pour mon commerce", 6], ["pour mon entreprise", 6], ["pour mon salon", 6], ["combien ca coute pour moi", 8]]);
  def("book", [["book", 4], ["booking", 4], ["appointment", 4], ["appointments", 3], ["reserve", 4], ["reservation", 4], ["i would like to book", 7], ["i d like to book", 7], ["book me", 7], ["book an appointment", 8], ["make an appointment", 8], ["set up an appointment", 8], ["can i come", 4], ["i need a cut", 4], ["i want a haircut", 5], ["i want a cut", 5], ["want to book", 7], ["schedule", 2], ["schedule an appointment", 8], ["i d like a haircut", 7], ["i d like a cut", 7], ["i d like a trim", 7], ["can i get a haircut", 7], ["can i get a cut", 7], ["can i get a trim", 7], ["i need a haircut", 7], ["i need a trim", 7], ["j aimerais une coupe", 7], ["j aimerais un rendez vous", 8],
    ["rendez vous", 6], ["rdv", 5], ["prendre rendez vous", 9], ["reserver", 5], ["reserve moi", 7], ["book moi", 7], ["je voudrais un rendez vous", 9], ["je veux reserver", 8], ["je veux un rendez vous", 9], ["reserver une place", 7], ["prendre un rdv", 8], ["je veux une coupe", 6], ["je voudrais une coupe", 6]]);
  def("avail", [["availability", 5], ["available", 4], ["availab", 3], ["free slots", 7], ["open slots", 7], ["any openings", 7], ["openings", 4], ["when can i", 5], ["when are you free", 7], ["next available", 8], ["earliest", 3], ["soonest", 4], ["what times", 4], ["which times", 4], ["do you have time", 5], ["have any time", 5], ["free time", 3], ["check availability", 9], ["slots", 3], ["any room", 3], ["time slots", 6],
    ["disponibilite", 5], ["disponibilites", 6], ["disponible", 4], ["disponibles", 4], ["dispo", 4], ["dispos", 4], ["t es dispo", 4], ["quand", 2], ["avez vous de la place", 8], ["des places", 3], ["plus tot", 3], ["prochaine disponibilite", 8], ["creneau", 5], ["creneaux", 5], ["libre", 2], ["libres", 3], ["quelles heures", 4], ["verifier les disponibilites", 9], ["voir les disponibilites", 9], ["quand est ce que", 3]]);
  def("cancel", [["cancel", 5], ["cancellation", 5], ["reschedule", 6], ["move my appointment", 7], ["change my appointment", 7], ["postpone", 5], ["can t make it", 5], ["change the time", 4], ["move it", 3], ["change my booking", 7], ["cancel my appointment", 8],
    ["annuler", 5], ["annulation", 5], ["reporter", 4], ["deplacer", 4], ["changer mon rendez vous", 8], ["modifier mon rendez vous", 8], ["decaler", 4], ["je peux pas venir", 6], ["reprogrammer", 5], ["annuler mon rendez vous", 9]]);
  def("place", [["where are you", 7], ["where s the salon", 7], ["where s the shop", 7], ["where s your shop", 7], ["where s your salon", 7], ["where is the shop", 7], ["where is the salon", 7], ["address", 5], ["location", 4], ["located", 4], ["directions", 4], ["how to get", 4], ["find you", 3], ["map", 2], ["what city", 5], ["where", 2],
    ["ou etes vous", 7], ["ou est le salon", 7], ["adresse", 5], ["emplacement", 4], ["localisation", 4], ["comment s y rendre", 6], ["ou vous trouver", 7], ["ou se trouve", 7], ["quelle ville", 5], ["ou", 1]]);
  def("parking", [["parking", 5], ["park", 2], ["where can i park", 8], ["stationnement", 5], ["stationner", 5], ["me stationner", 7], ["garer", 4], ["parker", 4]]);
  def("pay", [["pay", 3], ["payment", 4], ["payments", 4], ["how can i pay", 8], ["do you take cards", 8], ["credit card", 5], ["debit", 4], ["cash", 4], ["apple pay", 7], ["tip", 2], ["tips", 2], ["accept card", 5], ["pay online", 6], ["paiement", 4], ["payer", 4], ["paye", 2], ["carte", 3], ["cartes", 4], ["vous acceptez", 4], ["vous acceptez les cartes", 9], ["acceptez vous", 4], ["comptant", 3], ["pourboire", 3], ["acceptez vous les cartes", 9], ["mode de paiement", 8], ["comment payer", 8], ["interac", 4], ["visa", 3], ["payer en ligne", 7]]);
  def("gift", [["gift", 4], ["gift card", 8], ["gift cards", 8], ["voucher", 4], ["certificate", 3], ["carte cadeau", 8], ["cartes cadeaux", 8], ["certificat cadeau", 8], ["cadeau", 4]]);
  def("kids", [["kid", 4], ["kids", 4], ["child", 4], ["children", 4], ["my son", 3], ["my daughter", 3], ["enfant", 4], ["enfants", 4], ["mon fils", 3], ["ma fille", 3], ["coupe enfant", 7], ["bebe", 3], ["baby", 3]]);
  def("walkin", [["walk in", 7], ["walk ins", 7], ["walkin", 7], ["without appointment", 7], ["without an appointment", 7], ["same day", 4], ["sans rendez vous", 8], ["sans rdv", 8], ["sans reservation", 7], ["pas de rendez vous", 6]]);
  def("newclient", [["first time", 5], ["new client", 7], ["first visit", 7], ["what should i bring", 7], ["prepare", 3], ["consultation", 4], ["consult", 3], ["premiere fois", 7], ["premiere visite", 7], ["nouveau client", 7], ["nouvelle cliente", 7], ["que dois je apporter", 7]]);
  def("patch", [["patch test", 8], ["allergy", 4], ["allergic", 4], ["sensitive", 3], ["allergie", 4], ["allergique", 4], ["test d allergie", 8], ["test de sensibilite", 8], ["peau sensible", 6], ["test cutane", 7]]);
  def("stylists", [["who works", 5], ["stylist", 4], ["stylists", 4], ["who does", 3], ["team", 3], ["jonas", 3], ["priya", 3], ["who is maya", 7], ["who is priya", 7], ["who is jonas", 7], ["coiffeur", 4], ["coiffeuse", 4], ["coiffeurs", 4], ["equipe", 4], ["qui travaille", 6], ["qui est maya", 7], ["qui est priya", 7], ["qui est jonas", 7]]);
  def("contact", [["phone number", 7], ["your phone", 5], ["email address", 6], ["your email", 5], ["contact", 3], ["contact info", 7], ["numero de telephone", 8], ["votre telephone", 6], ["votre courriel", 6], ["ton numero", 5], ["telephone", 3], ["coordonnees", 6]]);
  def("human", [["human", 5], ["real person", 7], ["a person", 4], ["talk to someone", 7], ["speak to someone", 7], ["speak to a", 4], ["talk to a", 4], ["talk to maya", 8], ["speak with maya", 8], ["speak to maya", 8], ["owner", 3], ["manager", 4], ["call me", 4], ["representative", 5], ["agent", 1],
    ["parler a un humain", 8], ["parler a quelqu un", 8], ["une vraie personne", 8], ["un humain", 5], ["humain", 4], ["proprietaire", 4], ["patron", 3], ["patronne", 3], ["parler a maya", 8], ["rappelez moi", 5], ["me rappeler", 4], ["quelqu un", 3]]);
  def("leavemsg", [["leave a message", 9], ["take a message", 9], ["pass a message", 9], ["message for maya", 9], ["message to maya", 9], ["leave maya a message", 9], ["leave a note", 8], ["pass a note", 8], ["laisser un message", 9], ["laisse un message", 9], ["laissez un message", 9], ["message a maya", 9], ["passe un message", 8], ["prendre un message", 8], ["laisser une note", 8], ["transmettre", 4]]);
  def("greet", [["hi", 3], ["hello", 3], ["hey", 3], ["good morning", 4], ["good evening", 4], ["good afternoon", 4], ["howdy", 3], ["bonjour", 4], ["salut", 4], ["allo", 4], ["bonsoir", 4], ["coucou", 4], ["hola", 3], ["yo", 2]]);
  def("thanks", [["thanks", 4], ["thank you", 5], ["cheers", 3], ["merci", 4], ["perfect", 2], ["parfait", 2], ["awesome", 2], ["great", 2], ["super", 2], ["nice", 2], ["merci beaucoup", 5], ["ok merci", 5], ["appreciate it", 4]]);
  def("bye", [["bye", 4], ["goodbye", 5], ["see you", 4], ["that s all", 6], ["nothing else", 6], ["au revoir", 6], ["a bientot", 6], ["c est tout", 6], ["ciao", 3], ["bonne journee", 5], ["good night", 4], ["bonne nuit", 4], ["a plus", 3]]);
  def("howareyou", [["how are you", 7], ["how s it going", 7], ["how are things", 6], ["ca va", 5], ["comment vas tu", 7], ["comment allez vous", 7], ["tu vas bien", 7], ["what s up", 5], ["quoi de neuf", 6], ["how r you", 7]]);
  def("joke", [["joke", 5], ["tell me a joke", 8], ["blague", 5], ["raconte une blague", 8], ["funny", 3], ["fais moi rire", 7]]);
  def("praise", [["good job", 5], ["impressive", 4], ["wow", 3], ["bravo", 4], ["genial", 4], ["impressionnant", 5], ["cute", 4], ["mignon", 4], ["love it", 5], ["j adore", 5], ["well done", 5], ["bien joue", 5], ["petit pat", 4], ["i like you", 5], ["tu es super", 6], ["you re great", 6], ["you re awesome", 6], ["amazing", 3]]);
  def("negative", [["useless", 5], ["stupid", 5], ["dumb", 4], ["doesn t work", 6], ["not working", 6], ["broken", 4], ["nul", 4], ["ca marche pas", 6], ["marche pas", 6], ["bug", 3], ["ne fonctionne pas", 6], ["terrible", 3], ["awful", 4], ["bad", 2], ["it didn t work", 6]]);
  def("lang", [["speak french", 7], ["speak english", 7], ["in french", 6], ["in english", 6], ["french", 3], ["english", 3], ["parles tu francais", 8], ["parlez vous francais", 8], ["parles tu anglais", 8], ["en francais", 6], ["en anglais", 6], ["francais", 3], ["anglais", 3], ["do you speak", 5]]);
  def("cal", [["check my calendar", 9], ["my calendar", 5], ["calendar", 3], ["show calendar", 7], ["show my calendar", 9], ["what s booked", 7], ["what is booked", 7], ["upcoming appointments", 7], ["bookings", 3], ["agenda", 3], ["mon calendrier", 6], ["calendrier", 3], ["mon agenda", 6], ["voir le calendrier", 9], ["qu est ce qui est reserve", 8], ["mes rendez vous", 6], ["prochains rendez vous", 7]]);
  def("leads", [["client list", 7], ["customer list", 7], ["leads", 4], ["clients", 3], ["csv", 5], ["export", 4], ["my leads", 6], ["check my leads", 9], ["show my client list", 9], ["list of clients", 7], ["customers", 3],
    ["liste de clients", 8], ["liste des clients", 8], ["mes clients", 6], ["exporter", 4], ["feuille de clients", 6], ["mes prospects", 6], ["mes leads", 6], ["liste clients", 7]]);
  def("dash", [["dashboard", 6], ["report", 4], ["stats", 4], ["statistics", 4], ["numbers", 2], ["how is business", 6], ["how s business", 6], ["tableau de bord", 8], ["rapport", 4], ["statistiques", 4], ["chiffres", 3], ["comment va le commerce", 6], ["analytics", 4]]);
  def("invoice", [["invoice", 6], ["invoices", 6], ["bill", 3], ["receipt", 4], ["facture", 6], ["factures", 6], ["recu", 3], ["facturer", 5]]);
  def("mem", [["remember", 5], ["memory", 4], ["remind", 5], ["reminder", 5], ["reminders", 5], ["note", 2], ["notes", 2], ["don t forget", 5], ["rappelle moi", 7], ["rappelle toi", 7], ["rappel", 4], ["rappels", 4], ["memoire", 4], ["souviens", 4], ["souviens toi", 7], ["note que", 5], ["what do you remember", 9], ["qu est ce que tu te rappelles", 9], ["retiens", 5]]);
  def("notify", [["test notification", 8], ["send notification", 8], ["notification", 4], ["notifications", 4], ["push", 3], ["send me a test", 7], ["test email", 7], ["email test", 7], ["send me an email", 6], ["send a test", 7], ["test the notification", 8], ["test alert", 7], ["email demo", 7], ["buzz", 3], ["alert", 3], ["alerts", 3], ["ping my phone", 7], ["notifie moi", 7], ["envoie un test", 7], ["courriel de test", 7], ["alerte", 4], ["alertes", 4], ["notification demo", 8], ["notification et courriel", 8]]);
  def("followup", [["follow up", 5], ["followup", 5], ["chase", 3], ["nudge", 3], ["relance", 5], ["relancer", 5], ["relances", 5]]);
  def("review", [["review", 4], ["reviews", 4], ["avis", 4], ["reply to review", 7], ["reply to this review", 8], ["reponds a cet avis", 8]]);
  var ORDER = Object.keys(I);
  var FAQ_SET = { hours: 1, prices: 1, place: 1, parking: 1, pay: 1, gift: 1, kids: 1, walkin: 1, newclient: 1, patch: 1, stylists: 1, contact: 1 };
  var LABEL = {
    caps: ["what I can do", "ce que je peux faire"], who: ["who I am", "qui je suis"], guide: ["connect your tools", "connecter tes outils"], conn_name: ["connect a tool", "connecter un outil"], status: ["what's connected", "ce qui est connecté"], skills: ["my skills", "mes compétences"], hours: ["opening hours", "heures d'ouverture"], prices: ["services and prices", "services et prix"], trial: ["the 7-day trial", "l'essai de 7 jours"], book: ["book an appointment", "prendre rendez-vous"], avail: ["availability", "disponibilités"], cancel: ["cancel or move", "annuler ou déplacer"], place: ["where we are", "où on est"], parking: ["parking", "stationnement"], pay: ["payments", "paiements"], gift: ["gift cards", "cartes cadeaux"], kids: ["kids' cuts", "coupes pour enfants"], walkin: ["walk-ins", "sans rendez-vous"], newclient: ["first visit", "première visite"], patch: ["patch test", "test d'allergie"], stylists: ["the team", "l'équipe"], contact: ["contact details", "coordonnées"], human: ["a human", "une personne"], leavemsg: ["leave a message", "laisser un message"], greet: ["hello", "bonjour"], thanks: ["thanks", "merci"], bye: ["goodbye", "au revoir"], howareyou: ["how are you", "comment ça va"], joke: ["a joke", "une blague"], praise: ["a compliment", "un compliment"], negative: ["a problem", "un problème"], lang: ["language", "langue"], cal: ["check the calendar", "voir le calendrier"], leads: ["client list", "liste de clients"], dash: ["dashboard", "tableau de bord"], invoice: ["invoice", "facture"], mem: ["reminders and memory", "rappels et mémoire"], notify: ["notification demo", "démo de notification"], followup: ["follow-up", "relance"], review: ["review reply", "réponse à un avis"], booking: ["your booking details", "tes détails de réservation"], fallback: ["not sure, offering options", "pas certain, je propose des options"], didyoumean: ["not sure, asking what you meant", "pas certain, je demande ce que tu voulais dire"], empty: ["a nudge", "un coup de pouce"], memadd: ["note / reminder", "note / rappel"]
  };

  function classify(text) {
    var tk = toks(text), res = [];
    if (!tk.length) return res;
    ORDER.forEach(function (id) {
      var best = 0;
      I[id].forEach(function (p) {
        var ph = p[0], s = phraseScore(tk, ph);
        if (!s) return;
        var w = p[1] * s;
        // a short message that is mostly the phrase gets a small bonus
        if (ph.split(" ").length >= tk.length) w += 0.5;
        if (w > best) best = w;
      });
      if (best > 0) res.push({ id: id, score: best });
    });
    res.sort(function (a, b) { return b.score - a.score; });
    return res;
  }

  /* ---------- French → English for the booking engine ---------- */
  function frToEn(text) {
    var s = String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    var rep = [
      [/\blundi\b/gi, "monday"], [/\bmardi\b/gi, "tuesday"], [/\bmercredi\b/gi, "wednesday"], [/\bjeudi\b/gi, "thursday"], [/\bvendredi\b/gi, "friday"], [/\bsamedi\b/gi, "saturday"], [/\bdimanche\b/gi, "sunday"],
      [/\bdemain\b/gi, "tomorrow"], [/\baujourd'?\s?hui\b/gi, "today"], [/\bfin de semaine\b/gi, "weekend"],
      [/\bje m'?appelle\b/gi, "my name is"], [/\bmon nom est\b/gi, "my name is"], [/\bmoi c'?est\b/gi, "my name is"],
      [/\bcoupe (?:pour )?(?:femme|dame)s?\b|\bcoiffure femme\b/gi, "women's cut"], [/\bcoupe (?:pour )?(?:homme|monsieur|messieurs)s?\b/gi, "men's cut"],
      [/\bbrushing\b/gi, "blowout"], [/\bcoloration\b|\bteinture\b|\bcouleur\b|\bracines\b/gi, "color"], [/\bmeches\b|\bbalayage\b/gi, "highlights"], [/\bsoin\b/gi, "treatment"],
      [/\brendez-?\s?vous\b|\brdv\b/gi, "appointment"], [/\breserver\b|\breservation\b/gi, "book"],
      [/\bapres[- ]midi\b/gi, "afternoon"], [/\bmatin\b/gi, "morning"], [/\bsoir\b/gi, "evening"], [/\bmidi\b/gi, "noon"],
      [/\bpas de souci\b|\bpas de probleme\b/gi, "ok"]
    ];
    rep.forEach(function (r) { s = s.replace(r[0], r[1]); });
    // 14h, 14 h 30, 9h30, 9:30
    s = s.replace(/\b(\d{1,2})\s?h\s?(\d{2})?\b/gi, function (m, h, mi) {
      h = +h; var ap = "am";
      if (h === 12) ap = "pm"; else if (h >= 13) { ap = "pm"; h -= 12; } else if (h >= 1 && h <= 8) ap = "pm";
      return h + ":" + (mi || "00") + " " + ap;
    });
    return s;
  }
  function toAgent(text, lang) { return lang === "fr" ? frToEn(text) : text; }

  /* ---------- content ---------- */
  var DAYS_FR = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
  var DAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var SVC_FR = { "cut-women": ["Coupe et coiffure femme", "65 $", "45 min"], "cut-men": ["Coupe homme", "40 $", "30 min"], blowout: ["Brushing", "45 $", "30 min"], color: ["Couleur (un seul procédé)", "dès 120 $", "90–120 min"], highlights: ["Mèches ou balayage", "dès 160 $", "environ 2 h"], treatment: ["Soin profond", "35 $", "20 min, souvent ajouté à une coupe"] };
  var SVC_KW = { "cut-women": ["women", "womens", "woman", "ladies", "femme", "dame"], "cut-men": ["men", "mens", "man", "barber", "homme", "monsieur", "messieurs"], blowout: ["blowout", "blow", "brushing", "blowdry"], color: ["color", "colour", "dye", "roots", "couleur", "coloration", "teinture", "racines"], highlights: ["highlights", "highlight", "balayage", "foils", "meches", "babylights"], treatment: ["treatment", "conditioning", "mask", "olaplex", "soin", "masque"] };

  function svcList(kb) {
    return kb.services.map(function (s) {
      if (HPL.chatLang === "fr") { var f = SVC_FR[s.id]; return "• " + f[0] + " — " + f[1] + " (" + f[2] + ")"; }
      return "• " + s.name + " — " + s.price + " (" + s.duration + ")";
    }).join("\n");
  }
  function findSvc(kb, text) {
    var tk = toks(text), hit = null;
    var isCut = tk.some(function (w) { return /^(cut|haircut|trim|coupe)$/.test(w); });
    Object.keys(SVC_KW).forEach(function (id) { SVC_KW[id].forEach(function (k) { if (tk.indexOf(k) !== -1 && !hit) hit = id; }); });
    if (hit === "cut-women" || hit === "cut-men") return isCut || hit ? kb.services.filter(function (s) { return s.id === hit; })[0] : null;
    if (hit) return kb.services.filter(function (s) { return s.id === hit; })[0];
    return null;
  }
  function svcLine(s) {
    if (HPL.chatLang === "fr") { var f = SVC_FR[s.id]; return f[0] + " : " + f[1] + ", " + f[2] + "."; }
    return s.name + ": " + s.price + ", " + s.duration + ".";
  }

  function capsChips() {
    return [
      { label: T("📅 Book an appointment", "📅 Prendre rendez-vous"), cmd: "Book an appointment" },
      { label: T("🔎 Check availability", "🔎 Voir les disponibilités"), cmd: "Check availability" },
      { label: T("📋 Client list + CSV", "📋 Liste de clients + CSV"), cmd: "Show my client list" },
      { label: T("🧠 Reminders & memory", "🧠 Rappels et mémoire"), cmd: "Remind me to call the supplier tomorrow at 9am" },
      { label: T("📈 Dashboard", "📈 Tableau de bord"), cmd: "Show my dashboard" },
      { label: T("🧾 Invoice", "🧾 Facture"), cmd: "Invoice Alex for a men's cut" },
      { label: T("🔔 Notification + email demo", "🔔 Notification + courriel (démo)"), cmd: "Send a test notification" },
      { label: T("🔌 Connect your tools", "🔌 Connecter tes outils"), cmd: "Connect your tools" }
    ];
  }
  function chip(label, cmd) { return { label: label, cmd: cmd || label }; }
  var CHIP_FR = {
    "Check my calendar": "Voir le calendrier", "Show my dashboard": "Montre mon tableau de bord", "Check my leads sheet": "Voir la liste de clients", "Follow up with my leads": "Relancer mes clients", "Invoice Alex for a men's cut": "Facture pour Alex (coupe homme)", "What do you remember?": "Qu'est-ce que tu te rappelles ?", "Remind me to call the supplier tomorrow 9am": "Rappelle-moi d'appeler le fournisseur demain 9 h", "Remember that Mrs. Lee is allergic to ammonia dyes": "Retiens : Mme Lee est allergique à l'ammoniaque", "Book an appointment": "Prendre rendez-vous", "Hours": "Heures d'ouverture", "Services & prices": "Services et prix", "Leave a message": "Laisser un message", "That's all": "C'est tout", "Women's cut and style": "Coupe femme", "Men's cut": "Coupe homme", "Book me a women's cut Thursday 2pm": "Réserve-moi une coupe jeudi 14 h", "Send a test notification": "Envoyer une notification de test", "Connect my Gmail": "Connecter mon Gmail", "Show my dashboard ": "Montre mon tableau de bord", "Check calendar": "Voir le calendrier", "See all services": "Tous les services", "See all": "Tout voir", "Try again": "Réessayer"
  };
  function localizeChips(list) {
    return (list || []).map(function (c) {
      if (typeof c !== "string") return c;
      if (HPL.chatLang === "fr" && CHIP_FR[c]) return { label: CHIP_FR[c], cmd: c };
      return c;
    });
  }
  function msgChip() { return chip(T("💬 Leave a message for Maya", "💬 Laisser un message à Maya"), "Leave a message for Maya"); }
  function connectChip() { return chip(T("🔌 Connect your tools", "🔌 Connecter tes outils"), "Connect your tools"); }
  function mini() { return [chip(T("📅 Book", "📅 Réserver"), "Book an appointment"), chip(T("🔎 Availability", "🔎 Disponibilités"), "Check availability"), chip(T("🕒 Hours", "🕒 Heures"), "What are your hours?"), chip(T("💲 Prices", "💲 Prix"), "What are your prices?")]; }

  var DEMO_NOTE_EN = "Everything above works in this demo with sample or shared data. Your own Google Calendar, Gmail, Sheets, Stripe/Square and SMS are not connected yet.";

  function capsAnswer(intro) {
    var txt = (intro ? intro + "\n\n" : "") + T(
      "Hi, I'm the Harbor & Pine agent 👋 I don't just chat, I do things. Here's what I can do for you right now:\n\n📅 Book an appointment\n🔎 Check availability\n📋 Show the client list + CSV export\n🧠 Remember things and set reminders\n📈 Build your dashboard\n🧾 Write an invoice\n🔔 Send a test notification + email\n\nTap a button below to see it work. Heads-up: this is a demo. Your own Google Calendar, Gmail, Sheets, Stripe/Square and SMS are not connected yet. Tap “Connect your tools” to see how it works.",
      "Salut, je suis l'agent de Harbor & Pine 👋 Je ne fais pas que jaser, je fais des choses. Voici ce que je peux faire pour toi tout de suite :\n\n📅 Prendre un rendez-vous\n🔎 Voir les disponibilités\n📋 Montrer la liste de clients + export CSV\n🧠 Retenir des choses et programmer des rappels\n📈 Construire ton tableau de bord\n🧾 Écrire une facture\n🔔 Envoyer une notification + un courriel de test\n\nTouche un bouton ci-dessous pour me voir à l'œuvre. À savoir : c'est une démo. Ton propre Google Agenda, Gmail, Sheets, Stripe/Square et SMS ne sont pas encore connectés. Touche « Connecter tes outils » pour voir comment ça se passe."
    );
    return { text: txt, chips: capsChips(), intent: "caps", point: true };
  }

  var FAQ = {
    hours: function (kb) {
      var d = new Date().getDay(), hrs = kb.hours.days[DAYS_EN[d].toLowerCase()];
      var open = /closed/i.test(hrs) ? null : hrs;
      return { text: T(kb.hours.summary + " Today (" + DAYS_EN[d] + "): " + (open ? open.replace(/\.$/, "") : "closed") + ". Want me to find you a time?", "On est ouvert du mardi au vendredi de 9 h à 19 h, et le samedi de 9 h à 16 h. Fermé le dimanche et le lundi. Aujourd'hui (" + DAYS_FR[d] + ") : " + (open ? (d === 6 ? "9 h à 16 h" : "9 h à 19 h") : "fermé") + ". Je te trouve une plage ?"), chips: [chip(T("🔎 Check availability", "🔎 Voir les disponibilités"), "Check availability"), chip(T("📅 Book", "📅 Réserver"), "Book an appointment")] };
    },
    place: function (kb) { return { text: T("We're at 88 Harbor Street, Portland, ME 04101. (An example address: Harbor & Pine is a fictional salon used for this demo.) " + kb.policies.parking, "On est au 88 Harbor Street, Portland, ME 04101. (Une adresse d'exemple : Harbor & Pine est un salon fictif utilisé pour cette démo.) Deux places de stationnement pour les clients à l'arrière, côté Harbor Street. Le stationnement dans la rue est habituellement facile après 10 h."), chips: mini() }; },
    parking: function () { return { text: T("Two client spots are behind the shop, off Harbor Street. Street parking is usually easy after 10 a.m.", "Il y a deux places pour les clients à l'arrière, côté Harbor Street. Le stationnement dans la rue est habituellement facile après 10 h."), chips: mini() }; },
    pay: function () { return { text: T("At the shop we take cash, most cards and Apple Pay. Tips are optional.\nPaying online by link isn't connected in this demo: that needs your own Stripe or Square account. I can show you how to connect it.", "Au salon, on accepte l'argent comptant, la plupart des cartes et Apple Pay. Les pourboires sont facultatifs.\nLe paiement en ligne par lien n'est pas branché dans cette démo : il faut ton propre compte Stripe ou Square. Je peux te montrer comment le connecter."), chips: [chip(T("💳 Connect Stripe / Square", "💳 Connecter Stripe / Square"), "Connect Stripe"), chip(T("🧾 See an invoice", "🧾 Voir une facture"), "Invoice Alex for a men's cut")].concat(mini().slice(0, 2)) }; },
    gift: function () { return { text: T("Yes! Gift cards start at $40, at the desk or by phone at (207) 555-0148. (Example number: this is a fictional salon.)", "Oui ! Les cartes cadeaux commencent à 40 $, au comptoir ou par téléphone au (207) 555-0148. (Numéro d'exemple : c'est un salon fictif.)"), chips: mini() }; },
    kids: function () { return { text: T("Yes, we cut children's hair on Saturday mornings (ages 6 and up): $30, about 20 minutes. Want me to look for a Saturday morning?", "Oui, on coupe les cheveux des enfants le samedi matin (6 ans et plus) : 30 $, environ 20 minutes. Je cherche un samedi matin ?"), chips: [chip(T("🔎 Check availability", "🔎 Voir les disponibilités"), "Check availability saturday"), chip(T("📅 Book", "📅 Réserver"), "Book an appointment")] }; },
    walkin: function () { return { text: T("We keep two slots each morning for short cuts if you walk in. Color and highlights need a booking so we can give you the full time.", "On garde deux plages chaque matin pour les coupes courtes sans rendez-vous. La couleur et les mèches demandent une réservation pour qu'on ait tout le temps nécessaire."), chips: mini() }; },
    newclient: function () { return { text: T("Come a few minutes early, with dry hair if it's a cut only. For color we do a quick consult first, and a photo of a color you like helps.", "Arrive quelques minutes d'avance, les cheveux secs si c'est juste une coupe. Pour la couleur, on fait d'abord une courte consultation, et une photo d'une couleur que tu aimes aide beaucoup."), chips: mini() }; },
    patch: function () { return { text: T("For a first-time color client we recommend a patch test at least 48 hours before the appointment. We can book the test and the color together.", "Pour une première couleur, on recommande un test d'allergie au moins 48 heures avant le rendez-vous. On peut réserver le test et la couleur ensemble."), chips: mini() }; },
    stylists: function (kb) { return { text: T("The team: Maya (owner, color and cuts), Jonas (cuts and blowouts) and Priya (color specialist). You can ask for one when you book.", "L'équipe : Maya (propriétaire, couleur et coupes), Jonas (coupes et brushings) et Priya (spécialiste de la couleur). Tu peux en demander une en réservant."), chips: mini() }; },
    contact: function (kb) { return { text: T("Shop phone: " + kb.phone + " · Email: " + kb.email + " (example details, this is a fictional salon). I can usually do it faster than a phone call, though: bookings, hours and prices are right here.", "Téléphone du salon : " + kb.phone + " · Courriel : " + kb.email + " (coordonnées d'exemple, c'est un salon fictif). En général je vais plus vite qu'un appel : réservations, heures et prix sont ici."), chips: mini() }; },
    prices: function (kb, text) {
      var s = findSvc(kb, text);
      if (s && !/\b(all|list|tout|tous)\b/.test(nz(text))) {
        return { text: T("Yes, we do that. " + svcLine(s) + " Want me to look for a time?", "Oui, on fait ça. " + svcLine(s) + " Je te trouve une plage ?"), chips: [chip(T("🔎 Check availability", "🔎 Voir les disponibilités"), "Check availability"), chip(T("📅 Book it", "📅 Réserver"), "Book " + s.name), chip(T("All services", "Tous les services"), "What are your prices?")] };
      }
      return { text: T("Here's what we offer:\n", "Voici ce qu'on offre :\n") + svcList(kb) + T("\nChildren's cuts (Saturday mornings, 6+): $30. Tell me which one and I'll find you a time.", "\nCoupes enfants (samedi matin, 6 ans et plus) : 30 $. Dis-moi laquelle et je te trouve une plage."), chips: [chip(T("🔎 Check availability", "🔎 Voir les disponibilités"), "Check availability"), chip(T("📅 Book an appointment", "📅 Prendre rendez-vous"), "Book an appointment"), chip(T("🕒 Hours", "🕒 Heures"), "What are your hours?")] };
    }
  };

  function trialAnswer() {
    return { text: T("This page is a demo of an agent that Patrick Lemieux builds for small businesses. The 7-day trial costs you nothing, and you see prices only after you've tried it: $100 USD to keep the agent, $400 USD with a week of follow-up, or $35 USD for one single job. During the trial Patrick's team does the real hookup with your accounts.", "Cette page est une démo d'un agent que Patrick Lemieux construit pour les petites entreprises. L'essai de 7 jours ne te coûte rien, et les prix ne s'affichent qu'après que tu l'aies essayé : 100 $ US pour garder l'agent, 400 $ US avec une semaine de suivi, ou 35 $ US pour une seule tâche. Pendant l'essai, l'équipe de Patrick fait le vrai branchement avec tes comptes."),
      chips: [chip(T("🔌 Connect your tools", "🔌 Connecter tes outils"), "Connect your tools"), chip(T("What can you do?", "Tu peux faire quoi ?"), "What can you do?")], actions: [{ label: T("Start my 7-day trial →", "Démarrer mon essai de 7 jours →"), href: root.Guide.trialHref() }, { label: T("📞 Book a setup call", "📞 Réserver un appel de mise en route"), href: root.Guide.callHref("") }], intent: "trial" };
  }

  function whoAnswer() {
    var a = capsAnswer(T("I'm the Harbor & Pine agent: software, not a person. Maya is the human owner, and “petit Pat” is my little mascot on screen. This demo was built by Patrick Lemieux (AHat4Pat).", "Je suis l'agent de Harbor & Pine : un logiciel, pas une personne. Maya est la propriétaire (humaine), et « petit Pat » est ma petite mascotte à l'écran. Cette démo a été construite par Patrick Lemieux (AHat4Pat)."));
    a.intent = "who"; return a;
  }

  function statusAnswer() {
    return { text: T("Honest answer: I work with built-in demo tools (a shared demo calendar, a client list, reminders in your browser, dashboard, invoice, and a test email and phone alert that go to the demo owner, not to you). None of your own accounts are connected. Here's where things stand:", "Réponse honnête : je travaille avec des outils de démo intégrés (un calendrier de démo partagé, une liste de clients, des rappels dans ton navigateur, un tableau de bord, une facture, et un courriel et une alerte de test qui vont au propriétaire de la démo, pas à toi). Aucun de tes propres comptes n'est branché. Voici où on en est :"), widget: root.Commands.statusWidget(), chips: [connectChip(), chip(T("What can you do?", "Tu peux faire quoi ?"), "What can you do?")], intent: "status" };
  }

  function skillsAnswer() {
    return { text: T("My skills:\n📅 Booking: books clients with no double-booking\n🧠 Memory & reminders\n📞 Lead follow-up: drafts a nudge for each lead\n⭐ Review replies\n🧾 Invoices\n📈 Daily report: a live dashboard\n\nTap one to try it. In “Pick your skills” on this page you choose the ones you want for your trial. Plugins and connectors (Google Calendar, Gmail, Sheets, Stripe, SMS) are not connected here: see “Connect your tools”.", "Mes compétences :\n📅 Réservation : prend les rendez-vous sans double réservation\n🧠 Mémoire et rappels\n📞 Relance : rédige un petit mot pour chaque contact\n⭐ Réponses aux avis\n🧾 Factures\n📈 Rapport du jour : un tableau de bord en direct\n\nTouche-en une pour l'essayer. Dans « Choisis tes compétences » sur cette page, tu choisis celles que tu veux pour ton essai. Les plugiciels et connecteurs (Google Agenda, Gmail, Sheets, Stripe, SMS) ne sont pas branchés ici : voir « Connecter tes outils »."),
      chips: [chip(T("📅 Booking", "📅 Réservation"), "Book an appointment"), chip(T("🧠 Memory", "🧠 Mémoire"), "Remind me to call the supplier tomorrow at 9am"), chip(T("📞 Follow-up", "📞 Relance"), "Follow up with my leads"), chip(T("⭐ Review reply", "⭐ Réponse à un avis"), "Reply to this review: Loved my balayage, Priya is amazing!"), chip(T("🧾 Invoice", "🧾 Facture"), "Invoice Alex for a men's cut"), chip(T("📈 Report", "📈 Rapport"), "Show my dashboard"), connectChip()], intent: "skills" };
  }

  function guideAnswer(text, ctx) {
    var G = root.Guide, it = G.findByText(text);
    if (it) {
      G.open(it.id);
      return { text: T(G.name(it.id) + " — here are the steps. Tick each one when you've done it (your progress is saved on this device). Nothing is connected until you do this, and the real hookup is done with you during the 7-day trial.", G.name(it.id) + " — voici les étapes. Coche chacune quand c'est fait (ta progression est gardée sur cet appareil). Rien n'est connecté tant que tu ne le fais pas, et le vrai branchement se fait avec toi pendant l'essai de 7 jours."), widget: G.chatWidget(it.id), chips: G.items.filter(function (x) { return x.id !== it.id; }).slice(0, 4).map(function (x) { return chip(x.icon + " " + G.name(x.id), "Connect " + x.words[0]); }), intent: "guide", gid: it.id };
    }
    var chips = G.items.map(function (x) { return chip(x.icon + " " + G.name(x.id), "Connect " + x.words[0]); });
    return { text: T("Happy to guide you. Nothing is connected right now: you set up each tool yourself, one short checklist at a time (" + G.nConnected() + " of " + G.items.length + " done in this demo). Pick one:\n• what account it needs\n• what access it gets\n• the steps\nDuring the 7-day trial, Patrick's team does the real hookup with you.", "Avec plaisir. Rien n'est connecté pour l'instant : tu configures chaque outil toi-même, une petite liste à la fois (" + G.nConnected() + " sur " + G.items.length + " faits dans cette démo). Choisis-en un :\n• le compte qu'il faut\n• l'accès qu'il obtient\n• les étapes\nPendant l'essai de 7 jours, l'équipe de Patrick fait le vrai branchement avec toi."), chips: chips, actions: [{ label: T("Start my 7-day trial →", "Démarrer mon essai de 7 jours →"), href: G.trialHref() }, { label: T("📞 Book a setup call", "📞 Réserver un appel de mise en route"), href: G.callHref("") }], intent: "guide", gid: "all" };
  }

  function humanAnswer() {
    return { text: T("Of course. I'm software, and Maya is the human owner. But I can often save you the wait: I can book you in, check availability, answer questions on hours, prices, location and payments, and more. Tap one, or tap “Leave a message for Maya” and I'll pass it on.", "Bien sûr. Je suis un logiciel, et Maya est la propriétaire (humaine). Mais je peux souvent t'éviter l'attente : je peux te réserver, voir les disponibilités, répondre sur les heures, les prix, l'adresse et les paiements, et plus. Touche un bouton, ou touche « Laisser un message à Maya » et je le lui transmets."), chips: mini().concat([msgChip()]), intent: "human", offered: "msg" };
  }

  function cancelAnswer(ctx) {
    return { text: T("Moving or cancelling: please give at least 24 hours' notice (a late cancel can be charged 50%). In this demo I can't edit an existing appointment myself; once your own Google Calendar is connected I'd do it for you. Right now I can book you a new time, or pass a note to the desk with your name and the day.", "Pour déplacer ou annuler : merci de prévenir au moins 24 heures à l'avance (une annulation tardive peut être facturée à 50 %). Dans cette démo, je ne peux pas modifier moi-même un rendez-vous existant; une fois ton propre Google Agenda connecté, je le ferais pour toi. Pour l'instant, je peux te réserver une nouvelle plage, ou transmettre une note au comptoir avec ton nom et le jour."), chips: [chip(T("📅 Book a new time", "📅 Réserver une nouvelle plage"), "Book an appointment"), chip(T("📝 Pass a note to the desk", "📝 Transmettre une note au comptoir"), "Pass a note about cancelling"), connectChip()], intent: "cancel" };
  }

  function smalltalk(kind, text) {
    if (kind === "greet") return { text: T("Hi! 👋 I'm the Harbor & Pine agent. Ask me anything, or tap a button:", "Salut ! 👋 Je suis l'agent de Harbor & Pine. Pose-moi une question, ou touche un bouton :"), chips: capsChips().slice(0, 4).concat([chip(T("What can you do?", "Tu peux faire quoi ?"), "What can you do?")]), intent: "greet", point: true };
    if (kind === "thanks") return { text: T("You're welcome! 😊 Anything else? I can book, check availability, or show you around.", "Avec plaisir ! 😊 Autre chose ? Je peux réserver, voir les disponibilités, ou te faire visiter."), chips: mini().concat([connectChip()]), intent: "thanks" };
    if (kind === "bye") return { text: T("Thanks for stopping by! Whenever you're ready, the 7-day trial is one tap away. 👋", "Merci de ta visite ! Quand tu veux, l'essai de 7 jours est à un clic. 👋"), chips: [connectChip()], actions: [{ label: T("Start my 7-day trial →", "Démarrer mon essai de 7 jours →"), href: root.Guide.trialHref() }], intent: "bye" };
    if (kind === "howareyou") return { text: T("Doing great, thanks for asking! 😄 Ready to work. What should we try first?", "Super bien, merci de demander ! 😄 Prêt à travailler. On essaie quoi en premier ?"), chips: capsChips().slice(0, 4), intent: "howareyou" };
    if (kind === "joke") return { text: T("Why did the hairdresser win the race? She knew all the short cuts. 😄 Now, what can I do for you?", "Pourquoi la coiffeuse a gagné la course ? Elle connaissait tous les raccourcis (les coupes courtes). 😄 Maintenant, qu'est-ce que je peux faire pour toi ?"), chips: capsChips().slice(0, 4), intent: "joke" };
    if (kind === "praise") return { text: T("Aww, thank you! 🎧 Petit Pat and I love hearing that. Want to see the best part? Try a booking, then open the dashboard.", "Oh, merci ! 🎧 Petit Pat et moi on adore ça. Tu veux voir le meilleur ? Essaie une réservation, puis ouvre le tableau de bord."), chips: [chip(T("📅 Book an appointment", "📅 Prendre rendez-vous"), "Book an appointment"), chip(T("📈 Dashboard", "📈 Tableau de bord"), "Show my dashboard"), connectChip()], intent: "praise" };
    if (kind === "negative") return { text: T("Sorry about that! Tell me what you tried and I'll fix it or try another way. Here's what works right now:", "Désolé pour ça ! Dis-moi ce que tu as essayé et je corrige ou j'essaie autrement. Voici ce qui fonctionne en ce moment :"), chips: capsChips().slice(0, 5).concat([chip(T("💬 Report a problem", "💬 Signaler un problème"), "Leave a message about a problem")]), intent: "negative" };
    return null;
  }

  /* ---------- availability (reads the calendar) ---------- */
  var OPEN = { 2: [9, 19], 3: [9, 19], 4: [9, 19], 5: [9, 19], 6: [9, 16] };
  function availability(text, ctx) {
    var kb = ctx.kb, fr = HPL.chatLang === "fr";
    var want = null, tk = toks(frToEn(text));
    var dn = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
    tk.forEach(function (w) { if (dn[w] !== undefined) want = dn[w]; });
    return C().calendar.list().then(function (evs) {
      var now = new Date(), days = [], loc = fr ? "fr-CA" : "en-US";
      for (var off = 0; off < 7 && days.length < 5; off++) {
        var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + off);
        var hrs = OPEN[d.getDay()]; if (!hrs) continue;
        if (want !== null && d.getDay() !== want) continue;
        var free = [];
        for (var h = hrs[0]; h <= hrs[1] - 1; h++) {
          var st = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, 0), en = new Date(st.getTime() + 45 * 60000);
          if (st.getTime() < now.getTime() + 30 * 60000) continue;
          var busy = evs.some(function (e) { return C().fromWall(e.start) < en && C().fromWall(e.end) > st; });
          if (!busy) free.push(h);
        }
        var word = off === 0 ? "today" : off === 1 ? "tomorrow" : DAYS_EN[d.getDay()].toLowerCase();
        days.push({ date: d, off: off, free: free, word: word });
      }
      var w = document.createElement("div"); w.className = "widget avail";
      var tt = document.createElement("div"); tt.className = "wtitle"; tt.textContent = T("🔎 Free times ", "🔎 Plages libres ");
      var bd = document.createElement("span"); bd.className = "badge demo"; bd.textContent = T("read from the demo calendar", "lues dans le calendrier de démo"); tt.appendChild(bd); w.appendChild(tt);
      var any = false;
      days.forEach(function (dy) {
        var row = document.createElement("div"); row.className = "av-day";
        var lab = document.createElement("b"); lab.textContent = dy.date.toLocaleDateString(loc, { weekday: "long", month: "short", day: "numeric" }); row.appendChild(lab);
        var box = document.createElement("div"); box.className = "av-slots";
        if (!dy.free.length) { var none = document.createElement("span"); none.className = "muted"; none.textContent = T("fully booked", "complet"); box.appendChild(none); }
        dy.free.slice(0, 8).forEach(function (h) {
          any = true;
          var b = document.createElement("button"); b.type = "button"; b.className = "slot";
          var ap = h >= 12 ? "pm" : "am", hh = h > 12 ? h - 12 : h;
          b.textContent = fr ? h + " h" : hh + " " + ap;
          b.addEventListener("click", function () { ctx.send("Book an appointment " + dy.word + " at " + hh + ":00 " + ap, dy.date.toLocaleDateString(loc, { weekday: "short" }) + " " + (fr ? h + " h" : hh + " " + ap), HPL.chatLang); });
          box.appendChild(b);
        });
        row.appendChild(box); w.appendChild(row);
      });
      if (!days.length) { var p = document.createElement("p"); p.className = "muted"; p.textContent = T("No open day in the next week for that request.", "Aucun jour d'ouverture dans la prochaine semaine pour cette demande."); w.appendChild(p); }
      var n = document.createElement("p"); n.className = "muted small"; n.textContent = T("Tap a time to start a booking. Times already booked in this demo calendar are left out.", "Touche une heure pour commencer une réservation. Les heures déjà prises dans le calendrier de démo sont exclues."); w.appendChild(n);
      return { text: any ? T("I just read the demo calendar. Here's what's free:", "Je viens de lire le calendrier de démo. Voici ce qui est libre :") : T("I just read the demo calendar. Nothing is free for that request:", "Je viens de lire le calendrier de démo. Rien n'est libre pour cette demande :"), widget: w, chips: [chip(T("📅 Book an appointment", "📅 Prendre rendez-vous"), "Book an appointment"), connectChip()], intent: "avail" };
    });
  }

  /* ---------- notification + email demo ---------- */
  function notifyDemo() {
    var Cn = C(), fr = HPL.chatLang === "fr";
    var id = "T-" + Cn.rid();
    var emailP;
    function race(p) { return Promise.race([p, new Promise(function (res) { setTimeout(function () { res({ pending: true }); }, 7000); })]); }
    var pushP = Cn.push.send(T("Test from the Harbor & Pine demo", "Test depuis la démo Harbor & Pine"), "Test " + id + " — " + new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }));
    emailP = Cn.email.send("Demo test " + id, { reference: id, note: "Test button pressed by a visitor on the Harbor & Pine demo page." });
    return Promise.all([pushP, race(emailP)]).then(function (r) {
      if ((r[0].skipped && r[1].skipped) || (r[0].error && /rate limit/.test(r[0].error) && r[1].error && /rate limit/.test(r[1].error))) {
        return { text: T("I paused the test: this demo allows 4 alerts per hour so the demo owner's phone and inbox don't get flooded. Try again a bit later. Nothing was lost.", "J'ai mis le test en pause : cette démo permet 4 alertes par heure pour ne pas inonder le téléphone et la boîte du propriétaire de la démo. Réessaie un peu plus tard. Rien n'est perdu."), chips: [connectChip(), chip(T("📅 Book an appointment", "📅 Prendre rendez-vous"), "Book an appointment")], intent: "notify" };
      }
      var pushT = r[0].ok ? T("🔔 Phone notification to the demo owner: delivered ✓", "🔔 Notification sur le téléphone du propriétaire de la démo : livrée ✓") : T("🔔 Phone notification: not sent (" + (r[0].error || "limit reached") + ")", "🔔 Notification : non envoyée (" + (r[0].error || "limite atteinte") + ")");
      var okE = T("✉️ Email to the demo owner: sent ✓", "✉️ Courriel au propriétaire de la démo : envoyé ✓");
      var waitE = T("✉️ Email to the demo owner: sending… (a few seconds)", "✉️ Courriel au propriétaire de la démo : envoi… (quelques secondes)");
      var koE = T("✉️ Email to the demo owner: not sent (", "✉️ Courriel au propriétaire de la démo : non envoyé (");
      var emailT = r[1].pending ? waitE : (r[1].ok ? okE : koE + (r[1].error || "") + ")");
      var res = { text: T("Done. Here's what happened:\n", "C'est fait. Voici ce qui s'est passé :\n") + pushT + "\n" + emailT + T("\n\nℹ️ These go to the demo owner (Patrick's team), not to you. In your trial they would reach your own phone and your own inbox once connected.", "\n\nℹ️ Ils vont au propriétaire de la démo (l'équipe de Patrick), pas à toi. Pendant ton essai, ils arriveraient sur ton propre téléphone et dans ta propre boîte de réception une fois connectés."), chips: [connectChip(), chip(T("📅 Book an appointment", "📅 Prendre rendez-vous"), "Book an appointment")], intent: "notify" };
      if (r[1].pending) res.late = { from: waitE, promise: emailP.then(function (x) { return x.ok ? okE : koE + (x.error || "") + ")"; }) };
      return res;
    });
  }

  /* ---------- delegating to the action engine ---------- */
  var FR_LEAD = {
    cal: ["Voilà ce que je lis dans le calendrier de démo :", "I just read the demo calendar:"],
    leads: ["J'ai ouvert la liste de clients de la démo (nouveau contact = nouvelle ligne) :", "I opened the demo client list:"],
    dash: ["Voici ton tableau de bord, construit à l'instant avec le calendrier et la liste de la démo :", "Here's your dashboard, built just now from the demo calendar and list:"],
    invoice: ["Facture créée :", "Invoice created:"],
    mem: ["Voici ce que j'ai en mémoire :", "Here's what I have in memory:"],
    memadd: ["C'est noté ✅ Je le garde dans ce navigateur et je te le rappelle au bon moment.", "Done ✅ I'll keep it in this browser and flag it when it's due."],
    followup: ["J'ai lu la liste et rédigé une relance pour chaque contact (brouillons, rien d'envoyé) :", "I read the list and drafted a follow-up for each contact (drafts, nothing sent):"],
    review: ["J'ai rédigé une réponse publique (brouillon, rien de publié) :", "Drafted a public reply (draft, nothing posted):"]
  };
  function viaCommands(kind, text, canonical, ctx) {
    var p = root.Commands.handle(text, ctx);
    if (!p) p = root.Commands.handle(canonical, ctx);
    if (!p) return null;
    return p.then(function (res) {
      res = res || {};
      res.intent = kind;
      if (HPL.chatLang === "fr" && FR_LEAD[kind] && res.text) {
        if (kind === "mem" || kind === "memadd") res.text = /^(Done|Got it)/.test(res.text) ? FR_LEAD.memadd[0] : (/don't have anything/.test(res.text) ? "Je n'ai encore rien là-dessus. Dis-moi : « retiens que … »." : FR_LEAD.mem[0]);
        else if (kind === "invoice") res.text = FR_LEAD.invoice[0] + res.text.replace(/^Invoice created for /, " pour ").replace(/ — .*/, "");
        else res.text = FR_LEAD[kind][0];
      }
      if (!res.chips || !res.chips.length) res.chips = mini();
      return res;
    });
  }

  /* ---------- state ---------- */
  var S = { misses: 0, offered: null, lastIntent: null, lastLang: null };

  function agentReply(text, ctx, lang) {
    var t = toAgent(text, lang);
    return ctx.agent.reply(t).then(function (res) { if (!res.intent) res.intent = ctx.agent.booking && ctx.agent.booking.stage === "message" ? "leavemsg" : "booking"; return res; });
  }
  function bookingBusy(agent) { return agent.booking && agent.booking.stage && agent.booking.stage !== "idle"; }

  function fallback(text, ctx) {
    S.misses++;
    var cands = classify(text).filter(function (c) { return c.score >= 1.6 && LABEL[c.id]; }).slice(0, 2);
    var res;
    if (cands.length && S.misses <= 2) {
      var guess = { hours: "What are your hours?", prices: "What are your prices?", book: "Book an appointment", avail: "Check availability", place: "Where are you?", pay: "How can I pay?", caps: "What can you do?", guide: "Connect your tools", cal: "Check my calendar", leads: "Show my client list", dash: "Show my dashboard", invoice: "Invoice Alex for a men's cut", mem: "What do you remember?", notify: "Send a test notification", status: "What are you connected to?", skills: "What are your skills?" };
      var ch = cands.map(function (c) { return chip(LABEL[c.id][HPL.chatLang === "fr" ? 1 : 0], guess[c.id] || LABEL[c.id][0]); });
      res = { text: T("Hmm, did you mean “" + ch[0].label + "”? Tap it if so, or pick something else:", "Hmm, tu voulais dire « " + ch[0].label + " » ? Touche-le si oui, ou choisis autre chose :"), chips: ch.concat(capsChips().slice(0, 4)), intent: "didyoumean" };
      return res;
    }
    var more = S.misses >= 2;
    res = { text: T("I'm not sure I got that, and I'd rather not guess. 🙂 Here's what I can do right now, or ask me about hours, prices, location, payments or cancelling." + (more ? "\n\nStill not what you need? You can leave a message for Maya, the owner, and she'll get back to you." : ""), "Je ne suis pas certain d'avoir compris, et je préfère ne pas deviner. 🙂 Voici ce que je peux faire tout de suite, ou demande-moi les heures, les prix, l'adresse, les paiements ou une annulation." + (more ? "\n\nCe n'est toujours pas ça ? Tu peux laisser un message à Maya, la propriétaire, et elle te répondra." : "")), chips: capsChips().concat(more ? [msgChip()] : []), intent: "fallback", point: true };
    return res;
  }

  function handle(text, ctx) {
    text = String(text || "").trim();
    var lang = ctx.lang || detectLang(text, S.lastLang || HPL.lang);
    if (ctx.lang === undefined && text.split(/\s+/).length <= 2 && !/[àâçéèêëîïôùûüÿ]/i.test(text) && lang === "en" && S.lastLang === "fr" && !classify(text).length) lang = "fr";
    HPL.chatLang = lang; S.lastLang = lang;
    ctx.send = ctx.send || function () {};
    var wasOffered = S.offered; S.offered = null;

    return Promise.resolve().then(function () { return route(text, ctx, lang, wasOffered); }).then(function (res) {
      res = res || fallback(text, ctx);
      if (res.intent && res.intent !== "fallback" && res.intent !== "didyoumean") S.misses = 0;
      if (res.offered) S.offered = res.offered;
      S.lastIntent = res.intent || S.lastIntent;
      res.chips = localizeChips(res.chips);
      return res;
    });
  }

  function route(text, ctx, lang, wasOffered) {
    var kb = ctx.kb, agent = ctx.agent, t = nz(text);
    if (!t.trim()) return { text: T("Go ahead, I'm listening. Ask me anything or tap a button.", "Vas-y, je t'écoute. Pose-moi une question ou touche un bouton."), chips: capsChips(), intent: "empty", point: true };

    // yes / no to my last offer
    if (/^(yes|yeah|yep|sure|ok|okay|oui|ouais|d accord|dac|yes please|oui svp|go|vas y|allez)\b/.test(t.replace(/'/g, " ")) && t.split(" ").length <= 3) {
      if (wasOffered === "msg") return agentReply("leave a message", ctx, "en").then(function (r) { r.intent = "leavemsg"; return r; });
      if (!bookingBusy(agent)) return { text: T("Great! What would you like to try first?", "Super ! Qu'est-ce que tu veux essayer en premier ?"), chips: capsChips(), intent: "empty", point: true };
    }

    var cls = classify(text), top = cls[0] || { id: null, score: 0 }, topId = top.id;
    function sc(id) { for (var i = 0; i < cls.length; i++) if (cls[i].id === id) return cls[i].score; return 0; }

    // ---- a conversation (booking / message) is in progress
    var resumeNote = "";
    if (bookingBusy(agent)) {
      var inMsg = agent.booking.stage === "message";
      var need = inMsg ? 8 : (FAQ_SET[topId] ? 4 : (topId === "lang" ? 3.5 : 5));
      if (topId && top.score >= need && topId !== "book" && topId !== "leavemsg" && topId !== "cancel" && topId !== "thanks" && topId !== "bye") {
        resumeNote = inMsg ? T("\n\n(Your message for the desk is still open: just send me the details, or say “stop”.)", "\n\n(Ton message pour le comptoir est toujours ouvert : envoie-moi les détails, ou dis « stop ».)") : T("\n\n(Your booking request is still open: just answer my last question, or say “stop”.)", "\n\n(Ta demande de rendez-vous est toujours ouverte : réponds à ma dernière question, ou dis « stop ».)");
      } else {
        return agentReply(text, ctx, lang);
      }
    }
    if (resumeNote) {
      var inner = route2(text, ctx, lang, wasOffered, cls, top, sc);
      return Promise.resolve(inner).then(function (r) { if (r && r.text) r.text += resumeNote; return r; });
    }
    return route2(text, ctx, lang, wasOffered, cls, top, sc);
  }

  function route2(text, ctx, lang, wasOffered, cls, top, sc) {
    var kb = ctx.kb, agent = ctx.agent, t = nz(text), topId = top.id;

    // ---- content commands that carry their own words (remember …, invoice for …, review: …)
    if (/^(please\s+)?(remember|remind me|rappelle[- ]moi|rappelle[- ]toi|note que|retiens)\b/.test(t)) {
      var raw2 = lang === "fr" ? text.replace(/^(retiens( que)?|note que)\s*/i, "remember that ") : text;
      return viaCommands("memadd", raw2, "What do you remember?", ctx);
    }
    if (/^(please\s+)?(invoice|facture)\b/.test(t) || /\b(invoice|facture)\s+(for|pour)\b/.test(t)) return viaCommands("invoice", text, "Invoice Alex for a men's cut", ctx);
    if (/(reply to (this )?review|reponds? a (cet|cette) avis)/.test(t) && text.indexOf(":") !== -1) return viaCommands("review", text, text, ctx);

    // ---- specific acts
    if (/pass a note about cancelling/.test(t)) {
      agent.booking = { stage: "message", topic: "cancellation" };
      return { text: T("Sure. Send me your name, the day and time of the appointment, and a phone number or email. I'll pass it to the desk.", "Bien sûr. Envoie-moi ton nom, le jour et l'heure du rendez-vous, et un téléphone ou un courriel. Je transmets au comptoir."), chips: [], intent: "cancel" };
    }
    if (/leave a message about a problem/.test(t)) {
      agent.booking = { stage: "message", topic: "problem" };
      return { text: T("I'm listening. Tell me what went wrong (what you tapped or typed), then a phone or email so we can reach you.", "Je t'écoute. Dis-moi ce qui n'a pas marché (ce que tu as touché ou écrit), puis un téléphone ou un courriel pour te joindre."), chips: [], intent: "negative" };
    }

    if (topId === "leavemsg" && top.score >= 6) {
      var topicMsg = /problem|probleme|bug/.test(t) ? "Leave a message about a problem" : "leave a message";
      return agentReply("leave a message", ctx, "en").then(function (r) { r.intent = "leavemsg"; return r; });
    }

    // ---- explicit "connect X" chips
    if (/^connect (your tools|tools)\b/.test(t) || (/^connect\b/.test(t) && topId !== "status")) return guideAnswer(text, ctx);

    // ---- no confident match
    if (top.score < 3) {
      // maybe the text names a service or an actual question about the shop
      if (findSvc(kb, text) && top.score < 3) return FAQ.prices(kb, text);
      return fallback(text, ctx);
    }

    // ---- two FAQ-type questions at once (hours and prices?)
    var second = cls[1];
    if (FAQ_SET[topId] && second && FAQ_SET[second.id] && second.score >= 4 && second.score >= top.score * 0.7 && second.id !== topId && topId !== "prices" && second.id !== "contact") {
      var a1 = FAQ[topId](kb, text), a2 = FAQ[second.id](kb, text);
      return { text: a1.text + "\n\n" + a2.text, chips: a2.chips, intent: topId };
    }

    // ---- guide vs. connector-name vs. status disambiguation
    if (topId === "conn_name") {
      if (sc("guide") >= 3 || /connect|brancher|connecter|setup|set up|integrate|work with/.test(t)) return guideAnswer(text, ctx);
      return guideAnswer(text, ctx);
    }
    if (topId !== "guide" && topId !== "status" && sc("guide") >= 6 && top.score < 9.5) return guideAnswer(text, ctx);

    switch (topId) {
      case "caps": return capsAnswer();
      case "who": return whoAnswer();
      case "guide": return guideAnswer(text, ctx);
      case "status": return statusAnswer();
      case "skills": return skillsAnswer();
      case "trial": return trialAnswer();
      case "human": return humanAnswer();
      case "leavemsg": return agentReply("leave a message", ctx, "en");
      case "greet": case "joke": case "thanks": case "bye": case "howareyou": case "praise": case "negative":
        if ((topId === "thanks" || topId === "greet") && text.split(/\s+/).length > 6) return fallback(text, ctx);
        return smalltalk(topId, text);
      case "lang":
        if (/french|francais|fr\b/.test(t) && !/english|anglais/.test(t.replace(/french|francais/g, ""))) { HPL.set("fr"); HPL.chatLang = "fr"; return { text: "Avec plaisir, on continue en français 🇫🇷 Comment je peux t'aider ?", chips: capsChips(), intent: "lang", point: true }; }
        if (/english|anglais/.test(t)) { HPL.set("en"); HPL.chatLang = "en"; return { text: "Sure, English it is 🇬🇧 How can I help?", chips: capsChips(), intent: "lang", point: true }; }
        return null;
      case "hours": case "place": case "parking": case "pay": case "gift": case "kids": case "walkin": case "newclient": case "patch": case "stylists": case "contact": case "prices": {
        var r = FAQ[topId](kb, text); r.intent = topId; return r;
      }
      case "cancel": return cancelAnswer(ctx);
      case "avail": return availability(text, ctx);
      case "book": return agentReply(text, ctx, lang).then(function (r) { r.intent = "book"; return r; });
      case "cal": return viaCommands("cal", "Check my calendar", "Check my calendar", ctx);
      case "leads": return viaCommands("leads", "Check my leads sheet", "Check my leads sheet", ctx);
      case "dash": return viaCommands("dash", "Show my dashboard", "Show my dashboard", ctx);
      case "invoice": return viaCommands("invoice", "Invoice Alex for a men's cut", "Invoice Alex for a men's cut", ctx);
      case "mem": return viaCommands("mem", "What do you remember?", "What do you remember?", ctx);
      case "notify": return notifyDemo();
      case "followup": return viaCommands("followup", "Follow up with my leads", "Follow up with my leads", ctx);
      case "review": return viaCommands("review", "Reply to this review: Loved my balayage, Priya is amazing!", "Reply to this review: Loved my balayage, Priya is amazing!", ctx);
    }
    return null;
  }

  root.Chat = { label: function (id) { return LABEL[id] ? LABEL[id][HPL.chatLang === "fr" ? 1 : 0] : (id || "…"); }, handle: handle, classify: classify, detectLang: detectLang, frToEn: frToEn, capsChips: capsChips, capsAnswer: capsAnswer, localizeChips: localizeChips, reset: function () { S.misses = 0; S.offered = null; }, _S: S };
  if (typeof module !== "undefined" && module.exports) module.exports = root.Chat;
})(typeof window !== "undefined" ? window : global);
