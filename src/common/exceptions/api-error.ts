import { HttpException } from '@nestjs/common';

/**
 * The legacy `ApiError`: a deliberate failure whose message is meant for the client,
 * also for 5xx statuses (other server errors are answered with a generic message).
 */
export class ApiError extends HttpException {
  constructor(message: string, status: number) {
    super(message, status);
  }
}
