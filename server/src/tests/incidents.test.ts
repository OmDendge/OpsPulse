import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { api, clearDb, makeService, makeUser, startDb, stopDb } from './helpers';

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

async function setup() {
  const [admin, eng, eng2, viewer] = await Promise.all([makeUser('admin'), makeUser('engineer'), makeUser('engineer'), makeUser('viewer')]);
  const service = await makeService();
  return { admin, eng, eng2, viewer, service };
}
const create = (ctx: Awaited<ReturnType<typeof setup>>, extra = {}) =>
  api().post('/api/incidents').set(ctx.eng.auth).send({ title: 'Checkout failing', service: String(ctx.service._id), severity: 'SEV-2', ...extra });

describe('incident management', () => {
  it('creates an incident with a unique number and a timeline entry', async () => {
    const ctx = await setup();
    const res = await create(ctx, { description: 'Users cannot pay' });
    expect(res.status).toBe(201);
    expect(res.body.data.incidentNumber).toMatch(/^INC-\d{4}$/);
    expect(res.body.data.status).toBe('OPEN');
    expect(res.body.data.timeline[0].type).toBe('created');
    const other = await makeService();
    const second = await api().post('/api/incidents').set(ctx.eng.auth).send({ title: 'Another one', service: String(other._id), severity: 'SEV-3' });
    expect(second.body.data.incidentNumber).not.toBe(res.body.data.incidentNumber);
  });

  it('rejects invalid severity, unknown service and duplicate active incidents', async () => {
    const ctx = await setup();
    expect((await create(ctx, { severity: 'SEV-9' })).status).toBe(400);
    expect((await create(ctx, { service: '507f1f77bcf86cd799439011' })).status).toBe(400);
    await create(ctx);
    const dup = await create(ctx, { title: 'Second attempt' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('ACTIVE_INCIDENT_EXISTS');
  });

  it('viewers cannot create or modify incidents', async () => {
    const ctx = await setup();
    expect((await create({ ...ctx, eng: ctx.viewer })).status).toBe(403);
    const inc = (await create(ctx)).body.data;
    expect((await api().patch(`/api/incidents/${inc._id}`).set(ctx.viewer.auth).send({ severity: 'SEV-1' })).status).toBe(403);
    expect((await api().get(`/api/incidents/${inc._id}`).set(ctx.viewer.auth)).status).toBe(200);
  });

  it('viewers cannot add investigation notes to incidents', async () => {
    const ctx = await setup();
    const inc = (await create(ctx)).body.data;
    const url = `/api/incidents/${inc._id}/updates`;

    const denied = await api().post(url).set(ctx.viewer.auth).send({ message: 'Investigating from the viewer account' });
    expect(denied.status).toBe(403);

    const res = await api().get(`/api/incidents/${inc._id}`).set(ctx.viewer.auth);
    expect(res.body.data.incident.timeline.map((entry: { type: string }) => entry.type)).toEqual(['created']);
  });

  it('enforces the status lifecycle and requires a resolution summary', async () => {
    const ctx = await setup();
    const inc = (await create(ctx)).body.data;
    const patch = (body: object, auth = ctx.eng.auth) => api().patch(`/api/incidents/${inc._id}`).set(auth).send(body);

    const skip = await patch({ status: 'RESOLVED' });
    expect(skip.status).toBe(409);
    expect(skip.body.error.code).toBe('INVALID_TRANSITION');
    expect((await patch({ status: 'ACKNOWLEDGED' })).status).toBe(200);
    expect((await patch({ status: 'INVESTIGATING' })).status).toBe(200);
    const noSummary = await patch({ status: 'RESOLVED' });
    expect(noSummary.status).toBe(400);
    expect(noSummary.body.error.code).toBe('RESOLUTION_REQUIRED');
    const done = await patch({ status: 'RESOLVED', resolutionSummary: 'Restarted the worker pool' });
    expect(done.status).toBe(200);
    expect(done.body.data.resolvedAt).toBeTruthy();
    expect((await patch({ status: 'CLOSED' })).status).toBe(200);
    expect((await patch({ status: 'OPEN' })).status).toBe(409);
  });

  it('assigns engineers and enforces assignment rules', async () => {
    const ctx = await setup();
    const inc = (await create(ctx)).body.data;
    const url = `/api/incidents/${inc._id}`;
    const byAdmin = await api().patch(url).set(ctx.admin.auth).send({ assignedTo: ctx.eng2.id });
    expect(byAdmin.status).toBe(200);
    expect(String(byAdmin.body.data.assignedTo)).toBe(ctx.eng2.id);
    expect((await api().patch(url).set(ctx.admin.auth).send({ assignedTo: ctx.viewer.id })).status).toBe(400);
    // engineer 1 created it but it is now assigned to engineer 2 -> still allowed (creator); a third engineer is not
    const eng3 = await makeUser('engineer');
    expect((await api().patch(url).set(eng3.auth).send({ severity: 'SEV-1' })).status).toBe(403);
    expect((await api().patch(url).set(ctx.eng.auth).send({ assignedTo: ctx.eng2.id })).status).toBe(200);
    expect((await api().patch(url).set(ctx.eng.auth).send({ assignedTo: ctx.admin.id })).status).toBe(403);
  });

  it('keeps a chronological timeline and never loses history on update', async () => {
    const ctx = await setup();
    const inc = (await create(ctx)).body.data;
    const url = `/api/incidents/${inc._id}`;
    await api().patch(url).set(ctx.eng.auth).send({ severity: 'SEV-1' });
    await api().post(`${url}/updates`).set(ctx.eng.auth).send({ message: 'Checking the load balancer logs' });
    await api().patch(url).set(ctx.eng.auth).send({ status: 'ACKNOWLEDGED' });
    const res = await api().get(url).set(ctx.viewer.auth);
    const types = res.body.data.incident.timeline.map((t: { type: string }) => t.type);
    expect(types).toEqual(['created', 'severity_change', 'note', 'status_change']);
    const times = res.body.data.incident.timeline.map((t: { at: string }) => new Date(t.at).getTime());
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect((await api().post(`${url}/updates`).set(ctx.eng.auth).send({ message: '' })).status).toBe(400);
    const audit = await api().get('/api/audit-logs?resourceType=incident').set(ctx.admin.auth);
    const actions = audit.body.data.map((a: { action: string }) => a.action);
    expect(actions).toEqual(expect.arrayContaining(['incident.created', 'incident.severity_changed', 'incident.status_changed', 'incident.note_added']));
  });

  it('filters and sorts the incident list', async () => {
    const ctx = await setup();
    const other = await makeService();
    await create(ctx, { severity: 'SEV-3', title: 'Slow search' });
    await api().post('/api/incidents').set(ctx.eng.auth).send({ title: 'Disk full', service: String(other._id), severity: 'SEV-1' });
    const bySev = await api().get('/api/incidents?sort=severity').set(ctx.viewer.auth);
    expect(bySev.body.data[0].severity).toBe('SEV-1');
    expect((await api().get('/api/incidents?severity=SEV-3').set(ctx.viewer.auth)).body.data).toHaveLength(1);
    expect((await api().get('/api/incidents?q=disk').set(ctx.viewer.auth)).body.data[0].title).toBe('Disk full');
    expect((await api().get(`/api/incidents?service=${other._id}`).set(ctx.viewer.auth)).body.data).toHaveLength(1);
    expect((await api().get('/api/incidents?status=NOPE').set(ctx.viewer.auth)).status).toBe(400);
  });
});
