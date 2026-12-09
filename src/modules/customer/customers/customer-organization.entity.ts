import {
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { objectIdColumn } from '../../../shared/database/base.entity.js';
import { Organization } from '../../organization/organizations/organization.entity.js';
import { Customer } from './customer.entity.js';

/** Legacy `Customer.organizationId[]`. */
@Entity('customer_organizations')
@Index('idx_customer_organizations_organization_id', ['organizationId'])
export class CustomerOrganization {
  @PrimaryColumn(objectIdColumn)
  customerId: string;

  @PrimaryColumn(objectIdColumn)
  organizationId: string;

  @ManyToOne(() => Customer, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'customer_id' })
  customer?: Relation<Customer>;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization?: Relation<Organization>;
}
