import { FormEvent, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, CheckCircle2, Send } from 'lucide-react';
import { api, errorMessage } from '../services/api';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ErrorBanner, Field, HealthBadge, Modal, PageHeader, SampleTag, SeverityBadge, Skeleton, StatusBadge, Tabs } from '../components/ui';
import { formatDateTime, SEVERITY_LABEL, titleCase } from '../utils/format';
import type { IncidentStatus } from '../types';

const SEVS = ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'];
const ACTION_LABEL: Record<string, string> = { ACKNOWLEDGED: 'Acknowledge', INVESTIGATING: 'Start investigating', RESOLVED: 'Resolve incident', CLOSED: 'Close incident' };

export default function IncidentDetail() {
  const { id = '' } = useParams();
  const { user, can } = useAuth();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.incident(id), [id]);
  const users = useAsync(() => (can.editIncidents ? api.users() : Promise.resolve(null)), [can.editIncidents]);
  const [view, setView] = useState<'all' | 'notes'>('all');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [summary, setSummary] = useState('');
  const [summaryErr, setSummaryErr] = useState('');
  const [noteErr, setNoteErr] = useState('');

  // Treat the previous incident's data as "still loading" when the route id has changed.
  if (loading && (!data || data.incident._id !== id)) return <><PageHeader title="Incident" annot="Incident file" /><div className="card"><Skeleton h={22} w="50%" /><div style={{ height: 14 }} /><Skeleton h={120} /></div></>;
  if (error || !data) return <><Link to="/incidents" className="btn ghost sm"><ArrowLeft size={14} />Incidents</Link><div style={{ height: 14 }} /><ErrorBanner message={error ?? 'Incident not found.'} onRetry={reload} /></>;

  const { incident: inc, alerts, allowedTransitions } = data;
  const canEdit = can.editIncidents && inc.status !== 'CLOSED';
  const assignable = (users.data?.data ?? []).filter((u) => u.role !== 'viewer' && (user?.role === 'admin' || u._id === user?._id));

  const patch = async (body: object, ok: string) => {
    setBusy(true);
    try { await api.updateIncident(id, body); toast.success(ok); await reload(); return true; }
    catch (e) { toast.error(errorMessage(e)); return false; } finally { setBusy(false); }
  };
  const changeStatus = (s: string) => {
    if (s === 'RESOLVED') { setSummary(inc.resolutionSummary); setSummaryErr(''); setResolving(true); return; }
    void patch({ status: s }, `Status changed to ${titleCase(s)}`);
  };
  const submitResolve = async (e: FormEvent) => {
    e.preventDefault();
    if (summary.trim().length < 5) return setSummaryErr('Describe what fixed the problem (at least 5 characters).');
    if (await patch({ status: 'RESOLVED', resolutionSummary: summary.trim() }, 'Incident resolved')) setResolving(false);
  };
  const addNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!note.trim()) {
      setNoteErr('Enter an investigation note.');
      return;
    }
    setNoteErr('');
    setBusy(true);
    try { await api.addNote(id, note.trim()); setNote(''); toast.success('Note added'); await reload(); }
    catch (err) {
      const message = errorMessage(err);
      setNoteErr(message);
      toast.error(message);
    } finally { setBusy(false); }
  };

  const events = [...inc.timeline].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  const shown = view === 'notes' ? events.filter((e) => e.type === 'note') : events;

  return (
    <>
      <Link to="/incidents" className="btn ghost sm" style={{ marginBottom: 12 }}><ArrowLeft size={14} />Incidents</Link>
      <PageHeader title={inc.title} annot={`Incident file · ${inc.incidentNumber}`}>
        <SeverityBadge severity={inc.severity} />
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={inc.status} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.18 }}><StatusBadge status={inc.status} /></motion.span>
        </AnimatePresence>
        {inc.origin === 'sample' && <SampleTag />}
        {inc.origin === 'simulated_check' && <span className="badge sample">opened by simulated check</span>}
      </PageHeader>

      <div className="split">
        <div className="grid">
          <section className="card marked">
            <div className="card-head"><h2>Description</h2></div>
            <p style={{ whiteSpace: 'pre-wrap' }}>{inc.description || <span className="muted">No description provided.</span>}</p>
            {(inc.resolutionSummary || inc.status === 'RESOLVED') && (<>
              <hr className="hair" />
              <h3 style={{ marginBottom: 6 }}>Resolution summary</h3>
              <p style={{ whiteSpace: 'pre-wrap' }}>{inc.resolutionSummary || <span className="muted">No summary recorded.</span>}</p>
            </>)}
          </section>

          <section className="card marked" aria-label="Activity timeline">
            <div className="card-head"><h2>Activity timeline</h2>
              <Tabs id="tl" label="Timeline filter" value={view} onChange={setView} tabs={[{ value: 'all', label: `All activity (${events.length})` }, { value: 'notes', label: `Investigation notes (${events.filter((e) => e.type === 'note').length})` }]} />
            </div>
            {shown.length === 0 ? <p className="muted">No investigation notes yet.</p> : (
              <ol className="tape">
                <AnimatePresence initial={false}>
                  {shown.map((ev) => (
                    <motion.li key={ev._id} className={`t-${ev.type}`} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.2 }}>
                      <div className={`slip ${ev.type === 'note' ? 'note' : ev.type === 'resolution' ? 'resolution' : ''}`}>
                        <div className="meta"><span>{formatDateTime(ev.at)}</span><span>{ev.actorName}</span><span>{ev.type.replace('_', ' ')}</span></div>
                        <div className="msg">{ev.message}</div>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ol>
            )}
            {canEdit && (
              <form onSubmit={addNote} style={{ marginTop: 8 }} aria-busy={busy}>
                <Field label="Add investigation note" htmlFor="note" error={noteErr} hint={`${note.length}/2000 characters`}>
                  <textarea id="note" className={`textarea ${noteErr ? 'invalid' : ''}`} style={{ margin: '6px 0 10px' }} placeholder="What did you check, change or find?" value={note} maxLength={2000} aria-invalid={noteErr ? true : undefined} onChange={(e) => { setNote(e.target.value); if (noteErr) setNoteErr(''); }} />
                </Field>
                <button className="btn primary" type="submit" disabled={busy}><Send size={15} />{busy ? 'Adding…' : 'Add note'}</button>
              </form>
            )}
            {can.editIncidents && inc.status === 'CLOSED' && <p className="hint" style={{ marginTop: 8 }}>This incident is closed and read-only.</p>}
          </section>
        </div>

        <div className="grid">
          <section className="card marked">
            <div className="card-head"><h2>Facts</h2></div>
            <dl className="kv">
              <dt>Service</dt><dd><Link to={`/services/${inc.service._id}`}>{inc.service.name}</Link> <span className="muted mono">({inc.service.environment})</span>{inc.service.healthStatus && <div style={{ marginTop: 4 }}><HealthBadge status={inc.service.healthStatus} /></div>}</dd>
              <dt>Assigned to</dt><dd>{inc.assignedTo?.name ?? 'Unassigned'}</dd>
              <dt>Created by</dt><dd>{inc.createdBy?.name}</dd>
              <dt>Created</dt><dd className="mono">{formatDateTime(inc.createdAt)}</dd>
              <dt>Last updated</dt><dd className="mono">{formatDateTime(inc.updatedAt)}</dd>
              {inc.resolvedAt && <><dt>Resolved</dt><dd className="mono">{formatDateTime(inc.resolvedAt)}</dd></>}
            </dl>
          </section>

          {canEdit && (
            <section className="card marked">
              <div className="card-head"><h2>Manage</h2></div>
              <div className="field"><label htmlFor="sev">Severity</label>
                <select id="sev" className="select" value={inc.severity} disabled={busy} onChange={(e) => void patch({ severity: e.target.value }, `Severity changed to ${e.target.value}`)}>{SEVS.map((s) => <option key={s} value={s}>{s} · {SEVERITY_LABEL[s]}</option>)}</select></div>
              <div className="field"><label htmlFor="asg">Assigned engineer</label>
                <select id="asg" className="select" value={inc.assignedTo?._id ?? ''} disabled={busy} onChange={(e) => void patch({ assignedTo: e.target.value || null }, 'Assignment updated')}>
                  <option value="">Unassigned</option>
                  {inc.assignedTo && !assignable.some((u) => u._id === inc.assignedTo!._id) && <option value={inc.assignedTo._id}>{inc.assignedTo.name}</option>}
                  {assignable.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</select></div>
              <div className="label" style={{ marginBottom: 8 }}>Status</div>
              {allowedTransitions.length === 0 ? <p className="hint">No further transitions.</p> : (
                <div className="grid" style={{ gap: 8 }}>
                  {allowedTransitions.map((s) => (
                    <button key={s} className={`btn ${s === 'RESOLVED' ? 'primary' : ''}`} disabled={busy} onClick={() => changeStatus(s)}>
                      {s === 'RESOLVED' && <CheckCircle2 size={16} />}{inc.status === 'RESOLVED' && s === 'INVESTIGATING' ? 'Reopen investigation' : ACTION_LABEL[s as IncidentStatus]}
                    </button>))}
                </div>)}
              <p className="hint" style={{ marginTop: 10 }}>Lifecycle: Open, Acknowledged, Investigating, Resolved, Closed. A healthy check never closes an incident; an engineer must resolve it.</p>
            </section>
          )}

          <section className="card marked">
            <div className="card-head"><h2>Linked alerts</h2></div>
            {alerts.length === 0 ? <p className="muted">No alerts are linked to this incident.</p> : alerts.map((a) => (
              <div className="list-row" key={a._id} style={{ alignItems: 'flex-start' }}>
                <div className="grow"><div style={{ fontSize: '0.9rem' }}>{a.title}</div><div className="muted mono" style={{ fontSize: '0.72rem' }}>{formatDateTime(a.createdAt)}</div></div>
                <span className={`badge ${a.status === 'open' ? 'b-warn' : 'b-ok'}`}>{titleCase(a.status)}</span>
              </div>))}
          </section>
        </div>
      </div>

      <Modal open={resolving} title="Resolve incident" onClose={() => setResolving(false)}>
        <form onSubmit={submitResolve} noValidate>
          <Field label="Resolution summary" htmlFor="res" error={summaryErr} hint="Recorded permanently on the incident and in the timeline.">
            <textarea id="res" className={`textarea ${summaryErr ? 'invalid' : ''}`} value={summary} maxLength={4000} aria-invalid={summaryErr ? true : undefined} onChange={(e) => { setSummary(e.target.value); if (summaryErr) setSummaryErr(''); }} placeholder="What was wrong and what fixed it?" />
          </Field>
          <div className="actions" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn" onClick={() => setResolving(false)}>Cancel</button><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Resolve incident'}</button></div>
        </form>
      </Modal>
    </>
  );
}
