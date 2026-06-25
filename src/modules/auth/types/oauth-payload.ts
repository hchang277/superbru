export interface GoogleOAuthProfile {
  provider: 'google';
  providerId: string;
  email: string;
  name?: string;
  photo?: string;
}
