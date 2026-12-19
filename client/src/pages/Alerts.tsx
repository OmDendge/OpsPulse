import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing } from 'lucide-react';
import { api } from '../services/api';
import { useAsync, usePage } from '../hooks/useAsync';
import { EmptyState, ErrorBanner, PageHeader, Pager, SampleTag, SeverityBadge, StatusBadge, TableSkeleton } from '../components/ui';
import { formatDateTime, SEVERITY_LABEL, titleCase } from '../utils/format';

export default function Alerts() {
  const [sev, setSev] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = usePage(`${sev}|${status}`);
  const list = useAsync(() => api.alerts({ severity: sev, status, page, limit: 15 }), [sev, status, page]);

  return (
    <>
      <PageHeader title="Signal feed" annot="Alert ledger" subtitle="Alerts raised by simulated health checks. Open the related incident to investigate." />
      <div className="note-box" style={{ marginBottom: 18 }}>Signals here come from the built-in <strong>simulated</strong> monitor and demo seed data. They are not readings from real infrastructure.</div>
      <div className="filters">
        <select className="select" aria-label="Filter by severity" value={sev} onChange={(e) => setSev(e.target.value)}><option value="">All severities</option>{Object.entries(SEVERITY_LABEL).map(([k, v]) => <option key={k} value={k}>{k} · {v}</option>)}</select>
        <select className="select" aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All alert states</option><option value="open">Open</option><option value="resolved">Resolved</option></select>
      </div>
      {list.error && <ErrorBanner message={list.error} onRetry={list.reload} />}
      {list.loading && !list.data ? <TableSkeleton cols={6} /> : list.data && list.data.data.length === 0 ? (
        <EmptyState icon={BellRing} title={sev || status ? 'No alerts match these filters' : 'No alerts yet'} text={sev || status ? 'Clear a filter to see more.' : 'Run a simulated check on a service. A degraded or down result raises an alert here.'} action={!sev && !status ? <Link className="btn" to="/services">Go to services</Link> : undefined} />
      ) : list.data && (
        <>
          <div className="table-wrap"><table className="responsive">
            <thead><tr><th>Alert</th><th>Service</th><th>Severity</th><th>Trigger</th><th>Raised</th><th>State</th><th>Incident</th></tr></thead>
            <tbody>{list.data.data.map((a) => (
              <tr key={a._id}>
                <td style={{ fontWeight: 500 }}>{a.title} {a.source === 'sample' && <SampleTag />}</td>
                <td data-label="Service"><div>{a.service?.name}<div className="muted mono" style={{ fontSize: '0.74rem' }}>{a.service?.environment}</div></div></td>
                <td data-label="Severity"><SeverityBadge severity={a.severity} /></td><td data-label="Trigger" className="muted" style={{ maxWidth: 260 }}>{a.triggerEvent}</td>
                <td data-label="Raised" className="mono muted">{formatDateTime(a.createdAt)}</td>
                <td data-label="State"><span className={`badge ${a.status === 'open' ? 'b-warn' : 'b-ok'}`}>{titleCase(a.status)}</span></td>
                <td data-label="Incident">{a.relatedIncident ? <div><Link to={`/incidents/${a.relatedIncident._id}`} className="id">{a.relatedIncident.incidentNumber}</Link><div style={{ marginTop: 4 }}><StatusBadge status={a.relatedIncident.status} /></div><Link className="btn sm" style={{ marginTop: 6 }} to={`/incidents/${a.relatedIncident._id}`}>Investigate</Link></div> : <span className="muted">None</span>}</td>
              </tr>))}</tbody></table></div>
          <Pager p={list.data.pagination} onPage={setPage} />
        </>
      )}
    </>
  );
}
