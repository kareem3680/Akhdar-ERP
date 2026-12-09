import {
  Allow,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  Matches,
  MinLength,
} from 'class-validator';
import {
  EqualsProperty,
  PASSWORD_FORMAT,
} from '../../../../common/validation/legacy-validators.js';

export class SendResetCodeDto {
  @IsNotEmpty({ message: 'Email is required' })
  @IsEmail({}, { message: 'Invalid email format' })
  email!: string;
}

export class ResendResetCodeDto {
  @IsEmail({}, { message: 'Valid email is required' })
  email!: string;
}

export class VerifyResetCodeDto {
  @IsNotEmpty({ message: 'resetCode is required' })
  @Allow()
  resetCode!: unknown;

  /** Optional (new): scopes the check to one account and its attempt limit. */
  @IsOptional()
  @IsEmail({}, { message: 'Invalid email format' })
  email?: string;
}

export class ResetPasswordDto {
  @IsNotEmpty({ message: 'Email is required' })
  @IsEmail({}, { message: 'Invalid email format' })
  email!: string;

  @IsNotEmpty({ message: 'newPassword is required' })
  @MinLength(5, { message: 'newPassword must be at least 5 characters' })
  @Matches(PASSWORD_FORMAT, {
    message: 'Password must contain at least one letter and one number',
  })
  newPassword!: string;

  @IsNotEmpty({ message: 'confirmNewPassword is required' })
  @EqualsProperty('newPassword', {
    message: 'confirmNewPassword does not match newPassword',
  })
  confirmNewPassword!: string;
}
