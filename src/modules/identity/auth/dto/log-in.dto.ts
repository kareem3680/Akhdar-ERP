import { IsEmail, IsNotEmpty } from 'class-validator';

export class LogInDto {
  @IsNotEmpty({ message: 'Email is required' })
  @IsEmail({}, { message: 'Invalid email format' })
  email!: string;

  @IsNotEmpty({ message: 'password is required' })
  password!: string;
}
