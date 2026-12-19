import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search, Siren } from 'lucide-react';
import { api, errorMessage } from '../services/api';
import { useAsync, useDebounced, usePage } from '../hooks/useAsync';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { EmptyState, ErrorBanner, Field, Modal, PageHeader, Pager, SampleTag, SeverityBadge, StatusBadge, TableSkeleton } from '../components/ui';
import { formatDateTime, SEVERITY_LABEL, titleCase } from '../utils/format';

const SEVS = ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'];
const STATUSES = ['OPEN', 'ACKNOWLEDGED', 'INVESTIGATING', 'RESOLVED', 'CLOSED'];

function NewIncidentModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const services = useAsync(() => (open ? api.services({ limit: 100 }) : Promise.resolve(null)), [open]);
  const users = useAsync(() => (open ? api.users() : Promise.resolve(null)), [open]);
  const [f, setF] = useState({ title: '', description: '', service: '', severity: 'SEV-3', assignedTo: '' });
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setErr({}); setF({ title: '', description: '', service: '', severity: 'SEV-3', assignedTo: '' }); } }, [open]);

  const assignable = (users.data?.data ?? []).filter((u) => u.role !== 'viewer' && (user?.role === 'admin' || u._id === user?._id));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const v: Record<string, string> = {};
    if (f.title.trim().length < 3) v.title = 'Title must be at least 3 characters.';
    if (!f.service) v.service = 'Choose the affected service.';
    setErr(v);
    if (Object.keys(v).length) return;
    setBusy(true);
    try {
      const inc = await api.createIncident({ title: f.title.trim(), description: f.description.trim(), service: f.service, severity: f.severity, assignedTo: f.assignedTo || null });
      toast.success(`Incident ${inc.incidentNumber} created`);
      onClose();
      nav(`/incidents/${inc._id}`);
    } catch (e2) { setErr({ form: errorMessage(e2) }); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} title="Create incident" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        {err.form && <div className="alert-box" role="alert">{err.form}</div>}
        <Field label="Title" htmlFor="i-title" error={err.title}><input id="i-title" className={`input ${err.title ? 'invalid' : ''}`} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <div className="row-2">
          <Field label="Affected service" htmlFor="i-svc" error={err.service}><select id="i-svc" className={`select ${err.service ? 'invalid' : ''}`} value={f.service} onChange={(e) => setF({ ...f, service: e.target.value })}><option value="">Select a service</option>{(services.data?.data ?? []).map((s) => <option key={s._id} value={s._id}>{s.name} ({s.environment})</option>)}</select></Field>
          <Field label="Severity" htmlFor="i-sev"><select id="i-sev" className="select" value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value })}>{SEVS.map((s) => <option key={s} value={s}>{s} · {SEVERITY_LABEL[s]}</option>)}</select></Field>
        </div>
        <Field label="Assign engineer" htmlFor="i-asg" hint={user?.role === 'engineer' ? 'Engineers can assign incidents to themselves.' : undefined}><select id="i-asg" className="select" value={f.assignedTo} onChange={(e) => setF({ ...f, assignedTo: e.target.value })}><option value="">Unassigned</option>{assignable.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</select></Field>
        <Field label="Description" htmlFor="i-desc"><textarea id="i-desc" className="textarea" value={f.description} maxLength={4000} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <div className="actions" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>{busy ? 'Creating…' : 'Create incident'}</button></div>
      </form>
    </Modal>
  );
}

export default function Incidents() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [sev, setSev] = useState('');
  const [status, setStatus] = useState(params.get('status') ?? '');
  const [service, setService] = useState('');
  const [sort, setSort] = useState('newest');
  const [creating, setCreating] = useState(params.get('new') === '1' && can.editIncidents);
  const dq = useDebounced(q);
  const [page, setPage] = usePage(`${dq}|${sev}|${status}|${service}|${sort}`);
  const services = useAsync(() => api.services({ limit: 100 }), []);
  useEffect(() => { if (params.get('new')) { params.delete('new'); setParams(params, { replace: true }); } }, [params, setParams]);
  const list = useAsync(() => api.incidents({ q: dq, severity: sev, status, service, sort, page, limit: 15 }), [dq, sev, status, service, sort, page]);
  const filtered = !!(q || sev || status || service);

  return (
    <>
      <PageHeader title="Incidents" annot="Incident register" subtitle="Track each incident from first signal to written resolution.">
        {can.editIncidents && <button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} />Create incident</button>}
      </PageHeader>
      <div className="filters">
        <div className="search"><Search size={16} /><input className="input" type="search" placeholder="Search by title or number" aria-label="Search incidents" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className="select" aria-label="Filter by severity" value={sev} onChange={(e) => setSev(e.target.value)}><option value="">All severities</option>{SEVS.map((s) => <option key={s} value={s}>{s} · {SEVERITY_LABEL[s]}</option>)}</select>
        <select className="select" aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</select>
        <select className="select" aria-label="Filter by service" value={service} onChange={(e) => setService(e.target.value)}><option value="">All services</option>{(services.data?.data ?? []).map((s) => <option key={s._id} value={s._id}>{s.name} ({s.environment})</option>)}</select>
        <select className="select" aria-label="Sort incidents" value={sort} onChange={(e) => setSort(e.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="severity">Most severe first</option><option value="severity_desc">Least severe first</option></select>
      </div>
      {list.error && <ErrorBanner message={list.error} onRetry={list.reload} />}
      {list.loading && !list.data ? <TableSkeleton cols={6} /> : list.data && list.data.data.length === 0 ? (
        <EmptyState icon={Siren} title={filtered ? 'No incidents match these filters' : 'No incidents recorded'} text={filtered ? 'Clear a filter or try another search term.' : 'Incidents appear here when created manually or opened by a degraded or down check.'} />
      ) : list.data && (
        <>
          <div className="table-wrap"><table className="responsive">
            <thead><tr><th>Incident</th><th>Service</th><th>Severity</th><th>Status</th><th>Assigned to</th><th>Opened</th></tr></thead>
            <tbody>{list.data.data.map((i) => (
              <tr key={i._id}>
                <td><span className="id">{i.incidentNumber}</span> <Link className="title" to={`/incidents/${i._id}`}>{i.title}</Link> {i.origin === 'sample' && <SampleTag />}{i.origin === 'simulated_check' && <span className="badge sample">auto</span>}</td>
                <td data-label="Service"><div>{i.service?.name}<div className="muted mono" style={{ fontSize: '0.74rem' }}>{i.service?.environment}</div></div></td>
                <td data-label="Severity"><SeverityBadge severity={i.severity} /></td><td data-label="Status"><StatusBadge status={i.status} /></td>
                <td data-label="Assigned to">{i.assignedTo?.name ?? <span className="muted">Unassigned</span>}</td><td data-label="Opened" className="mono muted">{formatDateTime(i.createdAt)}</td>
              </tr>))}</tbody></table></div>
          <Pager p={list.data.pagination} onPage={setPage} />
        </>
      )}
      <NewIncidentModal open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
