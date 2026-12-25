import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller.js';
import { BcryptPasswordHasher, PASSWORD_HASHER } from './password-hasher.js';
import { RegisterService } from './register.service.js';
import { AccountRepository } from './account.repository.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { LoginService } from './login.service.js';
import { AccessTokenService } from './access-token.service.js';
import { SessionService } from './session.service.js';
import { RateLimiter, TooManyAttemptsFilter } from './rate-limit.js';
import { Links } from './links.js';
import { AccountCleanup } from './cleanup.js';
import { VerificationService } from './verification.service.js';
import { RecoveryService } from './recovery.service.js';
import { OwnAccountService } from './own-account.service.js';
import { DEFAULT_MIN_RESPONSE_MS, MIN_RESPONSE_MS } from './min-duration.js';
import { MailModule } from '../mail/mail.module.js';

@Module({
  imports: [JwtModule.register({}), MailModule],
  controllers: [AuthController],
  providers: [
    RegisterService,
    LoginService,
    AccessTokenService,
    SessionService,
    RateLimiter,
    Links,
    AccountCleanup,
    VerificationService,
    RecoveryService,
    OwnAccountService,
    { provide: MIN_RESPONSE_MS, useValue: DEFAULT_MIN_RESPONSE_MS },
    { provide: APP_FILTER, useClass: TooManyAttemptsFilter },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
    AccountRepository,
  ],
  exports: [AccessTokenService],
})
export class AuthModule {}
