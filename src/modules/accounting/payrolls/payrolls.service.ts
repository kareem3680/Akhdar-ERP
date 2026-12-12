import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { toJournalEntryResponse } from '../journal-entries/journal-entry.response.js';
import type { PayPayrollDto, UpdatePayrollDto } from './payroll.dto.js';
import type { Payroll } from './payroll.entity.js';
import { toPayrollResponse } from './payroll.response.js';
import { type PayRefusal, PayrollsRepository } from './payrolls.repository.js';

const notFound = (id: string) =>
  new ApiError(`🛑 No payroll found with ID: ${id}`, HttpStatus.NOT_FOUND);

const PAY_REFUSALS: Record<Exclude<PayRefusal, 'missing'>, [string, number]> = {
  paid: ['🛑 Payroll has already been paid', HttpStatus.BAD_REQUEST],
  cancelled: ['🛑 Cannot pay a cancelled payroll', HttpStatus.BAD_REQUEST],
  accounts: ['🛑 Required accounting accounts not found', HttpStatus.NOT_FOUND],
  journal: ['🛑 Payroll journal not found', HttpStatus.NOT_FOUND],
};

@Injectable()
export class PayrollsService {
  constructor(private readonly payrolls: PayrollsRepository) {}

  async list(query: RawQuery) {
    const page = await this.payrolls.page(query);
    return {
      data: pickFields(page.data.map(toPayrollResponse), query.fields),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  /** Writes the given fields of an unpaid payroll and recomputes its total, as the legacy save hook did. */
  async update(id: string, dto: UpdatePayrollDto) {
    const payroll = await this.payrolls.findById(id);
    if (!payroll) throw notFound(id);
    if (payroll.status === 'paid') {
      throw new ApiError(
        '🛑 Cannot update paid payroll',
        HttpStatus.BAD_REQUEST,
      );
    }
    const next: Pick<Payroll, 'salary' | 'overtime' | 'bonus' | 'deduction'> = {
      salary: dto.salary ?? payroll.salary,
      overtime: dto.overtime ?? payroll.overtime,
      bonus: dto.bonus
        ? {
            amount: dto.bonus.amount ?? 0,
            purpose: dto.bonus.purpose ?? null,
          }
        : payroll.bonus,
      deduction: dto.deduction
        ? {
            amount: dto.deduction.amount ?? 0,
            purpose: dto.deduction.purpose ?? null,
          }
        : payroll.deduction,
    };
    const total =
      next.salary + next.bonus.amount + next.overtime - next.deduction.amount;
    if (total < 0) {
      throw new ApiError('Total cannot be negative', HttpStatus.BAD_REQUEST);
    }
    const changes: Partial<Payroll> = {
      ...next,
      total,
      month: payroll.date.getMonth() + 1,
      year: payroll.date.getFullYear(),
    };
    if (dto.status !== undefined) changes.status = dto.status;
    if (dto.paymentMethod !== undefined) {
      changes.paymentMethod = dto.paymentMethod;
    }
    if (dto.paymentDate !== undefined) {
      changes.paymentDate = new Date(dto.paymentDate);
    }
    return toPayrollResponse(await this.payrolls.update(id, changes));
  }

  async pay(id: string, dto: PayPayrollDto) {
    const result = await this.payrolls.pay(
      id,
      dto.paymentMethod ?? 'bank_transfer',
    );
    if (!result.ok) {
      if (result.reason === 'missing') throw notFound(id);
      const [message, status] = PAY_REFUSALS[result.reason];
      throw new ApiError(message, status);
    }
    return {
      payroll: toPayrollResponse(result.payroll),
      journalEntry: toJournalEntryResponse(result.entry),
    };
  }

  async history(employeeId: string) {
    const page = await this.payrolls.ofEmployee(employeeId);
    const paid = page.data.filter(({ status }) => status === 'paid');
    const pending = page.data.filter(
      ({ status }) => status === 'pending' || status === 'draft',
    );
    const sum = (payrolls: Payroll[]) =>
      payrolls.reduce((total, payroll) => total + (payroll.total ?? 0), 0);
    return {
      employeeId,
      payrolls: page.data.map(toPayrollResponse),
      summary: {
        totalPayrolls: page.results,
        paidCount: paid.length,
        pendingCount: pending.length,
        totalPaid: sum(paid),
        pendingAmount: sum(pending),
      },
      paginationResult: page.paginationResult,
    };
  }
}
