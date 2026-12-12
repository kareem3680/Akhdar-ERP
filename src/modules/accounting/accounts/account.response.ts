import { compact } from '../../../common/utils/compact.js';
import type { Account } from './account.entity.js';

/** The legacy `sanitizeAccount` shape; the list shows the parent as `{ _id, name, code }`. */
export function toAccountResponse(account: Account) {
  return compact({
    id: account.id,
    name: account.name,
    code: account.code,
    amount: account.amount,
    type: account.type,
    subtype: account.subtype,
    description: account.description,
    isActive: account.isActive,
    parentAccount: account.parentAccount
      ? {
          _id: account.parentAccount.id,
          name: account.parentAccount.name,
          code: account.parentAccount.code,
        }
      : account.parentAccountId,
    currency: account.currency,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  });
}
