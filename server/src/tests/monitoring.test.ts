import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { api, clearDb, makeService, makeUser, startDb, stopDb } from './helpers';
import { Alert } from '../models/Alert';
import { Incident } from '../models/Incident';
import { ServiceCheck } from '../models/ServiceCheck';
import { Service } from '../models/Service';

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

const check = (id: unknown, auth: Record<string, string>, result?: string) => api().post(`/api/services/${id}/check`).set(auth).send(result ? { result } : {});

describe('simulated monitoring and alert-to-incident automation', () => {
  it('healthy check: records the check, no alert, no incident', async () => {
    const eng = await makeUser('engineer');
    const svc = await makeService({ healthStatus: 'down' });
    const res = await check(svc._id, eng.auth, 'healthy');
    expect(res.status).toBe(201);
    expect(res.body.data.simulated).toBe(true);
    expect(res.body.data.alert).toBeNull();
    expect(res.body.data.incident).toBeNull();
    expect((await Service.findById(svc._id))!.healthStatus).toBe('healthy');
    expect(await ServiceCheck.countDocuments()).toBe(1);
    expect(await Incident.countDocuments()).toBe(0);
  });

  it('down check: generates an alert and a SEV-1 incident linked to each other', async () => {
    const eng = await makeUser('engineer');
    const svc = await makeService();
    const res = await check(svc._id, eng.auth, 'down');
    expect(res.body.data.incidentCreated).toBe(true);
    expect(res.body.data.incident.severity).toBe('SEV-1');
    expect(res.body.data.alert.severity).toBe('SEV-1');
    const alert = await Alert.findOne();
    const incident = await Incident.findOne();
    expect(String(alert!.relatedIncident)).toBe(String(incident!._id));
    expect(incident!.origin).toBe('simulated_check');
    expect(incident!.timeline[0].type).toBe('created');
    expect((await Service.findById(svc._id))!.healthStatus).toBe('down');
  });

  it('degraded check maps to SEV-2', async () => {
    const eng = await makeUser('engineer');
    const svc = await makeService();
    const res = await check(svc._id, eng.auth, 'degraded');
    expect(res.body.data.incident.severity).toBe('SEV-2');
  });

  it('prevents duplicate active incidents, appends to the timeline and escalates severity', async () => {
    const eng = await makeUser('engineer');
    const svc = await makeService();
    await check(svc._id, eng.auth, 'degraded');
    const again = await check(svc._id, eng.auth, 'degraded');
    expect(again.body.data.incidentCreated).toBe(false);
    expect(again.body.data.duplicatePrevented).toBe(true);
    const worse = await check(svc._id, eng.auth, 'down');
    expect(worse.body.data.incident.severity).toBe('SEV-1');
    expect(await Incident.countDocuments()).toBe(1);
    expect(await Alert.countDocuments()).toBe(3);
    const incident = (await Incident.findOne())!;
    expect(incident.timeline.map((t) => t.type)).toEqual(['created', 'check_result', 'check_result', 'severity_change']);
    expect((await Alert.find({ relatedIncident: incident._id })).length).toBe(3);
  });

  it('is safe under concurrent checks: still exactly one active incident', async () => {
    const eng = await makeUser('engineer');
    const svc = await makeService();
    const results = await Promise.all([1, 2, 3, 4].map(() => check(svc._id, eng.auth, 'down')));
    expect(results.every((r) => r.status === 201)).toBe(true);
    expect(results.filter((r) => r.body.data.incidentCreated)).toHaveLength(1);
    expect(results.filter((r) => r.body.data.duplicatePrevented)).toHaveLength(3);

    const incidentIds = new Set(results.map((r) => r.body.data.incident.id));
    expect(incidentIds.size).toBe(1);
    const incidentId = String(results[0].body.data.incident.id);
    expect(results.every((r) => String(r.body.data.alert.relatedIncident) === incidentId)).toBe(true);

    expect(await Incident.countDocuments({ service: svc._id, isActive: true })).toBe(1);
    expect(await Incident.countDocuments({ service: svc._id })).toBe(1);
    expect(await Alert.countDocuments()).toBe(4);
    expect(await Alert.countDocuments({ service: svc._id, relatedIncident: incidentId })).toBe(4);
    expect(await ServiceCheck.countDocuments({ service: svc._id })).toBe(4);

    const incident = (await Incident.findOne({ service: svc._id }))!;
    expect(incident.timeline.filter((event) => event.type === 'created')).toHaveLength(1);
    expect(incident.timeline.filter((event) => event.type === 'check_result')).toHaveLength(3);
  });

  it('healthy check does not auto-close; explicit resolution restores health and closes alerts', async () => {
    const eng = await makeUser('engineer');
    const svc = await makeService();
    const created = await check(svc._id, eng.auth, 'down');
    const id = created.body.data.incident.id;
    await check(svc._id, eng.auth, 'healthy');
    let incident = (await Incident.findById(id))!;
    expect(incident.status).toBe('OPEN');
    expect(incident.timeline.at(-1)!.type).toBe('check_result');

    const patch = (b: object) => api().patch(`/api/incidents/${id}`).set(eng.auth).send(b);
    await patch({ status: 'ACKNOWLEDGED' });
    await patch({ status: 'INVESTIGATING' });
    await Service.updateOne({ _id: svc._id }, { healthStatus: 'down' });
    const resolved = await patch({ status: 'RESOLVED', resolutionSummary: 'Failed over to the standby node' });
    expect(resolved.status).toBe(200);
    incident = (await Incident.findById(id))!;
    expect(incident.resolutionSummary).toContain('standby');
    expect((await Service.findById(svc._id))!.healthStatus).toBe('healthy');
    expect((await Alert.findOne())!.status).toBe('resolved');
    // a new failure after resolution opens a fresh incident
    const next = await check(svc._id, eng.auth, 'down');
    expect(next.body.data.incidentCreated).toBe(true);
  });

  it('validates the service, the role and the requested result', async () => {
    const eng = await makeUser('engineer');
    const viewer = await makeUser('viewer');
    const svc = await makeService();
    expect((await check('507f1f77bcf86cd799439011', eng.auth, 'down')).status).toBe(404);
    expect((await check(svc._id, viewer.auth, 'down')).status).toBe(403);
    expect((await check(svc._id, eng.auth, 'exploding')).status).toBe(400);
    await Service.updateOne({ _id: svc._id }, { healthStatus: 'maintenance' });
    expect((await check(svc._id, eng.auth, 'down')).status).toBe(409);
    expect(await Incident.countDocuments()).toBe(0);
  });

  it('lists alerts with their related incident', async () => {
    const eng = await makeUser('engineer');
    const svc = await makeService();
    await check(svc._id, eng.auth, 'down');
    const list = await api().get('/api/alerts').set(eng.auth);
    expect(list.body.data[0].relatedIncident.incidentNumber).toMatch(/^INC-/);
    const one = await api().get(`/api/alerts/${list.body.data[0]._id}`).set(eng.auth);
    expect(one.status).toBe(200);
    expect((await api().get('/api/alerts/xyz').set(eng.auth)).status).toBe(400);
  });
});
