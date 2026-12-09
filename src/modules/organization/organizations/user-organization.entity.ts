import {
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { objectIdColumn } from '../../../shared/database/base.entity.js';
import { User } from '../../identity/users/user.entity.js';
import { Organization } from './organization.entity.js';

/** Legacy `User.organizations[].organization_id`. */
@Entity('user_organizations')
@Index('idx_user_organizations_organization_id', ['organizationId'])
export class UserOrganization {
  @PrimaryColumn(objectIdColumn)
  userId: string;

  @PrimaryColumn(objectIdColumn)
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: Relation<User>;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization?: Relation<Organization>;
}
