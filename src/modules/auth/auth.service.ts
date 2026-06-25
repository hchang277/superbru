import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import axios from 'axios';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { Model, Types } from 'mongoose';
import { UsersService } from '../users/users.service';
import { UserEntity } from '../users/users.repository';
import { FacebookLoginDto } from './dto/facebook-login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { GoogleOAuthProfile } from './types/oauth-payload';
import {
  PasswordResetToken,
  PasswordResetTokenDocument,
} from './schemas/password-reset-token.schema';
import { RefreshSession, RefreshSessionDocument } from './schemas/refresh-session.schema';

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: UserEntity;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    @InjectModel(RefreshSession.name)
    private readonly refreshSessionModel: Model<RefreshSessionDocument>,
    @InjectModel(PasswordResetToken.name)
    private readonly passwordResetTokenModel: Model<PasswordResetTokenDocument>,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponse> {
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.usersService.createLocalUser({
      email: dto.email,
      passwordHash,
      name: dto.name,
    });

    return this.issueAuthResponse(user);
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = await this.usersService.findAuthByEmail(dto.email);
    if (!user?.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const { passwordHash, ...publicUser } = user;
    return this.issueAuthResponse(publicUser);
  }

  async googleLogin(dto: GoogleLoginDto): Promise<AuthResponse> {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      throw new InternalServerErrorException('GOOGLE_CLIENT_ID is not configured');
    }

    try {
      const response = await axios.get('https://oauth2.googleapis.com/tokeninfo', {
        params: { id_token: dto.idToken },
      });
      const profile = response.data;
      const emailVerified =
        profile.email_verified === true || profile.email_verified === 'true';

      if (profile.aud !== clientId || !emailVerified || !profile.email) {
        throw new UnauthorizedException('Invalid Google token');
      }

      const user = await this.usersService.findOrCreateGoogleUser({
        googleId: profile.sub,
        email: profile.email,
        name: profile.name,
        avatarUrl: profile.picture,
      });

      return this.issueAuthResponse(user);
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Invalid Google token');
    }
  }

  async validateGoogleOAuthLogin(profile: GoogleOAuthProfile): Promise<AuthResponse> {
    if (!profile.providerId || !profile.email) {
      throw new UnauthorizedException('Could not get user info from Google');
    }

    const user = await this.usersService.findOrCreateGoogleUser({
      googleId: profile.providerId,
      email: profile.email,
      name: profile.name,
      avatarUrl: profile.photo,
    });

    return this.issueAuthResponse(user);
  }

  async facebookLogin(dto: FacebookLoginDto): Promise<AuthResponse> {
    const appId = process.env.FACEBOOK_APP_ID;
    const appSecret = process.env.FACEBOOK_APP_SECRET;
    if (!appId || !appSecret) {
      throw new InternalServerErrorException('Facebook credentials are not configured');
    }

    try {
      const appAccessToken = `${appId}|${appSecret}`;
      const debugResponse = await axios.get('https://graph.facebook.com/debug_token', {
        params: {
          input_token: dto.accessToken,
          access_token: appAccessToken,
        },
      });
      const debugData = debugResponse.data?.data;

      if (!debugData?.is_valid || debugData.app_id !== appId) {
        throw new UnauthorizedException('Invalid Facebook token');
      }

      const profileResponse = await axios.get('https://graph.facebook.com/me', {
        params: {
          fields: 'id,name,email,picture',
          access_token: dto.accessToken,
        },
      });
      const profile = profileResponse.data;

      if (!profile.email) {
        throw new UnauthorizedException('Facebook account email is required');
      }

      const user = await this.usersService.findOrCreateFacebookUser({
        facebookId: profile.id,
        email: profile.email,
        name: profile.name,
        avatarUrl: profile.picture?.data?.url,
      });

      return this.issueAuthResponse(user);
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Invalid Facebook token');
    }
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<{ success: boolean }> {
    const user = await this.usersService.findByEmail(dto.email);
    if (!user) return { success: true };

    const token = this.generateOpaqueToken();
    const tokenHash = this.hashToken(token);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 60 * 60 * 1000);

    await this.passwordResetTokenModel
      .updateMany(
        { userId: new Types.ObjectId(user.id), usedAt: null },
        { $set: { usedAt: now } },
      )
      .exec();

    await this.passwordResetTokenModel.create({
      userId: new Types.ObjectId(user.id),
      tokenHash,
      expiresAt,
    });

    return { success: true };
  }

  async refresh(dto: RefreshTokenDto): Promise<AuthResponse> {
    const tokenHash = this.hashToken(dto.refreshToken);
    const session = await this.refreshSessionModel
      .findOne({
        refreshTokenHash: tokenHash,
        revokedAt: null,
      })
      .exec();

    if (!session || session.expiresAt <= new Date()) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.usersService.findById(session.userId.toString());
    if (!user) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    return this.issueAuthResponse(user);
  }

  async logout(userId: string): Promise<{ success: boolean }> {
    await this.refreshSessionModel
      .updateOne(
        {
          userId: new Types.ObjectId(userId),
          revokedAt: null,
        },
        { $set: { revokedAt: new Date() } },
      )
      .exec();

    return { success: true };
  }

  private async issueAuthResponse(user: UserEntity): Promise<AuthResponse> {
    const accessToken = await this.createAccessToken(user);
    const refreshToken = this.generateOpaqueToken();
    const refreshTokenHash = this.hashToken(refreshToken);
    const expiresAt = this.getRefreshExpiresAt();

    await this.refreshSessionModel
      .findOneAndUpdate(
        { userId: new Types.ObjectId(user.id) },
        {
          $set: {
            refreshTokenHash,
            expiresAt,
            revokedAt: null,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      )
      .exec();

    return {
      accessToken,
      refreshToken,
      user,
    };
  }

  private createAccessToken(user: UserEntity): Promise<string> {
    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret) {
      throw new InternalServerErrorException('JWT_ACCESS_SECRET is not configured');
    }

    return this.jwtService.signAsync(
      {
        sub: user.id,
        email: user.email,
      },
      {
        secret,
        expiresIn: (process.env.JWT_ACCESS_EXPIRES_IN || '15m') as any,
      },
    );
  }

  private getRefreshExpiresAt(): Date {
    const days = Number(process.env.REFRESH_TOKEN_EXPIRES_DAYS || 30);
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  private generateOpaqueToken(): string {
    return randomBytes(64).toString('hex');
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
