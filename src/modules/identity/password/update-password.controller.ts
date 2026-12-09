import { Body, Controller, Patch } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { User } from '../users/user.entity.js';
import { UpdatePasswordDto } from './dto/update-password.dto.js';
import { PasswordService } from './password.service.js';

@Controller('updatePassword')
export class UpdatePasswordController {
  constructor(private readonly passwords: PasswordService) {}

  @Patch()
  @Can.Anyone()
  async updateMyPassword(
    @CurrentUser() user: User,
    @Body() body: UpdatePasswordDto,
  ) {
    const {
      user: data,
      accessToken,
      refreshToken,
    } = await this.passwords.updateMyPassword(
      user,
      body.currentPassword,
      body.newPassword,
    );
    return {
      status: 'success',
      message: 'Password updated successfully',
      data,
      accessToken,
      refreshToken,
    };
  }
}
