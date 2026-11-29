import { describe, expect, it } from 'vitest';
import { PLACEHOLDER, type LegalBlock, type LegalDocument } from './legal';
import { BOT } from './bot';
import { PRIVACY } from './privacy';
import { TERMS } from './terms';

const shape = (block: LegalBlock) =>
  typeof block === 'string'
    ? 'text'
    : 'list' in block
      ? `list:${block.list.length}`
      : `table:${block.table.head.length}x${block.table.rows.length}`;

const texts = (block: LegalBlock): string[] =>
  typeof block === 'string'
    ? [block]
    : 'list' in block
      ? block.list
      : [...block.table.head, ...block.table.rows.flat()];

const all = (doc: LegalDocument) =>
  [
    ...doc.summary,
    ...doc.sections.flatMap((s) => s.blocks.flatMap(texts)),
  ].join('\n');

describe.each([
  ['privacy policy', PRIVACY],
  ['terms of use', TERMS],
  ['bot page', BOT],
])('%s', (_, doc) => {
  it('says the same in both languages: sections, lists and tables match', () => {
    expect(doc.en.summary).toHaveLength(doc.uk.summary.length);
    expect(doc.en.sections.map((s) => s.blocks.map(shape))).toEqual(
      doc.uk.sections.map((s) => s.blocks.map(shape)),
    );
  });

  it('uses only the placeholders the page fills, the same in both languages', () => {
    const used = (text: string) =>
      (text.match(/\{[^}]*\}/g) ?? []).map((p) => p.replace(/:.*\}$/, '}'));
    for (const locale of ['uk', 'en'] as const) {
      const text = all(doc[locale]);
      const unknown = (text.match(/\{[^}]*\}/g) ?? []).filter(
        (p) => !new RegExp(`^${PLACEHOLDER.source}$`).test(p),
      );
      expect(unknown).toEqual([]);
    }
    expect(new Set(used(all(doc.en)))).toEqual(new Set(used(all(doc.uk))));
    expect(all(doc.uk)).toContain('{owner}');
  });
});
