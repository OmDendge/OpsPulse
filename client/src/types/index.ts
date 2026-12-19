export type Role = 'admin' | 'engineer' | 'viewer';
export type Environment = 'development' | 'staging' | 'production';
export type Health = 'healthy' | 'degraded' | 'down' | 'maintenance';
export type Severity = 'SEV-1' | 'SEV-2' | 'SEV-3' | 'SEV-4';
export type IncidentStatus = 'OPEN' | 'ACKNOWLEDGED' | 'INVESTIGATING' | 'RESOLVED' | 'CLOSED';

export interface User { _id: string; name: string; email: string; role: Role; createdAt: string }
export interface UserRef { _id: string; name: string; email?: string; role?: Role }
export interface Service {
  _id: string; name: string; description: string; environment: Environment; owner: UserRef | null;
  healthStatus: Health; monitoringMode: 'manual' | 'simulated'; lastCheckedAt: string | null; createdAt: string; updatedAt: string;
}
export interface ServiceRef { _id: string; name: string; environment: Environment; healthStatus?: Health }
export interface TimelineEvent {
  _id: string; type: 'created' | 'note' | 'status_change' | 'severity_change' | 'assignment' | 'check_result' | 'resolution' | 'update';
  message: string; actorName: string; at: string;
}
export interface Incident {
  _id: string; incidentNumber: string; title: string; description: string; service: ServiceRef; severity: Severity; status: IncidentStatus;
  assignedTo: UserRef | null; createdBy: UserRef; resolutionSummary: string; resolvedAt: string | null;
  origin: 'manual' | 'simulated_check' | 'sample'; createdAt: string; updatedAt: string; timeline: TimelineEvent[];
}
export interface Alert {
  _id: string; title: string; description: string; service: ServiceRef; severity: Severity; source: 'simulated_check' | 'manual' | 'sample';
  triggerEvent: string; relatedIncident: { _id: string; incidentNumber: string; status: IncidentStatus; severity: Severity; title: string } | null;
  status: 'open' | 'resolved'; createdAt: string;
}
export interface ServiceCheck { _id: string; result: 'healthy' | 'degraded' | 'down'; responseTime: number; message: string; source: 'simulated' | 'sample'; checkedAt: string; checkedBy?: { name: string } | null }
export interface AuditEntry { _id: string; actorName: string; action: string; resourceType: string; resourceId: string; metadata: Record<string, unknown>; timestamp: string }
export interface Pagination { page: number; limit: number; total: number; pages: number }
export interface Paged<T> { data: T[]; pagination: Pagination }
export interface Slice { name: string; value: number }
export interface Summary {
  totals: { services: number; healthy: number; degraded: number; down: number; maintenance: number; activeIncidents: number; criticalIncidents: number; resolvedIncidents: number };
  healthDistribution: Slice[]; severityDistribution: Slice[]; statusDistribution: Slice[];
  recentIncidents: Incident[]; recentActivity: AuditEntry[];
  services: { _id: string; name: string; environment: Environment; healthStatus: Health; lastCheckedAt: string | null }[];
}
export interface Trends { days: number; timezone: string; series: { date: string; opened: number; resolved: number }[] }
export interface Reports {
  severity: Slice[]; status: Slice[];
  resolution: { resolvedCount: number; avgMinutes: number | null; bySeverity: { severity: Severity; resolved: number; avgMinutes: number | null; maxMinutes: number | null }[] };
  serviceStats: { id: string; name: string; environment: Environment; healthStatus: Health; incidents: number; activeIncidents: number; checks: { total: number; healthy: number; degraded: number; down: number }; simulatedPassRate: number | null }[];
}
export interface CheckOutcome {
  simulated: true; check: ServiceCheck; service: Service; alert: Alert | null;
  incident: { id: string; incidentNumber: string; severity: Severity; status: IncidentStatus } | null; incidentCreated: boolean; duplicatePrevented: boolean;
}
