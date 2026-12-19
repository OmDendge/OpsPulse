import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { api, clearDb, makeService, makeUser, startDb, stopDb } from './helpers';

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

describe('services and role-based access', () => {
  it('admin creates a service; audit entry is written', async () => {
    const admin = await makeUser('admin');
    const res = await api().post('/api/services').set(admin.auth).send({ name: 'Payment API', environment: 'production', description: 'Cards' });
    expect(res.status).toBe(201);
    expect(res.body.data.healthStatus).toBe('healthy');
    const audit = await api().get('/api/audit-logs?action=service.created').set(admin.auth);
    expect(audit.body.data).toHaveLength(1);
    expect(audit.body.data[0].actorName).toBe(admin.user.name);
  });

  it('validates service input and rejects duplicates', async () => {
    const admin = await makeUser('admin');
    const bad = await api().post('/api/services').set(admin.auth).send({ name: 'X', environment: 'moon' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.details.length).toBeGreaterThan(0);
    await api().post('/api/services').set(admin.auth).send({ name: 'Payment API', environment: 'production' });
    const dup = await api().post('/api/services').set(admin.auth).send({ name: 'Payment API', environment: 'production' });
    expect(dup.status).toBe(409);
  });

  it('enforces roles on the backend', async () => {
    const [engineer, viewer, admin] = await Promise.all([makeUser('engineer'), makeUser('viewer'), makeUser('admin')]);
    const body = { name: 'Customer API', environment: 'staging' };
    expect((await api().post('/api/services').set(engineer.auth).send(body)).status).toBe(403);
    expect((await api().post('/api/services').set(viewer.auth).send(body)).status).toBe(403);
    expect((await api().get('/api/services').set(viewer.auth)).status).toBe(200); // viewers can read
    const svc = await makeService();
    expect((await api().post(`/api/services/${svc._id}/check`).set(viewer.auth).send({})).status).toBe(403);
    expect((await api().get('/api/audit-logs').set(engineer.auth)).status).toBe(403);
    expect((await api().get('/api/users').set(viewer.auth)).status).toBe(403);
    expect((await api().get('/api/audit-logs').set(admin.auth)).status).toBe(200);
  });

  it('returns 400 for malformed ids and 404 for unknown ids', async () => {
    const admin = await makeUser('admin');
    expect((await api().get('/api/services/not-an-id').set(admin.auth)).status).toBe(400);
    expect((await api().get('/api/services/507f1f77bcf86cd799439011').set(admin.auth)).status).toBe(404);
    expect((await api().post('/api/services/not-an-id/check').set(admin.auth).send({})).status).toBe(400);
  });

  it('filters, searches and paginates', async () => {
    const admin = await makeUser('admin');
    await makeService({ name: 'Alpha', environment: 'production', healthStatus: 'down' });
    await makeService({ name: 'Beta', environment: 'staging' });
    await makeService({ name: 'Gamma', environment: 'staging' });
    const staging = await api().get('/api/services?environment=staging&limit=1').set(admin.auth);
    expect(staging.body.pagination).toMatchObject({ total: 2, pages: 2, limit: 1 });
    expect((await api().get('/api/services?healthStatus=down').set(admin.auth)).body.data).toHaveLength(1);
    expect((await api().get('/api/services?q=amm').set(admin.auth)).body.data[0].name).toBe('Gamma');
    expect((await api().get('/api/services?limit=9999').set(admin.auth)).status).toBe(400);
  });
});
