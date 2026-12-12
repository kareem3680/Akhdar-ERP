import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Employee } from '../organization/employees/employee.entity.js';
import { Account } from './accounts/account.entity.js';
import { JournalEntryLine } from './journal-entries/journal-entry-line.entity.js';
import { JournalEntry } from './journal-entries/journal-entry.entity.js';
import { JournalPoster } from './journal-entries/journal-poster.js';
import { Journal } from './journals/journal.entity.js';
import { PayrollLedger } from './payrolls/payroll-ledger.js';
import { Payroll } from './payrolls/payroll.entity.js';
import { PayrollScheduler } from './payrolls/payroll.scheduler.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Payroll,
      Employee,
      Account,
      Journal,
      JournalEntry,
      JournalEntryLine,
    ]),
  ],
  providers: [PayrollLedger, PayrollScheduler, JournalPoster],
  exports: [PayrollLedger, JournalPoster],
})
export class AccountingModule {}
