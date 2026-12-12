import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, LessThan, Not, Repository } from 'typeorm';
import type { PaymentMethod } from '../../../common/constants/enums.js';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { Account } from '../accounts/account.entity.js';
import { JournalEntryLine } from '../journal-entries/journal-entry-line.entity.js';
import { JournalEntry } from '../journal-entries/journal-entry.entity.js';
import { Journal } from '../journals/journal.entity.js';
import { Loan } from '../loans/loan.entity.js';
import { borrowerNameOf } from '../loans/loan.response.js';
import { WITH_PEOPLE } from '../loans/loans.repository.js';
import { LoanInstallment } from './loan-installment.entity.js';

/** Differences below this are binary rounding, not money still owed. */
const TOLERANCE = 1e-6;

const WITH_LOAN = {
  loan: { borrowerUser: true, borrowerOrganization: true },
  createdBy: true,
} as const;

const LIST_RELATIONS = [
  'loan',
  'loan.borrowerUser',
  'loan.borrowerOrganization',
  'createdBy',
];

export type InstallmentPayment = {
  paymentMethod: PaymentMethod | null;
  notes?: string;
  paymentDate: Date;
};

export type PayResult =
  | {
      ok: true;
      installment: LoanInstallment;
      loan: Loan | null;
      journalEntryCreated: boolean;
    }
  | { ok: false; reason: 'missing' | 'paid' | 'cancelled' };

@Injectable()
export class LoanInstallmentsRepository {
  constructor(
    @InjectRepository(LoanInstallment)
    private readonly installments: Repository<LoanInstallment>,
    private readonly dataSource: DataSource,
  ) {}

  findById(id: string): Promise<LoanInstallment | null> {
    return this.installments.findOne({ where: { id }, relations: WITH_LOAN });
  }

  /** Deletes an unpaid installment; null when there is none, false when it is paid. */
  async delete(id: string): Promise<boolean | null> {
    const result = await this.installments.delete({
      id,
      status: Not('paid'),
    });
    if ((result.affected ?? 0) > 0) return true;
    return (await this.installments.existsBy({ id })) ? false : null;
  }

  /**
   * Pays the installment: marked paid, the loan's balance reduced (completed once
   * nothing remains), and the legacy `loan/payment` entry with its balance moves when
   * that journal and the `cash/bank` and `Loan Payable` accounts exist. All or nothing,
   * with the installment, loan and accounts locked.
   */
  pay(id: string, payment: InstallmentPayment): Promise<PayResult> {
    return this.dataSource.transaction(async (manager) => {
      const installment = await manager.findOne(LoanInstallment, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!installment) return { ok: false, reason: 'missing' };
      if (installment.status === 'paid') return { ok: false, reason: 'paid' };
      if (installment.status === 'cancelled') {
        return { ok: false, reason: 'cancelled' };
      }
      await manager.update(
        LoanInstallment,
        { id },
        {
          status: 'paid',
          paymentDate: payment.paymentDate,
          paymentMethod: payment.paymentMethod,
          ...(payment.notes ? { notes: payment.notes } : {}),
        },
      );

      const loan = await manager.findOne(Loan, {
        where: { id: installment.loanId },
        lock: { mode: 'pessimistic_write' },
      });
      if (loan) {
        const remainingBalance = Math.max(
          0,
          loan.remainingBalance - installment.amount,
        );
        await manager.update(
          Loan,
          { id: loan.id },
          {
            remainingBalance,
            ...(remainingBalance <= TOLERANCE
              ? { status: 'completed' as const }
              : {}),
          },
        );
      }

      const journal = await manager.findOneBy(Journal, {
        journalType: 'loan/payment',
      });
      const accounts = await manager.find(Account, {
        where: { name: In(['cash/bank', 'Loan Payable']) },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });
      const cash = accounts.find(({ name }) => name === 'cash/bank');
      const payable = accounts.find(({ name }) => name === 'Loan Payable');
      const journalEntryCreated = Boolean(journal && cash && payable);
      if (journal && cash && payable) {
        const borrower = loan
          ? borrowerNameOf(
              await manager.findOneOrFail(Loan, {
                where: { id: loan.id },
                relations: { borrowerUser: true, borrowerOrganization: true },
              }),
            )
          : undefined;
        await manager.save(
          manager.create(JournalEntry, {
            journalId: journal.id,
            reference: `INST-${id}`,
            notes: `Installment payment for loan ${installment.loanId}`,
            status: 'posted',
            lines: [
              manager.create(JournalEntryLine, {
                position: 0,
                accountId: cash.id,
                description: `Loan installment payment for ${borrower}`,
                debit: installment.amount,
                credit: 0,
              }),
              manager.create(JournalEntryLine, {
                position: 1,
                accountId: payable.id,
                description: 'Reduction in loan payable',
                debit: 0,
                credit: installment.amount,
              }),
            ],
          }),
        );
        for (const account of [cash, payable]) {
          await manager.update(
            Account,
            { id: account.id },
            { amount: account.amount - installment.amount },
          );
        }
      }

      return {
        ok: true,
        journalEntryCreated,
        installment: await manager.findOneOrFail(LoanInstallment, {
          where: { id },
          relations: WITH_LOAN,
        }),
        loan: loan
          ? await manager.findOneOrFail(Loan, {
              where: { id: loan.id },
              relations: WITH_PEOPLE,
            })
          : null,
      };
    });
  }

  /** `from` and `to` bound the due date (legacy), not the creation date. */
  page(query: RawQuery): Promise<Page<LoanInstallment>> {
    const { from, to, ...rest } = query;
    return findPage(this.installments, rest, {
      relations: LIST_RELATIONS,
      scope: (qb, alias) => {
        if (typeof from === 'string') {
          qb.andWhere(`${alias}.dueDate >= :from`, { from: new Date(from) });
        }
        if (typeof to === 'string') {
          qb.andWhere(`${alias}.dueDate <= :to`, { to: new Date(to) });
        }
      },
    });
  }

  overdue(query: RawQuery, now: Date): Promise<Page<LoanInstallment>> {
    return findPage(this.installments, query, {
      relations: LIST_RELATIONS,
      scope: (qb, alias) =>
        qb
          .andWhere(`${alias}.status IN ('pending', 'overdue')`)
          .andWhere(`${alias}.dueDate < :now`, { now }),
    });
  }

  /** Pending installments past due become overdue; returns how many. */
  async markOverdue(now: Date): Promise<number> {
    const result = await this.installments.update(
      { status: 'pending', dueDate: LessThan(now) },
      { status: 'overdue' },
    );
    return result.affected ?? 0;
  }

  /** Active loans with an installment overdue since before `before` become defaulted. */
  async markDefaulted(before: Date): Promise<number> {
    const result = await this.dataSource
      .createQueryBuilder()
      .update(Loan)
      .set({ status: 'defaulted' })
      .where("status = 'active'")
      .andWhere(
        `id IN (SELECT loan_id FROM loan_installments WHERE status = 'overdue' AND due_date < :before)`,
        { before },
      )
      .execute();
    return result.affected ?? 0;
  }

  /** Pending installments due between now and `until`. */
  upcoming(now: Date, until: Date): Promise<LoanInstallment[]> {
    return this.installments
      .createQueryBuilder('installment')
      .where("installment.status = 'pending'")
      .andWhere('installment.dueDate BETWEEN :now AND :until', { now, until })
      .getMany();
  }
}
