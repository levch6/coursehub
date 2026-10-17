import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { MailModule } from '../mail/mail.module.js';
import { AuthController } from './auth.controller.js';
import { AdminGuard } from './admin.guard.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { TokensService } from './tokens.service.js';

/** Global: AuthGuard and the auth service are used by the account modules. */
@Global()
@Module({
  imports: [
    JwtModule.register({}),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    MailModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, TokensService, AuthGuard, AdminGuard],
  exports: [AuthService, TokensService, AuthGuard, AdminGuard],
})
export class AuthModule {}
