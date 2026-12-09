import { Type } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  EqualsProperty,
  IsEgyptianOrSaudiMobile,
  PASSWORD_FORMAT,
} from '../../../../common/validation/legacy-validators.js';
import { OrganizationRefDto } from './organization-ref.dto.js';

export const PHONE_MESSAGE =
  'Phone number must be a valid Egyptian or Saudi mobile number';

/** Fields shared by sign-up and admin user creation (legacy validators). */
export class NewUserDto {
  @IsNotEmpty({ message: 'name is required' })
  @MinLength(3, { message: 'name must be at least 3 characters' })
  @MaxLength(30, { message: 'name must be at most 30 characters' })
  name!: string;

  @IsNotEmpty({ message: 'email is required' })
  @IsEmail({}, { message: 'email must be valid' })
  email!: string;

  @IsOptional()
  @IsEgyptianOrSaudiMobile({ message: PHONE_MESSAGE })
  phone?: string;

  @IsNotEmpty({ message: 'password is required' })
  @MinLength(5, { message: 'Password must be at least 5 characters' })
  @Matches(PASSWORD_FORMAT, {
    message: 'Password must contain at least one letter and one number',
  })
  password!: string;

  @IsNotEmpty({ message: 'password confirmation is required' })
  @EqualsProperty('password', {
    message: 'Password confirmation does not match password',
  })
  passwordConfirmation!: string;

  @IsOptional()
  @IsString({ message: 'Position must be a string' })
  position?: string;

  @IsOptional()
  @IsArray({ message: 'Organizations must be an array' })
  @ValidateNested({ each: true })
  @Type(() => OrganizationRefDto)
  organizations?: OrganizationRefDto[];
}
