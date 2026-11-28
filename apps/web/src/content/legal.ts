/**
 * The site's legal pages (the privacy policy, the terms of use) as data, in
 * both site languages, drawn by `LegalPage`. Placeholders are filled when a
 * page is served, from the server's settings rather than the repository:
 *
 * - `{owner}`: who runs the site (`SITE_OWNER`, `SITE_OWNER_LATIN` on /en);
 * - `{email}`: the address for requests about personal data (`PRIVACY_EMAIL`);
 * - `{contact}`: the address for everything else, rights holders included
 *   (`CONTACT_EMAIL`);
 * - `{privacy:text}`, `{terms:text}`: a link to the other page, with its words
 *   in the case the sentence needs.
 */
export type LegalBlock =
  string | { list: string[] } | { table: { head: string[]; rows: string[][] } };

export interface LegalDocument {
  title: string;
  updated: string;
  summaryTitle: string;
  summary: string[];
  sections: { title: string; blocks: LegalBlock[] }[];
}

/** Splits a text into plain parts and placeholders (kept, in odd places). */
export const PLACEHOLDER =
  /(\{owner\}|\{email\}|\{contact\}|\{(?:privacy|terms):[^}]+\})/;
