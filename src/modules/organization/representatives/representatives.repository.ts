import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  findPage,
  type Page,
  type RawQuery,
} from '../../../common/query/list-query.js';
import { User } from '../../identity/users/user.entity.js';
import { Representative } from './representative.entity.js';

export interface RepresentativeStats {
  totalRepresentatives: number;
  activeRepresentatives: number;
  totalTargetSales: number;
  totalCurrentSales: number;
  avgCommissionRate: number;
}

@Injectable()
export class RepresentativesRepository {
  constructor(
    @InjectRepository(Representative)
    private readonly representatives: Repository<Representative>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  findById(id: string): Promise<Representative | null> {
    return this.representatives.findOneBy({ id });
  }

  findWithPeople(id: string): Promise<Representative | null> {
    return this.representatives.findOne({
      where: { id },
      relations: { user: true, supervisor: true },
    });
  }

  userExists(id: string): Promise<boolean> {
    return this.users.existsBy({ id });
  }

  hasProfile(userId: string): Promise<boolean> {
    return this.representatives.existsBy({ userId });
  }

  create(representative: Partial<Representative>): Promise<Representative> {
    return this.representatives.save(
      this.representatives.create(representative),
    );
  }

  async update(id: string, changes: Partial<Representative>): Promise<void> {
    await this.representatives.update({ id }, changes);
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.representatives.delete({ id });
    return (result.affected ?? 0) > 0;
  }

  async stats(): Promise<RepresentativeStats> {
    const row = await this.representatives
      .createQueryBuilder('representative')
      .select('COUNT(*)::int', 'totalRepresentatives')
      .addSelect(
        'COUNT(*) FILTER (WHERE representative.active)::int',
        'activeRepresentatives',
      )
      .addSelect(
        'COALESCE(SUM(representative.targetSales), 0)::float8',
        'totalTargetSales',
      )
      .addSelect(
        'COALESCE(SUM(representative.currentSales), 0)::float8',
        'totalCurrentSales',
      )
      .addSelect(
        'COALESCE(AVG(representative.commissionRate), 0)::float8',
        'avgCommissionRate',
      )
      .getRawOne<RepresentativeStats>();
    return (
      row ?? {
        totalRepresentatives: 0,
        activeRepresentatives: 0,
        totalTargetSales: 0,
        totalCurrentSales: 0,
        avgCommissionRate: 0,
      }
    );
  }

  page(query: RawQuery): Promise<Page<Representative>> {
    return findPage(this.representatives, query, {
      relations: ['user', 'supervisor'],
    });
  }
}
