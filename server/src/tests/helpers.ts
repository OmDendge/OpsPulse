import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { createApp } from '../app';
import { signToken } from '../middleware/auth';
import { User } from '../models/User';
import { Service } from '../models/Service';
import type { Role } from '../config/constants';

let replSet: MongoMemoryReplSet | undefined;
export const app = createApp();
export const api = () => request(app);

/** Isolated in-memory single-node replica set (so MongoDB transactions are exercised). Never touches a real database. */
export async function startDb() {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri('opspulse_test'));
  await Promise.all(mongoose.modelNames().map((n) => mongoose.model(n).init())); // build indexes (incl. partial unique index)
}
export async function stopDb() {
  await mongoose.disconnect();
  await replSet?.stop();
}
export async function clearDb() {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
}

export async function makeUser(role: Role, name = `${role} user`, email = `${role}${Math.random().toString(36).slice(2, 7)}@test.local`) {
  const user = await User.create({ name, email, role, passwordHash: await bcrypt.hash('Passw0rd!x', 4) });
  return { user, id: String(user._id), token: signToken(String(user._id), role), auth: { Authorization: `Bearer ${signToken(String(user._id), role)}` } };
}

export async function makeService(overrides: Record<string, unknown> = {}) {
  return Service.create({ name: `Payment API ${Math.random().toString(36).slice(2, 6)}`, environment: 'production', ...overrides });
}
