import { randomInt } from 'crypto';
import { ClientSession } from 'mongoose';
import { Service } from '../models/Service';
import { ServiceCheck } from '../models/ServiceCheck';
import { Alert } from '../models/Alert';
import { Incident } from '../models/Incident';
import { nextIncidentNumber } from '../models/Counter';
import { CHECK_SEVERITY, CheckResult } from '../config/constants';
import { AppError, notFound } from '../utils/AppError';
import { runInTransaction } from '../utils/transaction';
import { recordAudit } from './audit.service';
import type { Actor } from './incident.service';

/**
 * SIMULATED monitoring. No network request is ever made: the outcome is either supplied by the
 * engineer or randomly drawn. Extension point: replace this function with a real probe
 * (HTTP ping, cloud API, ...) that returns the same shape.
 */
export function simulateCheck(forced?: CheckResult): { result: CheckResult; responseTime: number; message: string } {
  const roll = randomInt(0, 100);
  const result: CheckResult = forced ?? (roll < 70 ? 'healthy' : roll < 90 ? 'degraded' : 'down');
  if (result === 'healthy') return { result, responseTime: randomInt(40, 250), message: 'Simulated check: all probes responded normally' };
  if (result === 'degraded') return { result, responseTime: randomInt(900, 2800), message: 'Simulated check: elevated latency / partial failures' };
  return { result, responseTime: 0, message: 'Simulated check: service did not respond (timeout)' };
}

async function performCheck(serviceId: string, actor: Actor, forced: CheckResult | undefined, session: ClientSession | undefined) {
  const service = await Service.findById(serviceId).session(session ?? null);
  if (!service) throw notFound('Service');
  if (service.healthStatus === 'maintenance') {
    throw new AppError(409, 'SERVICE_IN_MAINTENANCE', 'Checks are paused while a service is in maintenance');
  }

  const sim = simulateCheck(forced);
  const [check] = await ServiceCheck.create(
    [{ service: service._id, result: sim.result, responseTime: sim.responseTime, message: sim.message, checkedBy: actor.id, source: 'simulated' }],
    { session }
  );
  service.healthStatus = sim.result;
  service.lastCheckedAt = check.checkedAt;
  await service.save({ session });

  const who = { actor: actor.id, actorName: actor.name };
  const active = await Incident.findOne({ service: service._id, isActive: true }).session(session ?? null);
  let alert = null;
  let incident = active;
  let incidentCreated = false;
  let duplicatePrevented = false;

  if (sim.result === 'healthy') {
    if (active) {
      // A healthy check never closes an incident: only an engineer can resolve it.
      active.timeline.push({ type: 'check_result', message: 'Simulated check reported healthy. Incident stays open until an engineer resolves it.', ...who, metadata: { checkId: String(check._id), result: 'healthy' } });
      await active.save({ session });
    }
  } else {
    const severity = CHECK_SEVERITY[sim.result];
    [alert] = await Alert.create(
      [{ title: `${service.name} is ${sim.result}`, description: sim.message, service: service._id, severity, source: 'simulated_check',
         triggerEvent: `Simulated health check returned ${sim.result.toUpperCase()} (${sim.responseTime} ms)`, check: check._id }],
      { session }
    );
    if (active) {
      duplicatePrevented = true;
      active.timeline.push({ type: 'check_result', message: `New ${sim.result} result from simulated check; linked to this incident instead of opening a duplicate`, ...who, metadata: { checkId: String(check._id), alertId: String(alert._id), result: sim.result } });
      if (severity < active.severity) {
        const from = active.severity;
        active.severity = severity;
        active.timeline.push({ type: 'severity_change', message: `Escalated from ${from} to ${severity} after a worse check result`, ...who, metadata: { from, to: severity } });
        await recordAudit(actor, 'incident.severity_changed', 'incident', active._id, { incidentNumber: active.incidentNumber, from, to: severity, trigger: 'simulated_check' }, session);
      }
      await active.save({ session });
    } else {
      const incidentNumber = await nextIncidentNumber(session);
      [incident] = await Incident.create(
        [{ incidentNumber, title: `${service.name} ${sim.result === 'down' ? 'is down' : 'is degraded'}`,
           description: `Automatically opened from a simulated health check.\n${sim.message}`, service: service._id, severity,
           createdBy: actor.id, origin: 'simulated_check',
           timeline: [{ type: 'created', message: `Incident opened automatically as ${severity} from a simulated check (${sim.result}), run by ${actor.name}`, actor: null, actorName: 'System (simulated monitor)', metadata: { checkId: String(check._id), alertId: String(alert._id) } }] }],
        { session }
      );
      incidentCreated = true;
      await recordAudit(actor, 'incident.created', 'incident', incident._id, { incidentNumber, severity, trigger: 'simulated_check', service: service.name }, session);
    }
    alert.relatedIncident = incident!._id;
    await alert.save({ session });
    await recordAudit(actor, 'alert.generated', 'alert', alert._id, { service: service.name, severity, incidentId: String(incident!._id) }, session);
  }
  await recordAudit(actor, 'service.check_run', 'service', service._id, { result: sim.result, responseTime: sim.responseTime }, session);
  return { check, service, alert, incident, incidentCreated, duplicatePrevented };
}

export async function runSimulatedCheck(serviceId: string, actor: Actor, forced?: CheckResult) {
  // A concurrent check can lose the race on the unique "one active incident" index; retry once and it will attach instead.
  for (let attempt = 0; ; attempt++) {
    try {
      return await runInTransaction((session) => performCheck(serviceId, actor, forced, session));
    } catch (err) {
      if ((err as { code?: number }).code === 11000 && attempt === 0) continue;
      throw err;
    }
  }
}
