import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, Matches } from 'class-validator';
import { MaxPasswordBytes } from './max-password-bytes.decorator.js';

export class LoginDto {
  @ApiProperty({ example: 'estudiante@udistrital.edu.co', format: 'email' })
  @IsString()
  @IsEmail({}, { message: 'El correo debe pertenecer a @udistrital.edu.co' })
  @Matches(/^[^\s@]+@udistrital\.edu\.co$/i, { message: 'El correo debe pertenecer a @udistrital.edu.co' })
  email!: string;

  @ApiProperty({ writeOnly: true, description: 'Máximo 72 bytes UTF-8.' })
  @IsString()
  @IsNotEmpty({ message: 'Escribe tu contraseña' })
  @MaxPasswordBytes()
  password!: string;
}
