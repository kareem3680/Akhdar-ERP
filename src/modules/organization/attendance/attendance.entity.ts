import {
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
import { Employee } from '../employees/employee.entity.js';

export const ATTENDANCE_STATUSES = [
  'absent',
  'present',
  'checked-out',
  'late',
  'leave',
  'holiday',
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

@Entity('attendances')
@Index('uq_attendances_employee_date', ['employeeId', 'date'], { unique: true })
@Index('idx_attendances_employee_status', ['employeeId', 'status'])
@Index('idx_attendances_created_at', ['createdAt'])
export class Attendance extends BaseEntity {
  @Column(objectIdColumn)
  employeeId: string;

  @ManyToOne(() => Employee, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'employee_id' })
  employee?: Relation<Employee>;

  @Index('idx_attendances_date')
  @Column({ type: 'timestamptz' })
  date: Date;

  @Column({ type: 'timestamptz', nullable: true })
  checkIn: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  checkOut: Date | null;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  totalHours: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  overtime: number;

  @Column({ type: 'numeric', default: 0, transformer: numericTransformer })
  deduction: number;

  @Index('idx_attendances_status')
  @Column({
    type: 'enum',
    enum: ATTENDANCE_STATUSES,
    enumName: 'attendance_status',
    default: 'absent',
  })
  status: AttendanceStatus;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
