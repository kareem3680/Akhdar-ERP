import { Column, Entity, Generated, Index } from 'typeorm';
import { BaseEntity } from '../../../shared/database/base.entity.js';

export const USER_ROLES = [
  'CEO',
  'admin',
  'employee',
  'customer',
  'supplier',
] as const;
export type UserRole = (typeof USER_ROLES)[number];

@Entity('users')
export class User extends BaseEntity {
  @Column({ type: 'varchar' })
  name: string;

  @Index('uq_users_email', { unique: true })
  @Column({ type: 'varchar' })
  email: string;

  @Column({ type: 'varchar', nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', nullable: true })
  passwordHash: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  changedPasswordAt: Date | null;

  @Column({ type: 'varchar', nullable: true })
  passwordResetCode: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  passwordResetCodeExpiresAt: Date | null;

  @Column({ type: 'boolean', nullable: true })
  passwordResetCodeVerified: boolean | null;

  @Column({ type: 'integer', default: 0 })
  passwordResetAttempts: number;

  @Column({ type: 'timestamptz', nullable: true })
  lastResetCodeSentAt: Date | null;

  @Column({ type: 'timestamptz', array: true, default: () => "'{}'" })
  resetCodeRequests: Date[];

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @Column({
    type: 'enum',
    enum: USER_ROLES,
    enumName: 'user_role',
    default: 'employee',
  })
  role: UserRole;

  @Column({ type: 'varchar', nullable: true })
  position: string | null;

  @Index('uq_users_job_id', { unique: true })
  // users_job_id_seq starts at 100, like the legacy mongoose-sequence counter.
  @Column({ type: 'integer' })
  @Generated('increment')
  jobId: number;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  hireDate: Date;

  @Column({ type: 'varchar', nullable: true })
  refreshTokenHash: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  refreshTokenExpires: Date | null;
}
