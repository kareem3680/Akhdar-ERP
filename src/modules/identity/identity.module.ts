import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { Env } from '../../config/env.validation.js';
import { Organization } from '../organization/organizations/organization.entity.js';
import { UserOrganization } from '../organization/organizations/user-organization.entity.js';
import { AuthTokensService } from './auth/auth-tokens.service.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { CredentialsService } from './auth/credentials.service.js';
import { LegacyJwtProvider } from './auth/legacy-jwt.provider.js';
import { RolesPolicy } from './auth/roles.policy.js';
import { ForgetPasswordController } from './password/forget-password.controller.js';
import { PasswordService } from './password/password.service.js';
import { UpdatePasswordController } from './password/update-password.controller.js';
import { AdminUsersController } from './users/admin-users.controller.js';
import { MyAccountController } from './users/my-account.controller.js';
import { User } from './users/user.entity.js';
import { UsersRepository } from './users/users.repository.js';
import { UsersService } from './users/users.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, UserOrganization, Organization]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      // The legacy secret and HS256 tokens are kept so tokens issued before cutover stay valid.
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: config.get('JWT_SECRET', { infer: true }),
        signOptions: { algorithm: 'HS256' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  controllers: [
    AuthController,
    UpdatePasswordController,
    ForgetPasswordController,
    AdminUsersController,
    MyAccountController,
  ],
  providers: [
    AuthTokensService,
    CredentialsService,
    LegacyJwtProvider,
    RolesPolicy,
    UsersRepository,
    UsersService,
    AuthService,
    PasswordService,
  ],
  exports: [UsersRepository, RolesPolicy],
})
export class IdentityModule {}
