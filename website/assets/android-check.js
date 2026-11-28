// Before the APK download (#264): on an Android older than the app supports,
// the APK buttons give way to a note naming the device's version and the
// minimum, instead of a bare "app not installed" after the download.
// Plain ES5 in its own script on purpose: the KitKat browser it exists for
// cannot parse the page's main script. No network, nothing stored.
// Firefox 128+ reports "Android 10" on any older Android, so a Firefox user on
// 5.0 passes: rare, and it fails open.
(function (root) {
  // API level -> Android version (developer.android.com/tools/releases/platforms).
  var VERSIONS = {
    19: '4.4', 21: '5.0', 22: '5.1', 23: '6', 24: '7', 25: '7.1', 26: '8', 27: '8.1',
    28: '9', 29: '10', 30: '11', 31: '12', 32: '12L', 33: '13', 34: '14', 35: '15', 36: '16'
  };

  /** "Android 4.4.2" -> {major: 4, minor: 4}; no version -> null. */
  function androidVersion(ua) {
    var match = /Android[ /]?(\d+)(?:\.(\d+))?/i.exec(ua || '');
    if (!match) return null;
    return { major: parseInt(match[1], 10), minor: match[2] ? parseInt(match[2], 10) : 0 };
  }

  function apiToVersion(api) {
    return VERSIONS[api] || null;
  }

  /** 'not-android' | 'ok' | 'too-old' | 'unknown' */
  function verdict(ua, minApi) {
    if (!/Android/i.test(ua || '')) return 'not-android';
    var have = androidVersion(ua);
    var need = androidVersion('Android ' + apiToVersion(minApi));
    if (!have || !need) return 'unknown';
    if (have.major < need.major || (have.major === need.major && have.minor < need.minor)) return 'too-old';
    return 'ok';
  }

  if (typeof module === 'object' && module && module.exports) {
    module.exports = { androidVersion: androidVersion, apiToVersion: apiToVersion, verdict: verdict };
    return;
  }

  function each(selector, fn) {
    var list = root.document.querySelectorAll(selector);
    for (var i = 0; i < list.length; i++) fn(list[i]);
  }

  function run() {
    var meta = root.document.querySelector('meta[name="android-min-sdk"]');
    var minApi = meta ? parseInt(meta.getAttribute('content'), 10) : NaN;
    if (!apiToVersion(minApi)) return;
    var ua = (root.navigator || {}).userAgent;
    var result = verdict(ua, minApi);
    each('.android-min', function (el) { el.textContent = apiToVersion(minApi); });
    if (result === 'too-old') {
      var have = androidVersion(ua);
      each('a.apk, .apk-about', function (el) { el.style.display = 'none'; });
      each('.android-ver', function (el) { el.textContent = have.major + '.' + have.minor; });
      each('.apk-too-old', function (el) { el.removeAttribute('hidden'); });
    } else if (result === 'unknown') {
      each('.apk-needs', function (el) { el.removeAttribute('hidden'); });
    }
  }

  if (root.document.readyState === 'loading') {
    root.document.addEventListener('DOMContentLoaded', run);
  } else {
    run();
  }
})(this);
