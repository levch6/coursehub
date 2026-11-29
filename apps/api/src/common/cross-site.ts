import type { RequestHandler } from 'express';

type Headers = Record<string, string | string[] | undefined>;

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

/**
 * A state-changing request sent by a browser from another site (CSRF).
 * SameSite=Lax cookies and JSON-only endpoints already stop the classic forms;
 * this is the second layer OWASP recommends. Browsers send Sec-Fetch-Site,
 * older ones at least Origin. A request with neither comes from a server (the
 * web app's proxy refreshing a session) or a tool, not from a page, so it passes.
 */
export function isCrossSiteRequest(
  method: string,
  headers: Headers,
  appOrigin: string,
): boolean {
  if (SAFE_METHODS.has(method.toUpperCase())) return false;
  const site = first(headers['sec-fetch-site']);
  // "none": typed by the user (address bar, bookmark), not sent by a page
  if (site) return site !== 'same-origin' && site !== 'none';
  const origin = first(headers.origin);
  if (origin) return origin !== appOrigin;
  return false;
}

/**
 * Rejects cross-site writes with 403 before they reach any route. `exempt`:
 * paths that read no cookies and carry their own proof (a signed link).
 */
export function crossSiteGuard(
  appUrl: string,
  exempt: string[] = [],
): RequestHandler {
  const appOrigin = new URL(appUrl).origin;
  return (req, res, next) => {
    if (
      exempt.includes(req.path) ||
      !isCrossSiteRequest(req.method, req.headers, appOrigin)
    )
      return next();
    res.status(403).json({
      statusCode: 403,
      message: 'Запит з іншого сайту відхилено',
      error: 'Forbidden',
    });
  };
}
