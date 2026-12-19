import { z } from 'zod';
import {
  CHECK_RESULTS,
  ENVIRONMENTS,
  HEALTH_STATUSES,
  INCIDENT_STATUSES,
  MONITORING_MODES,
  ROLES,
  SEVERITIES
} from '../config/constants';
import { objectIdSchema } from '../utils/objectId';
import { paginationQuery } from '../utils/pagination';

export const idParam = z.object({ id: objectIdSchema });
const text = (min: number, max: number) => z.string().trim().min(min).max(max);

// ---- auth
export const registerBody = z.object({
  name: text(2, 80),
  email: z.string().trim().toLowerCase().email().max(120),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72)
});
export const loginBody = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(72)
});

// ---- users
export const userListQuery = z.object({ ...paginationQuery, role: z.enum(ROLES).optional(), q: z.string().trim().max(80).optional() });
export const userRoleBody = z.object({ role: z.enum(ROLES) });

// ---- services
export const serviceCreateBody = z.object({
  name: text(2, 80),
  description: z.string().trim().max(500).default(''),
  environment: z.enum(ENVIRONMENTS),
  owner: objectIdSchema.nullable().optional(),
  healthStatus: z.enum(HEALTH_STATUSES).optional(),
  monitoringMode: z.enum(MONITORING_MODES).default('simulated')
});
export const serviceUpdateBody = serviceCreateBody.partial().refine((b) => Object.keys(b).length > 0, 'No fields to update');
export const serviceListQuery = z.object({
  ...paginationQuery,
  q: z.string().trim().max(80).optional(),
  environment: z.enum(ENVIRONMENTS).optional(),
  healthStatus: z.enum(HEALTH_STATUSES).optional(),
  owner: objectIdSchema.optional()
});
export const checkBody = z.object({ result: z.enum(CHECK_RESULTS).optional() }).default({});
export const checkListQuery = z.object({ ...paginationQuery });

// ---- incidents
export const incidentCreateBody = z.object({
  title: text(3, 140),
  description: z.string().trim().max(4000).default(''),
  service: objectIdSchema,
  severity: z.enum(SEVERITIES),
  assignedTo: objectIdSchema.nullable().optional()
});
export const incidentUpdateBody = z
  .object({
    title: text(3, 140),
    description: z.string().trim().max(4000),
    severity: z.enum(SEVERITIES),
    status: z.enum(INCIDENT_STATUSES),
    assignedTo: objectIdSchema.nullable(),
    resolutionSummary: z.string().trim().max(4000)
  })
  .partial()
  .refine((b) => Object.keys(b).length > 0, 'No fields to update');
export const incidentNoteBody = z.object({ message: text(1, 2000) });
export const incidentListQuery = z.object({
  ...paginationQuery,
  q: z.string().trim().max(80).optional(),
  severity: z.enum(SEVERITIES).optional(),
  status: z.enum(INCIDENT_STATUSES).optional(),
  service: objectIdSchema.optional(),
  assignedTo: objectIdSchema.optional(),
  active: z.enum(['true', 'false']).optional(),
  sort: z.enum(['newest', 'oldest', 'severity', 'severity_desc']).default('newest')
});

// ---- alerts / audit / dashboard
export const alertListQuery = z.object({
  ...paginationQuery,
  severity: z.enum(SEVERITIES).optional(),
  status: z.enum(['open', 'resolved']).optional(),
  service: objectIdSchema.optional()
});
export const auditListQuery = z.object({
  ...paginationQuery,
  action: z.string().trim().max(60).optional(),
  resourceType: z.enum(['user', 'service', 'incident', 'alert']).optional(),
  actor: objectIdSchema.optional()
});
export const trendsQuery = z.object({ days: z.coerce.number().int().min(7).max(90).default(14) });
