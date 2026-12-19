export const ROLES = ['admin', 'engineer', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

export const ENVIRONMENTS = ['development', 'staging', 'production'] as const;
export const HEALTH_STATUSES = ['healthy', 'degraded', 'down', 'maintenance'] as const;
export type HealthStatus = (typeof HEALTH_STATUSES)[number];
export const MONITORING_MODES = ['manual', 'simulated'] as const;

export const SEVERITIES = ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const INCIDENT_STATUSES = ['OPEN', 'ACKNOWLEDGED', 'INVESTIGATING', 'RESOLVED', 'CLOSED'] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];
export const ACTIVE_STATUSES: IncidentStatus[] = ['OPEN', 'ACKNOWLEDGED', 'INVESTIGATING'];

/** Allowed lifecycle moves. RESOLVED -> INVESTIGATING is an explicit reopen. */
export const STATUS_TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  OPEN: ['ACKNOWLEDGED'],
  ACKNOWLEDGED: ['INVESTIGATING'],
  INVESTIGATING: ['RESOLVED'],
  RESOLVED: ['CLOSED', 'INVESTIGATING'],
  CLOSED: []
};

export const CHECK_RESULTS = ['healthy', 'degraded', 'down'] as const;
export type CheckResult = (typeof CHECK_RESULTS)[number];
/** Down -> SEV-1, Degraded -> SEV-2 (healthy never creates an incident). */
export const CHECK_SEVERITY: Record<'degraded' | 'down', Severity> = { down: 'SEV-1', degraded: 'SEV-2' };

export const INCIDENT_ORIGINS = ['manual', 'simulated_check', 'sample'] as const;
export const ALERT_STATUSES = ['open', 'resolved'] as const;
