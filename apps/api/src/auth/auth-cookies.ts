import type { Response } from 'express';
import {
  ACCESS_COOKIE,
  ACCESS_TTL_SECONDS,
  REFRESH_COOKIE,
  REFRESH_TTL_REMEMBER_SECONDS,
} from './auth.constants.js';
import type { IssuedTokens } from './tokens.service.js';

/**
 * httpOnly (no access from scripts) and SameSite=Lax: a cross-site POST carries
 * no cookies, which is the CSRF protection together with JSON-only endpoints.
 */
const base = (secure: boolean) =>
  ({ httpOnly: true, sameSite: 'lax', secure, path: '/' }) as const;

export function setAuthCookies(
  res: Response,
  tokens: IssuedTokens,
  secure: boolean,
): void {
  res.cookie(ACCESS_COOKIE, tokens.access, {
    ...base(secure),
    maxAge: ACCESS_TTL_SECONDS * 1000,
  });
  res.cookie(REFRESH_COOKIE, tokens.refresh, {
    ...base(secure),
    // without "remember me" it is a session cookie: gone when the browser closes
    ...(tokens.remember && { maxAge: REFRESH_TTL_REMEMBER_SECONDS * 1000 }),
  });
}

export function clearAuthCookies(res: Response, secure: boolean): void {
  res.clearCookie(ACCESS_COOKIE, base(secure));
  res.clearCookie(REFRESH_COOKIE, base(secure));
}
