import { IsIn, IsOptional } from 'class-validator';
import { USER_ROLES, type UserRole } from '../user.entity.js';
import { NewUserDto } from './new-user.dto.js';

export class CreateUserDto extends NewUserDto {
  @IsOptional()
  @IsIn(USER_ROLES, { message: 'Invalid role value' })
  role?: UserRole;
}
