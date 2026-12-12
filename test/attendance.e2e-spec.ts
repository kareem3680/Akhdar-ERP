import request from 'supertest';
import { Payroll } from '../src/modules/accounting/payrolls/payroll.entity.js';
import { PayrollScheduler } from '../src/modules/accounting/payrolls/payroll.scheduler.js';
import { Attendance } from '../src/modules/organization/attendance/attendance.entity.js';
import { AttendanceScheduler } from '../src/modules/organization/attendance/attendance.scheduler.js';
import {
  AttendanceService,
  startOfDay,
} from '../src/modules/organization/attendance/attendance.service.js';
import type { Employee } from '../src/modules/organization/employees/employee.entity.js';
import { LegacyValidationException } from '../src/common/exceptions/legacy-validation.exception.js';
import { newObjectId } from '../src/shared/database/object-id.js';
import { createDepartmentRow, createEmployee } from './utils/organization.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

const at = (day: Date, hours: number) =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours);

describe('Attendance (e2e)', () => {
  let testApp: TestApp;
  let token: string;
  let departmentId: string;
  const http = () => request(testApp.app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const service = () => testApp.app.get(AttendanceService);
  const records = () => testApp.dataSource.getRepository(Attendance);
  const payrolls = () => testApp.dataSource.getRepository(Payroll);

  const record = (
    employee: Employee,
    date: Date,
    changes: Partial<Attendance> = {},
  ) =>
    records().save(
      records().create({ employeeId: employee.id, date, ...changes }),
    );

  beforeAll(async () => {
    testApp = await createTestApp();
    token = (await createUser(testApp, { role: 'employee' })).token;
    departmentId = (await createDepartmentRow(testApp)).id;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('creates one absent record per active employee and day', async () => {
    const day = new Date(2001, 2, 5);
    const active = await createEmployee(testApp, departmentId);
    const inactive = await createEmployee(testApp, departmentId, {
      active: false,
    });
    const scheduler = testApp.app.get(AttendanceScheduler);

    expect(await scheduler.createDailyRecords(at(day, 9))).toBeGreaterThan(0);
    await scheduler.createDailyRecords(at(day, 9));

    expect(await records().countBy({ employeeId: active.id, date: day })).toBe(
      1,
    );
    expect(
      await records().findOneBy({ employeeId: active.id, date: day }),
    ).toMatchObject({ status: 'absent' });
    expect(await records().countBy({ employeeId: inactive.id })).toBe(0);
  });

  it('checks in as present before noon and late after, between 6:00 and 23:59', async () => {
    const employee = await createEmployee(testApp, departmentId);
    const day = new Date(2001, 3, 2);
    const morning = await record(employee, day);
    const afternoon = await record(employee, new Date(2001, 3, 3));
    const night = await record(employee, new Date(2001, 3, 4));

    await expect(
      service().checkIn(morning.id, at(day, 9)),
    ).resolves.toMatchObject({
      status: 'present',
      employee: { id: employee.id },
    });
    await expect(
      service().checkIn(afternoon.id, at(new Date(2001, 3, 3), 12)),
    ).resolves.toMatchObject({ status: 'late' });
    await expect(
      service().checkIn(night.id, at(new Date(2001, 3, 4), 5)),
    ).rejects.toThrow('Check-in time must be between 6 AM and 11 PM');
    await expect(
      service().checkIn(morning.id, at(day, 10)),
    ).rejects.toBeInstanceOf(LegacyValidationException);
  });

  it('answers the legacy field errors on check-in and check-out', async () => {
    const id = newObjectId();
    const missing = await http()
      .patch(`/api/v1/attendances/check-in/${id}`)
      .set(auth());
    expect(missing.status).toBe(400);
    expect(missing.body.errors).toEqual([
      {
        type: 'field',
        value: id,
        msg: 'Attendance record not found',
        path: 'attendanceId',
        location: 'params',
      },
    ]);

    const employee = await createEmployee(testApp, departmentId);
    const open = await record(employee, new Date(2001, 4, 1));
    const notIn = await http()
      .patch(`/api/v1/attendances/check-out/${open.id}`)
      .set(auth());
    expect(notIn.body.errors[0].msg).toBe(
      'Employee must check in before checking out',
    );
  });

  it('checks out after 4 hours and prices overtime into the month payroll once', async () => {
    const employee = await createEmployee(testApp, departmentId, {
      salary: 17600,
      bonus: 500,
    });
    const day = new Date(2001, 5, 4);
    const attendance = await record(employee, day, {
      checkIn: at(day, 8),
      status: 'present',
    });

    await expect(
      service().checkOut(attendance.id, at(day, 11)),
    ).rejects.toThrow('Minimum 4 hours required before check-out');

    const closed = await service().checkOut(attendance.id, at(day, 18));
    expect(closed).toMatchObject({
      status: 'checked-out',
      totalHours: 10,
      overtime: 2,
      deduction: 0,
    });
    await expect(
      service().checkOut(attendance.id, at(day, 19)),
    ).rejects.toBeInstanceOf(LegacyValidationException);

    const payroll = await payrolls().findOneByOrFail({
      employeeId: employee.id,
      date: new Date(2001, 5, 1),
    });
    // Hourly rate 17600 / (22 × 8) = 100.
    expect(payroll).toMatchObject({
      salary: 17600,
      overtime: 200,
      bonus: { amount: 500 },
      deduction: { amount: 0 },
      total: 18300,
      month: 6,
      year: 2001,
    });
  });

  it('auto checks out open records and accrues missing hours once', async () => {
    const employee = await createEmployee(testApp, departmentId, {
      salary: 17600,
    });
    const day = new Date(2001, 6, 2);
    await record(employee, day, { checkIn: at(day, 14), status: 'late' });
    const scheduler = testApp.app.get(AttendanceScheduler);

    expect(await scheduler.autoCheckOut(at(day, 20))).toBe(1);
    expect(await scheduler.autoCheckOut(at(day, 20))).toBe(0);

    const payroll = await payrolls().findOneByOrFail({
      employeeId: employee.id,
      date: new Date(2001, 6, 1),
    });
    expect(payroll).toMatchObject({ deduction: { amount: 200 }, total: 17400 });
  });

  it('lists records with their employee, by filter, day and month', async () => {
    const employee = await createEmployee(testApp, departmentId);
    const today = startOfDay(new Date());
    const todays = await record(employee, today, { status: 'leave' });

    const listed = await http()
      .get(`/api/v1/attendances?employee=${employee.id}`)
      .set(auth());
    expect(listed.status).toBe(200);
    expect(listed.body).toMatchObject({
      message: 'All attendance fetched successfully',
      results: 1,
      data: [
        {
          id: todays.id,
          employee: {
            id: employee.id,
            name: employee.name,
            department: departmentId,
          },
          status: 'leave',
        },
      ],
    });

    const daily = await http().get('/api/v1/attendances/today').set(auth());
    expect(daily.body.message).toBe('Daily attendance fetched successfully');
    expect((daily.body.data as { id: string }[]).map((r) => r.id)).toContain(
      todays.id,
    );

    const byDay = await http()
      .get(`/api/v1/attendances/day/${today.getDate()}`)
      .set(auth());
    expect((byDay.body.data as { id: string }[]).map((r) => r.id)).toContain(
      todays.id,
    );

    const badDay = await http().get('/api/v1/attendances/day/32').set(auth());
    expect(badDay.status).toBe(400);
    expect(badDay.body.errors[0].msg).toBe('Day must be between 1 and 31');

    const monthly = await http()
      .get(
        `/api/v1/attendances/month?month=${today.getMonth()}&year=${today.getFullYear()}`,
      )
      .set(auth());
    expect(monthly.status).toBe(200);
    expect(monthly.body).toMatchObject({
      message: 'Monthly attendance fetched successfully',
      month: today.getMonth() + 1,
      year: today.getFullYear(),
    });
    const summary = (monthly.body.data as { employee: { id: string } }[]).find(
      (entry) => entry.employee.id === employee.id,
    );
    expect(summary).toMatchObject({
      statistics: {
        presentDays: 0,
        leaveDays: 1,
        totalHours: '0.00',
        attendanceRate: '0.00',
      },
      attendances: [{ status: 'leave', hours: 0 }],
    });
  });

  it('opens each month payroll once for active employees', async () => {
    const employee = await createEmployee(testApp, departmentId, {
      salary: 5000,
      bonus: 100,
    });
    const scheduler = testApp.app.get(PayrollScheduler);
    const month = new Date(2001, 8, 1);

    await scheduler.openMonthlyPayrolls(month);
    await scheduler.openMonthlyPayrolls(month);

    const opened = await payrolls().findBy({
      employeeId: employee.id,
      date: month,
    });
    expect(opened).toHaveLength(1);
    expect(opened[0]).toMatchObject({ salary: 5000, total: 5100, month: 9 });
  });
});
