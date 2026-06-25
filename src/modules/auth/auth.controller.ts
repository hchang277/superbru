import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExcludeEndpoint,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { AuthService } from './auth.service';
import { FacebookLoginDto } from './dto/facebook-login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { GoogleAuthGuard } from './guards/google-auth.guard';
import { GoogleCallbackGuard } from './guards/google-callback.guard';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Public()
  @Post('google-login')
  @ApiOperation({
    summary: 'Login with Google ID token for mobile/web clients',
    description:
      'Use this endpoint for mobile apps. The client logs in with the Google Sign-In SDK, sends the returned idToken here, and receives the backend accessToken, refreshToken, and user. This is different from GET /auth/google, which is the browser redirect flow.',
  })
  @ApiResponse({
    status: 201,
    description:
      'Google token is valid. Returns Superbru accessToken, refreshToken, and user.',
    schema: {
      example: {
        accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        refreshToken: '17d300b84cee667eaddeac8484fd185de...',
        user: {
          id: '6a3ca4f52edbf96f3fc79534',
          email: 'user@gmail.com',
          name: 'Google User',
          avatarUrl: 'https://lh3.googleusercontent.com/...',
          providers: ['google'],
          googleId: '109876543210987654321',
          createdAt: '2026-06-25T06:00:00.000Z',
          updatedAt: '2026-06-25T06:00:00.000Z',
        },
      },
    },
  })
  googleLogin(@Body() dto: GoogleLoginDto) {
    return this.authService.googleLogin(dto);
  }

  @Public()
  @Get('google')
  @UseGuards(GoogleAuthGuard)
  @ApiOperation({
    summary: 'Login with Google OAuth redirect for browser testing',
    description:
      'Open this URL in a browser to test Google OAuth redirect login. It redirects to Google, then returns an encoded JSON response through /auth/callback. Mobile apps should usually use POST /auth/google-login instead.',
  })
  googleAuth() {
    // Passport redirects to Google.
  }

  @Public()
  @Get('google/callback')
  @ApiExcludeEndpoint()
  @UseGuards(GoogleCallbackGuard)
  googleAuthRedirect(@Req() request: any, @Res() response: Response) {
    const authResponse = request.user;
    const redirectUrl = this.buildRedirectUrl(request);

    if (!authResponse || authResponse.oauthError) {
      return response.redirect(
        redirectUrl(
          encodeURIComponent(
            JSON.stringify({
              success: false,
              message:
                authResponse?.message ||
                'Could not get user info from Google',
              errorCode: authResponse?.errorCode || 401,
            }),
          ),
        ),
      );
    }

    return response.redirect(
      redirectUrl(
        encodeURIComponent(
          JSON.stringify({
            success: true,
            ...authResponse,
          }),
        ),
      ),
    );
  }

  @Public()
  @Get('open')
  @ApiExcludeEndpoint()
  openRedirect(@Req() request: any, @Res() response: Response) {
    const redirect = request.query?.redirect;
    if (!redirect || typeof redirect !== 'string') {
      return response.status(400).send('Missing redirect');
    }

    return response.redirect(decodeURIComponent(redirect));
  }

  @Public()
  @Get('callback')
  @ApiExcludeEndpoint()
  localCallback(@Req() request: any, @Res() response: Response) {
    const encodedResponse = request.query?.response;
    if (!encodedResponse || typeof encodedResponse !== 'string') {
      return response.status(400).json({
        success: false,
        message: 'Missing response',
      });
    }

    try {
      return response.json(JSON.parse(decodeURIComponent(encodedResponse)));
    } catch {
      return response.status(400).json({
        success: false,
        message: 'Invalid response',
      });
    }
  }

  @Public()
  @Post('facebook-login')
  @ApiOperation({
    summary: 'Login with Facebook access token for mobile/web clients',
    description:
      'The client logs in with the Facebook Login SDK, sends the returned accessToken here, and receives the backend accessToken, refreshToken, and user. The backend validates the token with Facebook debug_token and reads id, name, email, and picture from Facebook Graph API.',
  })
  @ApiResponse({
    status: 201,
    description:
      'Facebook token is valid. Returns Superbru accessToken, refreshToken, and user.',
    schema: {
      example: {
        accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        refreshToken: '17d300b84cee667eaddeac8484fd185de...',
        user: {
          id: '6a3ca4f52edbf96f3fc79534',
          email: 'user@example.com',
          name: 'Facebook User',
          avatarUrl: 'https://platform-lookaside.fbsbx.com/...',
          providers: ['facebook'],
          facebookId: '1234567890',
          createdAt: '2026-06-25T06:00:00.000Z',
          updatedAt: '2026-06-25T06:00:00.000Z',
        },
      },
    },
  })
  facebookLogin(@Body() dto: FacebookLoginDto) {
    return this.authService.facebookLogin(dto);
  }

  @Public()
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @Post('refresh')
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto);
  }

  @ApiBearerAuth('access-token')
  @Post('logout')
  logout(@Req() request: any) {
    return this.authService.logout(request.user.sub);
  }

  private buildRedirectUrl(request: any) {
    const platform = this.getPlatform(request);
    const appLinkBase = this.getAppLinkBase();

    return (encodedResponse: string) => {
      if (platform === 'ios' || platform === 'android') {
        const scheme = process.env.MOBILE_APP_SCHEME || 'superbru';
        const appSchemeUrl = `${scheme}://auth/callback?response=${encodedResponse}`;
        return `${appLinkBase}/auth/open?redirect=${encodeURIComponent(appSchemeUrl)}`;
      }

      return `${appLinkBase}/auth/callback?response=${encodedResponse}`;
    };
  }

  private getPlatform(request: any) {
    let platform = String(request?.query?.platform || '').toLowerCase();
    if (platform || !request?.query?.state) return platform;

    let rawState = String(request.query.state || '');
    try {
      rawState = decodeURIComponent(rawState);
    } catch {
      // Ignore invalid URL encoding.
    }

    try {
      const parsed = JSON.parse(rawState);
      platform = String(parsed?.platform || '').toLowerCase();
    } catch {
      if (['ios', 'android'].includes(rawState.toLowerCase())) {
        platform = rawState.toLowerCase();
      }
    }

    return platform;
  }

  private getAppLinkBase() {
    const raw = (process.env.APP_LINK_DOMAIN || `http://localhost:${process.env.PORT || 2155}`)
      .toString()
      .trim()
      .replace(/\/+$/, '');

    return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  }
}
