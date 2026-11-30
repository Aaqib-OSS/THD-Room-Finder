# Design: German at /de/ on both sites, and an Android check before the APK

Status: accepted, 28 November 2026. Built in #263, #264 and #265; this doc is #262.

## 1. Why

Two small problems surfaced the same week.

1. **The two landing pages behaved differently.** The page at
   `arudaev.github.io/THD-Room-Finder` and the one at
   `thd-room-finder.vercel.app/about/` come from the same file
   (`website/index.html`, since #252), but they picked a language in different
   ways. A German visitor saw German on one and English on the other.
2. **A tester's friend tried the APK on a tablet with Android 4.4 (KitKat).**
   The app needs Android 5.1 (`minSdkVersion = 22`), so the install failed with
   a bare system error. Nothing on the page had warned them.

Goal: a visitor reads the page in their language on either site, at the same
kind of address, and an Android visitor is told before downloading whether the
app will install. All of it quietly, without asking them anything.

## 2. How it worked before

### Language

| | GitHub Pages | Vercel `/about/` | The app (`/`) |
|---|---|---|---|
| How the page changes language | Swapped text in place from `data-de` | Two static pages: `/about/` (EN), `/about/de/` (DE) | React i18n |
| First visit | Browser language | Always English at `/about/` | `?lang`, saved choice, browser language |
| Remembers the choice | `localStorage.thd_site_lang` | No | `localStorage.thd_locale` |
| Linkable German URL | No | `/about/de/` | `/?lang=de` |

`/about/` and the app share one origin, so `/about/` can read the app's saved
`thd_locale`. Pages is a different origin and never can.

### Android and old engines

- APK: `minSdkVersion = 22` (Android 5.1), Capacitor 6.
- The landing page linked the APK for every visitor on every device.
- Chrome's last versions: **M81 on KitKat**, **M95 on Lollipop** (Chromium
  notices). A WebView on Android 5.x tops out at 95 too; a WebView never updated
  from the factory can be far older.
- Vite 7 builds for its default target (`baseline-widely-available`, about
  Chrome 107) when `build.target` is not set, as it was.

**Measured floor of the build** (acorn over the built bundle, 28 November):

| Needs | From | Effect on an older engine |
|---|---|---|
| JS syntax `??=` (logical assignment) | Chrome 85 | The bundle does not parse: blank page |
| JS syntax `?.`, `??` | Chrome 80 | Same |
| `crypto.randomUUID` | Chrome 92 | Guarded in both call sites, falls back |
| CSS `@container` | Chrome 105 | Those styles are ignored: layout may differ |
| CSS `color-mix()` | Chrome 111 | Two colours fall back |

So Android 5.x with an updated WebView (85 to 95) should run the app with some
styling off. Older engines, including every KitKat browser, cannot run it. This
is a reading of the code, not a device test: see §6. The measurement checks a
fixed list of syntax, APIs and CSS from the `.css` files; CSS written inside the
JavaScript is not scanned.

#265 pins the floor: `build.target` in `vite.config.ts` is now Chrome 85 (the
other browsers stay at Vite's defaults), so the build lowers or rejects anything
newer and a dependency bump cannot raise it unnoticed.

## 3. How the industry does it

| Approach | Who | Checks the Android version? | Fits us? |
|---|---|---|---|
| **App store filtering** | Google Play, F-Droid | Yes, from `minSdk`. Incompatible devices see "Your device isn't compatible" | Best at exactly this job, but we sideload. Play costs a one-time 25 USD developer fee, a review and policy upkeep. A separate decision. |
| **Smart links / banners** | Branch, AppsFlyer OneLink, Adjust | No. They route by platform and handle deferred deep links | Overkill and a tracking SDK. Firebase Dynamic Links, the free one, shut down in August 2025. |
| **Device detection services** | WURFL, 51Degrees, DeviceAtlas | Yes, server-side | Paid, and visitor data goes to a third party. No. |
| **Your own script on the download page** | Apps that ship an APK outside a store | Yes, from the browser | Fits. A few lines, no third party, nothing leaves the device. |

Plain answer to "which product does it best": **Google Play**, because the
store knows the device and never offers an app that won't install. Nothing on
the web side does this for a sideloaded APK, so we check it ourselves.

### How a page learns the Android version

- **The User-Agent string.** Since Chrome 110 (2023), Chrome on Android always
  says `Android 10; K`. Chrome 110 never ran below Android 7, so for Chrome that
  frozen value is always above our minimum. Old Chrome and the KitKat stock
  browser still report the real version (`Android 4.4.2`).
- **Firefox 128 and newer also reports `Android 10`** on any Android below 10
  (Firefox bug 1894429), and it ran on Android 5.0 until Firefox 143. So for
  Firefox, `Android 10` is treated as an unreadable version: the page shows the
  minimum and promises nothing.
- **Client Hints** (`navigator.userAgentData`) are not used: Firefox has none,
  and Chrome's frozen value is already good enough.

## 4. What was built

### 4.1 Same addresses on both sites (#263)

| | English | German |
|---|---|---|
| GitHub Pages | `arudaev.github.io/THD-Room-Finder/` | `arudaev.github.io/THD-Room-Finder/de/` |
| Vercel | `thd-room-finder.vercel.app/about/` | `thd-room-finder.vercel.app/about/de/` |

- **One builder.** `scripts/build/about.mjs` builds both sites from
  `website/index.html`. `npm run build:web` writes `dist/about/` for Vercel;
  `node scripts/build/about.mjs --pages _site` writes the Pages site, which the
  Pages workflow deploys. The in-place text swap is gone: both sites serve plain
  static pages.
- **Relative switches.** The English page links `de/`, the German page
  `../?lang=en`, so the same output works under both paths.
- **"Open app"** is `/?lang=xx` on Vercel (previews stay on their own
  deployment) and the full Vercel URL on Pages.
- **Search.** Both copies keep `canonical`, `hreflang` and `og:url` on the
  Vercel pages on purpose: Pages is a mirror, Vercel is what gets indexed. Pages
  gets no sitemap or robots file. Each page carries one `og:locale` and an
  `og:locale:alternate`, so chat previews show the right language.

### 4.2 One rule for the first visit (#263)

`website/assets/lang.js` runs first in `<head>`, with the app's own order:

```
?lang=de|en  >  saved choice (thd_locale)  >  browser language  >  English
```

- Only the English page ever moves, to `de/` plus the query and hash, with
  `location.replace` so Back does not loop. The German page never moves, so a
  shared `/de/` link always shows German.
- `?lang=` on either page saves that language. A click on EN/DE saves the
  target. On Vercel the key is the app's `thd_locale`, so the app and the about
  pages agree both ways.
- If storage is blocked, the German page's switch still works, because it links
  `../?lang=en`; the parameter then stays in the address, so a reload keeps
  English. When the choice was saved, `?lang` is dropped from the address, as
  in the app.
- Stepping Back to the English page never moves again, so Back is not swallowed.
- Crawlers arrive with an English browser language and no saved choice, so they
  see each page as built.
- The app's own links to the landing page (Settings, imprint, "Update
  available") go to the Vercel pages in the app's language: `de/` for German,
  `?lang=en` for English, so a German phone does not move someone who chose
  English in the app. Not to GitHub Pages, which Android below 7.1.1 cannot
  load (below).
- Accepted: an English link shared with someone whose browser is German opens
  in German. Choices saved under the old Pages key `thd_site_lang` are not
  carried over.

### 4.3 What each device is told (#264, #271)

`website/assets/android-check.js`, plain ES5 in its own script tag (the page's
main script uses arrow functions and `fetch`, which the KitKat browser cannot
parse, and one syntax error stops a whole script). No pop-ups: each case
changes the page quietly, and a wrong guess leaves the page as it is.

| Device | How we know | What the visitor sees |
|---|---|---|
| Computer (Windows, Mac, Linux, ChromeOS, touch or not) | No Android, iPhone or iPad | As before: a wrong APK download costs about 10 MB and nothing else |
| iPhone, iPad | `iPhone`/`iPad`/`iPod`, or `Macintosh` with more than one touch point (iPadOS asking for the desktop site) | The hero's second button reads **Add to Home Screen** and jumps to the iPhone card: three Safari steps, the first linking into the app, next to the card asking for help to bring it to the App Store |
| Android at or above the minimum | Version ≥ 5.1, or a frozen `Android 10` | The APK buttons, plus "Works on this device." (no version named: Chrome always reports 10) |
| Android below the minimum | Version < 5.1 | The APK buttons and the card's install text give way to a note: "Your Android 4.4 is too old for the app, which needs Android 5.1 or newer. A newer phone, or a laptop with the web app, will do." |
| Android, version unreadable | e.g. Opera Mini, or Firefox (128+ always says Android 10) | The APK button stays, with "The Android app needs Android 5.1 or newer." |

**Considered and dropped (30 November): a dialog on click** for computers,
iPhones and old Android. No professional download page interrupts a platform
click (Telegram, WhatsApp, Bitwarden, Element and Organic Maps list every
platform; Discord and Firefox adapt the buttons; Apple's banner and Google Play
hide or grey out what cannot install). NN/g keeps modals for critical warnings
and advises against jokes in error messages, a wrong guess would interrupt a
real user, and the case it fixes on a computer is harmless. The iPhone was the
one real dead end (Safari offers to save an APK it cannot open), and the page
already had the answer for it. Full reasoning: the round's `direction.md`.

The iPhone swap holds whichever script runs first: it takes the button out of
`a.apk`, so the release lookup never points it at the APK, and clears what that
lookup may already have written.

- The minimum is a `<meta name="android-min-sdk">` tag. A test fails when it
  disagrees with `minSdkVersion` in `android/variables.gradle`.
- No network call, no third party, nothing stored.
- **Limit:** every Android below 7.1.1 cannot open `*.github.io` in Chrome or
  the stock browser (Let's Encrypt's root is not trusted there; Firefox works).
  Vercel's chain is trusted there (cross-signed by GlobalSign Root CA), so
  `/about/` is where old devices can see the warning. Untested: Vercel accepts
  only GCM ciphers on TLS 1.2, and whether the stock browser on Android 4.4.0
  to 4.4.2 offers them is not known.

### 4.3a Where the APK download comes from (#273)

Found 30 November on Alex's phone: tapped on our pages, the APK download sat at
100% for over two minutes in every browser; tapped on github.com it was
instant, and on a laptop it took three seconds everywhere. The cause was not
the browsers' safety checks (Chrome gives that check 7 seconds at most) but
**Android App Links**: the GitHub app claims `github.com`, so a github.com link
tapped on another site is handed to the GitHub app, which downloads it in its
own in-app browser and stalls there. With the app's "Open supported links"
switched off, the same tap was instant.

So both APK buttons link `/api/download` (`api/download.js`). It reads the
latest release's `update.json` and answers `302` to the APK's signed address on
GitHub's file server (`release-assets.githubusercontent.com`), which no app
claims. The signed address is valid for about five minutes, so it is looked up
on every request and never cached. Only a redirect to `*.githubusercontent.com`
is passed on; anything else (GitHub down, rate limit, a changed manifest) sends
the visitor to the release page and logs a warning. It lives under `/api/`
because every deployed service worker already lets `/api/` through to the
network; a new path would have been answered by older cached app shells on the
first tap. The 3.9 MB still come from GitHub; Vercel only answers the redirect.

Known edges: the fallback is the github.com release page, so on a phone with
the GitHub app it still opens there (a page, not a stalled download); a
download paused and resumed after about five minutes fails, because the signed
address has expired (tap the button again); and whether a tap from GitHub Pages
on a phone with the Room Finder web app installed opens inside that app's
window is untested.

Lessons: measure where the time goes before fixing a timing symptom (the first
explanation, the referring page's reputation, fit the story but not Chrome's
7-second limit); and test on the phone with the apps people actually have.

### 4.4 The app on a too-old engine (#265)

A small ES5 script in the app's `index.html`, between `#root` and the bundle,
tests the pinned floor: module script support and the newest syntax the build
target allows (`??=`, `?.`, class fields), through `new Function` in try/catch.
If either fails, it writes one sentence into `#root`, in the language saved in
the app or else the browser's. A test parses the probe: it must fail as ES2020
and pass as ES2022.
A browser that fails the probe cannot parse the bundle either, so nothing
replaces the message.

- It covers the APK too: the app loads the same `index.html` in its WebView.
- Runtime APIs the bundle calls without a guard are not probed; such a gap
  fails open (among the APIs checked, none above Chrome 85 is unguarded).
- If a Content Security Policy without `unsafe-eval` is ever added, the probe
  must change.
- **Considered and dropped:** Capacitor's `minWebViewVersion` with
  `server.errorPath`. Capacitor also loads that page on every ordinary load
  error, and on Android 5 to 7 it guesses the WebView version from package
  names, so it could lock out phones that work.

## 5. What this does not do

- It does not make the app run on KitKat: that would mean an old Capacitor, a
  legacy build and old Chrome quirks for a share of devices close to zero.
- It does not block downloads hard: the footer still links all releases.
- It tracks nothing.

## 6. Open, for Alex

1. **Android 5.1 and the KitKat warning are unverified on a device.** The
   measurement says 5.1 should run the app with some styling off, and that a
   KitKat browser can reach `/about/` (TLS ciphers untested). A run on an Android 5.1 emulator needs a system
   image download (about 1 GB). If it fails: raise `minSdkVersion` honestly, or
   set a `build.target` for older engines. Capacitor 7 needs Android 6 and
   Capacitor 8 needs Android 7, so the floor rises at the next upgrade anyway.
2. **Google Play** would do §4.3 by itself, plus updates. Worth its own decision.
3. Later and optional: "Open the app" instead of "Download" when the APK is
   installed (`navigator.getInstalledRelatedApps`).

## Sources

- [Chromium: User-Agent reduction](https://www.chromium.org/updates/ua-reduction)
- [Chrome blog: Android model and version in the reduced User-Agent](https://developer.chrome.com/blog/user-agent-reduction-android-model-and-version)
- [MDN: User-Agent reduction](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/User-agent_reduction)
- [Chromium dev: Lollipop deprecation (M95)](https://groups.google.com/a/chromium.org/g/chromium-dev/c/2MwR9KqwY9I)
- [Chromium dev: KitKat deprecation (M81)](https://groups.google.com/a/chromium.org/g/chromium-dev/c/ypAS49lvN1M)
- [Firefox bug 1894429: Android version frozen at 10](https://bugzilla.mozilla.org/show_bug.cgi?id=1894429)
- [Mozilla: raising the minimum Android version for Firefox](https://blog.mozilla.org/futurereleases/2025/09/15/raising-the-minimum-android-version-for-firefox/)
- [Vite 7 migration guide (default target)](https://v7.vite.dev/guide/migration)
- [Capacitor 8 upgrade guide](https://capacitorjs.com/docs/updating/8-0)
