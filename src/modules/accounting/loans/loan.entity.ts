import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import {
  BaseEntity,
  numericTransformer,
  objectIdColumn,
} from '../../../shared/database/base.entity.js';
import { User } from '../../identity/users/user.entity.js';
import { Organization } from '../../organization/organizations/organization.entity.js';

export const LOAN_BORROWER_TYPES = ['Organization', 'User'] as const;
export type LoanBorrowerType = (typeof LOAN_BORROWER_TYPES)[number];

export const LOAN_STATUSES = [
  'pending',
  'approved',
  'active',
  'rejected',
  'completed',
  'defaulted',
] as const;
export type LoanStatus = (typeof LOAN_STATUSES)[number];

/** The legacy `borrower` refPath is split into one foreign key per borrower type. */
@Entity('loans')
@Check(
  'chk_loans_borrower',
  `(borrower_type = 'User' AND borrower_user_id IS NOT NULL AND borrower_organization_id IS NULL)
    OR (borrower_type = 'Organization' AND borrower_organization_id IS NOT NULL AND borrower_user_id IS NULL)`,
)
export class Loan extends BaseEntity {
  @Column({
    type: 'enum',
    enum: LOAN_BORROWER_TYPES,
    enumName: 'loan_borrower_type',
  })
  borrowerType: LoanBorrowerType;

  @Index('idx_loans_borrower_user_id')
  @Column({ ...objectIdColumn, nullable: true })
  borrowerUserId: string | null;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'borrower_user_id' })
  borrowerUser?: Relation<User | null>;

  @Index('idx_loans_borrower_organization_id')
  @Column({ ...objectIdColumn, nullable: true })
  borrowerOrganizationId: string | null;

  @ManyToOne(() => Organization, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'borrower_organization_id' })
  borrowerOrganization?: Relation<Organization | null>;

  @Column({ type: 'numeric', transformer: numericTransformer })
  loanAmount: number;

  @Column({ type: 'integer' })
  installmentNumber: number;

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  installmentAmount: number | null;

  @Column({ type: 'numeric', transformer: numericTransformer })
  interestRate: number;

  @Column({ type: 'numeric', nullable: true, transformer: numericTransformer })
  totalPayable: number | null;

  @Index('idx_loans_status')
  @Column({
    type: 'enum',
    enum: LOAN_STATUSES,
    enumName: 'loan_status',
    default: 'pending',
  })
  status: LoanStatus;

  @Column({ type: 'timestamptz' })
  startDate: Date;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  remainingBalance: number;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ ...objectIdColumn, nullable: true })
  createdById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy?: Relation<User | null>;

  @Column({ ...objectIdColumn, nullable: true })
  approvedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'approved_by_id' })
  approvedBy?: Relation<User | null>;
}
