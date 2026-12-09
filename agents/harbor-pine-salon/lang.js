/* EN / FR helper. Page language: ?lang=fr|en, then the saved choice, then English. */
(function (root) {
  "use strict";
  var KEY = "hp-lang";
  var lang = "en";
  try {
    var q = (root.location.search.match(/[?&]lang=(fr|en)/) || [])[1];
    var saved = null; try { saved = root.localStorage.getItem(KEY); } catch (e) {}
    lang = q || (saved === "fr" || saved === "en" ? saved : "en");
  } catch (e) {}
  var listeners = [];
  var HPL = {
    lang: lang,           // page language
    chatLang: lang,       // language of the current/last chat exchange
    L: function (en, fr) { return HPL.chatLang === "fr" ? fr : en; },   // chat language
    P: function (en, fr) { return HPL.lang === "fr" ? fr : en; },       // page language
    on: function (fn) { listeners.push(fn); },
    set: function (l) {
      if (l !== "fr" && l !== "en") return;
      HPL.lang = l; HPL.chatLang = l;
      try { root.localStorage.setItem(KEY, l); } catch (e) {}
      if (root.document) root.document.documentElement.lang = l;
      listeners.forEach(function (f) { try { f(l); } catch (e) {} });
    }
  };
  if (root.document) root.document.documentElement.lang = lang;
  root.HPL = HPL;
})(window);
