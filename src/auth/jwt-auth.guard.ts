import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC } from './public.decorator.js';
import { ALLOW_UNVERIFIED } from './allow-unverified.decorator.js';
import { AccessTokenService } from './access-token.service.js';
import type { AuthenticatedUser } from './login.service.js';

export const emailNotVerified = () => new ForbiddenException({ statusCode: 403, error: 'Forbidden', code: 'EMAIL_NOT_VERIFIED',
  message: 'Confirma tu correo para guardar cambios.' });

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: AccessTokenService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC,
      [context.getHandler(), context.getClass()])) return true;

    const request = context.switchToHttp().getRequest<{
      method: string; headers: { authorization?: string }; user?: AuthenticatedUser; emailVerified?: boolean;
    }>();
    const { emailVerified, ...user } = await this.tokens.authenticate(request.headers.authorization);
    request.user = user;
    request.emailVerified = emailVerified;
    // Sin verificar solo se lee. Se prohíbe por defecto: una ruta nueva que guarde queda cubierta (D081).
    if (!emailVerified && request.method !== 'GET' && request.method !== 'HEAD'
      && !this.reflector.getAllAndOverride<boolean>(ALLOW_UNVERIFIED, [context.getHandler(), context.getClass()])) {
      throw emailNotVerified();
    }
    return true;
  }
}
