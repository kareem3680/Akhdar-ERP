import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import {
  PAYMENT_METHODS,
  type PaymentMethod,
} from '../../../common/constants/enums.js';
import {
  BaseEntity,
  numericTransformer,
  objectIdColumn,
} from '../../../shared/database/base.entity.js';
import { User } from '../../identity/users/user.entity.js';
import { Employee } from '../../organization/employees/employee.entity.js';

export const PAYROLL_STATUSES = [
  'draft',
  'pending',
  'paid',
  'cancelled',
] as const;
export type PayrollStatus = (typeof PAYROLL_STATUSES)[number];

export class PayrollAdjustment {
  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  amount: number;

  @Column({ type: 'varchar', nullable: true })
  purpose: string | null;
}

@Entity('payrolls')
@Index('uq_payrolls_employee_date', ['employeeId', 'date'], { unique: true })
@Index('idx_payrolls_month_year', ['month', 'year'])
export class Payroll extends BaseEntity {
  @Column(objectIdColumn)
  employeeId: string;

  @ManyToOne(() => Employee, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'employee_id' })
  employee?: Relation<Employee>;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  overtime: number;

  @Column(() => PayrollAdjustment)
  deduction: PayrollAdjustment;

  @Column(() => PayrollAdjustment)
  bonus: PayrollAdjustment;

  @Column({ type: 'numeric', transformer: numericTransformer })
  salary: number;

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  total: number | null;

  @Column({ type: 'timestamptz' })
  date: Date;

  @Column({ type: 'integer', nullable: true })
  month: number | null;

  @Column({ type: 'integer', nullable: true })
  year: number | null;

  @Index('idx_payrolls_status')
  @Column({
    type: 'enum',
    enum: PAYROLL_STATUSES,
    enumName: 'payroll_status',
    default: 'draft',
  })
  status: PayrollStatus;

  @Column({ type: 'timestamptz', nullable: true })
  paymentDate: Date | null;

  @Column({
    type: 'enum',
    enum: PAYMENT_METHODS,
    enumName: 'payment_method',
    nullable: true,
  })
  paymentMethod: PaymentMethod | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ ...objectIdColumn, nullable: true })
  createdById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy?: Relation<User | null>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
