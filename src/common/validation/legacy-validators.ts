import {
  isMobilePhone,
  ValidateBy,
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
