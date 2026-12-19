import { Request, Response } from 'express';
import { FilterQuery } from 'mongoose';
import { Incident } from '../models/Incident';
import { Alert } from '../models/Alert';
import { notFound } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { escapeRegex, pageMeta } from '../utils/pagination';
import { addNote, createIncident, updateIncident } from '../services/incident.service';
import { STATUS_TRANSITIONS, IncidentStatus } from '../config/constants';

const SORTS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  severity: { severity: 1, createdAt: -1 }, // SEV-1 first
  severity_desc: { severity: -1, createdAt: -1 }
} as const;

export const listIncidents = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, q, severity, status, service, assignedTo, active, sort } = req.query as unknown as Record<string, string> & { page: number; limit: number };
  const filter: FilterQuery<unknown> = {};
  if (q) filter.$or = [{ title: new RegExp(escapeRegex(q), 'i') }, { incidentNumber: new RegExp(escapeRegex(q), 'i') }];
  if (severity) filter.severity = severity;
  if (status) filter.status = status;
  if (service) filter.service = service;
  if (assignedTo) filter.assignedTo = assignedTo;
  if (active) filter.isActive = active === 'true';
  const [data, total] = await Promise.all([
    Incident.find(filter).sort(SORTS[sort as keyof typeof SORTS]).skip((page - 1) * limit).limit(limit)
      .select('-timeline').populate('service', 'name environment healthStatus').populate('assignedTo', 'name').populate('createdBy', 'name'),
    Incident.countDocuments(filter)
  ]);
  res.json({ success: true, data, pagination: pageMeta(page, limit, total) });
});

export const getIncident = asyncHandler(async (req: Request, res: Response) => {
  const incident = await Incident.findById(req.params.id)
    .populate('service', 'name environment healthStatus')
    .populate('assignedTo', 'name email role')
    .populate('createdBy', 'name email');
  if (!incident) throw notFound('Incident');
  const alerts = await Alert.find({ relatedIncident: incident._id }).sort({ createdAt: -1 }).select('title severity status createdAt triggerEvent');
  res.json({ success: true, data: { incident, alerts, allowedTransitions: STATUS_TRANSITIONS[incident.status as IncidentStatus] } });
});

export const postIncident = asyncHandler(async (req: Request, res: Response) => {
  const incident = await createIncident(req.body, req.user!);
  res.status(201).json({ success: true, data: incident });
});

export const patchIncident = asyncHandler(async (req: Request, res: Response) => {
  const incident = await updateIncident(String(req.params.id), req.body, req.user!);
  res.json({ success: true, data: incident });
});

export const postNote = asyncHandler(async (req: Request, res: Response) => {
  const incident = await addNote(String(req.params.id), req.body.message, req.user!);
  res.status(201).json({ success: true, data: incident });
});
