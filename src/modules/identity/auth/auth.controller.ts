import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { StrictThrottle } from '../../../shared/rate-limit/rate-limit.module.js';
import { NewUserDto } from '../users/dto/new-user.dto.js';
import type { User } from '../users/user.entity.js';
import { AuthService } from './auth.service.js';
import { LogInDto } from './dto/log-in.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('signUp')
  @Public()
  @StrictThrottle()
  async signUp(@Body() body: NewUserDto) {
    const { user, accessToken, refreshToken } = await this.auth.signUp(body);
    return {
      message: 'User registered successfully',
      data: user,
      accessToken,
      refreshToken,
    };
  }

  @Post('logIn')
  @Public()
  @StrictThrottle()
  @HttpCode(HttpStatus.OK)
  async logIn(@Body() body: LogInDto) {
    const { user, accessToken, refreshToken } = await this.auth.logIn(
      body.email,
      body.password,
    );
    return {
      message: 'Logged in successfully',
      data: user,
      accessToken,
      refreshToken,
    };
  }

  @Post('refresh')
  @Public()
  @HttpCode(HttpStatus.OK)
  async refresh(@Body() body: RefreshTokenDto) {
    return {
      status: 'success',
      data: await this.auth.refresh(body.refreshToken),
    };
  }

  @Post('logout')
  @Can.Anyone()
  @HttpCode(HttpStatus.OK)
  async logout(@CurrentUser() user: User) {
    return { status: 'success', data: await this.auth.logout(user) };
  }
}
