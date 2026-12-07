import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import {
  TranslationRefusedError,
  type Translator,
} from './google-translator.js';
import type { TranslatedField } from './translation.entities.js';

/** The site's languages: Ukrainian (the default) and English. */
export const SITE_LANGUAGES = ['uk', 'en'] as const;
export type SiteLanguage = (typeof SITE_LANGUAGES)[number];
export const isSiteLanguage = (value: unknown): value is SiteLanguage =>
  typeof value === 'string' &&
  (SITE_LANGUAGES as readonly string[]).includes(value);

export interface TranslationJob {
  field: TranslatedField;
  /**
   * The courses' language; null: the provider detects it (Ukrainian titles,
   * descriptions in neither site language).
   */
  from: string | null;
  to: SiteLanguage;
}

/**
 * What is translated, in this order (the owner's rules), so that a short
 * budget goes to the site languages first. Titles in Ukrainian into English
 * only: English is the shared language, while the Ukrainian site keeps the
 * platforms' titles. Descriptions (not syllabi: their terms read worse
 * translated): English ones for the Ukrainian site, Ukrainian ones for the
 * English site, then those in other languages (Spanish, French...) for both.
 */
const JOBS: readonly TranslationJob[] = [
  { field: 'title', from: null, to: 'en' },
  { field: 'description', from: 'en', to: 'uk' },
  { field: 'description', from: 'uk', to: 'en' },
  { field: 'description', from: null, to: 'uk' },
  { field: 'description', from: null, to: 'en' },
];

/**
 * The courses a job is about, as SQL on `c` with its parameters after the
 * target language. A title is Ukrainian when it has Cyrillic letters; a
 * description without a source language is one in neither site language (a
 * course of unknown language is left alone).
 */
function subject({ field, from }: TranslationJob): [string, unknown[]] {
  if (field === 'title') return [`c.title ~ '[А-яІіЇїЄєҐґ]'`, []];
  return from
    ? ['c.language = $2 AND c.description IS NOT NULL', [from]]
    : [
        'c.language <> ALL($2::text[]) AND c.description IS NOT NULL',
        [[...SITE_LANGUAGES]],
      ];
}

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
  /** Texts the provider refused (HTTP 400 or 413): kept untranslated until they change. */
  refused: number;
  platformIds: number[];
}

type JobPass = Omit<TranslationPass, 'platformIds'>;

/**
 * Machine translation of course texts into the site's other language (see
 * JOBS), kept next to the original. Only new or changed texts are sent (their
 * SHA-256 is stored), the most rated courses first, and never more characters
 * a month than the budget, so the provider's free tier is not exceeded unnoticed.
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
      refused: 0,
      platformIds: [],
    };
    if (!this.translator) return pass;
    const platforms = new Set<number>();
    let budget = this.monthlyChars - (await this.usedThisMonth(now));
    for (const job of JOBS.filter((j) => !only || only.includes(j.to))) {
      const done = await this.translateJob(
        this.translator,
        job,
        budget,
        now,
        platforms,
      );
      budget -= done.chars;
      pass.translated += done.translated;
      pass.chars += done.chars;
      pass.pending += done.pending;
      pass.refused += done.refused;
    }
    pass.platformIds = [...platforms];
    if (pass.translated > 0 || pass.pending > 0 || pass.refused > 0) {
      this.logger.log(
        `translated ${pass.translated} text(s), ${pass.chars} characters; ${pass.pending} waiting, ${pass.refused} refused`,
      );
    }
    return pass;
  }

  private async translateJob(
    translator: Translator,
    job: TranslationJob,
    startBudget: number,
    now: Date,
    platforms: Set<number>,
  ): Promise<JobPass> {
    const { field, from, to } = job;
    const pass: JobPass = { translated: 0, chars: 0, pending: 0, refused: 0 };
    const [where, params] = subject(job);
    // `field` is one of TranslatedField, never input: safe in the SQL text
    const pending: { id: number; platform_id: number; text: string }[] =
      await this.dataSource.query(
        `SELECT c.id, c.platform_id, c.${field} AS text
         FROM courses c
         LEFT JOIN course_translations t
           ON t.course_id = c.id AND t.lang = $1 AND t.field = '${field}'
         WHERE NOT c.is_stale AND ${where}
           AND (t.course_id IS NULL OR t.source_hash <> encode(sha256(convert_to(c.${field}, 'UTF8')), 'hex'))
         ORDER BY c.ratings_count DESC NULLS LAST, c.id`,
        [to, ...params],
      );
    let budget = startBudget;
    let index = 0;
    // after a refused batch: its texts go one by one, to find the one refused
    let oneByOne = 0;
    while (index < pending.length) {
      const batch: typeof pending = [];
      let size = 0;
      for (
        let next = pending[index];
        next &&
        batch.length < (oneByOne > 0 ? 1 : BATCH_TEXTS) &&
        // a long description goes alone rather than never
        (batch.length === 0
          ? next.text.length <= budget
          : size + next.text.length <= Math.min(BATCH_CHARS, budget));
        next = pending[++index]
      ) {
        size += next.text.length;
        batch.push(next);
      }
      const [first] = batch;
      if (!first) break; // the month's budget is spent
      oneByOne = Math.max(0, oneByOne - batch.length);
      let translations: string[];
      try {
        translations = await translator.translate(
          batch.map((c) => c.text),
          from,
          to,
        );
      } catch (error) {
        if (error instanceof TranslationRefusedError) {
          if (batch.length > 1) {
            index -= batch.length;
            oneByOne = batch.length;
            continue;
          }
          // this text alone is refused: kept as it is, like a text already in
          // the target language (never shown or indexed as a translation), so
          // that it is not sent again until it changes
          await this.store(first, to, field, first.text, 'refused');
          this.logger.warn(
            `course ${first.id}: ${field} into ${to} refused (${error.message}); kept untranslated until it changes`,
          );
          pass.refused++;
          continue;
        }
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
          // the translator answers one text per text sent (its own check)
          const translated = translations[i];
          if (translated === undefined) continue;
          await this.store(
            course,
            to,
            field,
            translated,
            translator.provider,
            manager,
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

  private store(
    course: { id: number; text: string },
    lang: string,
    field: string,
    text: string,
    provider: string,
    manager: Pick<EntityManager, 'query'> = this.dataSource,
  ) {
    return manager.query(
      `INSERT INTO course_translations (course_id, lang, field, source_hash, text, provider, translated_at)
       VALUES ($1, $2, $3, $4, $5, $6, now())
       ON CONFLICT (course_id, lang, field) DO UPDATE SET source_hash = EXCLUDED.source_hash,
         text = EXCLUDED.text, provider = EXCLUDED.provider, translated_at = now()`,
      [course.id, lang, field, sha256(course.text), text, provider],
    );
  }
}
