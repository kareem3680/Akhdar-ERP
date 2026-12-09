import {
  type ArgumentMetadata,
  Injectable,
  ValidationPipe,
  type ValidationError,
} from '@nestjs/common';
import {
  type FieldError,
  LegacyValidationException,
  type ValidationLocation,
} from '../exceptions/legacy-validation.exception.js';

function flatten(
  errors: ValidationError[],
  location: ValidationLocation,
  parent = '',
): FieldError[] {
  return errors.flatMap((error) => {
    const path = !parent
      ? error.property
      : /^\d+$/.test(error.property)
        ? `${parent}[${error.property}]`
        : `${parent}.${error.property}`;
    const own = Object.values(error.constraints ?? {}).map(
      (msg): FieldError => ({
        type: 'field',
        value: error.value,
        msg,
        path,
        location,
      }),
    );
    return [...own, ...flatten(error.children ?? [], location, path)];
  });
}

function locationOf(metadata: ArgumentMetadata): ValidationLocation {
  if (metadata.type === 'query') return 'query';
  if (metadata.type === 'param') return 'params';
  return 'body';
}

/** class-validator DTOs, answering validation failures with the legacy error list. */
@Injectable()
export class LegacyValidationPipe extends ValidationPipe {
  constructor() {
    super({
      whitelist: true,
      transform: true,
      validationError: { target: false, value: true },
      exceptionFactory: (errors) =>
        new LegacyValidationException(flatten(errors, 'body')),
    });
  }

  override async transform(
    value: unknown,
    metadata: ArgumentMetadata,
  ): Promise<unknown> {
    try {
      return await super.transform(value, metadata);
    } catch (error) {
      if (
        error instanceof LegacyValidationException &&
        metadata.type !== 'body'
      ) {
        const location = locationOf(metadata);
        throw new LegacyValidationException(
          error.errors.map((entry) => ({ ...entry, location })),
        );
      }
      throw error;
    }
  }
}
