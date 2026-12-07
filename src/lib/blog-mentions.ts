/**
 * Which blog posts mention which engines, so each profile can list the posts about it.
 *
 * A post mentions an engine when it links to the engine's profile (/db/<slug>/) or uses the
 * engine's name or one of its aliases, case-sensitive and as a whole word, outside fenced code. Names that are also
 * ordinary words count only as a link, so "traverse the graph" does not list Traverse.
 */
export const LINK_ONLY_NAMES = new Set([
  'Gaffer', 'Graph Engine', 'GUN', 'Neptune', 'Parliament', 'Quine', 'TAO', 'Titan', 'Traverse', 'Virtuoso',
  'Weaver',
]);

/**
 * A post features an engine when its title names the engine, or when the engine has at least
 * FEATURE_MIN_MENTIONS mentions making up at least FEATURE_MIN_SHARE of all engine mentions in
 * the post. A round-up with a section on one engine features it; a passing comparison does not.
 */
export const FEATURE_MIN_MENTIONS = 3;
export const FEATURE_MIN_SHARE = 0.25;

export interface MentionablePost {
  id: string;
  body: string;
}

export interface FeaturablePost extends MentionablePost {
  title: string;
}

export interface MentionableEngine {
  slug: string;
  name: string;
  aliases?: string[];
}

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const matchableNames = (engine: MentionableEngine): string[] =>
  [engine.name, ...(engine.aliases ?? [])].filter((name) => !LINK_ONLY_NAMES.has(name));

const wholeWord = (name: string): RegExp => new RegExp(`(?<![\\w-])${escape(name)}(?![\\w-])`, 'g');

const withoutCode = (body: string): string => body.replace(/```[\s\S]*?```/g, '');

/** Profile links plus name and alias matches in `prose`. */
function mentionCount(prose: string, engine: MentionableEngine): number {
  const occurrences = (text: string): number => prose.split(text).length - 1;
  let count = occurrences(`/db/${engine.slug}/`) + occurrences(`/db/${engine.slug})`);
  for (const name of matchableNames(engine)) count += prose.match(wholeWord(name))?.length ?? 0;
  return count;
}

export function mentionsByEngine<P extends MentionablePost>(
  posts: P[],
  engines: MentionableEngine[],
): Map<string, P[]> {
  const result = new Map<string, P[]>();
  for (const post of posts) {
    const prose = withoutCode(post.body);
    for (const engine of engines) {
      if (mentionCount(prose, engine) === 0) continue;
      result.set(engine.slug, [...(result.get(engine.slug) ?? []), post]);
    }
  }
  return result;
}

/** The posts that feature each engine, by the rule on FEATURE_MIN_MENTIONS. */
export function featuresByEngine<P extends FeaturablePost>(
  posts: P[],
  engines: MentionableEngine[],
): Map<string, P[]> {
  const result = new Map<string, P[]>();
  for (const post of posts) {
    const prose = withoutCode(post.body);
    const counts = engines.map((engine) => mentionCount(prose, engine));
    const total = counts.reduce((sum, count) => sum + count, 0);
    engines.forEach((engine, index) => {
      const count = counts[index] ?? 0;
      const inTitle = matchableNames(engine).some((name) => wholeWord(name).test(post.title));
      const inDepth = count >= FEATURE_MIN_MENTIONS && count >= total * FEATURE_MIN_SHARE;
      if (inTitle || inDepth) result.set(engine.slug, [...(result.get(engine.slug) ?? []), post]);
    });
  }
  return result;
}
