import { FormEvent, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Pencil, Plus, Search, ServerCog, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../services/api';
import { useAsync, useDebounced, usePage } from '../hooks/useAsync';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ConfirmDialog, EmptyState, ErrorBanner, Field, HealthBadge, Modal, PageHeader, Pager, TableSkeleton } from '../components/ui';
import { timeAgo, titleCase } from '../utils/format';
import type { Environment, Health, Service } from '../types';

const ENVS: Environment[] = ['development', 'staging', 'production'];
const HEALTHS: Health[] = ['healthy', 'degraded', 'down', 'maintenance'];

export function ServiceFormModal({ open, service, onClose, onSaved }: { open: boolean; service?: Service | null; onClose: () => void; onSaved: (s: Service) => void }) {
  const toast = useToast();
  const [f, setF] = useState({ name: '', description: '', environment: 'production' as Environment, owner: '', healthStatus: 'healthy' as Health, monitoringMode: 'simulated' as 'manual' | 'simulated' });
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const owners = useAsync(() => (open ? api.users() : Promise.resolve(null)), [open]);

  useEffect(() => {
    if (!open) return;
    setErr({});
    setF(service
      ? { name: service.name, description: service.description, environment: service.environment, owner: service.owner?._id ?? '', healthStatus: service.healthStatus, monitoringMode: service.monitoringMode }
      : { name: '', description: '', environment: 'production', owner: '', healthStatus: 'healthy', monitoringMode: 'simulated' });
  }, [open, service]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const v: Record<string, string> = {};
    if (f.name.trim().length < 2) v.name = 'Name must be at least 2 characters.';
    setErr(v);
    if (Object.keys(v).length) return;
    setBusy(true);
    try {
      const body = { name: f.name.trim(), description: f.description.trim(), environment: f.environment, owner: f.owner || null, monitoringMode: f.monitoringMode, ...(service ? { healthStatus: f.healthStatus } : {}) };
      const saved = service ? await api.updateService(service._id, body) : await api.createService(body);
      toast.success(service ? `Updated ${saved.name}` : `Registered ${saved.name}`);
      onSaved(saved);
      onClose();
    } catch (e2) {
      setErr({ form: errorMessage(e2) });
    } finally { setBusy(false); }
  };

  const engineers = (owners.data?.data ?? []).filter((u) => u.role !== 'viewer');
  return (
    <Modal open={open} title={service ? 'Edit service' : 'Register service'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        {err.form && <div className="alert-box" role="alert">{err.form}</div>}
        <Field label="Service name" htmlFor="s-name" error={err.name}><input id="s-name" className={`input ${err.name ? 'invalid' : ''}`} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Description" htmlFor="s-desc"><textarea id="s-desc" className="textarea" value={f.description} maxLength={500} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <div className="row-2">
          <Field label="Environment" htmlFor="s-env"><select id="s-env" className="select" value={f.environment} onChange={(e) => setF({ ...f, environment: e.target.value as Environment })}>{ENVS.map((x) => <option key={x} value={x}>{titleCase(x)}</option>)}</select></Field>
          <Field label="Owner" htmlFor="s-owner"><select id="s-owner" className="select" value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })}><option value="">Unassigned</option>{engineers.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</select></Field>
        </div>
        <div className="row-2">
          <Field label="Monitoring mode" htmlFor="s-mode" hint="Simulated: health is set by simulated checks."><select id="s-mode" className="select" value={f.monitoringMode} onChange={(e) => setF({ ...f, monitoringMode: e.target.value as 'manual' | 'simulated' })}><option value="simulated">Simulated</option><option value="manual">Manual</option></select></Field>
          {service && <Field label="Health status" htmlFor="s-health"><select id="s-health" className="select" value={f.healthStatus} onChange={(e) => setF({ ...f, healthStatus: e.target.value as Health })}>{HEALTHS.map((x) => <option key={x} value={x}>{titleCase(x)}</option>)}</select></Field>}
        </div>
        <div className="actions" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : service ? 'Save changes' : 'Register service'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function Services() {
  const { can } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [env, setEnv] = useState('');
  const [health, setHealth] = useState('');
  const dq = useDebounced(q);
  const [page, setPage] = usePage(`${dq}|${env}|${health}`);
  const [form, setForm] = useState<{ open: boolean; service: Service | null }>({ open: params.get('new') === '1' && can.manageServices, service: null });
  const [del, setDel] = useState<Service | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (params.get('new')) { params.delete('new'); setParams(params, { replace: true }); } }, [params, setParams]);
  const list = useAsync(() => api.services({ q: dq, environment: env, healthStatus: health, page, limit: 15 }), [dq, env, health, page]);

  const confirmDelete = async () => {
    if (!del) return;
    setBusy(true);
    try { await api.deleteService(del._id); toast.success(`Deleted ${del.name}`); setDel(null); void list.reload(); }
    catch (e) { toast.error(errorMessage(e)); setDel(null); }
    finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="Service registry" annot="Register of services" subtitle="Every application service under watch, with its environment, owner and latest health.">
        {can.manageServices && <button className="btn primary" onClick={() => setForm({ open: true, service: null })}><Plus size={16} />Register service</button>}
      </PageHeader>
      <div className="filters">
        <div className="search"><Search size={16} /><input className="input" type="search" placeholder="Search services" aria-label="Search services" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className="select" aria-label="Filter by environment" value={env} onChange={(e) => setEnv(e.target.value)}><option value="">All environments</option>{ENVS.map((x) => <option key={x} value={x}>{titleCase(x)}</option>)}</select>
        <select className="select" aria-label="Filter by health" value={health} onChange={(e) => setHealth(e.target.value)}><option value="">All health states</option>{HEALTHS.map((x) => <option key={x} value={x}>{titleCase(x)}</option>)}</select>
      </div>
      {list.error && <ErrorBanner message={list.error} onRetry={list.reload} />}
      {list.loading && !list.data ? <TableSkeleton cols={6} /> : list.data && list.data.data.length === 0 ? (
        <EmptyState icon={ServerCog} title={q || env || health ? 'No services match these filters' : 'No services registered'} text={q || env || health ? 'Clear a filter or try another search term.' : 'Register your first service to start tracking its health.'}
          action={can.manageServices && !q && !env && !health ? <button className="btn primary" onClick={() => setForm({ open: true, service: null })}><Plus size={16} />Register service</button> : undefined} />
      ) : list.data && (
        <>
          <div className="table-wrap"><table className="responsive">
            <thead><tr><th>Service</th><th>Environment</th><th>Health</th><th>Owner</th><th>Last checked</th><th>Mode</th>{can.manageServices && <th aria-label="Actions" />}</tr></thead>
            <tbody>{list.data.data.map((s) => (
              <tr key={s._id}>
                <td><Link className="title" to={`/services/${s._id}`}>{s.name}</Link><div className="muted ellipsis" style={{ fontSize: '0.8rem', maxWidth: 280 }}>{s.description}</div></td>
                <td data-label="Environment" className="mono">{s.environment}</td><td data-label="Health"><HealthBadge status={s.healthStatus} /></td>
                <td data-label="Owner">{s.owner?.name ?? <span className="muted">Unassigned</span>}</td><td data-label="Last checked" className="muted">{timeAgo(s.lastCheckedAt)}</td><td data-label="Mode" className="mono">{s.monitoringMode}</td>
                {can.manageServices && <td data-label="Actions"><div className="actions" style={{ gap: 2, flexWrap: 'nowrap' }}>
                  <button className="btn ghost icon" title="Edit" aria-label={`Edit ${s.name}`} onClick={() => setForm({ open: true, service: s })}><Pencil size={16} /></button>
                  <button className="btn ghost icon" title="Delete" aria-label={`Delete ${s.name}`} onClick={() => setDel(s)}><Trash2 size={16} /></button>
                </div></td>}
              </tr>))}
            </tbody></table></div>
          <Pager p={list.data.pagination} onPage={setPage} />
        </>
      )}
      <ServiceFormModal open={form.open} service={form.service} onClose={() => setForm((f) => ({ ...f, open: false }))} onSaved={() => void list.reload()} />
      <ConfirmDialog open={!!del} title="Delete service" confirmLabel="Delete service" busy={busy} onConfirm={confirmDelete} onClose={() => setDel(null)}
        message={<>Delete <strong>{del?.name}</strong> ({del?.environment}) and its check history? Services that have incident history cannot be deleted. This cannot be undone.</>} />
    </>
  );
}
