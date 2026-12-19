import { Request, Response } from 'express';
import { FilterQuery } from 'mongoose';
import { User } from '../models/User';
import { AppError, notFound } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { escapeRegex, pageMeta } from '../utils/pagination';
import { recordAudit } from '../services/audit.service';

export const listUsers = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, role, q } = req.query as unknown as { page: number; limit: number; role?: string; q?: string };
  const filter: FilterQuery<unknown> = {};
  if (role) filter.role = role;
  if (q) filter.$or = [{ name: new RegExp(escapeRegex(q), 'i') }, { email: new RegExp(escapeRegex(q), 'i') }];
  const [data, total] = await Promise.all([
    User.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter)
  ]);
  res.json({ success: true, data, pagination: pageMeta(page, limit, total) });
});

export const updateUserRole = asyncHandler(async (req: Request, res: Response) => {
  if (req.params.id === req.user!.id) throw new AppError(400, 'SELF_ROLE_CHANGE', 'You cannot change your own role');
  const user = await User.findById(req.params.id);
  if (!user) throw notFound('User');
  const from = user.role;
  user.role = req.body.role;
  await user.save();
  await recordAudit(req.user!, 'user.role_changed', 'user', user._id, { email: user.email, from, to: user.role });
  res.json({ success: true, data: user });
});
