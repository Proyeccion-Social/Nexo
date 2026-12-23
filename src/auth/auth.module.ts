import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { AuthController } from './auth.controller.js';
import { BcryptPasswordHasher, PASSWORD_HASHER } from './password-hasher.js';
import { RegisterService } from './register.service.js';
import { TypeOrmUserRepository, UnavailableUserRepository } from './typeorm-user.repository.js';
import { USER_REPOSITORY } from './user.repository.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { LoginService } from './login.service.js';
import { AccessTokenService } from './access-token.service.js';

@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [
    RegisterService,
    LoginService,
    AccessTokenService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
    {
      provide: USER_REPOSITORY,
      inject: [DataSource],
      useFactory: (dataSource: DataSource | null) => dataSource
        ? new TypeOrmUserRepository(dataSource) : new UnavailableUserRepository(),
    },
  ],
  exports: [AccessTokenService],
})
export class AuthModule {}
