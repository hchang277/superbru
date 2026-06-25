import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  getAuthenticateOptions(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const state = request?.query?.state || request?.query?.platform;
    const options: Record<string, unknown> = {
      scope: ['email', 'profile'],
      accessType: 'offline',
      prompt: 'consent',
    };

    if (state) {
      options.state = typeof state === 'string' ? state : JSON.stringify(state);
    }

    return options;
  }
}
