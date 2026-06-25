import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class FacebookLoginDto {
  @ApiProperty({ description: 'Facebook user access token' })
  @IsString()
  @MinLength(1)
  accessToken!: string;
}
