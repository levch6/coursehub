import { describe, expect, it } from 'vitest';
import { PRIVACY, type PrivacyBlock } from './privacy';

const shape = (block: PrivacyBlock) =>
  typeof block === 'string'
    ? 'text'
    : 'list' in block
      ? `list:${block.list.length}`
      : `table:${block.table.head.length}x${block.table.rows.length}`;

const texts = (block: PrivacyBlock): string[] =>
  typeof block === 'string'
    ? [block]
    : 'list' in block
      ? block.list
      : [...block.table.head, ...block.table.rows.flat()];

describe('privacy policy', () => {
  it('says the same in both languages: sections, lists and tables match', () => {
    const { uk, en } = PRIVACY;
    expect(en.summary).toHaveLength(uk.summary.length);
    expect(en.sections.map((s) => s.blocks.map(shape))).toEqual(
      uk.sections.map((s) => s.blocks.map(shape)),
    );
  });

  it('uses only the placeholders the page fills, and names the controller and the address', () => {
    for (const policy of Object.values(PRIVACY)) {
      const all = [
        ...policy.summary,
        ...policy.sections.flatMap((s) => s.blocks.flatMap(texts)),
      ].join('\n');
      const unknown = (all.match(/\{[^}]*\}/g) ?? []).filter(
        (p) => p !== '{owner}' && p !== '{email}',
      );
      expect(unknown).toEqual([]);
      expect(all).toContain('{owner}');
      expect(all).toContain('{email}');
    }
  });
});
