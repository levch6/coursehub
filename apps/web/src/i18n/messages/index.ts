import type { Locale } from '../locales';
import { en } from './en';
import { uk } from './uk';

/** The shape every language provides: the Ukrainian texts define it. */
export type Messages = typeof uk;

export const messages: Record<Locale, Messages> = { uk, en };
