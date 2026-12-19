import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { Role } from '../config/constants';
import { User } from '../models/User';
import { AppError, forbidden } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';

export function signToken(userId: string, role: Role): string {
  return jwt.sign({ sub: userId, role }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN } as jwt.SignOptions);
}

/** Verifies the bearer token, then reloads the user so deleted users / changed roles take effect immediately. */
export const authenticate = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
  let payload: jwt.JwtPayload;
  try {
    payload = jwt.verify(header.slice(7), env.JWT_SECRET) as jwt.JwtPayload;
  } catch (e) {
    const expired = e instanceof jwt.TokenExpiredError;
    throw new AppError(401, expired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN', expired ? 'Session expired, please sign in again' : 'Invalid token');
  }
  const user = await User.findById(payload.sub).lean();
  if (!user) throw new AppError(401, 'INVALID_TOKEN', 'Account no longer exists');
  req.user = { id: String(user._id), name: user.name, email: user.email, role: user.role as Role };
  next();
});

/** Role gate: use after `authenticate`. */
export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(new AppError(401, 'UNAUTHENTICATED', 'Authentication required'));
    if (!roles.includes(req.user.role)) return next(forbidden(`Requires role: ${roles.join(' or ')}`));
    next();
  };
