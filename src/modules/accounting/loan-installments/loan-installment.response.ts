import { compact } from '../../../common/utils/compact.js';
import { borrowerNameOf } from '../loans/loan.response.js';
import type { LoanInstallment } from './loan-installment.entity.js';

const DAY_MS = 1000 * 60 * 60 * 24;

/**
 * The legacy `sanitizeLoanInstallment` shape: a pending installment past due reads as
 * `overdue` with `daysOverdue`, otherwise it shows `daysUntilDue`.
 */
export function toInstallmentResponse(
  installment: LoanInstallment,
  now = new Date(),
) {
  const loan = installment.loan;
  const response: Record<string, unknown> = compact({
    id: installment.id,
    loanId: installment.loanId,
    loanAmount: loan?.loanAmount,
    amount: installment.amount,
    dueDate: installment.dueDate,
    status: installment.status,
    paymentDate: installment.paymentDate,
    paymentMethod: installment.paymentMethod,
    notes: installment.notes,
    createdAt: installment.createdAt,
    updatedAt: installment.updatedAt,
    createdById: installment.createdById,
    createdByName: installment.createdBy?.name,
    borrowerName: loan ? borrowerNameOf(loan) : undefined,
    loanStatus: loan?.status,
  });
  if (installment.status === 'pending') {
    const days = (installment.dueDate.getTime() - now.getTime()) / DAY_MS;
    if (days < 0) {
      response.status = 'overdue';
      response.daysOverdue = Math.ceil(-days);
    } else {
      response.daysUntilDue = Math.ceil(days);
    }
  }
  return response;
}
