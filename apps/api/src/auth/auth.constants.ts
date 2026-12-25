export { ACCESS_COOKIE, REFRESH_COOKIE } from '@coursehub/contracts';

export const ACCESS_TTL_SECONDS = 15 * 60;
/** "Remember me": the refresh token lives a month, otherwise until the browser closes (and a day at most). */
export const REFRESH_TTL_REMEMBER_SECONDS = 30 * 24 * 60 * 60;
export const REFRESH_TTL_SESSION_SECONDS = 24 * 60 * 60;

export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
/** Reset letters to one mailbox, whoever asks: one in five minutes, five a day. */
export const RESET_LETTER_PAUSE_SECONDS = 5 * 60;
export const RESET_LETTERS_A_DAY = 5;
/**
 * Sign-in attempts on one account in an hour, from any number of addresses. High
 * enough for its owner; a reset password opens the account again at once.
 */
export const LOGIN_ATTEMPTS_AN_HOUR = 50;

export const SESSION_ENDED = 'Сесія завершилась, увійдіть знову';
export const BCRYPT_COST = 12;
