import { Transform } from 'class-transformer';
import {
  isMobilePhone,
  ValidateBy,
  ValidateIf,
  type ValidationOptions,
} from 'class-validator';

/** The legacy password rule: at least one letter and one digit. */
export const PASSWORD_FORMAT = /(?=.*[a-zA-Z])(?=.*\d)/;

/** express-validator's `isMobilePhone(['ar-EG', 'ar-SA'])`. */
export function IsEgyptianOrSaudiMobile(
  options?: ValidationOptions,
): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isEgyptianOrSaudiMobile',
      validator: {
        validate: (value) =>
          typeof value === 'string' &&
          (isMobilePhone(value, 'ar-EG') || isMobilePhone(value, 'ar-SA')),
      },
    },
    options,
  );
}

/** The value must equal another property of the same body (password confirmations). */
export function EqualsProperty(
  property: string,
  options?: ValidationOptions,
): PropertyDecorator {
  return ValidateBy(
    {
      name: 'equalsProperty',
      constraints: [property],
      validator: {
        validate: (value, args) =>
          args !== undefined &&
          value === (args.object as Record<string, unknown>)[property],
      },
    },
    options,
  );
}

/** express-validator's `optional()`: skips the field only when it is absent (`null` is still validated). */
export const OptionalField = (): PropertyDecorator =>
  ValidateIf((_, value) => value !== undefined);

const mapStrings =
  (map: (text: string) => string) =>
  ({ value }: { value: unknown }): unknown =>
    typeof value === 'string'
      ? map(value)
      : Array.isArray(value)
        ? value.map((item) => (typeof item === 'string' ? map(item) : item))
        : value;

/** express-validator's `trim()` sanitizer (on a string, or on each string of an array). */
export const Trim = (): PropertyDecorator =>
  Transform(mapStrings((text) => text.trim()));

/** express-validator's `trim().toLowerCase()` sanitizers. */
export const TrimLowerCase = (): PropertyDecorator =>
  Transform(mapStrings((text) => text.trim().toLowerCase()));

/** A numeric string becomes a number (Mongoose cast numeric strings), before validation. */
export const ToNumber = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' &&
    value.trim() !== '' &&
    !Number.isNaN(Number(value))
      ? Number(value)
      : value,
  );

/** express-validator's `isFloat({ min, max })`: a number or numeric string within the range. */
export function IsLegacyFloat(
  range: { min?: number; max?: number },
  options?: ValidationOptions,
): PropertyDecorator {
  const validate = ValidateBy(
    {
      name: 'isLegacyFloat',
      constraints: [range],
      validator: {
        validate: (value) =>
          typeof value === 'number' &&
          Number.isFinite(value) &&
          (range.min === undefined || value >= range.min) &&
          (range.max === undefined || value <= range.max),
      },
    },
    options,
  );
  const toNumber = ToNumber();
  return (target, key) => {
    toNumber(target, key);
    validate(target, key);
  };
}

/** express-validator's `isNumeric()`: a number, or a string of one. */
export const IsNumeric = (message: string): PropertyDecorator =>
  ValidateBy(
    {
      name: 'isNumeric',
      validator: {
        validate: (value) =>
          (typeof value === 'number' && Number.isFinite(value)) ||
          (typeof value === 'string' && /^[-+]?(\d+\.?\d*|\.\d+)$/.test(value)),
      },
    },
    { message },
  );
