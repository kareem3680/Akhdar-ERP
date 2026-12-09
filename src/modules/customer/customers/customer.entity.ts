import { Column, Entity } from 'typeorm';
import { CURRENCIES, type Currency } from '../../../common/constants/enums.js';
import { BaseEntity } from '../../../shared/database/base.entity.js';

export const CUSTOMER_STATUSES = ['active', 'inactive'] as const;
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];

@Entity('customers')
export class Customer extends BaseEntity {
  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'varchar', nullable: true })
  email: string | null;

  @Column({ type: 'varchar', nullable: true })
  phone: string | null;

  @Column({ type: 'enum', enum: CURRENCIES, enumName: 'currency' })
  currency: Currency;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', nullable: true })
  address: string | null;

  @Column({ type: 'varchar', nullable: true })
  country: string | null;

  @Column({ type: 'varchar', nullable: true })
  city: string | null;

  @Column({ type: 'varchar', nullable: true })
  taxNumber: string | null;

  @Column({
    type: 'enum',
    enum: CUSTOMER_STATUSES,
    enumName: 'customer_status',
    default: 'active',
  })
  status: CustomerStatus;

  @Column({ type: 'boolean', default: false, select: false })
  isDeleted: boolean;
}
