import {
  BeforeInsert,
  CreateDateColumn,
  PrimaryColumn,
  UpdateDateColumn,
  type ValueTransformer,
} from 'typeorm';
import { newObjectId } from './object-id.js';

export abstract class BaseEntity {
  @PrimaryColumn({ type: 'char', length: 24 })
  id: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @BeforeInsert()
  protected assignId(): void {
    this.id ??= newObjectId();
  }
}

/** For tables whose legacy collection had no timestamps. */
export abstract class IdOnlyEntity {
  @PrimaryColumn({ type: 'char', length: 24 })
  id: string;

  @BeforeInsert()
  protected assignId(): void {
    this.id ??= newObjectId();
  }
}

// PostgreSQL numeric arrives from pg as a string; the API exposes numbers as the legacy app did.
export const numericTransformer: ValueTransformer = {
  to: (value: number | null | undefined) => value,
  from: (value: string | null) => (value === null ? null : Number(value)),
};

export const objectIdColumn = { type: 'char', length: 24 } as const;
