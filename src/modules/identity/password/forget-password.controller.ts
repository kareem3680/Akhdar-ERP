import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Put,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { StrictThrottle } from '../../../shared/rate-limit/rate-limit.module.js';
import {
  ResendResetCodeDto,
  ResetPasswordDto,
  SendResetCodeDto,
  VerifyResetCodeDto,
} from './dto/forget-password.dto.js';
import { PasswordService } from './password.service.js';

@Controller('forgetPassword')
@Public()
@StrictThrottle()
export class ForgetPasswordController {
  constructor(private readonly passwords: PasswordService) {}

  @Post('sendResetCode')
  @HttpCode(HttpStatus.OK)
  async sendResetCode(@Body() body: SendResetCodeDto) {
    await this.passwords.sendResetCode(body.email);
    return { message: 'Reset code sent to your email' };
  }

  @Post('resendResetCode')
  @HttpCode(HttpStatus.OK)
  async resendResetCode(@Body() body: ResendResetCodeDto) {
    await this.passwords.resendResetCode(body.email);
    return { message: 'Reset code resent successfully' };
  }

  @Post('verifyResetCode')
  @HttpCode(HttpStatus.OK)
  async verifyResetCode(@Body() body: VerifyResetCodeDto) {
    await this.passwords.verifyResetCode(body.resetCode, body.email);
    return { message: 'Reset code verified successfully' };
  }

  @Put('resetPassword')
  async resetPassword(@Body() body: ResetPasswordDto) {
    const tokens = await this.passwords.resetPassword(
      body.email,
      body.newPassword,
    );
    return { message: 'Password has been reset successfully', ...tokens };
  }
}
