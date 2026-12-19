import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError';
import { env } from '../config/env';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(new AppError(404, 'ROUTE_NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`));
}

const send = (res: Response, status: number, code: string, message: string, details?: unknown) =>
  res.status(status).json({ success: false, error: { code, message, ...(details ? { details } : {}) } });

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) return send(res, err.status, err.code, err.message, err.details);
  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return send(res, 400, 'VALIDATION_ERROR', 'Request validation failed', details);
  }
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return send(res, 400, 'VALIDATION_ERROR', 'Request validation failed', details);
  }
  if (err instanceof mongoose.Error.CastError) return send(res, 400, 'INVALID_ID', 'Invalid identifier format');
  const e = err as { code?: number; type?: string; status?: number };
  if (e?.code === 11000) return send(res, 409, 'DUPLICATE', 'A record with these unique values already exists');
  if (e?.type === 'entity.parse.failed') return send(res, 400, 'INVALID_JSON', 'Malformed JSON body');
  if (e?.type === 'entity.too.large') return send(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body too large');

  // Unknown failure: log the full error server-side, return a generic message (no stack, no DB details).
  if (env.NODE_ENV !== 'test') console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  return send(res, 500, 'INTERNAL_ERROR', 'Something went wrong on our side');
}
