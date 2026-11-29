import { Injectable, type ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';

/**
 * The global rate limit, per client IP and route (R-36): every route gets the
 * module's default (120 a minute) unless it sets its own with `@Throttle`.
 *
 * Only requests from outside count. Everything from outside passes Caddy, which
 * always sets X-Forwarded-For (it does not trust one sent by the client), and
 * the API publishes no port of its own. The site's server-side rendering calls
 * the API straight from the web container without that header: all its calls
 * would share one address, and a busy minute of visitors would get the site
 * itself refused. When the web server acts for a visitor (refreshing a session)
 * it passes their address on, and that call counts for them.
 */
@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
  protected override shouldSkip(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    return Promise.resolve(!req.headers['x-forwarded-for']);
  }
}
