import { describe, expect, it } from 'vitest';
import { decodeEntities } from './htmlEntities';

describe('decodeEntities', () => {
  it('decodes named and numeric entities in one pass', () => {
    expect(decodeEntities('A &amp; B &#34;C&#x27;')).toBe('A & B "C\'');
    expect(decodeEntities('&amp;lt;')).toBe('&lt;');
  });

  it('leaves plain text and unknown or out-of-range entities alone', () => {
    expect(decodeEntities('plain')).toBe('plain');
    expect(decodeEntities('&nbsp; &#0;')).toBe('&nbsp; &#0;');
  });
});
