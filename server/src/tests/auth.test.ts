import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { api, clearDb, makeUser, startDb, stopDb } from './helpers';
import { env } from '../config/env';
import { User } from '../models/User';

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

describe('authentication', () => {
  it('registers a user as viewer, hashes the password and logs in', async () => {
    const reg = await api().post('/api/auth/register').send({ name: 'Test Person', email: 'Test@Example.com', password: 'Passw0rd!x', role: 'admin' });
    expect(reg.status).toBe(201);
    expect(reg.body.data.user.role).toBe('viewer'); // role escalation via body is ignored
    expect(reg.body.data.user.passwordHash).toBeUndefined();
    const stored = await User.findOne({ email: 'test@example.com' }).select('+passwordHash');
    expect(stored!.passwordHash).not.toContain('Passw0rd');

    const login = await api().post('/api/auth/login').send({ email: 'test@example.com', password: 'Passw0rd!x' });
    expect(login.status).toBe(200);
    expect(login.body.data.token).toBeTruthy();

    const me = await api().get('/api/auth/me').set('Authorization', `Bearer ${login.body.data.token}`);
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe('test@example.com');
  });

  it('rejects duplicate emails and weak passwords', async () => {
    await api().post('/api/auth/register').send({ name: 'A Person', email: 'dup@example.com', password: 'Passw0rd!x' });
    const dup = await api().post('/api/auth/register').send({ name: 'B Person', email: 'dup@example.com', password: 'Passw0rd!x' });
    expect(dup.status).toBe(409);
    const weak = await api().post('/api/auth/register').send({ name: 'C Person', email: 'c@example.com', password: 'short' });
    expect(weak.status).toBe(400);
    expect(weak.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects invalid credentials with a generic message', async () => {
    await api().post('/api/auth/register').send({ name: 'A Person', email: 'a@example.com', password: 'Passw0rd!x' });
    const wrongPw = await api().post('/api/auth/login').send({ email: 'a@example.com', password: 'nope-nope' });
    const unknown = await api().post('/api/auth/login').send({ email: 'ghost@example.com', password: 'nope-nope' });
    expect(wrongPw.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.message).toBe(wrongPw.body.error.message);
  });

  it('blocks unauthenticated, malformed and expired tokens', async () => {
    expect((await api().get('/api/services')).status).toBe(401);
    expect((await api().get('/api/services').set('Authorization', 'Bearer garbage')).status).toBe(401);
    const { id } = await makeUser('viewer');
    const expired = jwt.sign({ sub: id, role: 'viewer' }, env.JWT_SECRET, { expiresIn: -10 });
    const res = await api().get('/api/services').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });
});
