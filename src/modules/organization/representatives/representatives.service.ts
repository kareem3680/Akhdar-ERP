import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { pickFields, type RawQuery } from '../../../common/query/list-query.js';
import type { CreateRepresentativeDto } from './dto/create-representative.dto.js';
import type { UpdateRepresentativeDto } from './dto/update-representative.dto.js';
import type { Representative } from './representative.entity.js';
import {
  DETAIL_PEOPLE,
  LIST_PEOPLE,
  toRepresentativeResponse,
} from './representative.response.js';
import { RepresentativesRepository } from './representatives.repository.js';

const noDocument = (id: string) =>
  new ApiError(`🛑 No document for this ID: ${id}`, HttpStatus.NOT_FOUND);

@Injectable()
export class RepresentativesService {
  constructor(private readonly representatives: RepresentativesRepository) {}

  async create(dto: CreateRepresentativeDto) {
    const userId = dto.user.toLowerCase();
    if (!(await this.representatives.userExists(userId))) {
      throw new ApiError('🛑 User not found', HttpStatus.NOT_FOUND);
    }
    if (await this.representatives.hasProfile(userId)) {
      throw new ApiError(
        '🛑 User already has a representative profile',
        HttpStatus.BAD_REQUEST,
      );
    }
    const supervisorId = await this.supervisor(dto.supervisor);
    const representative = await this.representatives.create({
      userId,
      region: dto.region,
      territory: dto.territory,
      supervisorId: supervisorId ?? null,
      commissionRate: dto.commissionRate ?? 0,
      targetSales: dto.targetSales || 0,
      currentSales: dto.currentSales || 0,
      active: dto.active ?? true,
    });
    return toRepresentativeResponse(representative);
  }

  async list(query: RawQuery) {
    const page = await this.representatives.page(query);
    return {
      data: pickFields(
        page.data.map((representative) =>
          toRepresentativeResponse(representative, LIST_PEOPLE),
        ),
        query.fields,
      ),
      results: page.results,
      paginationResult: page.paginationResult,
    };
  }

  async get(id: string) {
    const representative = await this.representatives.findWithPeople(id);
    if (!representative) throw noDocument(id);
    return toRepresentativeResponse(representative, DETAIL_PEOPLE);
  }

  async update(id: string, dto: UpdateRepresentativeDto) {
    const representative = await this.representatives.findById(id);
    if (!representative) throw noDocument(id);
    const { supervisor, ...fields } = Object.fromEntries(
      Object.entries(dto).filter(([, value]) => value !== undefined),
    ) as Partial<Pick<UpdateRepresentativeDto, keyof UpdateRepresentativeDto>>;
    const changes: Partial<Representative> = { ...fields };
    if (supervisor !== undefined) {
      changes.supervisorId = await this.supervisor(supervisor);
    }
    if (Object.keys(changes).length > 0) {
      await this.representatives.update(id, changes);
    }
    return toRepresentativeResponse(
      (await this.representatives.findById(id)) ?? representative,
    );
  }

  async delete(id: string): Promise<void> {
    if (!(await this.representatives.delete(id))) throw noDocument(id);
  }

  stats() {
    return this.representatives.stats();
  }

  /** The supervisor must be an existing user (legacy create check, now also on update). */
  private async supervisor(
    id: string | undefined,
  ): Promise<string | undefined> {
    if (id === undefined) return undefined;
    const supervisorId = id.toLowerCase();
    if (!(await this.representatives.userExists(supervisorId))) {
      throw new ApiError('🛑 Supervisor not found', HttpStatus.NOT_FOUND);
    }
    return supervisorId;
  }
}
