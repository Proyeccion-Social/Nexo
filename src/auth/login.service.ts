import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { SessionService, type Grant } from './session.service.js';
import type { LoginDto } from './login.dto.js';
import { AccountRepository } from './account.repository.js';
import type { UserRole } from './user-role.js';
import { PASSWORD_HASHER, type PasswordHasher } from './password-hasher.js';

const DUMMY_PASSWORD_HASH = '$2b$12$cU8b3VCDT2cvk8PFvXu3C.wi5Ie/.h.rCoj6WV6fZG2u.ixed9Dx6';

export interface AuthenticatedUser {
  id: string;
  email: string;
  nickname: string;
  role: UserRole;
}

/** La misma respuesta para correo inexistente, contraseña mala y cuenta nueva sin verificar (R085). */
export const LOGIN_REJECTED = 'Correo o contraseña incorrectos, o cuenta sin verificar';

@Injectable()
export class LoginService {
  constructor(
    private readonly users: AccountRepository,
    @Inject(PASSWORD_HASHER) private readonly passwords: PasswordHasher,
    private readonly sessions: SessionService,
  ) {}

  async login(input: LoginDto): Promise<Grant> {
    const user = await this.users.findByEmail(input.email.toLowerCase());
    const validPassword = await this.passwords.verify(
      input.password, user?.active && !user.pending ? user.passwordHash : DUMMY_PASSWORD_HASH,
    );
    if (!user?.active || user.pending || !validPassword) {
      throw new UnauthorizedException(LOGIN_REJECTED);
    }
    return this.sessions.open(user.id);
  }
}
