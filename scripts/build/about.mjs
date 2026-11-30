// Builds the landing site (website/) as two static pages, English at the root
// and German at de/, from one source (#252, #263):
// - on the app host at /about/ and /about/de/ (`npm run build:web`, Vercel only:
//   the Android app is built with `npm run build` and never carries these files);
// - on GitHub Pages at /THD-Room-Finder/ and /THD-Room-Finder/de/
//   (`node scripts/build/about.mjs --pages <out>`, run by the Pages workflow).
// Both copies keep their canonical on the app host, so search engines index one.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

export const APP = 'https://thd-room-finder.vercel.app/';
export const ABOUT = `${APP}about/`;
/** The APK download route (#273): absolute in the source, so GitHub Pages reaches it. */
export const DOWNLOAD = `${APP}api/download`;

const SKIP = new Set(['desktop.ini', 'index.html']);

// Text that reads the same in both languages and needs no data-de.
const SAME_IN_BOTH = new Set(['THD Room Finder', 'GitHub', 'Android', 'iPhone', 'FAQ', 'EN', 'DE', 'THD AI', 'Pomodoro']);

const parse = (html) => new JSDOM(html).window.document;
const serialize = (doc) => `<!DOCTYPE html>\n${doc.documentElement.outerHTML}\n`;

/**
 * The language switch becomes a plain, relative link to the other page, so the
 * same output works under /about/ and under /THD-Room-Finder/. The way back to
 * English carries ?lang=en, which wins over a browser language even when the
 * visitor's storage is blocked (assets/lang.js).
 */
function linkLanguage(doc, to) {
  const button = doc.getElementById('lang');
  if (!button) throw new Error('about: the language switch (#lang) is missing');
  const link = doc.createElement('a');
  link.id = 'lang';
  link.className = button.className;
  link.href = to === 'de' ? 'de/' : '../?lang=en';
  link.hreflang = to;
  link.lang = to;
  link.setAttribute('aria-label', to === 'de' ? 'Auf Deutsch lesen' : 'Read in English');
  link.textContent = to.toUpperCase();
  button.replaceWith(link);
}

/**
 * The logo and every "Open app" link open the app in the page's language. On the
 * app host `app` is "/", so previews open their own deployment; on GitHub Pages
 * it is the app's full address.
 */
function linkApp(doc, lang, base) {
  const app = `${base}?lang=${lang}`;
  for (const link of doc.querySelectorAll(`a[href="${APP}"]`)) link.href = app;
  // On the app host the download stays on the same deployment (previews too).
  if (base === '/') for (const link of doc.querySelectorAll(`a[href="${DOWNLOAD}"]`)) link.href = '/api/download';
  const brand = doc.querySelector('a.brand');
  if (!brand) throw new Error('about: the logo link (a.brand) is missing');
  brand.href = app;
}

/** Every piece of English text on the page needs its German twin. */
export function missingGerman(html) {
  const doc = parse(html);
  const missing = [];
  for (const el of doc.querySelectorAll('[data-de], [data-de-label], [data-de-alt], [data-de-content]')) {
    for (const attr of ['data-de', 'data-de-label', 'data-de-alt', 'data-de-content']) {
      if (el.hasAttribute(attr) && !el.getAttribute(attr).trim()) missing.push(`empty ${attr} on <${el.localName}>`);
    }
  }
  const walker = doc.createTreeWalker(doc.body, 4 /* SHOW_TEXT */);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent.replace(/\s+/g, ' ').trim();
    if (!/[A-Za-z]{2}/.test(text) || SAME_IN_BOTH.has(text)) continue;
    const parent = node.parentElement;
    if (parent.closest('script, style, code, [data-de], [translate="no"]')) continue;
    missing.push(`"${text.slice(0, 60)}" in <${parent.localName}>`);
  }
  for (const img of doc.querySelectorAll('img[alt]:not([data-de-alt])')) {
    if (/[A-Za-z]{2}/.test(img.alt)) missing.push(`alt "${img.alt.slice(0, 60)}"`);
  }
  return missing;
}

/** One og:locale for the page's language and an alternate for the other. */
function setLocale(doc, lang) {
  for (const old of doc.querySelectorAll('meta[property^="og:locale"]')) old.remove();
  const own = doc.createElement('meta');
  own.setAttribute('property', 'og:locale');
  own.setAttribute('content', lang === 'de' ? 'de_DE' : 'en_US');
  const other = doc.createElement('meta');
  other.setAttribute('property', 'og:locale:alternate');
  other.setAttribute('content', lang === 'de' ? 'en_US' : 'de_DE');
  doc.querySelector('meta[property="og:url"]').after(own, other);
}

/** The English page: the source with a link to the German page. */
export function englishPage(html, { app = '/' } = {}) {
  const doc = parse(html);
  setLocale(doc, 'en');
  linkLanguage(doc, 'de');
  linkApp(doc, 'en', app);
  return serialize(doc);
}

/** The German page at /about/de/, built from the source's data-de text. */
export function germanPage(html, { app = '/' } = {}) {
  const missing = missingGerman(html);
  if (missing.length) throw new Error(`about: German text missing:\n  ${missing.join('\n  ')}`);
  const doc = parse(html);
  doc.documentElement.lang = 'de';
  for (const el of doc.querySelectorAll('[data-de]')) el.innerHTML = el.getAttribute('data-de');
  for (const el of doc.querySelectorAll('[data-de-label]')) el.setAttribute('aria-label', el.getAttribute('data-de-label'));
  for (const el of doc.querySelectorAll('[data-de-alt]')) el.alt = el.getAttribute('data-de-alt');
  for (const el of doc.querySelectorAll('[data-de-content]')) el.setAttribute('content', el.getAttribute('data-de-content'));
  doc.querySelector('link[rel="canonical"]').href = `${ABOUT}de/`;
  doc.querySelector('meta[property="og:url"]').setAttribute('content', `${ABOUT}de/`);
  setLocale(doc, 'de');
  linkLanguage(doc, 'en');
  linkApp(doc, 'de', app);

  // The FAQ markup follows the German FAQ.
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    const blocks = [JSON.parse(script.textContent)].flat();
    const faq = blocks.find((b) => b['@type'] === 'FAQPage');
    if (!faq) continue;
    faq.mainEntity = [...doc.querySelectorAll('details')].map((d) => ({
      '@type': 'Question',
      name: d.querySelector('summary').textContent.trim(),
      acceptedAnswer: { '@type': 'Answer', text: d.querySelector('p').textContent.trim() },
    }));
    script.textContent = `\n${JSON.stringify(blocks.length === 1 ? blocks[0] : blocks, null, 2)}\n  `;
  }

  // One folder deeper: assets and icons live in /about/.
  for (const el of doc.querySelectorAll('[src], [srcset], [href]')) {
    for (const attr of ['src', 'srcset', 'href']) {
      const value = el.getAttribute(attr);
      if (value && /^(assets|icons)\//.test(value)) el.setAttribute(attr, `../${value}`);
    }
  }
  return serialize(doc);
}

/** Builds the English page and de/ from `website` into `out`. */
export function buildAbout(website, out, { app = '/' } = {}) {
  const html = readFileSync(join(website, 'index.html'), 'utf8');
  const de = germanPage(html, { app });
  mkdirSync(join(out, 'de'), { recursive: true });
  cpSync(website, out, {
    recursive: true,
    filter: (src) => !SKIP.has(src.split(/[\\/]/).pop()),
  });
  writeFileSync(join(out, 'index.html'), englishPage(html, { app }));
  writeFileSync(join(out, 'de', 'index.html'), de);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(fileURLToPath(import.meta.url), '../../..');
  const pages = process.argv.indexOf('--pages');
  if (pages !== -1) {
    const out = process.argv[pages + 1];
    if (!out) {
      console.error('about: --pages needs an output folder');
      process.exit(1);
    }
    buildAbout(join(root, 'website'), out, { app: APP });
    console.log(`about: GitHub Pages site built into ${out} and ${join(out, 'de')}`);
    process.exit(0);
  }
  const dist = join(root, 'dist');
  if (!existsSync(join(dist, 'index.html'))) {
    console.error('about: dist/ is missing; run the app build first');
    process.exit(1);
  }
  buildAbout(join(root, 'website'), join(dist, 'about'));
  console.log('about: landing site built into dist/about/ and dist/about/de/');
}
