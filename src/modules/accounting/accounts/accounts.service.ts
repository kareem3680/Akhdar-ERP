import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { LegacyValidationException } from '../../../common/exceptions/legacy-validation.exception.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import { isUniqueViolation } from '../../../shared/database/postgres-errors.js';
import type { Account } from './account.entity.js';
import { toAccountResponse } from './account.response.js';
import { AccountsRepository } from './accounts.repository.js';
import type { CreateAccountDto } from './create-account.dto.js';

const CODE_TAKEN = '🛑 Account code already exists';

@Injectable()
export class AccountsService {
  constructor(private readonly accounts: AccountsRepository) {}

  async create(dto: CreateAccountDto) {
    const code = dto.code.toUpperCase();
    if (await this.accounts.codeExists(code)) {
      throw new ApiError(CODE_TAKEN, HttpStatus.BAD_REQUEST);
    }
    if (
      dto.parentAccount &&
      !(await this.accounts.findById(dto.parentAccount))
    ) {
      throw LegacyValidationException.single(
        'parentAccount',
        'Parent account not found',
        dto.parentAccount,
      );
    }
    try {
      return toAccountResponse(
        await this.accounts.create({
          name: dto.name,
          code,
          type: dto.type,
          amount: dto.amount ?? 0,
          parentAccountId: dto.parentAccount ?? null,
          currency: dto.currency ?? 'EGP',
          subtype: dto.subtype ?? null,
          description: dto.description ?? null,
        }),
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiError(CODE_TAKEN, HttpStatus.BAD_REQUEST);
      }
      throw error;
    }
  }

  async list(query: RawQuery) {
    const page = await this.accounts.page(query);
    return {
      data: pickFields(page.data.map(toAccountResponse), query.fields),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  async delete(id: string): Promise<void> {
    await this.find(id);
    if (await this.accounts.isUsed(id)) {
      throw new ApiError(
        '🛑 Cannot delete account with existing journal entries',
        HttpStatus.BAD_REQUEST,
      );
    }
    await this.accounts.delete(id);
  }

  /** Every journal line on the account, with the totals and the balance (debit − credit). */
  async entries(id: string) {
    const account = await this.find(id);
    const lines = await this.accounts.linesOf(id);
    let totalDebit = 0;
    let totalCredit = 0;
    const entries = lines.map((line) => {
      totalDebit += line.debit;
      totalCredit += line.credit;
      return {
        journalEntryId: line.journalEntryId,
        date: line.journalEntry?.date,
        reference: line.journalEntry?.reference ?? undefined,
        description: line.description ?? undefined,
        debit: line.debit,
        credit: line.credit,
        journalName: line.journalEntry?.journal?.name,
      };
    });
    return {
      account: toAccountResponse(account),
      entries,
      totalDebit,
      totalCredit,
      balance: totalDebit - totalCredit,
    };
  }

  async balance(id: string) {
    const { account, balance } = await this.entries(id);
    return { account, balance, lastUpdated: new Date() };
  }

  private async find(id: string): Promise<Account> {
    const account = await this.accounts.findById(id);
    if (!account) {
      throw new ApiError(
        `🛑 No account found with ID: ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return account;
  }
}
