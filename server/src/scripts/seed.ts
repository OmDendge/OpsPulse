/* Idempotent demo-data seed. Safe to run repeatedly: existing records are matched and left alone.
 * Everything created here is SAMPLE data (origin/source = "sample") and is labelled that way in the UI. */
import bcrypt from 'bcryptjs';
import { connectDb, disconnectDb } from '../config/db';
import { env } from '../config/env';
import { User } from '../models/User';
import { Service } from '../models/Service';
import { Incident } from '../models/Incident';
import { Alert } from '../models/Alert';
import { ServiceCheck } from '../models/ServiceCheck';
import { AuditLog } from '../models/AuditLog';
import { ensureCounterAtLeast, nextIncidentNumber } from '../models/Counter';
import type { HealthStatus, IncidentStatus, Role, Severity } from '../config/constants';

const DEV_DEFAULT_PASSWORD = 'OpsPulse#Dev2026';
const H = 3600 * 1000;
const ago = (hours: number) => new Date(Date.now() - hours * H);

function seedPassword(): string {
  if (env.NODE_ENV === 'production') {
    if (!env.SEED_PASSWORD || env.SEED_PASSWORD === DEV_DEFAULT_PASSWORD || env.SEED_PASSWORD.length < 12) {
      console.error('Refusing to seed in production without a unique SEED_PASSWORD (12+ chars).');
      process.exit(1);
    }
  }
  return env.SEED_PASSWORD ?? DEV_DEFAULT_PASSWORD;
}

const USERS: { name: string; email: string; role: Role }[] = [
  { name: 'Asha Verma', email: 'admin@opspulse.local', role: 'admin' },
  { name: 'Rohan Mehta', email: 'engineer@opspulse.local', role: 'engineer' },
  { name: 'Meera Iyer', email: 'engineer2@opspulse.local', role: 'engineer' },
  { name: 'Vikram Rao', email: 'viewer@opspulse.local', role: 'viewer' }
];

const SERVICES: { name: string; description: string; environment: 'production' | 'staging'; owner: string; health: HealthStatus }[] = [
  { name: 'Payment API', description: 'Card and UPI payment processing endpoints.', environment: 'production', owner: 'engineer@opspulse.local', health: 'healthy' },
  { name: 'Authentication Service', description: 'Login, token issue and session validation.', environment: 'production', owner: 'engineer2@opspulse.local', health: 'healthy' },
  { name: 'Customer API', description: 'Customer profiles and account data.', environment: 'production', owner: 'engineer@opspulse.local', health: 'healthy' },
  { name: 'Notification Service', description: 'Email and SMS delivery queue.', environment: 'staging', owner: 'engineer2@opspulse.local', health: 'degraded' },
  { name: 'Database Service', description: 'Primary relational cluster and replicas.', environment: 'production', owner: 'admin@opspulse.local', health: 'degraded' }
];

interface IncidentSeed {
  service: string; title: string; description: string; severity: Severity; status: IncidentStatus;
  assignee: string | null; createdHoursAgo: number; resolvedAfterHours?: number; resolution?: string;
}
const INCIDENTS: IncidentSeed[] = [
  { service: 'Payment API', title: 'Payment API returning 502 errors', description: 'Gateway upstream timeouts after a deployment.', severity: 'SEV-1', status: 'CLOSED', assignee: 'engineer@opspulse.local', createdHoursAgo: 300, resolvedAfterHours: 2.5, resolution: 'Rolled back release 4.12; upstream connection pool size restored.' },
  { service: 'Payment API', title: 'Elevated latency on UPI callbacks', description: 'p95 callback latency above 2s.', severity: 'SEV-2', status: 'RESOLVED', assignee: 'engineer2@opspulse.local', createdHoursAgo: 120, resolvedAfterHours: 5, resolution: 'Increased worker concurrency and cleared a stuck retry queue.' },
  { service: 'Authentication Service', title: 'Token validation intermittently failing', description: 'Some users receive 401 on valid sessions.', severity: 'SEV-2', status: 'CLOSED', assignee: 'engineer2@opspulse.local', createdHoursAgo: 220, resolvedAfterHours: 4, resolution: 'Clock skew on one node corrected; NTP sync enforced.' },
  { service: 'Authentication Service', title: 'Login page slow for EU region', description: 'Regional latency spike during peak hours.', severity: 'SEV-3', status: 'RESOLVED', assignee: 'engineer@opspulse.local', createdHoursAgo: 60, resolvedAfterHours: 8, resolution: 'Cache TTL tuned; regional edge cache warmed.' },
  { service: 'Customer API', title: 'Profile update endpoint timing out', description: 'PATCH /profile exceeds 30s for large payloads.', severity: 'SEV-3', status: 'RESOLVED', assignee: 'engineer@opspulse.local', createdHoursAgo: 180, resolvedAfterHours: 6, resolution: 'Added missing index on customer_id; payload size capped.' },
  { service: 'Customer API', title: 'Deprecation warnings in customer export job', description: 'Non-urgent warning noise in logs.', severity: 'SEV-4', status: 'OPEN', assignee: null, createdHoursAgo: 10 },
  { service: 'Notification Service', title: 'SMS delivery delayed', description: 'Queue depth growing; provider throttling suspected.', severity: 'SEV-2', status: 'INVESTIGATING', assignee: 'engineer2@opspulse.local', createdHoursAgo: 7 },
  { service: 'Database Service', title: 'Replica lag above threshold', description: 'Read replica 2 lagging by 40s.', severity: 'SEV-3', status: 'ACKNOWLEDGED', assignee: 'engineer@opspulse.local', createdHoursAgo: 3 }
];

async function main() {
  const password = seedPassword();
  await connectDb();
  const hash = await bcrypt.hash(password, 10);

  const users: Record<string, InstanceType<typeof User>> = {};
  for (const u of USERS) {
    users[u.email] = (await User.findOne({ email: u.email })) ?? (await User.create({ ...u, passwordHash: hash }));
  }
  const admin = users['admin@opspulse.local'];

  const services: Record<string, InstanceType<typeof Service>> = {};
  for (const s of SERVICES) {
    let doc = await Service.findOne({ name: s.name, environment: s.environment });
    if (!doc) {
      doc = await Service.create({ name: s.name, description: s.description, environment: s.environment, owner: users[s.owner]._id, healthStatus: s.health, monitoringMode: 'simulated', lastCheckedAt: ago(1) });
      for (let i = 6; i >= 1; i--) {
        const result = s.health !== 'healthy' && i <= 2 ? s.health : 'healthy';
        await ServiceCheck.create({ service: doc._id, result, responseTime: result === 'healthy' ? 80 + i * 13 : result === 'degraded' ? 1500 : 0, message: 'Sample check record (seed data)', source: 'sample', checkedAt: ago(i * 2) });
      }
    }
    services[s.name] = doc;
  }

  await ensureCounterAtLeast(0);
  let created = 0;
  for (const inc of INCIDENTS) {
    const svc = services[inc.service];
    if (await Incident.exists({ service: svc._id, title: inc.title })) continue;
    const createdAt = ago(inc.createdHoursAgo);
    const resolvedAt = inc.resolvedAfterHours ? new Date(createdAt.getTime() + inc.resolvedAfterHours * H) : null;
    const assignee = inc.assignee ? users[inc.assignee] : null;
    const at = (h: number) => new Date(createdAt.getTime() + h * H);
    const timeline: Record<string, unknown>[] = [
      { type: 'created', message: `Incident opened as ${inc.severity} on ${inc.service} (sample record)`, actor: admin._id, actorName: admin.name, at: createdAt }
    ];
    if (assignee) timeline.push({ type: 'assignment', message: `Assigned to ${assignee.name}`, actor: admin._id, actorName: admin.name, at: at(0.1) });
    if (inc.status !== 'OPEN') timeline.push({ type: 'status_change', message: 'Status changed from OPEN to ACKNOWLEDGED', actor: assignee?._id ?? admin._id, actorName: assignee?.name ?? admin.name, at: at(0.2) });
    if (['INVESTIGATING', 'RESOLVED', 'CLOSED'].includes(inc.status)) {
      timeline.push({ type: 'status_change', message: 'Status changed from ACKNOWLEDGED to INVESTIGATING', actor: assignee!._id, actorName: assignee!.name, at: at(0.4) });
      timeline.push({ type: 'note', message: 'Reviewing recent deploys and dashboards for correlated changes.', actor: assignee!._id, actorName: assignee!.name, at: at(0.8) });
    }
    if (resolvedAt) {
      timeline.push({ type: 'resolution', message: inc.resolution!, actor: assignee!._id, actorName: assignee!.name, at: resolvedAt });
      timeline.push({ type: 'status_change', message: 'Status changed from INVESTIGATING to RESOLVED', actor: assignee!._id, actorName: assignee!.name, at: resolvedAt });
    }
    if (inc.status === 'CLOSED') timeline.push({ type: 'status_change', message: 'Status changed from RESOLVED to CLOSED', actor: admin._id, actorName: admin.name, at: new Date(resolvedAt!.getTime() + 2 * H) });

    const [doc] = await Incident.create(
      [{ incidentNumber: await nextIncidentNumber(), title: inc.title, description: inc.description, service: svc._id, severity: inc.severity, status: inc.status,
         assignedTo: assignee?._id ?? null, createdBy: admin._id, resolutionSummary: inc.resolution ?? '', resolvedAt, origin: 'sample', timeline, createdAt, updatedAt: resolvedAt ?? at(0.8) }],
      { timestamps: false }
    );
    await Alert.create([{ title: `${inc.service}: ${inc.title}`, description: inc.description, service: svc._id, severity: inc.severity, source: 'sample',
      triggerEvent: 'Sample alert (seed data, not a live monitoring result)', relatedIncident: doc._id, status: resolvedAt ? 'resolved' : 'open', createdAt }], { timestamps: false });
    await AuditLog.create({ actor: admin._id, actorName: admin.name, action: 'incident.created', resourceType: 'incident', resourceId: String(doc._id), metadata: { incidentNumber: doc.incidentNumber, severity: inc.severity, sample: true }, timestamp: createdAt });
    created++;
  }
  console.log(`[seed] users: ${USERS.length}, services: ${SERVICES.length}, new incidents: ${created}`);
  if (env.NODE_ENV !== 'production') console.log(`[seed] demo logins use password "${password}" (development only): ${USERS.map((u) => u.email).join(', ')}`);
  await disconnectDb();
}

main().catch(async (e) => {
  console.error('[seed] failed:', e);
  await disconnectDb().catch(() => undefined);
  process.exit(1);
});
