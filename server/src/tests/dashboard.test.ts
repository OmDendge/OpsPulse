import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { api, clearDb, makeService, makeUser, startDb, stopDb } from './helpers';

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

describe('dashboard', () => {
  it('returns zeros (not errors) for an empty database', async () => {
    const viewer = await makeUser('viewer');
    const res = await api().get('/api/dashboard/summary').set(viewer.auth);
    expect(res.status).toBe(200);
    expect(res.body.data.totals).toMatchObject({ services: 0, activeIncidents: 0, resolvedIncidents: 0 });
    expect((await api().get('/api/dashboard/trends').set(viewer.auth)).body.data.series).toHaveLength(14);
    expect((await api().get('/api/dashboard/reports').set(viewer.auth)).status).toBe(200);
  });

  it('computes statistics from stored records', async () => {
    const eng = await makeUser('engineer');
    const [a, b, c] = await Promise.all([makeService(), makeService(), makeService()]);
    await api().post(`/api/services/${a._id}/check`).set(eng.auth).send({ result: 'down' });
    await api().post(`/api/services/${b._id}/check`).set(eng.auth).send({ result: 'degraded' });
    await api().post(`/api/services/${c._id}/check`).set(eng.auth).send({ result: 'healthy' });

    const { body } = await api().get('/api/dashboard/summary').set(eng.auth);
    expect(body.data.totals).toMatchObject({ services: 3, healthy: 1, degraded: 1, down: 1, activeIncidents: 2, criticalIncidents: 1, resolvedIncidents: 0 });
    expect(body.data.severityDistribution.find((s: { name: string }) => s.name === 'SEV-1').value).toBe(1);
    expect(body.data.recentIncidents).toHaveLength(2);
    expect(body.data.recentActivity.length).toBeGreaterThan(0);

    const trends = await api().get('/api/dashboard/trends?days=7').set(eng.auth);
    expect(trends.body.data.series).toHaveLength(7);
    expect(trends.body.data.series.at(-1).opened).toBe(2);

    const reports = await api().get('/api/dashboard/reports').set(eng.auth);
    const row = reports.body.data.serviceStats.find((s: { id: string }) => s.id === String(c._id));
    expect(row.simulatedPassRate).toBe(100);
    expect(reports.body.data.resolution.resolvedCount).toBe(0);
    expect((await api().get('/api/dashboard/trends?days=1000').set(eng.auth)).status).toBe(400);
  });
});
