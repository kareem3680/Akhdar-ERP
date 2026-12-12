import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { toLoanResponse } from '../loans/loan.response.js';
import type { PayInstallmentDto } from './loan-installment.dto.js';
import { toInstallmentResponse } from './loan-installment.response.js';
import { LoanInstallmentsRepository } from './loan-installments.repository.js';

const notFound = (id: string) =>
  new ApiError(`🛑 No installment found with ID: ${id}`, HttpStatus.NOT_FOUND);

@Injectable()
export class LoanInstallmentsService {
  constructor(private readonly installments: LoanInstallmentsRepository) {}

  async list(query: RawQuery) {
    const page = await this.installments.page(query);
    return {
      data: pickFields(
        page.data.map((installment) => toInstallmentResponse(installment)),
        query.fields,
      ),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  async overdue(query: RawQuery) {
    const page = await this.installments.overdue(query, new Date());
    return {
      data: pickFields(
        page.data.map((installment) => toInstallmentResponse(installment)),
        query.fields,
      ),
      results: page.results,
      totalOverdue: page.data.reduce((sum, { amount }) => sum + amount, 0),
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string) {
    const installment = await this.installments.findById(id);
    if (!installment) {
      throw new ApiError(
        `🛑 No document for this ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return toInstallmentResponse(installment);
  }

  async delete(id: string): Promise<void> {
    const deleted = await this.installments.delete(id);
    if (deleted === null) throw notFound(id);
    if (!deleted) {
      throw new ApiError(
        '🛑 Cannot delete paid installment',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  async pay(id: string, dto: PayInstallmentDto) {
    const result = await this.installments.pay(id, {
      paymentMethod: dto.paymentMethod ?? null,
      notes: dto.notes,
      paymentDate: dto.paymentDate ? new Date(dto.paymentDate) : new Date(),
    });
    if (!result.ok) {
      if (result.reason === 'missing') throw notFound(id);
      throw new ApiError(
        result.reason === 'paid'
          ? '🛑 Installment has already been paid'
          : '🛑 Cannot pay a cancelled installment',
        HttpStatus.BAD_REQUEST,
      );
    }
    return {
      installment: toInstallmentResponse(result.installment),
      loan: result.loan ? toLoanResponse(result.loan) : null,
      journalEntryCreated: result.journalEntryCreated,
    };
  }
}
