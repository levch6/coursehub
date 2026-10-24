import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { MailModule } from '../mail/mail.module.js';
import { RedisModule } from '../redis/redis.module.js';
import { AuthController } from './auth.controller.js';
import { AdminGuard } from './admin.guard.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { RefreshTokenStore } from './refresh-token.store.js';
import { TokensService } from './tokens.service.js';

/** Global: AuthGuard and the auth service are used by the account modules. */
@Global()
@Module({
  imports: [
    JwtModule.register({}),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    MailModule,
    RedisModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    TokensService,
    RefreshTokenStore,
    AuthGuard,
    AdminGuard,
  ],
  exports: [AuthService, TokensService, AuthGuard, AdminGuard],
})
export class AuthModule {}
