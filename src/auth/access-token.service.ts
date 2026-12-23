import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { USER_REPOSITORY, type UserRepository } from './user.repository.js';
import { signingSecret, type AuthenticatedUser } from './login.service.js';

/** Quién envía una cabecera Authorization. Lo usan el guard y las rutas públicas que a veces piden sesión. */
@Injectable()
export class AccessTokenService {
  constructor(
    private readonly jwt: JwtService,
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
  ) {}

  /** Usuario activo del token Bearer; sin él, o si no vale, responde 401. */
  async authenticate(authorization: string | undefined): Promise<AuthenticatedUser> {
    const match = /^Bearer (\S+)$/i.exec(authorization ?? '');
    if (!match) throw new UnauthorizedException('Se requiere un token Bearer');
    const secret = signingSecret();
    try {
      const claims = await this.jwt.verifyAsync<{ sub?: unknown }>(match[1],
        { secret, algorithms: ['HS256'] });
      if (typeof claims.sub !== 'string') throw new UnauthorizedException();
      const user = await this.users.findById(claims.sub);
      if (!user?.active) throw new UnauthorizedException();
      return { id: user.id, email: user.email, nickname: user.nickname, role: user.role };
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Token inválido o vencido');
    }
  }
}
