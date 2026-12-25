import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { MaxPasswordBytes } from './max-password-bytes.decorator.js';

export class EmailDto {
  @ApiProperty({ example: 'estudiante@udistrital.edu.co', format: 'email' })
  @IsString()
  @IsEmail()
  @Matches(/^[^\s@]+@udistrital\.edu\.co$/i, { message: 'El correo debe pertenecer a @udistrital.edu.co' })
  email!: string;
}

export class VerifyDto {
  @ApiProperty({ writeOnly: true, description: 'El que viene tras #token= en el enlace.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  token!: string;

  @ApiPropertyOptional({ writeOnly: true, description: 'Obligatoria para una cuenta nueva.' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxPasswordBytes()
  password?: string;
}

export class ResetPasswordDto {
  @ApiProperty({ writeOnly: true, description: 'El que viene tras #token= en el enlace.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  token!: string;

  @ApiProperty({ minLength: 8, writeOnly: true, description: 'Mínimo 8 caracteres y máximo 72 bytes UTF-8.' })
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @MaxPasswordBytes()
  password!: string;
}

export class DeleteAccountDto {
  @ApiProperty({ writeOnly: true, description: 'La contraseña de la cuenta, como confirmación.' })
  @IsString()
  @IsNotEmpty()
  @MaxPasswordBytes()
  password!: string;
}
