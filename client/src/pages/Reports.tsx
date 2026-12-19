import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { useAsync } from '../hooks/useAsync';
import { AnimatedNumber, EmptyState, ErrorBanner, HealthBadge, PageHeader, Skeleton } from '../components/ui';
import { axisProps, barCursor, legendText, SEV_COLORS, tooltipProps } from '../utils/charts';
import { formatDuration, titleCase } from '../utils/format';

export default function Reports() {
  const reports = useAsync(() => api.reports(), []);
  const trends = useAsync(() => api.trends(30), []);

  if (reports.loading && !reports.data) return <><PageHeader title="Reports" annot="Analytics" /><div className="grid two"><div className="card"><Skeleton h={220} /></div><div className="card"><Skeleton h={220} /></div></div></>;
  if (reports.error || !reports.data) return <><PageHeader title="Reports" annot="Analytics" /><ErrorBanner message={reports.error ?? 'Unable to load reports.'} onRetry={reports.reload} /></>;
  const r = reports.data;
  const total = r.severity.reduce((n, s) => n + s.value, 0);

  return (
    <>
      <PageHeader title="Reports" annot="Operational analytics" subtitle="All figures are calculated from stored incidents and simulated check records." />
      {total === 0 && r.serviceStats.length === 0 ? <EmptyState icon={BarChart3} title="Nothing to report yet" text="Register services and record incidents to build up reports." /> : (<>
        <div className="grid stats">
          <div className="card marked stat"><div className="lbl">Incidents recorded</div><div className="num"><AnimatedNumber value={total} /></div></div>
          <div className="card marked stat ok"><div className="lbl">Resolved with a timestamp</div><div className="num"><AnimatedNumber value={r.resolution.resolvedCount} /></div></div>
          <div className="card marked stat"><div className="lbl">Mean time to resolve</div><div className="num" style={{ fontSize: '1.7rem', paddingTop: 8 }}>{formatDuration(r.resolution.avgMinutes)}</div></div>
        </div>

        <div className="grid two" style={{ marginTop: 18 }}>
          <section className="card marked"><div className="card-head"><h2>Incidents by severity</h2></div>
            <div className="chart-box" style={{ height: 220 }} role="img" aria-label="Incidents by severity"><ResponsiveContainer><BarChart data={r.severity} margin={{ left: 0, right: 8 }}><CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} /><XAxis dataKey="name" {...axisProps} /><YAxis allowDecimals={false} width={32} {...axisProps} /><Tooltip {...tooltipProps} cursor={barCursor} /><Bar dataKey="value" name="Incidents" radius={[2, 2, 0, 0]}>{r.severity.map((d) => <Cell key={d.name} fill={SEV_COLORS[d.name]} />)}</Bar></BarChart></ResponsiveContainer></div></section>
          <section className="card marked"><div className="card-head"><h2>Incidents by status</h2></div>
            <div className="chart-box" style={{ height: 220 }} role="img" aria-label="Incidents by status"><ResponsiveContainer><BarChart layout="vertical" data={r.status.map((s) => ({ ...s, name: titleCase(s.name) }))} margin={{ left: 0, right: 16 }}><CartesianGrid stroke="var(--border)" strokeDasharray="2 4" horizontal={false} /><XAxis type="number" allowDecimals={false} {...axisProps} /><YAxis type="category" dataKey="name" width={98} {...axisProps} interval={0} /><Tooltip {...tooltipProps} cursor={barCursor} /><Bar dataKey="value" name="Incidents" fill="var(--accent)" radius={[0, 2, 2, 0]} /></BarChart></ResponsiveContainer></div></section>
        </div>

        <section className="card marked" style={{ marginTop: 18 }}><div className="card-head"><h2>Incident trend, last 30 days (UTC)</h2></div>
          <div className="chart-box" role="img" aria-label="Incidents opened and resolved per day over the last 30 days">{trends.error && !trends.data ? <div className="chart-empty"><ErrorBanner message={trends.error} onRetry={trends.reload} /></div> : trends.data ? <ResponsiveContainer><LineChart data={trends.data.series.map((d) => ({ ...d, label: d.date.slice(5) }))} margin={{ left: 0, right: 8 }}><CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} /><XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={18} /><YAxis allowDecimals={false} width={32} {...axisProps} /><Tooltip {...tooltipProps} /><Legend formatter={legendText} /><Line type="monotone" dataKey="opened" name="Opened" stroke="var(--bad)" strokeWidth={2} dot={false} /><Line type="monotone" dataKey="resolved" name="Resolved" stroke="var(--ok)" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer> : <Skeleton h={240} />}</div></section>

        <section className="card marked" style={{ marginTop: 18 }}><div className="card-head"><h2>Resolution time by severity</h2></div>
          <div className="table-wrap"><table className="responsive"><thead><tr><th>Severity</th><th>Resolved</th><th>Average</th><th>Longest</th></tr></thead>
            <tbody>{r.resolution.bySeverity.map((s) => <tr key={s.severity}><td className="mono">{s.severity}</td><td data-label="Resolved">{s.resolved}</td><td data-label="Average">{formatDuration(s.avgMinutes)}</td><td data-label="Longest">{formatDuration(s.maxMinutes)}</td></tr>)}</tbody></table></div></section>

        <section className="card marked" style={{ marginTop: 18 }}><div className="card-head"><h2>Service reliability overview</h2></div>
          <p className="note-box" style={{ marginBottom: 14 }}>The pass rate is the share of <strong>simulated</strong> checks that returned healthy. It is not measured uptime, because no real probes are run.</p>
          {r.serviceStats.length === 0 ? <p className="muted">No services registered.</p> : (
            <div className="table-wrap"><table className="responsive"><thead><tr><th>Service</th><th>Health now</th><th>Incidents (active)</th><th>Checks (H / D / X)</th><th>Simulated pass rate</th></tr></thead>
              <tbody>{r.serviceStats.map((s) => (
                <tr key={s.id}><td><Link className="title" to={`/services/${s.id}`}>{s.name}</Link><div className="muted mono" style={{ fontSize: '0.74rem' }}>{s.environment}</div></td><td data-label="Health now"><HealthBadge status={s.healthStatus} /></td>
                  <td data-label="Incidents (active)">{s.incidents} ({s.activeIncidents})</td><td data-label="Checks (H / D / X)" className="mono">{s.checks.total ? `${s.checks.healthy} / ${s.checks.degraded} / ${s.checks.down}` : 'No checks'}</td><td data-label="Simulated pass rate" className="mono">{s.simulatedPassRate == null ? 'No data' : `${s.simulatedPassRate}%`}</td></tr>))}</tbody></table></div>)}
        </section>
      </>)}
    </>
  );
}
