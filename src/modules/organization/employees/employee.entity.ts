import {
  Check,
  Column,
  Entity,
  Generated,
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
import { Department } from '../departments/department.entity.js';

export const EMPLOYEE_ROLES = [
  'admin',
  'manager',
  'HR',
  'employee',
  'CEO',
  'accountant',
] as const;
export const EXPERIENCE_LEVELS = ['junior', 'mid', 'senior', 'expert'] as const;
export const EMPLOYMENT_TYPES = [
  'full_time',
  'part_time',
  'contractor',
  'intern',
  'temporary',
  'casual',
  'freelancer',
  'probation',
] as const;

export interface EmployeeDocument {
  fileId: string;
  viewLink?: string;
  downloadLink?: string;
}

export class EmployeeShift {
  @Column({ type: 'timestamptz', nullable: true })
  start: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  end: Date | null;
}

@Entity('employees')
@Index('idx_employees_department_active', ['departmentId', 'active'])
@Check(
  'chk_employees_not_own_manager',
  'manager_id IS NULL OR manager_id <> id',
)
export class Employee extends BaseEntity {
  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'varchar', nullable: true })
  avatar: string | null;

  @Column({ type: 'varchar' })
  jobTitle: string;

  @Index('uq_employees_national_id', { unique: true })
  @Column({ type: 'varchar' })
  nationalId: string;

  @Column({ type: 'varchar', nullable: true })
  address: string | null;

  @Index('uq_employees_email', { unique: true })
  @Column({ type: 'varchar' })
  email: string;

  @Column({ type: 'varchar' })
  phone: string;

  @Column({ type: 'timestamptz', nullable: true })
  birthDate: Date | null;

  @Column({ type: 'varchar', nullable: true })
  alternativePhone: string | null;

  @Column(objectIdColumn)
  departmentId: string;

  @ManyToOne(() => Department, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'department_id' })
  department?: Relation<Department>;

  @Column({ type: 'varchar' })
  workLocation: string;

  @Column(() => EmployeeShift)
  shift: EmployeeShift;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  bonus: number;

  @Index('idx_employees_role')
  @Column({
    type: 'enum',
    enum: EMPLOYEE_ROLES,
    enumName: 'employee_role',
    default: 'employee',
  })
  role: (typeof EMPLOYEE_ROLES)[number];

  @Column({
    type: 'enum',
    enum: EXPERIENCE_LEVELS,
    enumName: 'experience_level',
  })
  levelOfExperience: (typeof EXPERIENCE_LEVELS)[number];

  @Column({ type: 'enum', enum: EMPLOYMENT_TYPES, enumName: 'employment_type' })
  employmentType: (typeof EMPLOYMENT_TYPES)[number];

  @Index('idx_employees_manager_id')
  @Column({ ...objectIdColumn, nullable: true })
  managerId: string | null;

  @ManyToOne(() => Employee, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'manager_id' })
  manager?: Relation<Employee | null>;

  @Column({ type: 'numeric', transformer: numericTransformer })
  salary: number;

  @Column({ type: 'timestamptz' })
  employmentDate: Date;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @Index('uq_employees_employee_id', { unique: true })
  // employees_employee_id_seq starts at 1000, like the legacy mongoose-sequence counter.
  @Column({ type: 'integer' })
  @Generated('increment')
  employeeId: number;

  @Column({ type: 'timestamptz', nullable: true })
  deletedAt: Date | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  documents: EmployeeDocument[];
}
