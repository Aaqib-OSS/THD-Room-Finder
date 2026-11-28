/**
 * Who runs the app, for the imprint. One place, so the notice and the
 * imprint cannot disagree.
 *
 * `address` is the maintainer's to fill in (#248): a postal address he is
 * willing to publish. Until it is set the imprint says that the postal
 * address is missing. `email` is the address he chose for contact.
 */
export interface Operator {
  name: string;
  /** Lines of a postal address, or null until the maintainer provides one. */
  address: string[] | null;
  /** A public contact address, or null until the maintainer provides one. */
  email: string | null;
  repository: string;
  /** Where to go for support, questions, ideas and offers to help: the repository's Contributing section. */
  contributing: string;
  /** The project's website. */
  website: string;
  /** The year of the first commit, for the copyright line. */
  since: number;
}

export const OPERATOR: Operator = {
  name: 'Alexander Rudaev',
  address: null,
  email: 'alex.rudaev@outlook.com',
  repository: 'https://github.com/arudaev/THD-Room-Finder',
  contributing: 'https://github.com/arudaev/THD-Room-Finder#contributing',
  // The about page on the app host, not GitHub Pages: Android below 7.1.1
  // cannot load github.io, and the app runs from Android 5.1 (#263).
  website: 'https://thd-room-finder.vercel.app/about/',
  since: 2026,
};

/**
 * The website in the reader's language (#263): German lives at de/; English
 * carries ?lang=en, so a German browser does not move someone who chose
 * English in the app.
 */
export function websiteIn(website: string, locale: 'en' | 'de'): string {
  const base = website.replace(/\/?$/, '/');
  return locale === 'de' ? `${base}de/` : `${base}?lang=en`;
}

/** A link's address as text: no scheme, query or trailing slash. */
export const shortUrl = (url: string): string =>
  url.replace('https://', '').replace(/[?#].*$/, '').replace(/\/$/, '');
