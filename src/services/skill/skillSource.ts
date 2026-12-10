const fieldsOf = (node: object) => node as Record<string, unknown>;
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);

/**
 * A node's skill tags, read from `skillField`: the field its skill framework stores them in (the
 * framework's last category code - `skill` for most, `cuisine` for one whose last level is Cuisine;
 * see `frameworkSkillField`). Defaults to `skill` when the framework isn't known.
 *
 * The field wins; its `se_` copy (`se_skills`) is only a fallback, NOT a union: `se_skills` is the
 * search-enriched copy of `skill`, so unioning listed every competency twice. The fallback covers a
 * node whose own field is missing from the response but whose search copy is present.
 *
 * Mirrors the portal's `skillSource` in `services/learningPath/learningPathMapper.ts`.
 */
export function skillSource(node: object | undefined | null, skillField = 'skill'): string[] {
  if (!node) return [];
  const own = list(fieldsOf(node)[skillField]);
  return Array.from(new Set(own.length > 0 ? own : list(fieldsOf(node)[`se_${skillField}s`])));
}
