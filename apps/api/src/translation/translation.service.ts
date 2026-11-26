import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { Translator } from './google-translator.js';

/** The site's languages: Ukrainian (the default) and English. */
export const SITE_LANGUAGES = ['uk', 'en'] as const;
export type SiteLanguage = (typeof SITE_LANGUAGES)[number];
export const isSiteLanguage = (value: unknown): value is SiteLanguage =>
  typeof value === 'string' &&
  (SITE_LANGUAGES as readonly string[]).includes(value);

/**
 * What is translated, in this order (the owner: descriptions only): English
 * descriptions for the Ukrainian site, Ukrainian ones for the English site.
 */
export const DIRECTIONS: ReadonlyArray<{ from: string; to: SiteLanguage }> = [
  { from: 'en', to: 'uk' },
  { from: 'uk', to: 'en' },
];

/** Google takes up to 128 texts per request; a few kilobytes keep a failed batch cheap. */
const BATCH_TEXTS = 25;
const BATCH_CHARS = 8_000;

export const sha256 = (text: string): string =>
  createHash('sha256').update(text).digest('hex');

export interface TranslationPass {
  translated: number;
  chars: number;
  /** Descriptions still waiting (budget spent or a provider error). */
  pending: number;
  platformIds: number[];
}

type DirectionPass = Omit<TranslationPass, 'platformIds'>;

/**
 * Machine translation of course descriptions into the site's other language
 * (English → Ukrainian, Ukrainian → English), kept next to the original. Only
 * new or changed descriptions are sent (their SHA-256 is stored), the most
 * rated courses first, and never more characters a month than the budget, so
 * the provider's free tier is not exceeded unnoticed.
 */
@Injectable()
export class TranslationService {
  private readonly logger = new Logger(TranslationService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly translator: Translator | null,
    private readonly monthlyChars: number,
  ) {}

  get enabled(): boolean {
    return this.translator !== null;
  }

  async usedThisMonth(now = new Date()): Promise<number> {
    const [row]: { chars: string }[] = await this.dataSource.query(
      `SELECT chars FROM translation_usage WHERE month = date_trunc('month', $1::timestamptz)::date`,
      [now],
    );
    return row ? Number(row.chars) : 0;
  }

  /** `only`: translate into these site languages alone (a one-off backfill). */
  async translatePending(
    now = new Date(),
    only?: readonly SiteLanguage[],
  ): Promise<TranslationPass> {
    const pass: TranslationPass = {
      translated: 0,
      chars: 0,
      pending: 0,
      platformIds: [],
    };
    if (!this.translator) return pass;
    const platforms = new Set<number>();
    let budget = this.monthlyChars - (await this.usedThisMonth(now));
    for (const direction of DIRECTIONS.filter(
      (d) => !only || only.includes(d.to),
    )) {
      const done = await this.translateDirection(
        this.translator,
        direction,
        budget,
        now,
        platforms,
      );
      budget -= done.chars;
      pass.translated += done.translated;
      pass.chars += done.chars;
      pass.pending += done.pending;
    }
    pass.platformIds = [...platforms];
    if (pass.translated > 0 || pass.pending > 0) {
      this.logger.log(
        `translated ${pass.translated} description(s), ${pass.chars} characters; ${pass.pending} waiting`,
      );
    }
    return pass;
  }

  private async translateDirection(
    translator: Translator,
    { from, to }: { from: string; to: SiteLanguage },
    startBudget: number,
    now: Date,
    platforms: Set<number>,
  ): Promise<DirectionPass> {
    const pass: DirectionPass = { translated: 0, chars: 0, pending: 0 };
    const pending: { id: number; platform_id: number; description: string }[] =
      await this.dataSource.query(
        `SELECT c.id, c.platform_id, c.description
         FROM courses c
         LEFT JOIN course_translations t ON t.course_id = c.id AND t.lang = $1
         WHERE NOT c.is_stale AND c.language = $2 AND c.description IS NOT NULL
           AND (t.course_id IS NULL OR t.source_hash <> encode(sha256(convert_to(c.description, 'UTF8')), 'hex'))
         ORDER BY c.ratings_count DESC NULLS LAST, c.id`,
        [to, from],
      );
    let budget = startBudget;
    let index = 0;
    while (index < pending.length) {
      const batch: typeof pending = [];
      let size = 0;
      while (
        index < pending.length &&
        batch.length < BATCH_TEXTS &&
        // a long description goes alone rather than never
        (batch.length === 0
          ? pending[index].description.length <= budget
          : size + pending[index].description.length <=
            Math.min(BATCH_CHARS, budget))
      ) {
        size += pending[index].description.length;
        batch.push(pending[index++]);
      }
      if (batch.length === 0) break; // the month's budget is spent
      let translations: string[];
      try {
        translations = await translator.translate(
          batch.map((c) => c.description),
          from,
          to,
        );
      } catch (error) {
        this.logger.error(
          `${error instanceof Error ? error.message : String(error)}; the rest waits for the next pass`,
        );
        index -= batch.length;
        break;
      }
      await this.dataSource.transaction(async (manager) => {
        await manager.query(
          `INSERT INTO translation_usage (month, chars) VALUES (date_trunc('month', $1::timestamptz)::date, $2)
           ON CONFLICT (month) DO UPDATE SET chars = translation_usage.chars + EXCLUDED.chars`,
          [now, size],
        );
        for (const [i, course] of batch.entries()) {
          await manager.query(
            `INSERT INTO course_translations (course_id, lang, source_hash, description, provider, translated_at)
             VALUES ($1, $2, $3, $4, $5, now())
             ON CONFLICT (course_id, lang) DO UPDATE SET source_hash = EXCLUDED.source_hash,
               description = EXCLUDED.description, provider = EXCLUDED.provider, translated_at = now()`,
            [
              course.id,
              to,
              sha256(course.description),
              translations[i],
              translator.provider,
            ],
          );
          platforms.add(course.platform_id);
        }
      });
      budget -= size;
      pass.translated += batch.length;
      pass.chars += size;
    }
    pass.pending = pending.length - index;
    return pass;
  }
}
