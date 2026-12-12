import {
  type ArgumentMetadata,
  Injectable,
  type PipeTransform,
} from '@nestjs/common';
import { isObjectId } from '../../shared/database/object-id.js';
import { LegacyValidationException } from '../exceptions/legacy-validation.exception.js';

/**
 * Legacy `check('id').isMongoId().withMessage(...)` on a route parameter. With `optional`,
 * a parameter the matched route does not have passes as undefined.
 */
@Injectable()
export class ObjectIdPipe implements PipeTransform<
  unknown,
  string | undefined
> {
  constructor(
    private readonly message = 'Invalid ID format',
    private readonly options: { optional?: boolean } = {},
  ) {}

  transform(value: unknown, metadata: ArgumentMetadata): string | undefined {
    if (isObjectId(value)) return value.toLowerCase();
    if (value === undefined && this.options.optional) return undefined;
    throw LegacyValidationException.single(
      metadata.data ?? 'id',
      this.message,
      value,
      'params',
    );
  }
}
