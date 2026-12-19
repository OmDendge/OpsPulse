import { Router } from 'express';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { env } from '../config/env';
import * as s from '../validators/schemas';
import * as auth from '../controllers/auth.controller';
import * as users from '../controllers/user.controller';
import * as services from '../controllers/service.controller';
import * as incidents from '../controllers/incident.controller';
import * as misc from '../controllers/misc.controller';

export const api = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again in a few minutes.' } }
});

// Light protection for the whole API (auth endpoints have their own stricter limiter above).
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests. Slow down and try again shortly.' } }
});

// Reports database connectivity so a platform health probe can tell "process is up" from "app is usable".
api.get('/health', (_req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({ success: dbUp, data: { status: dbUp ? 'ok' : 'degraded', database: dbUp ? 'connected' : 'disconnected', time: new Date().toISOString() } });
});
api.use(apiLimiter);

// ---- auth (public)
api.post('/auth/register', authLimiter, validate({ body: s.registerBody }), auth.register);
api.post('/auth/login', authLimiter, validate({ body: s.loginBody }), auth.login);

// Everything below requires a valid token.
api.use(authenticate);
api.get('/auth/me', auth.me);

// ---- users
api.get('/users', requireRole('admin', 'engineer'), validate({ query: s.userListQuery }), users.listUsers);
api.patch('/users/:id/role', requireRole('admin'), validate({ params: s.idParam, body: s.userRoleBody }), users.updateUserRole);

// ---- services
api.get('/services', validate({ query: s.serviceListQuery }), services.listServices);
api.post('/services', requireRole('admin'), validate({ body: s.serviceCreateBody }), services.createService);
api.get('/services/:id', validate({ params: s.idParam }), services.getService);
api.patch('/services/:id', requireRole('admin'), validate({ params: s.idParam, body: s.serviceUpdateBody }), services.updateService);
api.delete('/services/:id', requireRole('admin'), validate({ params: s.idParam }), services.deleteService);
api.post('/services/:id/check', requireRole('admin', 'engineer'), validate({ params: s.idParam, body: s.checkBody }), services.checkService);
api.get('/services/:id/checks', validate({ params: s.idParam, query: s.checkListQuery }), services.listChecks);

// ---- incidents
api.get('/incidents', validate({ query: s.incidentListQuery }), incidents.listIncidents);
api.post('/incidents', requireRole('admin', 'engineer'), validate({ body: s.incidentCreateBody }), incidents.postIncident);
api.get('/incidents/:id', validate({ params: s.idParam }), incidents.getIncident);
api.patch('/incidents/:id', requireRole('admin', 'engineer'), validate({ params: s.idParam, body: s.incidentUpdateBody }), incidents.patchIncident);
api.post('/incidents/:id/updates', requireRole('admin', 'engineer'), validate({ params: s.idParam, body: s.incidentNoteBody }), incidents.postNote);

// ---- alerts
api.get('/alerts', validate({ query: s.alertListQuery }), misc.listAlerts);
api.get('/alerts/:id', validate({ params: s.idParam }), misc.getAlert);

// ---- dashboard & reports
api.get('/dashboard/summary', misc.summary);
api.get('/dashboard/trends', validate({ query: s.trendsQuery }), misc.trends);
api.get('/dashboard/reports', misc.reports);

// ---- audit (admin only)
api.get('/audit-logs', requireRole('admin'), validate({ query: s.auditListQuery }), misc.listAuditLogs);
