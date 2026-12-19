import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import { User } from '../models/User';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { signToken } from '../middleware/auth';
import { recordAudit } from '../services/audit.service';

// Compared against when the email is unknown so response time does not reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

/** Public registration always creates a `viewer`. Elevated roles are granted by an admin. */
export const register = asyncHandler(async (req: Request, res: Response) => {
  const { name, email, password } = req.body;
  if (await User.exists({ email })) throw new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists');
  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10), role: 'viewer' });
  await recordAudit({ id: String(user._id), name: user.name }, 'user.registered', 'user', user._id, { email });
  res.status(201).json({ success: true, data: { token: signToken(String(user._id), user.role), user } });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password');
  res.json({ success: true, data: { token: signToken(String(user._id), user.role), user } });
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  const user = await User.findById(req.user!.id);
  if (!user) throw new AppError(401, 'INVALID_TOKEN', 'Account no longer exists');
  res.json({ success: true, data: { user } });
});
