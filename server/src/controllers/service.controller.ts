import { Request, Response } from 'express';
import { FilterQuery } from 'mongoose';
import { Service } from '../models/Service';
import { ServiceCheck } from '../models/ServiceCheck';
import { Incident } from '../models/Incident';
import { Alert } from '../models/Alert';
import { User } from '../models/User';
import { AppError, notFound } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { escapeRegex, pageMeta } from '../utils/pagination';
import { recordAudit } from '../services/audit.service';
import { runSimulatedCheck } from '../services/check.service';

async function assertOwner(owner?: string | null) {
  if (!owner) return;
  const u = await User.findById(owner);
  if (!u) throw new AppError(400, 'INVALID_OWNER', 'Owner does not exist');
  if (u.role === 'viewer') throw new AppError(400, 'INVALID_OWNER', 'Viewers cannot own services');
}

export const listServices = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, q, environment, healthStatus, owner } = req.query as unknown as Record<string, string> & { page: number; limit: number };
  const filter: FilterQuery<unknown> = {};
  if (q) filter.$or = [{ name: new RegExp(escapeRegex(q), 'i') }, { description: new RegExp(escapeRegex(q), 'i') }];
  if (environment) filter.environment = environment;
  if (healthStatus) filter.healthStatus = healthStatus;
  if (owner) filter.owner = owner;
  const [data, total] = await Promise.all([
    Service.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).populate('owner', 'name email'),
    Service.countDocuments(filter)
  ]);
  res.json({ success: true, data, pagination: pageMeta(page, limit, total) });
});

export const getService = asyncHandler(async (req: Request, res: Response) => {
  const service = await Service.findById(req.params.id).populate('owner', 'name email role');
  if (!service) throw notFound('Service');
  const [activeIncident, recentChecks] = await Promise.all([
    Incident.findOne({ service: service._id, isActive: true }).select('incidentNumber title severity status'),
    ServiceCheck.find({ service: service._id }).sort({ checkedAt: -1 }).limit(10)
  ]);
  res.json({ success: true, data: { service, activeIncident, recentChecks } });
});

export const createService = asyncHandler(async (req: Request, res: Response) => {
  await assertOwner(req.body.owner);
  const service = await Service.create(req.body);
  await recordAudit(req.user!, 'service.created', 'service', service._id, { name: service.name, environment: service.environment });
  res.status(201).json({ success: true, data: await service.populate('owner', 'name email') });
});

export const updateService = asyncHandler(async (req: Request, res: Response) => {
  await assertOwner(req.body.owner);
  const service = await Service.findById(req.params.id);
  if (!service) throw notFound('Service');
  const changed = Object.keys(req.body);
  service.set(req.body);
  await service.save();
  await recordAudit(req.user!, 'service.updated', 'service', service._id, { name: service.name, changed });
  res.json({ success: true, data: await service.populate('owner', 'name email') });
});

export const deleteService = asyncHandler(async (req: Request, res: Response) => {
  const service = await Service.findById(req.params.id);
  if (!service) throw notFound('Service');
  if (await Incident.exists({ service: service._id })) {
    throw new AppError(409, 'SERVICE_HAS_INCIDENTS', 'This service has incident history and cannot be deleted. Set it to maintenance instead.');
  }
  await Promise.all([ServiceCheck.deleteMany({ service: service._id }), Alert.deleteMany({ service: service._id }), service.deleteOne()]);
  await recordAudit(req.user!, 'service.deleted', 'service', service._id, { name: service.name, environment: service.environment });
  res.json({ success: true, data: { id: String(service._id), deleted: true } });
});

export const checkService = asyncHandler(async (req: Request, res: Response) => {
  const out = await runSimulatedCheck(String(req.params.id), req.user!, req.body?.result);
  res.status(201).json({
    success: true,
    data: {
      simulated: true,
      check: out.check,
      service: out.service,
      alert: out.alert,
      incident: out.incident ? { id: out.incident._id, incidentNumber: out.incident.incidentNumber, severity: out.incident.severity, status: out.incident.status } : null,
      incidentCreated: out.incidentCreated,
      duplicatePrevented: out.duplicatePrevented
    }
  });
});

export const listChecks = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit } = req.query as unknown as { page: number; limit: number };
  if (!(await Service.exists({ _id: req.params.id }))) throw notFound('Service');
  const filter = { service: req.params.id };
  const [data, total] = await Promise.all([
    ServiceCheck.find(filter).sort({ checkedAt: -1 }).skip((page - 1) * limit).limit(limit).populate('checkedBy', 'name'),
    ServiceCheck.countDocuments(filter)
  ]);
  res.json({ success: true, data, pagination: pageMeta(page, limit, total) });
});
