import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';

@Public()
@Controller()
export class AppController {
  @Get()
  welcome() {
    return { message: 'Welcome to Akhdar-ERP Back-End API 🚀' };
  }
}
