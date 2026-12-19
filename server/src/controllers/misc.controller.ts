import { Request, Response } from 'express';
import { FilterQuery } from 'mongoose';
import { Alert } from '../models/Alert';
import { AuditLog } from '../models/AuditLog';
import { notFound } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { pageMeta } from '../utils/pagination';
import { getReports, getSummary, getTrends } from '../services/dashboard.service';

export const listAlerts = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, severity, status, service } = req.query as unknown as Record<string, string> & { page: number; limit: number };
  const filter: FilterQuery<unknown> = {};
  if (severity) filter.severity = severity;
  if (status) filter.status = status;
  if (service) filter.service = service;
  const [data, total] = await Promise.all([
    Alert.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)
      .populate('service', 'name environment').populate('relatedIncident', 'incidentNumber status severity title'),
    Alert.countDocuments(filter)
  ]);
  res.json({ success: true, data, pagination: pageMeta(page, limit, total) });
});

export const getAlert = asyncHandler(async (req: Request, res: Response) => {
  const alert = await Alert.findById(req.params.id)
    .populate('service', 'name environment healthStatus').populate('relatedIncident', 'incidentNumber status severity title').populate('check');
  if (!alert) throw notFound('Alert');
  res.json({ success: true, data: alert });
});

export const listAuditLogs = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, action, resourceType, actor } = req.query as unknown as Record<string, string> & { page: number; limit: number };
  const filter: FilterQuery<unknown> = {};
  if (action) filter.action = action;
  if (resourceType) filter.resourceType = resourceType;
  if (actor) filter.actor = actor;
  const [data, total] = await Promise.all([
    AuditLog.find(filter).sort({ timestamp: -1 }).skip((page - 1) * limit).limit(limit),
    AuditLog.countDocuments(filter)
  ]);
  res.json({ success: true, data, pagination: pageMeta(page, limit, total) });
});

export const summary = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ success: true, data: await getSummary() });
});
export const trends = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, data: await getTrends((req.query as unknown as { days: number }).days) });
});
export const reports = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ success: true, data: await getReports() });
});
