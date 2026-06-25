import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User, UserDocument, UserProvider } from './schemas/user.schema';

export interface UserEntity {
  id: string;
  email: string;
  name?: string;
  avatarUrl?: string;
  providers: UserProvider[];
  googleId?: string;
  facebookId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserAuthRecord extends UserEntity {
  passwordHash?: string;
}

@Injectable()
export class UsersRepository {
  constructor(
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,
  ) {}

  async findAll(): Promise<UserEntity[]> {
    const users = await this.userModel.find().sort({ createdAt: -1 }).exec();
    return users.map((user) => this.toEntity(user));
  }

  async findById(id: string): Promise<UserEntity | null> {
    const user = await this.findDocumentById(id);
    return user ? this.toEntity(user) : null;
  }

  async findByEmail(email: string): Promise<UserEntity | null> {
    const user = await this.findDocumentByEmail(email);
    return user ? this.toEntity(user) : null;
  }

  async findAuthByEmail(email: string): Promise<UserAuthRecord | null> {
    const user = await this.findDocumentByEmail(email);
    return user ? this.toAuthRecord(user) : null;
  }

  async create(input: { name: string; email: string }): Promise<UserEntity> {
    const user = await this.userModel.create({
      name: input.name,
      email: this.normalizeEmail(input.email),
      providers: [],
    });

    return this.toEntity(user);
  }

  async createLocalUser(input: {
    email: string;
    passwordHash: string;
    name?: string;
  }): Promise<UserEntity> {
    const user = await this.userModel.create({
      email: this.normalizeEmail(input.email),
      name: input.name || this.defaultName(input.email),
      passwordHash: input.passwordHash,
      providers: ['local'],
    });

    return this.toEntity(user);
  }

  async findOrCreateGoogleUser(input: {
    googleId: string;
    email: string;
    name?: string;
    avatarUrl?: string;
  }): Promise<UserEntity> {
    const user =
      (await this.userModel.findOne({ googleId: input.googleId }).exec()) ||
      (await this.findDocumentByEmail(input.email));

    if (user) {
      return this.linkProvider(user, 'google', {
        googleId: input.googleId,
        name: input.name,
        avatarUrl: input.avatarUrl,
      });
    }

    const created = await this.userModel.create({
      email: this.normalizeEmail(input.email),
      name: input.name || this.defaultName(input.email),
      avatarUrl: input.avatarUrl,
      googleId: input.googleId,
      providers: ['google'],
    });

    return this.toEntity(created);
  }

  async findOrCreateFacebookUser(input: {
    facebookId: string;
    email: string;
    name?: string;
    avatarUrl?: string;
  }): Promise<UserEntity> {
    const user =
      (await this.userModel.findOne({ facebookId: input.facebookId }).exec()) ||
      (await this.findDocumentByEmail(input.email));

    if (user) {
      return this.linkProvider(user, 'facebook', {
        facebookId: input.facebookId,
        name: input.name,
        avatarUrl: input.avatarUrl,
      });
    }

    const created = await this.userModel.create({
      email: this.normalizeEmail(input.email),
      name: input.name || this.defaultName(input.email),
      avatarUrl: input.avatarUrl,
      facebookId: input.facebookId,
      providers: ['facebook'],
    });

    return this.toEntity(created);
  }

  async update(id: string, input: { name?: string; email?: string }): Promise<UserEntity | null> {
    if (!Types.ObjectId.isValid(id)) return null;

    const update: Partial<User> = {};
    if (input.name !== undefined) update.name = input.name;
    if (input.email !== undefined) update.email = this.normalizeEmail(input.email);

    const user = await this.userModel
      .findByIdAndUpdate(id, update, { new: true, runValidators: true })
      .exec();

    return user ? this.toEntity(user) : null;
  }

  async remove(id: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(id)) return false;

    const result = await this.userModel.deleteOne({ _id: id }).exec();
    return result.deletedCount === 1;
  }

  private async findDocumentById(id: string): Promise<UserDocument | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    return this.userModel.findById(id).exec();
  }

  private async findDocumentByEmail(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email: this.normalizeEmail(email) }).exec();
  }

  private async linkProvider(
    user: UserDocument,
    provider: UserProvider,
    input: {
      googleId?: string;
      facebookId?: string;
      name?: string;
      avatarUrl?: string;
    },
  ): Promise<UserEntity> {
    user.providers = Array.from(new Set([...(user.providers || []), provider]));

    if (input.googleId) user.googleId = input.googleId;
    if (input.facebookId) user.facebookId = input.facebookId;
    if (input.name && !user.name) user.name = input.name;
    if (input.avatarUrl && !user.avatarUrl) user.avatarUrl = input.avatarUrl;

    await user.save();
    return this.toEntity(user);
  }

  private toEntity(user: UserDocument): UserEntity {
    return {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl,
      providers: user.providers || [],
      googleId: user.googleId,
      facebookId: user.facebookId,
      createdAt: user.createdAt?.toISOString(),
      updatedAt: user.updatedAt?.toISOString(),
    };
  }

  private toAuthRecord(user: UserDocument): UserAuthRecord {
    return {
      ...this.toEntity(user),
      passwordHash: user.passwordHash,
    };
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private defaultName(email: string): string {
    return email.split('@')[0];
  }
}
