import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentityModule } from '../identity/identity.module.js';
import { Employee } from '../organization/employees/employee.entity.js';
import { Account } from './accounts/account.entity.js';
import { AccountsController } from './accounts/accounts.controller.js';
import { AccountsRepository } from './accounts/accounts.repository.js';
import { AccountsService } from './accounts/accounts.service.js';
import { JournalEntryLine } from './journal-entries/journal-entry-line.entity.js';
import { JournalEntry } from './journal-entries/journal-entry.entity.js';
import { JournalEntriesController } from './journal-entries/journal-entries.controller.js';
import { JournalEntriesRepository } from './journal-entries/journal-entries.repository.js';
import { JournalEntriesService } from './journal-entries/journal-entries.service.js';
import { JournalPoster } from './journal-entries/journal-poster.js';
import { Journal } from './journals/journal.entity.js';
import { JournalsController } from './journals/journals.controller.js';
import { JournalsRepository } from './journals/journals.repository.js';
import { JournalsService } from './journals/journals.service.js';
import { PayrollLedger } from './payrolls/payroll-ledger.js';
import { LoanInstallment } from './loan-installments/loan-installment.entity.js';
import { LoanInstallmentsController } from './loan-installments/loan-installments.controller.js';
import { LoanInstallmentsRepository } from './loan-installments/loan-installments.repository.js';
import { LoanInstallmentsService } from './loan-installments/loan-installments.service.js';
import { LoanScheduler } from './loans/loan.scheduler.js';
import { Loan } from './loans/loan.entity.js';
import { LoansController } from './loans/loans.controller.js';
import { LoansRepository } from './loans/loans.repository.js';
import { LoansService } from './loans/loans.service.js';
import { Payroll } from './payrolls/payroll.entity.js';
import { PayrollsController } from './payrolls/payrolls.controller.js';
import { PayrollsRepository } from './payrolls/payrolls.repository.js';
import { PayrollsService } from './payrolls/payrolls.service.js';
import { PayrollScheduler } from './payrolls/payroll.scheduler.js';
import { TripInvoice } from './trip-invoices/trip-invoice.entity.js';
import { TripInvoicesController } from './trip-invoices/trip-invoices.controller.js';
import { TripInvoicesRepository } from './trip-invoices/trip-invoices.repository.js';
import { TripInvoicesService } from './trip-invoices/trip-invoices.service.js';
import { Trip } from './trips/trip.entity.js';
import { TripsController } from './trips/trips.controller.js';
import { TripsRepository } from './trips/trips.repository.js';
import { TripsService } from './trips/trips.service.js';

@Module({
  imports: [
    IdentityModule,
    TypeOrmModule.forFeature([
      Payroll,
      Employee,
      Account,
      Journal,
      JournalEntry,
      JournalEntryLine,
      Loan,
      LoanInstallment,
      Trip,
      TripInvoice,
    ]),
  ],
  controllers: [
    AccountsController,
    JournalEntriesController,
    JournalsController,
    LoanInstallmentsController,
    LoansController,
    PayrollsController,
    TripInvoicesController,
    TripsController,
  ],
  providers: [
    AccountsRepository,
    AccountsService,
    JournalEntriesRepository,
    JournalEntriesService,
    JournalPoster,
    JournalsRepository,
    JournalsService,
    LoanInstallmentsRepository,
    LoanInstallmentsService,
    LoanScheduler,
    LoansRepository,
    LoansService,
    PayrollLedger,
    PayrollScheduler,
    PayrollsRepository,
    PayrollsService,
    TripInvoicesRepository,
    TripInvoicesService,
    TripsRepository,
    TripsService,
  ],
  exports: [PayrollLedger, JournalPoster],
})
export class AccountingModule {}
