import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { UsersRepository, UserEntity } from './users.repository';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(private readonly usersRepository: UsersRepository) {}

  findAll(): Promise<UserEntity[]> {
    return this.usersRepository.findAll();
  }

  async findById(id: string): Promise<UserEntity | null> {
    return this.usersRepository.findById(id);
  }

  async findOne(id: string): Promise<UserEntity> {
    const user = await this.usersRepository.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async findByEmail(email: string): Promise<UserEntity | null> {
    return this.usersRepository.findByEmail(email);
  }

  async findAuthByEmail(email: string) {
    return this.usersRepository.findAuthByEmail(email);
  }

  async create(dto: CreateUserDto): Promise<UserEntity> {
    const existing = await this.usersRepository.findByEmail(dto.email);
    if (existing) throw new ConflictException('Email already exists');

    return this.usersRepository.create(dto);
  }

  async createLocalUser(input: {
    email: string;
    passwordHash: string;
    name?: string;
  }): Promise<UserEntity> {
    const existing = await this.usersRepository.findByEmail(input.email);
    if (existing) throw new ConflictException('Email already exists');

    return this.usersRepository.createLocalUser(input);
  }

  findOrCreateGoogleUser(input: {
    googleId: string;
    email: string;
    name?: string;
    avatarUrl?: string;
  }): Promise<UserEntity> {
    return this.usersRepository.findOrCreateGoogleUser(input);
  }

  findOrCreateFacebookUser(input: {
    facebookId: string;
    email: string;
    name?: string;
    avatarUrl?: string;
  }): Promise<UserEntity> {
    return this.usersRepository.findOrCreateFacebookUser(input);
  }

  async update(id: string, dto: UpdateUserDto): Promise<UserEntity> {
    const updated = await this.usersRepository.update(id, dto);
    if (!updated) throw new NotFoundException('User not found');
    return updated;
  }

  async remove(id: string): Promise<{ deleted: boolean }> {
    const deleted = await this.usersRepository.remove(id);
    if (!deleted) throw new NotFoundException('User not found');
    return { deleted };
  }
}
