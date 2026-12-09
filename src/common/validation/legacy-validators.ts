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
