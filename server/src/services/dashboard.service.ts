import { Incident } from '../models/Incident';
import { Service } from '../models/Service';
import { ServiceCheck } from '../models/ServiceCheck';
import { AuditLog } from '../models/AuditLog';
import { HEALTH_STATUSES, INCIDENT_STATUSES, SEVERITIES } from '../config/constants';

const toMap = (rows: { _id: string; count: number }[]) => Object.fromEntries(rows.map((r) => [r._id, r.count]));

export async function getSummary() {
  const [healthRows, sevRows, statusRows, recentIncidents, recentActivity, services] = await Promise.all([
    Service.aggregate([{ $group: { _id: '$healthStatus', count: { $sum: 1 } } }]),
    Incident.aggregate([{ $group: { _id: '$severity', count: { $sum: 1 } } }]),
    Incident.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Incident.find().sort({ createdAt: -1 }).limit(6).select('-timeline').populate('service', 'name environment').populate('assignedTo', 'name').lean(),
    AuditLog.find().sort({ timestamp: -1 }).limit(8).select('actorName action resourceType resourceId timestamp metadata').lean(),
    Service.find().sort({ updatedAt: -1 }).limit(8).select('name environment healthStatus lastCheckedAt').lean()
  ]);
  const health = toMap(healthRows);
  const sev = toMap(sevRows);
  const status = toMap(statusRows);
  const activeIncidents = (status.OPEN ?? 0) + (status.ACKNOWLEDGED ?? 0) + (status.INVESTIGATING ?? 0);
  const criticalActive = await Incident.countDocuments({ severity: 'SEV-1', isActive: true });

  return {
    totals: {
      services: HEALTH_STATUSES.reduce((n, h) => n + (health[h] ?? 0), 0),
      healthy: health.healthy ?? 0,
      degraded: health.degraded ?? 0,
      down: health.down ?? 0,
      maintenance: health.maintenance ?? 0,
      activeIncidents,
      criticalIncidents: criticalActive,
      resolvedIncidents: (status.RESOLVED ?? 0) + (status.CLOSED ?? 0)
    },
    healthDistribution: HEALTH_STATUSES.map((s) => ({ name: s, value: health[s] ?? 0 })),
    severityDistribution: SEVERITIES.map((s) => ({ name: s, value: sev[s] ?? 0 })),
    statusDistribution: INCIDENT_STATUSES.map((s) => ({ name: s, value: status[s] ?? 0 })),
    recentIncidents,
    recentActivity,
    services
  };
}

export async function getTrends(days: number) {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  const [opened, resolved] = await Promise.all([
    Incident.aggregate([{ $match: { createdAt: { $gte: start } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } }, count: { $sum: 1 } } }]),
    Incident.aggregate([{ $match: { resolvedAt: { $gte: start } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$resolvedAt', timezone: 'UTC' } }, count: { $sum: 1 } } }])
  ]);
  const o = toMap(opened);
  const r = toMap(resolved);
  const series = Array.from({ length: days }, (_, i) => {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    const key = d.toISOString().slice(0, 10);
    return { date: key, opened: o[key] ?? 0, resolved: r[key] ?? 0 };
  });
  return { days, timezone: 'UTC', series };
}

export async function getReports() {
  const [sevRows, statusRows, resolution, services, checkRows, incidentRows] = await Promise.all([
    Incident.aggregate([{ $group: { _id: '$severity', count: { $sum: 1 } } }]),
    Incident.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Incident.aggregate([
      { $match: { resolvedAt: { $ne: null } } },
      { $project: { severity: 1, ms: { $subtract: ['$resolvedAt', '$createdAt'] } } },
      { $group: { _id: '$severity', count: { $sum: 1 }, avgMs: { $avg: '$ms' }, maxMs: { $max: '$ms' } } }
    ]),
    Service.find().select('name environment healthStatus').lean(),
    ServiceCheck.aggregate([{ $group: { _id: { service: '$service', result: '$result' }, count: { $sum: 1 } } }]),
    Incident.aggregate([{ $group: { _id: '$service', total: { $sum: 1 }, active: { $sum: { $cond: ['$isActive', 1, 0] } } } }])
  ]);
  const minutes = (ms: number) => Math.round((ms / 60000) * 10) / 10;
  const bySeverity = SEVERITIES.map((s) => {
    const row = resolution.find((r) => r._id === s);
    return { severity: s, resolved: row?.count ?? 0, avgMinutes: row ? minutes(row.avgMs) : null, maxMinutes: row ? minutes(row.maxMs) : null };
  });
  const totalResolved = resolution.reduce((n, r) => n + r.count, 0);
  const weighted = resolution.reduce((n, r) => n + r.avgMs * r.count, 0);

  const serviceStats = services.map((svc) => {
    const id = String(svc._id);
    const count = (res: string) => checkRows.find((c) => String(c._id.service) === id && c._id.result === res)?.count ?? 0;
    const healthy = count('healthy'), degraded = count('degraded'), down = count('down');
    const total = healthy + degraded + down;
    const inc = incidentRows.find((i) => String(i._id) === id);
    return {
      id, name: svc.name, environment: svc.environment, healthStatus: svc.healthStatus,
      incidents: inc?.total ?? 0, activeIncidents: inc?.active ?? 0,
      checks: { total, healthy, degraded, down },
      // Share of SIMULATED checks that returned healthy. This is NOT measured uptime.
      simulatedPassRate: total ? Math.round((healthy / total) * 1000) / 10 : null
    };
  });

  return {
    severity: SEVERITIES.map((s) => ({ name: s, value: toMap(sevRows)[s] ?? 0 })),
    status: INCIDENT_STATUSES.map((s) => ({ name: s, value: toMap(statusRows)[s] ?? 0 })),
    resolution: { resolvedCount: totalResolved, avgMinutes: totalResolved ? minutes(weighted / totalResolved) : null, bySeverity },
    serviceStats
  };
}
