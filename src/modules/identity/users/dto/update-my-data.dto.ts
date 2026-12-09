import {
  Allow,
  IsEmail,
  IsOptional,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateMyDataDto {
  @IsOptional()
  @MinLength(3, { message: 'Name must be at least 3 characters' })
  @MaxLength(32, { message: 'Name must be at most 32 characters' })
  name?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Invalid email format' })
  email?: string;

  /** Not validated by the legacy app. */
  @Allow()
  phone?: unknown;
}
