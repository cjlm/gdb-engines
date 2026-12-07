/**
 * Hand-written types for `@11ty/eleventy-fetch`, which ships none and has no package on
 * DefinitelyTyped. Covers only the two shapes this repo calls: a URL fetched as a buffer
 * (favicon.ts) and a callback whose result is cached as JSON (github-stars.ts).
 *
 * The overloads exist because the resolved value depends on `type`. Without them the
 * buffer call site has to assert, which is what the favicon cache used to do implicitly
 * by way of an untyped import.
 */
declare module '@11ty/eleventy-fetch' {
  /** A URL, or a function producing the value to cache. */
  type EleventyFetchSource = string | (() => unknown);

  interface EleventyFetchOptions<Type extends 'buffer' | 'json' | 'text'> {
    type: Type;
    /** Cache lifetime, e.g. '1d' or '30d'. */
    duration?: string;
    directory?: string;
    /** Cache key; required when the source is a function rather than a URL. */
    requestId?: string;
    fetchOptions?: RequestInit;
    verbose?: boolean;
  }

  interface EleventyFetch {
    (source: EleventyFetchSource, options: EleventyFetchOptions<'buffer'>): Promise<Buffer>;
    (source: EleventyFetchSource, options: EleventyFetchOptions<'json'>): Promise<unknown>;
    (source: EleventyFetchSource, options: EleventyFetchOptions<'text'>): Promise<string>;
  }

  const EleventyFetch: EleventyFetch;
  export default EleventyFetch;
}
