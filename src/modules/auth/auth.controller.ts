import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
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
  googleLogin(@Body() dto: GoogleLoginDto) {
    return this.authService.googleLogin(dto);
  }

  @Public()
  @Get('google')
  @UseGuards(GoogleAuthGuard)
  @ApiOperation({ summary: 'Login with Google OAuth redirect' })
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
