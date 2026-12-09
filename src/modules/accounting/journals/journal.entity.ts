import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../shared/database/base.entity.js';

@Entity('journals')
export class Journal extends BaseEntity {
  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'varchar' })
  journalType: string;

  @Index('uq_journals_code', { unique: true })
  @Column({ type: 'varchar' })
  code: string;
}
