// The Android app's download (#273): redirects straight to the latest APK on
// GitHub's file server (release-assets.githubusercontent.com), never through
// github.com. On Android, a github.com link tapped on our pages is handed to
// the GitHub app when it is installed (App Links), and its in-app browser sits
// at 100% for minutes; the file server is not claimed by any app.
// Under /api/ on purpose: every deployed service worker already lets /api/
// through to the network, and robots.txt and the noindex header cover it.
// ESM: the root package.json declares "type": "module".

const REPO = 'https://github.com/arudaev/THD-Room-Finder';
/** Published by the release workflow next to the APK (scripts/release/updateManifest.mjs). */
export const MANIFEST = `${REPO}/releases/latest/download/update.json`;
/** Where a visitor goes when anything below fails: never a dead end. */
export const FALLBACK = `${REPO}/releases/latest`;
const ASSET = /^https:\/\/github\.com\/arudaev\/THD-Room-Finder\/releases\/download\/[^/]+\/[^/]+\.apk$/;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

/**
 * The signed file-server URL of the latest APK. It is valid for about five
 * minutes, so it is looked up on every request and never cached.
 */
export async function apkLocation(fetchImpl = fetch, timeoutMs = 4000) {
  const signal = AbortSignal.timeout(timeoutMs);
  const manifest = await fetchImpl(MANIFEST, { redirect: 'follow', signal });
  if (!manifest.ok) throw new Error(`update.json answered ${manifest.status}`);
  const url = (await manifest.json())?.apk?.url;
  if (typeof url !== 'string' || !ASSET.test(url)) throw new Error('update.json has no APK link');
  const asset = await fetchImpl(url, { method: 'HEAD', redirect: 'manual', signal });
  const location = asset.headers.get('location');
  if (!REDIRECTS.has(asset.status) || !location) throw new Error(`the APK link answered ${asset.status}`);
  const host = new URL(location).hostname;
  if (!host.endsWith('.githubusercontent.com')) throw new Error(`the APK link points at ${host}`);
  return location;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  let to = FALLBACK;
  try {
    to = await apkLocation();
  } catch (error) {
    console.warn(`download: sending the visitor to the release page instead (${error.message})`);
  }
  res.setHeader('Location', to);
  return res.status(302).end();
}
