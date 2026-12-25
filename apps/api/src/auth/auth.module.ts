import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { ClientThrottlerGuard } from '../common/client-throttler.guard.js';
import { MailModule } from '../mail/mail.module.js';
import { RedisModule } from '../redis/redis.module.js';
import { AuthController } from './auth.controller.js';
import { AdminGuard } from './admin.guard.js';
import { AttemptCounter } from './attempt-counter.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { RefreshTokenStore } from './refresh-token.store.js';
import { TokensService } from './tokens.service.js';

/** Global: AuthGuard and the auth service are used by the account modules. */
@Global()
@Module({
  imports: [
    JwtModule.register({}),
    // per client IP and route; routes with their own @Throttle keep theirs
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 120 }],
      errorMessage: 'Забагато запитів: зачекайте хвилину',
    }),
    MailModule,
    RedisModule,
  ],
  controllers: [AuthController],
  providers: [
    { provide: APP_GUARD, useClass: ClientThrottlerGuard },
    AuthService,
    TokensService,
    RefreshTokenStore,
    AttemptCounter,
    AuthGuard,
    AdminGuard,
  ],
  exports: [AuthService, TokensService, AuthGuard, AdminGuard],
})
export class AuthModule {}
