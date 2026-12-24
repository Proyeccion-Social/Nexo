import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { existingAccountMail, studentCodeInUseMail, verificationMail } from '../mail/templates.js';
import { AccountRepository } from './account.repository.js';
import { appUrl, Links } from './links.js';
import { PASSWORD_HASHER, type PasswordHasher } from './password-hasher.js';
import type { RegisterDto } from './register.dto.js';

@Injectable()
export class RegisterService {
  constructor(
    private readonly users: AccountRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    private readonly links: Links,
  ) {}

  /**
   * Responde igual exista o no el correo o el código; lo que pasó se le cuenta por correo a quien
   * controla la dirección registrada (D077). Solo el apodo en uso se informa.
   */
  async register(input: RegisterDto): Promise<void> {
    const email = input.email.toLowerCase();
    const passwordHash = await this.hasher.hash(input.password);
    const result = await this.users.signUp({ email, nickname: input.nickname, studentCode: input.studentCode,
      entrySemester: `${input.studentCode.slice(0, 4)}-${input.studentCode[4] === '1' ? '1' : '2'}`, passwordHash });

    if (result.kind === 'nickname') throw new ConflictException('Ese apodo ya está en uso');
    if (result.kind === 'created') {
      await this.links.send(verificationMail(email, await this.links.create(result.id, 'VERIFY')));
    } else if (result.kind === 'email') {
      const link = result.pendingId ? await this.links.create(result.pendingId, 'VERIFY') : undefined;
      await this.links.send(existingAccountMail(email, appUrl(), link));
    } else {
      await this.links.send(studentCodeInUseMail(email, appUrl(), process.env.SUPPORT_EMAIL || undefined));
    }
  }
}
