import { IsMongoId, IsNotEmpty } from 'class-validator';
import { RepresentativeField } from './representative-fields.js';

export class CreateRepresentativeDto {
  @IsNotEmpty({ message: 'User is required' })
  @IsMongoId({ message: 'Invalid user ID format' })
  user!: string;

  @IsNotEmpty({ message: 'Region is required' })
  @RepresentativeField.region()
  region!: string;

  @IsNotEmpty({ message: 'Territory is required' })
  @RepresentativeField.territory()
  territory!: string;

  @RepresentativeField.supervisor()
  supervisor?: string;

  @RepresentativeField.commissionRate()
  commissionRate?: number;

  @RepresentativeField.targetSales()
  targetSales?: number;

  @RepresentativeField.currentSales()
  currentSales?: number;

  @RepresentativeField.active()
  active?: boolean;
}
