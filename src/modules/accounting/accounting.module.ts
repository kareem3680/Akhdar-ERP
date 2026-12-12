import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Employee } from '../organization/employees/employee.entity.js';
import { PayrollLedger } from './payrolls/payroll-ledger.js';
import { Payroll } from './payrolls/payroll.entity.js';
import { PayrollScheduler } from './payrolls/payroll.scheduler.js';

@Module({
  imports: [TypeOrmModule.forFeature([Payroll, Employee])],
  providers: [PayrollLedger, PayrollScheduler],
  exports: [PayrollLedger],
})
export class AccountingModule {}
