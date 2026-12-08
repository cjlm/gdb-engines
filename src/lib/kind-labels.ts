/**
 * How each catalogue `kind` is named in page titles and as the JSON-LD application category:
 * "Kuzu: Embedded Graph Database", "DuckPGQ: Graph Database Extension".
 */
export type Kind = 'database' | 'extension' | 'query-engine' | 'embedded' | 'library';

const CATEGORY_LABELS: Record<Kind, string> = {
  database: 'Graph Database',
  embedded: 'Embedded Graph Database',
  extension: 'Graph Database Extension',
  'query-engine': 'Graph Query Engine',
  library: 'Graph Library',
};

export function categoryLabel(kind: Kind): string {
  return CATEGORY_LABELS[kind];
}
