import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type UserDocument = HydratedDocument<User>;
export type UserProvider = 'local' | 'google' | 'facebook';

@Schema({ collection: 'users', timestamps: true })
export class User {
  @Prop({ required: true, unique: true, lowercase: true, trim: true, index: true })
  email!: string;

  @Prop({ trim: true })
  name?: string;

  @Prop()
  passwordHash?: string;

  @Prop()
  avatarUrl?: string;

  @Prop({ type: [String], default: [] })
  providers!: UserProvider[];

  @Prop({ sparse: true, index: true })
  googleId?: string;

  @Prop({ sparse: true, index: true })
  facebookId?: string;

  @Prop({ default: true })
  isActive!: boolean;

  createdAt!: Date;
  updatedAt!: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);
