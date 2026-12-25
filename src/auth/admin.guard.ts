import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { emailNotVerified } from './jwt-auth.guard.js';
import { UserRole } from './user-role.js';

/** El rol lo pone el guard JWT desde la base de datos, no el cliente. */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user, emailVerified } = context.switchToHttp().getRequest<{ user?: { role?: string }; emailVerified?: boolean }>();
    if (user?.role !== UserRole.ADMINISTRADOR) throw new ForbiddenException('Se requiere el rol administrador');
    if (!emailVerified) throw emailNotVerified();
    return true;
  }
}
