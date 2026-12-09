import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { IsEgyptianOrSaudiMobile } from '../../../../common/validation/legacy-validators.js';
import { USER_ROLES, type UserRole } from '../user.entity.js';
import { PHONE_MESSAGE } from './new-user.dto.js';
import { OrganizationRefDto } from './organization-ref.dto.js';

/** Legacy validates every field but updates the role only. */
export class UpdateUserDto {
  @IsOptional()
  @IsEgyptianOrSaudiMobile({ message: PHONE_MESSAGE })
  phone?: string;

  @IsOptional()
  @IsIn(USER_ROLES, { message: 'Invalid role value' })
  role?: UserRole;

  @IsOptional()
  @IsString({ message: 'Position must be a string' })
  position?: string;

  @IsOptional()
  @IsArray({ message: 'Organizations must be an array' })
  @ValidateNested({ each: true })
  @Type(() => OrganizationRefDto)
  organizations?: OrganizationRefDto[];
}
