import createDOMPurify from 'dompurify';
import type { NextFunction, Request, Response } from 'express';
import { JSDOM } from 'jsdom';

const purify = createDOMPurify(new JSDOM('').window);

/**
 * Same DOMPurify pass the legacy app applied to every string in the body.
 * Kept on purpose: stored text keeps the same form, and passwords hashed by the
 * legacy app were hashed after this pass, so sign-in must see the same input.
 */
export function sanitizeValue(value: unknown): unknown {
  if (typeof value === 'string') return purify.sanitize(value);
  if (Array.isArray(value)) return value.map(sanitizeValue);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, sanitizeValue(item)]),
    );
  }
  return value;
}

export function sanitizeInputMiddleware(
  request: Request,
  _response: Response,
  next: NextFunction,
): void {
  if (request.body !== undefined) request.body = sanitizeValue(request.body);
  next();
}
