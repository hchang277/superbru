import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class GoogleCallbackGuard extends AuthGuard('google') {
  handleRequest(err: any, user: any, info: any) {
    if (err || !user) {
      return {
        oauthError: true,
        message:
          err?.message ||
          info?.message ||
          'Could not get user info from Google',
        errorCode: err?.status || err?.statusCode || 401,
      };
    }

    return user;
  }
}
