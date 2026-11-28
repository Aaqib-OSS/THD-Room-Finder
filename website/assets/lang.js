// Which language a visitor reads the landing page in (#263). Same order as the
// app (src/i18n): ?lang=de|en, then the saved choice, then the browser language,
// then English. Only the English page moves, to de/; the German page never does,
// so a shared /de/ link always shows German.
// Plain ES5 on purpose: it runs first in <head>, also on old Android browsers.
(function (root) {
  var KEY = 'thd_locale'; // the app's own key: on the app host both agree

  function pick(value) {
    return value === 'de' || value === 'en' ? value : null;
  }

  function fromSearch(search) {
    var match = /[?&]lang=([^&#]*)/.exec(search || '');
    return match ? pick(match[1]) : null;
  }

  function wanted(search, saved, browserLang) {
    return (
      fromSearch(search) ||
      pick(saved) ||
      (String(browserLang || '').toLowerCase().indexOf('de') === 0 ? 'de' : 'en')
    );
  }

  function shouldMove(pageLang, search, saved, browserLang) {
    return pageLang === 'en' && wanted(search, saved, browserLang) === 'de';
  }

  if (typeof module === 'object' && module && module.exports) {
    module.exports = { KEY: KEY, fromSearch: fromSearch, wanted: wanted, shouldMove: shouldMove };
    return;
  }

  function read() {
    try { return root.localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function save(lang) {
    try {
      if (!lang) return false;
      root.localStorage.setItem(KEY, lang);
      return true;
    } catch (e) {
      return false; // storage blocked: the choice lives only in the address
    }
  }

  // Back or forward to the English page: the visitor already chose it, or
  // came from it; moving again would make Back look broken.
  function steppedBack() {
    try {
      var nav = root.performance.getEntriesByType('navigation')[0];
      if (nav) return nav.type === 'back_forward';
      return root.performance.navigation.type === 2;
    } catch (e) {
      return false;
    }
  }

  var doc = root.document;
  var where = root.location;
  var asked = fromSearch(where.search);
  var saved = asked ? save(asked) : false;

  if (!steppedBack() && shouldMove(doc.documentElement.lang, where.search, read(), (root.navigator || {}).language)) {
    where.replace('de/' + where.search + where.hash);
    return;
  }
  // Saved: drop ?lang from the address, as the app does. Not saved (storage
  // blocked): keep it, so a reload still shows the language asked for.
  if (saved && root.history && root.history.replaceState) {
    var rest = where.search.replace(/([?&])lang=[^&#]*&?/, '$1').replace(/[?&]$/, '');
    root.history.replaceState(root.history.state, '', where.pathname + rest + where.hash);
  }

  // The EN/DE switch saves the language it leads to. Delegated: it runs before
  // the switch exists.
  doc.addEventListener('click', function (event) {
    for (var el = event.target; el && el.getAttribute; el = el.parentNode) {
      if (el.id === 'lang') { save(pick(el.getAttribute('hreflang'))); return; }
    }
  }, true);
})(this);
