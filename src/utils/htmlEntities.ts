/**
 * Knowlg's HTML sanitizer escapes every string it saves (`&` -> `&amp;`, `"` -> `&#34;`), so names
 * read back from it are HTML text. React renders text literally, so without decoding a learner sees
 * "Communication &amp; Ethics". Ported from the portal's `utils/htmlEntities.ts`.
 */
const ENTITY = /&(#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|amp|lt|gt|quot|apos);/g;
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** One pass, so `&amp;lt;` becomes `&lt;` (what was typed), not `<`. Unknown entities are left as they are. */
export function decodeEntities(text: string): string {
  if (!text.includes('&')) return text;
  return text.replace(ENTITY, (match, body: string) => {
    const named = NAMED[body];
    if (named) return named;
    const hex = body[1] === 'x' || body[1] === 'X';
    const cp = hex ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
    return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : match;
  });
}
