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
import { Supplier } from './supplier.entity.js';

/** Legacy `Supplier.organizationId[]`. */
@Entity('supplier_organizations')
@Index('idx_supplier_organizations_organization_id', ['organizationId'])
export class SupplierOrganization {
  @PrimaryColumn(objectIdColumn)
  supplierId: string;

  @PrimaryColumn(objectIdColumn)
  organizationId: string;

  @ManyToOne(() => Supplier, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'supplier_id' })
  supplier?: Relation<Supplier>;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization?: Relation<Organization>;
}
