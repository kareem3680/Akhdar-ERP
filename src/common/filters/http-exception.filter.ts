import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiError } from '../exceptions/api-error.js';
import {
  isForeignKeyViolation,
  isRestrictViolation,
} from '../../shared/database/postgres-errors.js';
import { LegacyValidationException } from '../exceptions/legacy-validation.exception.js';

const NOT_LOGGED_IN = '🚫 You are not logged in. Please login and try again.';
const NOT_AUTHORIZED = '🚫 You are not authorized to access this route';
const INTERNAL_ERROR = '🛑 Something went wrong, please try again later';
export const STILL_REFERENCED =
  '🛑 This record is still used by other records and cannot be removed';
export const MISSING_REFERENCE = '🛑 A referenced record does not exist';

function messageOf(response: string | object): string | undefined {
  if (typeof response === 'string') return response;
  const message = (response as { message?: unknown }).message;
  if (typeof message === 'string') return message;
  if (Array.isArray(message))
    return message.filter((m) => typeof m === 'string').join(', ');
  return undefined;
}

function errorCodeOf(response: string | object): string | undefined {
  if (typeof response === 'string') return undefined;
  const code = (response as { errorCode?: unknown }).errorCode;
  return typeof code === 'string' ? code : undefined;
}

/**
 * Answers every error with the legacy bodies: `{ status, message }` ("fail" for 4xx,
 * "error" for 5xx), `{ errors }` for validation failures, 409 or 400 for foreign key
 * violations, and the legacy text for unknown routes, missing credentials and denied
 * roles. Unexpected errors are logged once here and answered with a generic message (no
 * stack traces or internals).
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    if (exception instanceof LegacyValidationException) {
      response
        .status(HttpStatus.BAD_REQUEST)
        .json({ errors: exception.errors });
      return;
    }

    // Foreign keys (D13): a delete refused by RESTRICT, or a write naming a missing row.
    if (isRestrictViolation(exception) || isForeignKeyViolation(exception)) {
      const restricted = isRestrictViolation(exception);
      response
        .status(restricted ? HttpStatus.CONFLICT : HttpStatus.BAD_REQUEST)
        .json({
          status: 'fail',
          message: restricted ? STILL_REFERENCED : MISSING_REFERENCE,
        });
      return;
    }

    if (!(exception instanceof HttpException)) {
      this.logger.error('Unhandled error', {
        method: request.method,
        path: request.route?.path ?? request.path,
        error:
          exception instanceof Error ? exception.message : String(exception),
        stack: exception instanceof Error ? exception.stack : undefined,
      });
      response
        .status(HttpStatus.INTERNAL_SERVER_ERROR)
        .json({ status: 'error', message: INTERNAL_ERROR });
      return;
    }

    const status = exception.getStatus();
    const body = exception.getResponse();
    let message = messageOf(body) ?? exception.message;

    // Nest's router answers unmatched routes with exactly this NotFoundException.
    if (
      status === HttpStatus.NOT_FOUND &&
      message === `Cannot ${request.method} ${request.originalUrl}`
    ) {
      message = `🛑 Can not find this route: ${request.originalUrl}`;
    } else if (
      status === HttpStatus.UNAUTHORIZED &&
      errorCodeOf(body) === 'missing_credentials'
    ) {
      message = NOT_LOGGED_IN;
    } else if (status === HttpStatus.FORBIDDEN && message === 'Forbidden') {
      message = NOT_AUTHORIZED;
    } else if (status >= 500 && !(exception instanceof ApiError)) {
      this.logger.error('Server error', {
        method: request.method,
        path: request.route?.path,
        error: message,
      });
      message = INTERNAL_ERROR;
    }

    const headers =
      (
        exception as { getHeaders?: () => Record<string, string> }
      ).getHeaders?.() ?? {};
    for (const [name, value] of Object.entries(headers))
      response.setHeader(name, value);

    response
      .status(status)
      .json({ status: status < 500 ? 'fail' : 'error', message });
  }
}
