import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import type { PaymentMethod } from '../../../common/constants/enums.js';
import { Account } from '../accounts/account.entity.js';
import { JournalEntryLine } from '../journal-entries/journal-entry-line.entity.js';
import { JournalEntry } from '../journal-entries/journal-entry.entity.js';
import { Journal } from '../journals/journal.entity.js';
import { Payroll } from './payroll.entity.js';

/** The legacy payment journal type, then the type the journal validator lets one create. */
const PAYMENT_JOURNAL_TYPES = ['payroll/payment', 'payroll'];

export type PayRefusal =
  'missing' | 'paid' | 'cancelled' | 'accounts' | 'journal';

export type PayResult =
  | { ok: true; payroll: Payroll; entry: JournalEntry }
  | { ok: false; reason: PayRefusal };

class Refused extends Error {
  constructor(readonly reason: PayRefusal) {
    super(reason);
  }
}

const WITH_PEOPLE = { employee: true, createdBy: true } as const;

@Injectable()
export class PayrollsRepository {
  constructor(
    @InjectRepository(Payroll)
    private readonly payrolls: Repository<Payroll>,
    private readonly dataSource: DataSource,
  ) {}

  findById(id: string): Promise<Payroll | null> {
    return this.payrolls.findOneBy({ id });
  }

  async update(id: string, changes: Partial<Payroll>): Promise<Payroll> {
    await this.payrolls.update({ id }, changes);
    return this.payrolls.findOneOrFail({
      where: { id },
      relations: WITH_PEOPLE,
    });
  }

  /**
   * Pays the payroll: a posted entry crediting `cash/bank` and debiting `HR Salaries`
   * for its total, both balances moved, and the payroll marked paid. All or nothing,
   * with the payroll and accounts locked.
   */
  async pay(id: string, paymentMethod: PaymentMethod): Promise<PayResult> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const payroll = await manager.findOne(Payroll, {
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!payroll) throw new Refused('missing');
        if (payroll.status === 'paid') throw new Refused('paid');
        if (payroll.status === 'cancelled') throw new Refused('cancelled');

        const accounts = await manager.find(Account, {
          where: { name: In(['cash/bank', 'HR Salaries']) },
          order: { id: 'ASC' },
          lock: { mode: 'pessimistic_write' },
        });
        const bank = accounts.find(({ name }) => name === 'cash/bank');
        const salaries = accounts.find(({ name }) => name === 'HR Salaries');
        if (!bank || !salaries) throw new Refused('accounts');
        const journals = await manager.findBy(Journal, {
          journalType: In(PAYMENT_JOURNAL_TYPES),
        });
        const journal =
          journals.find(
            ({ journalType }) => journalType === 'payroll/payment',
          ) ?? journals[0];
        if (!journal) throw new Refused('journal');

        const employee = await manager.findOneOrFail(Payroll, {
          where: { id },
          relations: { employee: true },
        });
        const name = employee.employee?.name ?? '';
        const total = payroll.total ?? 0;
        const day = payroll.date.toLocaleDateString('en-US');
        const entry = await manager.save(
          manager.create(JournalEntry, {
            journalId: journal.id,
            reference: `PAY-${Date.now()}`,
            notes: `Payment of payroll #${id}`,
            status: 'posted',
            lines: [
              manager.create(JournalEntryLine, {
                position: 0,
                accountId: bank.id,
                description: `Payroll payment for employee ${name} for ${day}. Amount: ${total}`,
                debit: 0,
                credit: total,
              }),
              manager.create(JournalEntryLine, {
                position: 1,
                accountId: salaries.id,
                description: `Payroll expense for employee ${name} for ${day}`,
                debit: total,
                credit: 0,
              }),
            ],
          }),
        );
        await manager.update(
          Account,
          { id: bank.id },
          { amount: bank.amount - total },
        );
        await manager.update(
          Account,
          { id: salaries.id },
          { amount: salaries.amount + total },
        );
        await manager.update(
          Payroll,
          { id },
          { status: 'paid', paymentDate: new Date(), paymentMethod },
        );
        return {
          ok: true as const,
          entry,
          payroll: await manager.findOneOrFail(Payroll, {
            where: { id },
            relations: { employee: true },
          }),
        };
      });
    } catch (error) {
      if (error instanceof Refused) return { ok: false, reason: error.reason };
      throw error;
    }
  }

  page(query: RawQuery): Promise<Page<Payroll>> {
    return findPage(this.payrolls, query, {
      relations: ['employee', 'createdBy'],
    });
  }

  /** The employee's payrolls, first page as legacy listed them. */
  ofEmployee(employeeId: string): Promise<Page<Payroll>> {
    return findPage(
      this.payrolls,
      {},
      {
        relations: ['employee'],
        scope: (qb, alias) =>
          qb.andWhere(`${alias}.employeeId = :employeeId`, { employeeId }),
      },
    );
  }
}
