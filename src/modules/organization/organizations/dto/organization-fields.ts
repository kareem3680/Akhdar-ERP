import { applyDecorators } from '@nestjs/common';
import {
  IsArray,
  IsEmail,
  IsIn,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  OptionalField,
  Trim,
  TrimLowerCase,
} from '../../../../common/validation/legacy-validators.js';
import { ORGANIZATION_STATUSES } from '../organization.entity.js';

const LOCATION_MESSAGE = 'Each location must be at least 2 characters';

/** The legacy organization validators, field by field (create and update share them). */
export const OrganizationField = {
  tradeName: () =>
    applyDecorators(
      Trim(),
      MinLength(2, { message: 'Trade name must be at least 2 characters' }),
      MaxLength(200, { message: 'Trade name must be at most 200 characters' }),
    ),
  address: () =>
    applyDecorators(
      Trim(),
      MinLength(5, { message: 'Address must be at least 5 characters' }),
      MaxLength(500, { message: 'Address must be at most 500 characters' }),
    ),
  country: () =>
    applyDecorators(
      Trim(),
      MaxLength(100, { message: 'Country must be at most 100 characters' }),
    ),
  email: () =>
    applyDecorators(TrimLowerCase(), IsEmail({}, { message: 'Invalid email' })),
  phone: () =>
    applyDecorators(
      OptionalField(),
      Trim(),
      Matches(/^([+]?[\d\s\-()]+)?$/, { message: 'Invalid phone number' }),
    ),
  website: () =>
    applyDecorators(
      OptionalField(),
      Trim(),
      IsUrl({}, { message: 'Invalid website URL' }),
    ),
  description: () =>
    applyDecorators(
      OptionalField(),
      Trim(),
      MaxLength(1000, {
        message: 'Description must be at most 1000 characters',
      }),
    ),
  status: () =>
    applyDecorators(
      OptionalField(),
      IsIn(ORGANIZATION_STATUSES, {
        message: 'Status must be active, inactive, or suspended',
      }),
    ),
  logo: () =>
    applyDecorators(
      OptionalField(),
      IsString({ message: 'Logo must be a string (URL)' }),
    ),
  taxId: () =>
    applyDecorators(
      OptionalField(),
      Trim(),
      MaxLength(50, { message: 'Tax ID must be at most 50 characters' }),
    ),
  industry: () =>
    applyDecorators(
      OptionalField(),
      Trim(),
      MaxLength(100, { message: 'Industry must be at most 100 characters' }),
    ),
  locations: () =>
    applyDecorators(
      OptionalField(),
      IsArray({ message: 'Locations must be an array' }),
      Trim(),
      IsString({ each: true, message: LOCATION_MESSAGE }),
      MinLength(2, { each: true, message: LOCATION_MESSAGE }),
    ),
};
