import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC } from './public.decorator.js';
import { AccessTokenService } from './access-token.service.js';
import type { AuthenticatedUser } from './login.service.js';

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
      headers: { authorization?: string }; user?: AuthenticatedUser;
    }>();
    request.user = await this.tokens.authenticate(request.headers.authorization);
    return true;
  }
}
