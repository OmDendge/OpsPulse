import axios, { AxiosError, isAxiosError } from 'axios';
import type {
  Alert, AuditEntry, CheckOutcome, Incident, Paged, Reports, Service, ServiceCheck, Summary, Trends, User
} from '../types';

export const TOKEN_KEY = 'opspulse-token';
export const tokenStore = {
  get: () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set: (t: string) => { try { localStorage.setItem(TOKEN_KEY, t); } catch { /* storage unavailable */ } },
  clear: () => { try { localStorage.removeItem(TOKEN_KEY); } catch { /* storage unavailable */ } }
};

export const http = axios.create({ baseURL: `${import.meta.env.VITE_API_URL ?? ''}/api`, timeout: 15000 });

http.interceptors.request.use((cfg) => {
  const t = tokenStore.get();
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

// An expired/invalid session on any protected call signs the user out (AuthContext listens for this event).
http.interceptors.response.use(
  (r) => r,
  (err: AxiosError<{ error?: { code?: string } }>) => {
    const code = err.response?.data?.error?.code;
    if (err.response?.status === 401 && (code === 'TOKEN_EXPIRED' || code === 'INVALID_TOKEN' || code === 'UNAUTHENTICATED')) {
      window.dispatchEvent(new CustomEvent('opspulse:unauthorized', { detail: code }));
    }
    return Promise.reject(err);
  }
);

export function errorMessage(e: unknown): string {
  // Only Axios errors carry HTTP information; anything else is a bug in the app, not a network problem.
  if (!isAxiosError(e)) return e instanceof Error && e.message ? e.message : 'Something went wrong.';
  const err = e as AxiosError<{ error?: { message?: string; details?: { field: string; message: string }[] } }>;
  if (!err.response) return err.code === 'ECONNABORTED' ? 'The server took too long to respond.' : 'Cannot reach the server. Check that the API is running.';
  const d = err.response.data?.error;
  if (d?.details?.length) return d.details.map((x) => (x.field ? `${x.field}: ${x.message}` : x.message)).join('; ');
  return d?.message ?? 'Something went wrong.';
}

type Params = Record<string, string | number | undefined>;
const clean = (p?: Params) => Object.fromEntries(Object.entries(p ?? {}).filter(([, v]) => v !== undefined && v !== ''));
const unwrap = async <T>(p: Promise<{ data: { data: T } }>) => (await p).data.data;
const paged = async <T>(p: Promise<{ data: { data: T[]; pagination: Paged<T>['pagination'] } }>): Promise<Paged<T>> => {
  const { data } = await p;
  return { data: data.data, pagination: data.pagination };
};

export const api = {
  login: (b: { email: string; password: string }) => unwrap<{ token: string; user: User }>(http.post('/auth/login', b)),
  register: (b: { name: string; email: string; password: string }) => unwrap<{ token: string; user: User }>(http.post('/auth/register', b)),
  me: () => unwrap<{ user: User }>(http.get('/auth/me')),
  users: (p?: Params) => paged<User>(http.get('/users', { params: clean({ limit: 100, ...p }) })),

  services: (p?: Params) => paged<Service>(http.get('/services', { params: clean(p) })),
  service: (id: string) => unwrap<{ service: Service; activeIncident: Pick<Incident, '_id' | 'incidentNumber' | 'title' | 'severity' | 'status'> | null; recentChecks: ServiceCheck[] }>(http.get(`/services/${id}`)),
  createService: (b: object) => unwrap<Service>(http.post('/services', b)),
  updateService: (id: string, b: object) => unwrap<Service>(http.patch(`/services/${id}`, b)),
  deleteService: (id: string) => unwrap<{ deleted: boolean }>(http.delete(`/services/${id}`)),
  runCheck: (id: string, result?: string) => unwrap<CheckOutcome>(http.post(`/services/${id}/check`, result ? { result } : {})),
  checks: (id: string, p?: Params) => paged<ServiceCheck>(http.get(`/services/${id}/checks`, { params: clean(p) })),

  incidents: (p?: Params) => paged<Incident>(http.get('/incidents', { params: clean(p) })),
  incident: (id: string) => unwrap<{ incident: Incident; alerts: Pick<Alert, '_id' | 'title' | 'severity' | 'status' | 'createdAt' | 'triggerEvent'>[]; allowedTransitions: string[] }>(http.get(`/incidents/${id}`)),
  createIncident: (b: object) => unwrap<Incident>(http.post('/incidents', b)),
  updateIncident: (id: string, b: object) => unwrap<Incident>(http.patch(`/incidents/${id}`, b)),
  addNote: (id: string, message: string) => unwrap<Incident>(http.post(`/incidents/${id}/updates`, { message })),

  alerts: (p?: Params) => paged<Alert>(http.get('/alerts', { params: clean(p) })),
  audit: (p?: Params) => paged<AuditEntry>(http.get('/audit-logs', { params: clean(p) })),
  summary: () => unwrap<Summary>(http.get('/dashboard/summary')),
  trends: (days = 14) => unwrap<Trends>(http.get('/dashboard/trends', { params: { days } })),
  reports: () => unwrap<Reports>(http.get('/dashboard/reports'))
};
