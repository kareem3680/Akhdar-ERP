import {
  Controller,
  Get,
  Injectable,
  Param,
  Patch,
  type PipeTransform,
  Query,
} from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { LegacyValidationException } from '../../../common/exceptions/legacy-validation.exception.js';
import { ObjectIdPipe } from '../../../common/pipes/object-id.pipe.js';
import type { RawQuery } from '../../../common/query/list-query.js';
import { Roles } from '../../identity/auth/roles.policy.js';
import { AttendanceService } from './attendance.service.js';

const attendanceId = new ObjectIdPipe('Invalid Attendance ID Format');

/** Legacy `check('day').isInt({ min: 1, max: 31 })`. */
@Injectable()
class DayOfMonthPipe implements PipeTransform<string, number> {
  transform(value: string): number {
    const day = Number(value);
    if (!/^[+-]?\d+$/.test(value) || day < 1 || day > 31) {
      throw LegacyValidationException.single(
        'day',
        'Day must be between 1 and 31',
        value,
        'params',
      );
    }
    return day;
  }
}

@Controller('attendances')
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get()
  @Can.Anyone()
  async list(@Query() query: RawQuery) {
    return {
      message: 'All attendance fetched successfully',
      ...(await this.attendance.list(query)),
    };
  }

  @Get('today')
  @Can.Anyone()
  async today() {
    return {
      message: 'Daily attendance fetched successfully',
      ...(await this.attendance.today()),
    };
  }

  @Get('month')
  @Can.Anyone()
  async monthly(@Query() query: RawQuery) {
    return {
      message: 'Monthly attendance fetched successfully',
      ...(await this.attendance.monthly(query)),
    };
  }

  @Get('day/:day')
  @Can.Anyone()
  async byDay(@Param('day', DayOfMonthPipe) day: number) {
    return {
      message: 'Attendance by day fetched successfully',
      ...(await this.attendance.byDay(day)),
    };
  }

  @Patch('check-in/:attendanceId')
  @Roles('admin', 'employee')
  async checkIn(@Param('attendanceId', attendanceId) id: string) {
    return {
      message: 'Employee checked in successfully',
      data: await this.attendance.checkIn(id),
    };
  }

  @Patch('check-out/:attendanceId')
  @Roles('admin', 'employee')
  async checkOut(@Param('attendanceId', attendanceId) id: string) {
    return {
      message: 'Employee checked out successfully',
      data: await this.attendance.checkOut(id),
    };
  }
}
