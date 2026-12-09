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
import { Loan } from '../loans/loan.entity.js';

export const LOAN_INSTALLMENT_STATUSES = [
  'pending',
  'paid',
  'overdue',
  'cancelled',
] as const;
export type LoanInstallmentStatus = (typeof LOAN_INSTALLMENT_STATUSES)[number];

@Entity('loan_installments')
@Index('idx_loan_installments_loan_due_date', ['loanId', 'dueDate'])
export class LoanInstallment extends BaseEntity {
  @Column(objectIdColumn)
  loanId: string;

  @ManyToOne(() => Loan, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'loan_id' })
  loan?: Relation<Loan>;

  @Column({ type: 'numeric', transformer: numericTransformer })
  amount: number;

  @Index('idx_loan_installments_due_date')
  @Column({ type: 'timestamptz' })
  dueDate: Date;

  @Index('idx_loan_installments_status')
  @Column({
    type: 'enum',
    enum: LOAN_INSTALLMENT_STATUSES,
    enumName: 'loan_installment_status',
    default: 'pending',
  })
  status: LoanInstallmentStatus;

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
}
