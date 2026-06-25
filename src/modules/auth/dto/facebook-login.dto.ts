import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class FacebookLoginDto {
  @ApiProperty({
    description:
      'Facebook user access token returned by the mobile/web Facebook Login SDK. The backend validates it with Facebook debug_token, then returns Superbru accessToken and refreshToken.',
    example: 'EAABsbCS1iHgBO...',
  })
  @IsString()
  @MinLength(1)
  accessToken!: string;
}
