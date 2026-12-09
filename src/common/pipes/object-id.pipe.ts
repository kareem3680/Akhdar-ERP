import {
  type ArgumentMetadata,
  Injectable,
  type PipeTransform,
} from '@nestjs/common';
import { isObjectId } from '../../shared/database/object-id.js';
import { LegacyValidationException } from '../exceptions/legacy-validation.exception.js';

/** Legacy `check('id').isMongoId().withMessage(...)` on a route parameter. */
@Injectable()
export class ObjectIdPipe implements PipeTransform<unknown, string> {
  constructor(private readonly message = 'Invalid ID format') {}

  transform(value: unknown, metadata: ArgumentMetadata): string {
    if (isObjectId(value)) return value.toLowerCase();
    throw LegacyValidationException.single(
      metadata.data ?? 'id',
      this.message,
      value,
      'params',
    );
  }
}
