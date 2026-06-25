import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class GoogleLoginDto {
  @ApiProperty({
    description:
      'Google ID token returned by the mobile/web Google Sign-In SDK. The backend verifies this token with Google, then returns Superbru accessToken and refreshToken.',
    example: 'eyJhbGciOiJSUzI1NiIsImtpZCI6Ij...',
  })
  @IsString()
  @MinLength(1)
  idToken!: string;
}
