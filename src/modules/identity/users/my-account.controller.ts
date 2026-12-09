import { Body, Controller, Get, Patch } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { UpdateMyDataDto } from './dto/update-my-data.dto.js';
import type { User } from './user.entity.js';
import { UsersService } from './users.service.js';

@Controller('userDashboard')
@Can.Anyone()
export class MyAccountController {
  constructor(private readonly users: UsersService) {}

  @Get('getMyData')
  async getMyData(@CurrentUser() user: User) {
    return {
      status: 'success',
      message: 'User data retrieved successfully',
      data: await this.users.respond(user),
    };
  }

  @Patch('updateMyData')
  async updateMyData(@CurrentUser() user: User, @Body() body: UpdateMyDataDto) {
    return {
      status: 'success',
      message: 'User data updated successfully',
      data: await this.users.updateMyData(user, body),
    };
  }
}
