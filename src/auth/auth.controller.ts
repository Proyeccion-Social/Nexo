import { Body, Controller, Delete, Inject, Get, HttpCode, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import type { CookieRequest, CookieResponse } from './refresh-cookie.js';
import { ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiOperation, ApiResponse, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { RegisterDto } from './register.dto.js';
import { RegisterService } from './register.service.js';
import { LoginDto } from './login.dto.js';
import { LoginService, type AuthenticatedUser } from './login.service.js';
import { Public } from './public.decorator.js';
import { SessionService, type AccessToken, type Grant } from './session.service.js';
import { RateLimiter } from './rate-limit.js';
import { AccountCleanup } from './cleanup.js';
import { DeleteAccountDto, EmailDto, ResetPasswordDto, VerifyDto } from './link.dto.js';
import { OwnAccountService, type OwnAccount } from './own-account.service.js';
import { AllowUnverified } from './allow-unverified.decorator.js';
import { RecoveryService } from './recovery.service.js';
import { atLeast, MIN_RESPONSE_MS } from './min-duration.js';
import { VerificationService } from './verification.service.js';
import { readRefreshCookie, REFRESH_COOKIE, refreshCookieOptions, requireJson } from './refresh-cookie.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly registerService: RegisterService, private readonly loginService: LoginService,
    private readonly sessions: SessionService, private readonly limits: RateLimiter,
    private readonly verification: VerificationService, private readonly cleanup: AccountCleanup,
    @Inject(MIN_RESPONSE_MS) private readonly minimumMs: number, private readonly recovery: RecoveryService,
    private readonly ownAccount: OwnAccountService) {}

  @Post('register')
  @Public()
  @HttpCode(201)
  @ApiOperation({ summary: 'Registrar un estudiante con correo institucional' })
  @ApiResponse({ status: 201, description: 'Solicitud recibida: lo que sigue llega al correo. No dice si la cuenta ya existía.' })
  @ApiBadRequestResponse({ description: 'Datos de registro inválidos.' })
  @ApiConflictResponse({ description: 'El apodo ya está en uso.' })
  @ApiServiceUnavailableResponse({ description: 'La conexión a PostgreSQL no está configurada.' })
  async register(@Body() input: RegisterDto, @Req() request: CookieRequest): Promise<void> {
    await atLeast(this.minimumMs, async () => {
      await this.cleanup.purge();
      await this.limits.reserve('register', { ip: request.ip });
      await this.registerService.register(input);
    });
  }

  @Post('login')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Iniciar sesión y obtener un token de acceso' })
  @ApiResponse({ status: 200, description: 'Token Bearer de 15 minutos y cookie de renovación HttpOnly.' })
  @ApiUnauthorizedResponse({ description: 'Correo o contraseña incorrectos, o cuenta sin verificar.' })
  async login(@Body() input: LoginDto, @Req() request: CookieRequest,
    @Res({ passthrough: true }) response: CookieResponse): Promise<AccessToken> {
    await this.cleanup.purge();
    // Se cuenta antes de comprobar la contraseña y solo se descuenta si acierta.
    const attempt = await this.limits.reserve('login', { email: input.email, ip: request.ip });
    const grant = await this.loginService.login(input);
    await this.limits.release(attempt);
    return send(response, grant);
  }

  @Post('refresh')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Renovar la sesión con la cookie; exige Content-Type: application/json' })
  @ApiUnauthorizedResponse({ description: 'La sesión no existe, venció o el token ya se había usado.' })
  async refresh(@Req() request: CookieRequest, @Res({ passthrough: true }) response: CookieResponse): Promise<AccessToken> {
    requireJson(request.headers['content-type']);
    const grant = await this.sessions.refresh(readRefreshCookie(request.headers.cookie));
    if (!grant) {
      response.clearCookie(REFRESH_COOKIE, { ...refreshCookieOptions(), maxAge: undefined });
      throw new UnauthorizedException('La sesión ya no es válida');
    }
    return send(response, grant);
  }

  @Post('logout')
  @Public()
  @HttpCode(204)
  @ApiOperation({ summary: 'Cerrar la sesión de la cookie; exige Content-Type: application/json' })
  async logout(@Req() request: CookieRequest, @Res({ passthrough: true }) response: CookieResponse): Promise<void> {
    requireJson(request.headers['content-type']);
    await this.sessions.close(readRefreshCookie(request.headers.cookie));
    response.clearCookie(REFRESH_COOKIE, { ...refreshCookieOptions(), maxAge: undefined });
  }

  @Post('verify')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Confirmar el correo con el enlace recibido' })
  @ApiResponse({ status: 200, description: 'Cuenta nueva verificada, con la sesión iniciada.' })
  @ApiResponse({ status: 204, description: 'Cuenta anterior verificada.' })
  @ApiBadRequestResponse({ description: 'INVALID_LINK o PASSWORD_REQUIRED.' })
  @ApiUnauthorizedResponse({ description: 'La contraseña no es la de la cuenta.' })
  async verify(@Body() input: VerifyDto, @Req() request: CookieRequest,
    @Res({ passthrough: true }) response: CookieResponse): Promise<AccessToken | void> {
    await this.cleanup.purge();
    await this.limits.reserve('confirm', { ip: request.ip });
    const grant = await this.verification.confirm(input.token, input.password, request.ip);
    if (grant) return send(response, grant);
    response.status(204);
  }

  @Post('verification')
  @Public()
  @HttpCode(202)
  @ApiOperation({ summary: 'Reenviar el enlace de verificación; responde igual exista o no la cuenta' })
  async resend(@Body() input: EmailDto, @Req() request: CookieRequest): Promise<void> {
    await atLeast(this.minimumMs, async () => {
      await this.cleanup.purge();
      await this.limits.reserve('mail', { email: input.email, ip: request.ip });
      await this.verification.resend(input.email);
    });
  }

  @Post('password/forgot')
  @Public()
  @HttpCode(202)
  @ApiOperation({ summary: 'Pedir un enlace para cambiar la contraseña; responde igual exista o no la cuenta' })
  async forgot(@Body() input: EmailDto, @Req() request: CookieRequest): Promise<void> {
    await atLeast(this.minimumMs, async () => {
      await this.cleanup.purge();
      await this.limits.reserve('mail', { email: input.email, ip: request.ip });
      await this.recovery.forgot(input.email);
    });
  }

  @Post('password/reset')
  @Public()
  @HttpCode(204)
  @ApiOperation({ summary: 'Definir una contraseña nueva con el enlace; cierra todas las sesiones' })
  @ApiBadRequestResponse({ description: 'INVALID_LINK o contraseña inválida.' })
  async reset(@Body() input: ResetPasswordDto, @Req() request: CookieRequest): Promise<void> {
    await this.cleanup.purge();
    await this.limits.reserve('confirm', { ip: request.ip });
    await this.recovery.reset(input.token, input.password);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Consultar los datos de la propia cuenta' })
  @ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
  me(@Req() request: { user: AuthenticatedUser }): Promise<OwnAccount> {
    return this.ownAccount.view(request.user.id);
  }

  @Delete('me')
  @ApiBearerAuth()
  @AllowUnverified()
  @HttpCode(204)
  @ApiOperation({ summary: 'Eliminar la propia cuenta y todos sus datos' })
  @ApiResponse({ status: 403, description: 'WRONG_PASSWORD.' })
  async remove(@Body() input: DeleteAccountDto, @Req() request: CookieRequest & { user: AuthenticatedUser },
    @Res({ passthrough: true }) response: CookieResponse): Promise<void> {
    await this.ownAccount.remove(request.user.id, input.password, request.ip);
    response.clearCookie(REFRESH_COOKIE, { ...refreshCookieOptions(), maxAge: undefined });
  }
}

/** El token de renovación solo viaja en la cookie, nunca en el cuerpo. */
function send(response: CookieResponse, { refresh, ...access }: Grant): AccessToken {
  if (refresh) response.cookie(REFRESH_COOKIE, refresh, refreshCookieOptions());
  return access;
}
