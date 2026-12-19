import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, FlaskConical, Pencil, Play, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../services/api';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ConfirmDialog, EmptyState, ErrorBanner, HealthBadge, PageHeader, SeverityBadge, Skeleton, StatusBadge } from '../components/ui';
import { ServiceFormModal } from './Services';
import { formatDateTime, titleCase } from '../utils/format';

const RESULT_CLS = { healthy: 'b-ok', degraded: 'b-warn', down: 'b-bad' } as const;

export default function ServiceDetail() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { can } = useAuth();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.service(id), [id]);
  const [result, setResult] = useState('');
  const [running, setRunning] = useState(false);
  const [edit, setEdit] = useState(false);
  const [del, setDel] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setRunning(true);
    try {
      const out = await api.runCheck(id, result || undefined);
      if (out.incidentCreated && out.incident) toast.success(`Check returned ${out.check.result}. Incident ${out.incident.incidentNumber} opened (${out.incident.severity}).`);
      else if (out.duplicatePrevented && out.incident) toast.info(`Check returned ${out.check.result}. Added to existing incident ${out.incident.incidentNumber}; no duplicate created.`);
      else toast.success(`Check returned ${out.check.result}. No incident needed.`);
      await reload();
    } catch (e) { toast.error(errorMessage(e)); } finally { setRunning(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api.deleteService(id); toast.success('Service deleted'); nav('/services', { replace: true }); }
    catch (e) { toast.error(errorMessage(e)); setDel(false); } finally { setBusy(false); }
  };

  // `data` still holds the previous service while a different id is loading; treat that as loading, not as content.
  if (loading && (!data || data.service._id !== id)) return <><PageHeader title="Service" annot="Service sheet" /><div className="card"><Skeleton h={20} w="40%" /><div style={{ height: 14 }} /><Skeleton h={90} /></div></>;
  if (error || !data) return <><Link to="/services" className="btn ghost sm"><ArrowLeft size={14} />Back to services</Link><div style={{ height: 14 }} /><ErrorBanner message={error ?? 'Service not found.'} onRetry={reload} /></>;
  const { service: s, activeIncident, recentChecks } = data;

  return (
    <>
      <Link to="/services" className="btn ghost sm" style={{ marginBottom: 12 }}><ArrowLeft size={14} />Services</Link>
      <PageHeader title={s.name} annot={`Service sheet · ${s.environment}`} subtitle={s.description || 'No description provided.'}>
        <HealthBadge status={s.healthStatus} />
        {can.manageServices && <><button className="btn" onClick={() => setEdit(true)}><Pencil size={16} />Edit</button><button className="btn danger" onClick={() => setDel(true)}><Trash2 size={16} />Delete</button></>}
      </PageHeader>

      {activeIncident && (
        <div className="note-box" style={{ marginBottom: 18 }}>
          Active incident <Link to={`/incidents/${activeIncident._id}`}><span className="id">{activeIncident.incidentNumber}</span> {activeIncident.title}</Link>{' '}
          <SeverityBadge severity={activeIncident.severity} /> <StatusBadge status={activeIncident.status} />
        </div>
      )}

      <div className="split">
        <section className="card marked">
          <div className="card-head"><h2>Recent checks</h2><span className="badge sample" title="No real network probe is performed">simulated</span></div>
          {recentChecks.length === 0 ? <EmptyState icon={FlaskConical} title="No checks recorded" text="Run a simulated check to record the first result." /> : (
            <div className="table-wrap"><table className="responsive">
              <thead><tr><th>When</th><th>Result</th><th>Response</th><th>Message</th></tr></thead>
              <tbody>{recentChecks.map((c) => (
                <tr key={c._id}><td className="mono">{formatDateTime(c.checkedAt)}</td><td data-label="Result"><span className={`badge ${RESULT_CLS[c.result]}`}>{titleCase(c.result)}</span>{c.source === 'sample' && <> <span className="badge sample">sample</span></>}</td><td data-label="Response" className="mono">{c.responseTime ? `${c.responseTime} ms` : 'timeout'}</td><td data-label="Message" className="muted">{c.message}</td></tr>
              ))}</tbody></table></div>
          )}
        </section>

        <div className="grid">
          {can.runChecks && (
            <section className="card marked">
              <div className="card-head"><h2>Run simulated check</h2></div>
              <p className="hint" style={{ marginBottom: 12 }}>No network request is sent. The outcome is chosen here or drawn at random (70% healthy, 20% degraded, 10% down). Degraded or down creates an alert and opens an incident, unless one is already active.</p>
              <div className="field"><label htmlFor="res">Outcome</label>
                <select id="res" className="select" value={result} onChange={(e) => setResult(e.target.value)} disabled={running}>
                  <option value="">Random</option><option value="healthy">Healthy</option><option value="degraded">Degraded (SEV-2)</option><option value="down">Down (SEV-1)</option>
                </select></div>
              <button className="btn primary" style={{ width: '100%' }} onClick={run} disabled={running || s.healthStatus === 'maintenance'}><Play size={16} />{running ? 'Running check…' : 'Run check'}</button>
              {s.healthStatus === 'maintenance' && <p className="hint" style={{ marginTop: 8 }}>Checks are paused while the service is in maintenance.</p>}
            </section>
          )}
          <section className="card marked">
            <div className="card-head"><h2>Details</h2></div>
            <dl className="kv">
              <dt>Environment</dt><dd className="mono">{s.environment}</dd><dt>Owner</dt><dd>{s.owner?.name ?? 'Unassigned'}</dd>
              <dt>Monitoring</dt><dd className="mono">{s.monitoringMode}</dd><dt>Last checked</dt><dd className="mono">{formatDateTime(s.lastCheckedAt)}</dd>
              <dt>Registered</dt><dd className="mono">{formatDateTime(s.createdAt)}</dd>
            </dl>
          </section>
        </div>
      </div>

      <ServiceFormModal open={edit} service={s} onClose={() => setEdit(false)} onSaved={() => void reload()} />
      <ConfirmDialog open={del} title="Delete service" confirmLabel="Delete service" busy={busy} onConfirm={remove} onClose={() => setDel(false)}
        message={<>Delete <strong>{s.name}</strong> and its check history? Services with incident history cannot be deleted. This cannot be undone.</>} />
    </>
  );
}
