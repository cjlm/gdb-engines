const NOT_FOUND_PATH = /\/(?:404|not-?found|page-not-found)(?:\.html?)?\/?$/i;
const NOT_FOUND_TITLE = /^\s*(?:error\s*)?404\b|\b(?:page|site)\s+(?:not|can(?:'|’|no)t be) found\b|^\s*not found\b/i;

/**
 * Why a page served with a success status is really a "not found" page, or null if it isn't.
 *
 * Only the final URL's path and the page title are read. Body text is ignored because ordinary
 * pages, database documentation especially, mention 404s and missing records.
 */
export function soft404Reason(finalUrl, html) {
  const { pathname } = new URL(finalUrl);
  if (NOT_FOUND_PATH.test(pathname)) return `soft 404: ${pathname}`;
  const title = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1].trim();
  if (title && NOT_FOUND_TITLE.test(title)) return `soft 404: "${title.slice(0, 40)}"`;
  return null;
}
