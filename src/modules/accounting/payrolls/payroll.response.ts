import { compact } from '../../../common/utils/compact.js';
import type { Payroll, PayrollAdjustment } from './payroll.entity.js';

const adjustment = ({ amount, purpose }: PayrollAdjustment) =>
  compact({ amount, purpose });

/** The legacy `sanitizePayroll` shape; reads populate the employee and creator. */
export function toPayrollResponse(payroll: Payroll) {
  return compact({
    id: payroll.id,
    employee: payroll.employee
      ? {
          _id: payroll.employee.id,
          name: payroll.employee.name,
          email: payroll.employee.email,
        }
      : payroll.employeeId,
    salary: payroll.salary,
    overtime: payroll.overtime,
    deduction: adjustment(payroll.deduction),
    bonus: adjustment(payroll.bonus),
    total: payroll.total,
    date: payroll.date,
    month: payroll.month,
    year: payroll.year,
    status: payroll.status,
    paymentDate: payroll.paymentDate,
    paymentMethod: payroll.paymentMethod,
    notes: payroll.notes,
    createdBy: payroll.createdBy
      ? {
          _id: payroll.createdBy.id,
          name: payroll.createdBy.name,
          email: payroll.createdBy.email,
        }
      : payroll.createdById,
    isActive: payroll.isActive,
    createdAt: payroll.createdAt,
    updatedAt: payroll.updatedAt,
  });
}
