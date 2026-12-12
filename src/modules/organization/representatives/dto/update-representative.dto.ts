import { OptionalField } from '../../../../common/validation/legacy-validators.js';
import { RepresentativeField } from './representative-fields.js';

/** The legacy update validator, plus the supervisor; the user of a profile cannot change. */
export class UpdateRepresentativeDto {
  @OptionalField()
  @RepresentativeField.region()
  region?: string;

  @OptionalField()
  @RepresentativeField.territory()
  territory?: string;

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
