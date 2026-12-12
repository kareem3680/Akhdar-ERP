import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { User } from '../../identity/users/user.entity.js';
import { Organization } from '../../organization/organizations/organization.entity.js';
import { Account } from '../accounts/account.entity.js';
import { JournalEntryLine } from '../journal-entries/journal-entry-line.entity.js';
import { JournalEntry } from '../journal-entries/journal-entry.entity.js';
import { Journal } from '../journals/journal.entity.js';
import { LoanInstallment } from '../loan-installments/loan-installment.entity.js';
import { type LoanBorrowerType, Loan } from './loan.entity.js';
import { borrowerNameOf } from './loan.response.js';

export const WITH_PEOPLE = {
  borrowerUser: true,
  borrowerOrganization: true,
  createdBy: true,
  approvedBy: true,
} as const;

export type LoanChange =
  | { ok: true; loan: Loan }
  | { ok: false; reason: 'missing' | 'not-pending' | 'installments' };

export type Approval =
  | {
      ok: true;
      loan: Loan;
      installments: LoanInstallment[];
      journalEntryCreated: boolean;
    }
  | { ok: false; reason: 'missing' | 'not-pending' };

/** `totalPayable = amount + interest %`, split evenly over the installments. */
export function loanTerms(
  loanAmount: number,
  interestRate: number,
  installmentNumber: number,
) {
  const totalPayable = loanAmount + (interestRate * loanAmount) / 100;
  return {
    totalPayable,
    installmentAmount: totalPayable / installmentNumber,
  };
}

@Injectable()
export class LoansRepository {
  constructor(
    @InjectRepository(Loan)
    private readonly loans: Repository<Loan>,
    private readonly dataSource: DataSource,
  ) {}

  borrowerExists(type: LoanBorrowerType, id: string): Promise<boolean> {
    return type === 'User'
      ? this.dataSource.getRepository(User).existsBy({ id })
      : this.dataSource.getRepository(Organization).existsBy({ id });
  }

  findById(id: string): Promise<Loan | null> {
    return this.loans.findOne({ where: { id }, relations: WITH_PEOPLE });
  }

  async create(values: Partial<Loan>): Promise<Loan> {
    const { id } = await this.loans.save(this.loans.create(values));
    return this.loans.findOneOrFail({ where: { id }, relations: WITH_PEOPLE });
  }

  installmentsOf(loanId: string): Promise<LoanInstallment[]> {
    return this.dataSource
      .getRepository(LoanInstallment)
      .find({ where: { loanId }, order: { dueDate: 'ASC' } });
  }

  /** Paid installments per loan. */
  async paidCounts(loanIds: string[]): Promise<Map<string, number>> {
    if (loanIds.length === 0) return new Map();
    const rows = await this.dataSource
      .getRepository(LoanInstallment)
      .createQueryBuilder('installment')
      .select('installment.loanId', 'loanId')
      .addSelect('COUNT(*)', 'paid')
      .where('installment.loanId IN (:...loanIds)', { loanIds })
      .andWhere("installment.status = 'paid'")
      .groupBy('installment.loanId')
      .getRawMany<{ loanId: string; paid: string }>();
    return new Map(rows.map(({ loanId, paid }) => [loanId, Number(paid)]));
  }

  /** Changes a pending loan (locked); the caller passes the recomputed amounts. */
  update(
    id: string,
    changes: (loan: Loan) => Partial<Loan>,
  ): Promise<LoanChange> {
    return this.dataSource.transaction(async (manager) => {
      const loan = await manager.findOne(Loan, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!loan) return { ok: false, reason: 'missing' };
      if (loan.status !== 'pending')
        return { ok: false, reason: 'not-pending' };
      await manager.update(Loan, { id }, changes(loan));
      return {
        ok: true,
        loan: await manager.findOneOrFail(Loan, {
          where: { id },
          relations: WITH_PEOPLE,
        }),
      };
    });
  }

  delete(id: string): Promise<LoanChange> {
    return this.dataSource.transaction(async (manager) => {
      const loan = await manager.findOne(Loan, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!loan) return { ok: false, reason: 'missing' };
      if (await manager.existsBy(LoanInstallment, { loanId: id })) {
        return { ok: false, reason: 'installments' };
      }
      await manager.delete(Loan, { id });
      return { ok: true, loan };
    });
  }

  /**
   * Activates a pending loan: one installment a month from the start date, and the
   * legacy `loan` journal entry with its balance moves when that journal and the
   * `Loan Payable` and `cash/bank` accounts exist. All or nothing, with the loan locked.
   */
  approve(id: string, userId: string): Promise<Approval> {
    return this.dataSource.transaction(async (manager) => {
      const locked = await manager.findOne(Loan, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!locked) return { ok: false, reason: 'missing' };
      if (locked.status !== 'pending') {
        return { ok: false, reason: 'not-pending' };
      }
      const loan = await manager.findOneOrFail(Loan, {
        where: { id },
        relations: { borrowerUser: true, borrowerOrganization: true },
      });

      const installments = await manager.save(
        Array.from({ length: loan.installmentNumber }, (_, index) => {
          const dueDate = new Date(loan.startDate);
          dueDate.setMonth(dueDate.getMonth() + index);
          return manager.create(LoanInstallment, {
            loanId: id,
            amount: loan.installmentAmount ?? 0,
            dueDate,
            createdById: userId,
          });
        }),
      );

      const journal = await manager.findOneBy(Journal, { journalType: 'loan' });
      const accounts = await manager.find(Account, {
        where: { name: In(['Loan Payable', 'cash/bank']) },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });
      const payable = accounts.find(({ name }) => name === 'Loan Payable');
      const cash = accounts.find(({ name }) => name === 'cash/bank');
      const journalEntryCreated = Boolean(journal && payable && cash);
      if (journal && payable && cash) {
        const total = loan.totalPayable ?? 0;
        const borrower = borrowerNameOf(loan);
        await manager.save(
          manager.create(JournalEntry, {
            journalId: journal.id,
            reference: `LOAN-${id}`,
            notes: `Loan approval for ${borrower}`,
            status: 'posted',
            lines: [
              manager.create(JournalEntryLine, {
                position: 0,
                accountId: payable.id,
                description: `Loan payable - ${borrower}`,
                debit: total,
                credit: 0,
              }),
              manager.create(JournalEntryLine, {
                position: 1,
                accountId: cash.id,
                description: 'Cash received from bank for loan',
                debit: 0,
                credit: total,
              }),
            ],
          }),
        );
        for (const account of [payable, cash]) {
          await manager.update(
            Account,
            { id: account.id },
            { amount: account.amount + total },
          );
        }
      }

      await manager.update(
        Loan,
        { id },
        { status: 'active', approvedById: userId },
      );
      return {
        ok: true,
        installments,
        journalEntryCreated,
        loan: await manager.findOneOrFail(Loan, {
          where: { id },
          relations: WITH_PEOPLE,
        }),
      };
    });
  }

  page(query: RawQuery): Promise<Page<Loan>> {
    const { borrower, ...rest } = query;
    return findPage(this.loans, rest, {
      relations: [
        'borrowerUser',
        'borrowerOrganization',
        'createdBy',
        'approvedBy',
      ],
      scope: (qb, alias) => {
        if (typeof borrower === 'string') {
          qb.andWhere(
            `(${alias}.borrowerUserId = :borrower OR ${alias}.borrowerOrganizationId = :borrower)`,
            { borrower },
          );
        }
      },
    });
  }
}
