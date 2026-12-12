import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { LegacyValidationException } from '../../../common/exceptions/legacy-validation.exception.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import type { User } from '../../identity/users/user.entity.js';
import type { CreateLoanDto, UpdateLoanDto } from './loan.dto.js';
import type { Loan } from './loan.entity.js';
import { toInstallmentDocument, toLoanResponse } from './loan.response.js';
import {
  type LoanChange,
  LoansRepository,
  loanTerms,
} from './loans.repository.js';

const notFound = (id: string) =>
  new ApiError(`🛑 No loan found with ID: ${id}`, HttpStatus.NOT_FOUND);

@Injectable()
export class LoansService {
  constructor(private readonly loans: LoansRepository) {}

  async create(dto: CreateLoanDto, user: User) {
    if (!(await this.loans.borrowerExists(dto.borrowerType, dto.borrower))) {
      throw LegacyValidationException.single(
        'borrower',
        'Borrower not found',
        dto.borrower,
      );
    }
    const terms = loanTerms(
      dto.loanAmount,
      dto.interestRate,
      dto.installmentNumber,
    );
    const loan = await this.loans.create({
      borrowerType: dto.borrowerType,
      borrowerUserId: dto.borrowerType === 'User' ? dto.borrower : null,
      borrowerOrganizationId:
        dto.borrowerType === 'Organization' ? dto.borrower : null,
      loanAmount: dto.loanAmount,
      installmentNumber: dto.installmentNumber,
      interestRate: dto.interestRate,
      ...terms,
      remainingBalance: terms.totalPayable,
      startDate: new Date(dto.startDate),
      description: dto.description ?? null,
      createdById: user.id,
    });
    return toLoanResponse(loan);
  }

  async list(query: RawQuery) {
    const page = await this.loans.page(query);
    const paid = await this.loans.paidCounts(page.data.map(({ id }) => id));
    return {
      data: pickFields(
        page.data.map((loan) => toLoanResponse(loan, paid.get(loan.id))),
        query.fields,
      ),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string) {
    const loan = await this.loans.findById(id);
    if (!loan) {
      throw new ApiError(
        `🛑 No document for this ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return this.withInstallments(loan);
  }

  async update(id: string, dto: UpdateLoanDto) {
    const result = await this.loans.update(id, (loan) => {
      const loanAmount = dto.loanAmount ?? loan.loanAmount;
      const interestRate = dto.interestRate ?? loan.interestRate;
      const installmentNumber = dto.installmentNumber ?? loan.installmentNumber;
      const terms = loanTerms(loanAmount, interestRate, installmentNumber);
      const changes: Partial<Loan> = {
        loanAmount,
        interestRate,
        installmentNumber,
        ...terms,
        remainingBalance: terms.totalPayable,
      };
      if (dto.status !== undefined) changes.status = dto.status;
      if (dto.startDate !== undefined) {
        changes.startDate = new Date(dto.startDate);
      }
      if (dto.description !== undefined) changes.description = dto.description;
      return changes;
    });
    return toLoanResponse(this.changed(result, id));
  }

  async delete(id: string): Promise<void> {
    this.changed(await this.loans.delete(id), id);
  }

  async approve(id: string, user: User) {
    const result = await this.loans.approve(id, user.id);
    if (!result.ok) {
      if (result.reason === 'missing') throw notFound(id);
      throw new ApiError(
        '🛑 Only pending loans can be approved',
        HttpStatus.BAD_REQUEST,
      );
    }
    return {
      loan: toLoanResponse(result.loan),
      installments: result.installments.map(toInstallmentDocument),
      journalEntryCreated: result.journalEntryCreated,
    };
  }

  async summary(id: string) {
    const loan = await this.get(id);
    const installments = await this.loans.installmentsOf(id);
    const having = (...statuses: string[]) =>
      installments.filter(({ status }) => statuses.includes(status));
    const sum = (list: typeof installments) =>
      list.reduce((total, { amount }) => total + amount, 0);
    return {
      loan,
      summary: {
        totalInstallments: installments.length,
        paidInstallments: having('paid').length,
        pendingInstallments: having('pending').length,
        overdueInstallments: having('overdue').length,
        totalPaid: sum(having('paid')),
        totalPending: sum(having('pending', 'overdue')),
        nextDueDate: having('pending')[0]?.dueDate,
      },
    };
  }

  /** The single read also lists the loan's installments (legacy `installments` virtual). */
  private async withInstallments(loan: Loan) {
    const installments = await this.loans.installmentsOf(loan.id);
    return {
      ...toLoanResponse(
        loan,
        installments.filter(({ status }) => status === 'paid').length,
      ),
      installments: installments.map(toInstallmentDocument),
    };
  }

  private changed(result: LoanChange, id: string): Loan {
    if (result.ok) return result.loan;
    if (result.reason === 'missing') throw notFound(id);
    throw new ApiError(
      result.reason === 'installments'
        ? '🛑 Cannot delete loan with existing installments'
        : '🛑 Can only update pending loans',
      HttpStatus.BAD_REQUEST,
    );
  }
}
