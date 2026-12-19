import { ClientSession, Types } from 'mongoose';
import { Incident, IncidentDoc } from '../models/Incident';
import { Service } from '../models/Service';
import { Alert } from '../models/Alert';
import { User } from '../models/User';
import { nextIncidentNumber } from '../models/Counter';
import { ACTIVE_STATUSES, IncidentStatus, Role, Severity, STATUS_TRANSITIONS } from '../config/constants';
import { AppError, forbidden, notFound } from '../utils/AppError';
import { runInTransaction } from '../utils/transaction';
import { recordAudit } from './audit.service';

export interface Actor {
  id: string;
  name: string;
  role: Role;
}

/** Admin: any incident. Engineer: incidents they created, are assigned to, or that are unassigned. Viewer: none. */
export function assertCanModify(incident: IncidentDoc, actor: Actor) {
  if (actor.role === 'admin') return;
  if (actor.role === 'engineer') {
    const assigned = incident.assignedTo ? String(incident.assignedTo) : null;
    if (!assigned || assigned === actor.id || String(incident.createdBy) === actor.id) return;
    throw forbidden('This incident is assigned to another engineer');
  }
  throw forbidden('Viewers have read-only access');
}

async function resolveAssignee(userId: string, actor: Actor) {
  const user = await User.findById(userId);
  if (!user) throw new AppError(400, 'INVALID_ASSIGNEE', 'Assignee does not exist');
  if (user.role === 'viewer') throw new AppError(400, 'INVALID_ASSIGNEE', 'Viewers cannot be assigned incidents');
  if (actor.role === 'engineer' && userId !== actor.id) throw forbidden('Engineers can only assign incidents to themselves');
  return user;
}

const activeConflict = (existingId?: unknown) =>
  new AppError(409, 'ACTIVE_INCIDENT_EXISTS', 'This service already has an active incident', existingId ? { incidentId: String(existingId) } : undefined);

export async function createIncident(
  input: { title: string; description: string; service: string; severity: Severity; assignedTo?: string | null },
  actor: Actor
) {
  const service = await Service.findById(input.service);
  if (!service) throw new AppError(400, 'INVALID_SERVICE', 'Service does not exist');
  const assignee = input.assignedTo ? await resolveAssignee(input.assignedTo, actor) : null;

  const existing = await Incident.findOne({ service: service._id, isActive: true }).select('_id');
  if (existing) throw activeConflict(existing._id);

  try {
    return await runInTransaction(async (session) => {
      const incidentNumber = await nextIncidentNumber(session);
      const timeline: Record<string, unknown>[] = [
        { type: 'created', message: `Incident opened as ${input.severity} on ${service.name}`, actor: actor.id, actorName: actor.name }
      ];
      if (assignee) timeline.push({ type: 'assignment', message: `Assigned to ${assignee.name}`, actor: actor.id, actorName: actor.name });
      const [incident] = await Incident.create(
        [{ incidentNumber, title: input.title, description: input.description, service: service._id, severity: input.severity,
           assignedTo: assignee?._id ?? null, createdBy: actor.id, origin: 'manual', timeline }],
        { session }
      );
      await recordAudit(actor, 'incident.created', 'incident', incident._id, { incidentNumber, severity: input.severity, service: service.name }, session);
      if (assignee) await recordAudit(actor, 'incident.assigned', 'incident', incident._id, { assignedTo: assignee.name }, session);
      return incident;
    });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) throw activeConflict();
    throw err;
  }
}

export async function updateIncident(
  id: string,
  body: Partial<{ title: string; description: string; severity: Severity; status: IncidentStatus; assignedTo: string | null; resolutionSummary: string }>,
  actor: Actor
) {
  const incident = await Incident.findById(id);
  if (!incident) throw notFound('Incident');
  assertCanModify(incident, actor);
  if (incident.status === 'CLOSED') throw new AppError(409, 'INCIDENT_CLOSED', 'Closed incidents are read-only');

  const who = { actor: actor.id, actorName: actor.name };
  const audits: [string, Record<string, unknown>][] = [];
  let resolvedNow = false;

  if (body.title !== undefined) incident.title = body.title;
  if (body.description !== undefined) incident.description = body.description;

  if (body.severity !== undefined && body.severity !== incident.severity) {
    const from = incident.severity;
    incident.severity = body.severity;
    incident.timeline.push({ type: 'severity_change', message: `Severity changed from ${from} to ${body.severity}`, ...who, metadata: { from, to: body.severity } });
    audits.push(['incident.severity_changed', { from, to: body.severity }]);
  }

  if (body.assignedTo !== undefined) {
    const current = incident.assignedTo ? String(incident.assignedTo) : null;
    if (body.assignedTo !== current) {
      if (body.assignedTo === null) {
        if (actor.role === 'engineer' && current !== actor.id) throw forbidden('Engineers can only unassign themselves');
        incident.assignedTo = null;
        incident.timeline.push({ type: 'assignment', message: 'Incident unassigned', ...who });
        audits.push(['incident.assigned', { assignedTo: null }]);
      } else {
        const assignee = await resolveAssignee(body.assignedTo, actor);
        incident.assignedTo = assignee._id;
        incident.timeline.push({ type: 'assignment', message: `Assigned to ${assignee.name}`, ...who, metadata: { assignee: String(assignee._id) } });
        audits.push(['incident.assigned', { assignedTo: assignee.name }]);
      }
    }
  }

  if (body.resolutionSummary !== undefined) incident.resolutionSummary = body.resolutionSummary;

  if (body.status !== undefined && body.status !== incident.status) {
    const from = incident.status as IncidentStatus;
    if (!STATUS_TRANSITIONS[from].includes(body.status)) {
      throw new AppError(409, 'INVALID_TRANSITION', `Cannot move incident from ${from} to ${body.status}`, { allowed: STATUS_TRANSITIONS[from] });
    }
    if (body.status === 'RESOLVED') {
      if (!incident.resolutionSummary?.trim()) {
        throw new AppError(400, 'RESOLUTION_REQUIRED', 'A resolution summary is required to resolve an incident');
      }
      incident.resolvedAt = new Date();
      resolvedNow = true;
      incident.timeline.push({ type: 'resolution', message: incident.resolutionSummary, ...who });
    }
    if (from === 'RESOLVED' && body.status === 'INVESTIGATING') incident.resolvedAt = null;
    incident.status = body.status;
    incident.timeline.push({ type: 'status_change', message: `Status changed from ${from} to ${body.status}`, ...who, metadata: { from, to: body.status } });
    audits.push([resolvedNow ? 'incident.resolved' : 'incident.status_changed', { from, to: body.status }]);
  } else if (body.resolutionSummary !== undefined && incident.status === 'RESOLVED') {
    incident.timeline.push({ type: 'update', message: 'Resolution summary edited', ...who });
  }

  if (!incident.isModified()) return incident; // nothing changed

  try {
    await runInTransaction(async (session) => {
      await incident.save({ session });
      for (const [action, metadata] of audits) {
        await recordAudit(actor, action, 'incident', incident._id, { incidentNumber: incident.incidentNumber, ...metadata }, session);
      }
      if (resolvedNow) await onResolved(incident, session);
    });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) throw activeConflict();
    throw err;
  }
  return incident;
}

/** After a resolution: close the related alerts and, if nothing else is active, mark the service healthy again. */
async function onResolved(incident: IncidentDoc, session: ClientSession | undefined) {
  await Alert.updateMany({ relatedIncident: incident._id }, { status: 'resolved' }, { session });
  const others = await Incident.countDocuments({ service: incident.service, isActive: true, _id: { $ne: incident._id } }).session(session ?? null);
  if (others === 0) {
    const service = await Service.findById(incident.service).session(session ?? null);
    if (service && service.healthStatus !== 'maintenance' && service.healthStatus !== 'healthy') {
      const prev = service.healthStatus;
      service.healthStatus = 'healthy';
      await service.save({ session });
      await recordAudit({ id: null, name: 'System' }, 'service.health_restored', 'service', service._id,
        { from: prev, reason: `Incident ${incident.incidentNumber} resolved by engineer` }, session);
    }
  }
}

export async function addNote(id: string, message: string, actor: Actor) {
  const incident = await Incident.findById(id);
  if (!incident) throw notFound('Incident');
  assertCanModify(incident, actor);
  if (incident.status === 'CLOSED') throw new AppError(409, 'INCIDENT_CLOSED', 'Closed incidents cannot receive new updates');
  incident.timeline.push({ type: 'note', message, actor: actor.id as unknown as Types.ObjectId, actorName: actor.name });
  await runInTransaction(async (session) => {
    await incident.save({ session });
    await recordAudit(actor, 'incident.note_added', 'incident', incident._id, { incidentNumber: incident.incidentNumber }, session);
  });
  return incident;
}

export const isActiveStatus = (s: string) => (ACTIVE_STATUSES as string[]).includes(s);
