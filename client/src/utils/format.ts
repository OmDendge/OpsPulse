const dtf = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
const valid = (iso: string) => !Number.isNaN(new Date(iso).getTime());

export const formatDateTime = (iso?: string | null) => (iso && valid(iso) ? dtf.format(new Date(iso)) : 'Never');
export const formatDate = (iso: string) => (valid(iso) ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: '2-digit' }) : '');

export function timeAgo(iso?: string | null): string {
  if (!iso || !valid(iso)) return 'never';
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
}

/** Formats a duration given in minutes. Rounds once up front so "1 h 60 min" can never be produced. */
export function formatDuration(minutes: number | null | undefined): string {
  if (minutes == null || Number.isNaN(minutes)) return 'No data';
  if (minutes < 1) return '< 1 min';
  const total = Math.round(minutes);
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export const SEVERITY_LABEL: Record<string, string> = { 'SEV-1': 'Critical', 'SEV-2': 'High', 'SEV-3': 'Medium', 'SEV-4': 'Low' };
export const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
export const humanizeAction = (a: string) => a.replace(/[._]/g, ' ');
