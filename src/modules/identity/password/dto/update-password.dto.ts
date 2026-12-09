import { IsNotEmpty, Matches, MinLength } from 'class-validator';
import {
  EqualsProperty,
  PASSWORD_FORMAT,
} from '../../../../common/validation/legacy-validators.js';

export class UpdatePasswordDto {
  @IsNotEmpty({ message: 'Current password is required' })
  currentPassword!: string;

  @IsNotEmpty({ message: 'password is required' })
  @MinLength(5, { message: 'password must be at least 5 characters' })
  @Matches(PASSWORD_FORMAT, {
    message: 'Password must contain at least one letter and one number',
  })
  newPassword!: string;

  @IsNotEmpty({ message: 'newPasswordConfirm is required' })
  @EqualsProperty('newPassword', {
    message: 'newPasswordConfirm does not match NewPassword',
  })
  newPasswordConfirm!: string;
}
