import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class GoogleLoginDto {
  @ApiProperty({ description: 'Google ID token returned by Google Sign-In' })
  @IsString()
  @MinLength(1)
  idToken!: string;
}
