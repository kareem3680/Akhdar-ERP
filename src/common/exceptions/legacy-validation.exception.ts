import { BadRequestException } from '@nestjs/common';

export type ValidationLocation = 'body' | 'query' | 'params';

/** One entry of the legacy express-validator error list. */
export interface FieldError {
  type: 'field';
  value: unknown;
  msg: string;
  path: string;
  location: ValidationLocation;
}

/** Answered as `400 { errors: FieldError[] }`, the body express-validator produced. */
export class LegacyValidationException extends BadRequestException {
  constructor(readonly errors: FieldError[]) {
    super(errors[0]?.msg ?? 'Validation failed');
  }

  static single(
    path: string,
    msg: string,
    value: unknown,
    location: ValidationLocation = 'body',
  ) {
    return new LegacyValidationException([
      { type: 'field', value, msg, path, location },
    ]);
  }
}
