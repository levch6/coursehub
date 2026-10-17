export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';

export const ACCESS_TTL_SECONDS = 15 * 60;
/** "Remember me": the refresh token lives a month, otherwise until the browser closes (and a day at most). */
export const REFRESH_TTL_REMEMBER_SECONDS = 30 * 24 * 60 * 60;
export const REFRESH_TTL_SESSION_SECONDS = 24 * 60 * 60;

export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
export const BCRYPT_COST = 12;
