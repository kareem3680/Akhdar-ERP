import { compact } from '../../../common/utils/compact.js';
import type { LoanInstallment } from '../loan-installments/loan-installment.entity.js';
import type { Loan } from './loan.entity.js';

export const borrowerNameOf = (loan: Loan): string | undefined =>
  loan.borrowerUser?.name ?? loan.borrowerOrganization?.tradeName;

/** The installment as legacy stored it (the approval answer listed raw documents, D22). */
export const toInstallmentDocument = (installment: LoanInstallment) =>
  compact({
    _id: installment.id,
    loanId: installment.loanId,
    amount: installment.amount,
    dueDate: installment.dueDate,
    status: installment.status,
    paymentDate: installment.paymentDate,
    paymentMethod: installment.paymentMethod,
    notes: installment.notes,
    createdBy: installment.createdById,
    createdAt: installment.createdAt,
    updatedAt: installment.updatedAt,
  });

/**
 * The legacy `sanitizeLoan` shape with its `summary`. `paidInstallments` counts the
 * loan's paid installments where the read knows them.
 */
export function toLoanResponse(loan: Loan, paidInstallments = 0) {
  const totalPayable = loan.totalPayable ?? 0;
  const remaining = loan.remainingBalance;
  return {
    ...compact({
      id: loan.id,
      borrowerType: loan.borrowerType,
      borrowerId: loan.borrowerUserId ?? loan.borrowerOrganizationId,
      borrowerName: borrowerNameOf(loan),
      loanAmount: loan.loanAmount,
      installmentNumber: loan.installmentNumber,
      installmentAmount:
        loan.installmentAmount == null
          ? undefined
          : Math.ceil(loan.installmentAmount * 100) / 100,
      interestRate: loan.interestRate,
      totalPayable: loan.totalPayable,
      status: loan.status,
      startDate: loan.startDate,
      remainingBalance: remaining,
      description: loan.description,
      createdAt: loan.createdAt,
      updatedAt: loan.updatedAt,
      createdById: loan.createdById,
      createdByName: loan.createdBy?.name,
      approvedById: loan.approvedById,
      approvedByName: loan.approvedBy?.name,
    }),
    summary: {
      totalAmount: totalPayable,
      remainingAmount: remaining,
      paidAmount: totalPayable - remaining,
      progressPercentage:
        totalPayable > 0
          ? (((totalPayable - remaining) / totalPayable) * 100).toFixed(2)
          : 0,
      installmentProgress: `${paidInstallments}/${loan.installmentNumber}`,
    },
  };
}
