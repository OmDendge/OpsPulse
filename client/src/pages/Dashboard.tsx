import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, Plus, ServerCog, Siren, Zap } from 'lucide-react';
import { api } from '../services/api';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../context/AuthContext';
import { AnimatedNumber, EmptyState, ErrorBanner, HealthBadge, PageHeader, SampleTag, SeverityBadge, Skeleton, StatusBadge, Tabs } from '../components/ui';
import { formatDateTime, humanizeAction, timeAgo, titleCase } from '../utils/format';
import { axisProps, barCursor, HEALTH_COLORS, legendText, SEV_COLORS, tooltipProps } from '../utils/charts';

const container = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } };
const item = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.22 } } };

export default function Dashboard() {
  const { can, user } = useAuth();
  const [days, setDays] = useState<'7' | '14' | '30'>('14');
  const summary = useAsync(() => api.summary(), []);
  const trends = useAsync(() => api.trends(Number(days)), [days]);

  if (summary.loading && !summary.data) {
    return (
      <>
        <PageHeader title="Operations overview" annot="Control room" />
        <div className="grid stats">{Array.from({ length: 7 }, (_, i) => <div key={i} className="card"><Skeleton h={14} w="60%" /><div style={{ height: 12 }} /><Skeleton h={34} w="40%" /></div>)}</div>
        <div style={{ height: 18 }} /><div className="grid two"><div className="card"><Skeleton h={240} /></div><div className="card"><Skeleton h={240} /></div></div>
      </>
    );
  }
  if (summary.error || !summary.data) return <><PageHeader title="Operations overview" annot="Control room" /><ErrorBanner message={summary.error ?? 'Unable to load the dashboard.'} onRetry={summary.reload} /></>;

  const s = summary.data;
  const t = s.totals;
  const serviceStats = [
    { label: 'Total services', v: t.services, tone: '', sub: t.maintenance ? `${t.maintenance} in maintenance` : '' },
    { label: 'Healthy', v: t.healthy, tone: 'ok', sub: '' },
    { label: 'Degraded', v: t.degraded, tone: t.degraded ? 'warn' : '', sub: '' },
    { label: 'Down', v: t.down, tone: t.down ? 'bad' : '', sub: '' }
  ];
  const incidentStats = [
    { label: 'Active incidents', v: t.activeIncidents, tone: t.activeIncidents ? 'warn' : '', sub: '' },
    { label: 'Critical (SEV-1) active', v: t.criticalIncidents, tone: t.criticalIncidents ? 'bad' : '', sub: '' },
    { label: 'Resolved incidents', v: t.resolvedIncidents, tone: 'ok', sub: '' }
  ];
  const statCard = (x: { label: string; v: number; tone: string; sub: string }) => (
    <motion.div key={x.label} variants={item} className={`card marked stat ${x.tone}`}>
      <div className="lbl">{x.label}</div><div className="num"><AnimatedNumber value={x.v} /></div>
      {x.sub && <div className="sub">{x.sub}</div>}
    </motion.div>
  );
  const healthData = s.healthDistribution.filter((d) => d.value > 0);

  return (
    <>
      <PageHeader title="Operations overview" annot="Control room" subtitle={`Welcome, ${user?.name.split(' ')[0]}. Figures below are computed from the stored service and incident records.`}>
        {can.manageServices && <Link className="btn" to="/services?new=1"><Plus size={16} />Register service</Link>}
        {can.editIncidents && <Link className="btn primary" to="/incidents?new=1"><Siren size={16} />New incident</Link>}
      </PageHeader>

      {/* Two labelled groups (4 + 3) instead of one 7-card grid, which always left an orphan card on its own row. */}
      <motion.div className="stat-groups" variants={container} initial="hidden" animate="show">
        <div className="stat-group n4" role="group" aria-label="Service totals">{serviceStats.map(statCard)}</div>
        <div className="stat-group n3" role="group" aria-label="Incident totals">{incidentStats.map(statCard)}</div>
      </motion.div>

      <div className="split" style={{ marginTop: 18 }}>
        <section className="card marked" aria-label="Incident trend">
          <div className="card-head"><h2>Incident trend</h2><Tabs id="trend" label="Trend range" value={days} onChange={setDays} tabs={[{ value: '7', label: '7 d' }, { value: '14', label: '14 d' }, { value: '30', label: '30 d' }]} /></div>
          <div className="chart-box" role="img" aria-label={`Incidents opened and resolved per day over the last ${days} days`}>
            {trends.error && !trends.data ? <div className="chart-empty"><ErrorBanner message={trends.error} onRetry={trends.reload} /></div>
            : trends.data ? (
              <ResponsiveContainer>
                <AreaChart data={trends.data.series.map((d) => ({ ...d, label: d.date.slice(5) }))} margin={{ left: 0, right: 8, top: 8 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
                  <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={18} /><YAxis allowDecimals={false} width={32} {...axisProps} />
                  <Tooltip {...tooltipProps} /><Legend formatter={legendText} />
                  <Area type="monotone" dataKey="opened" name="Opened" stroke="var(--bad)" fill="var(--bad)" fillOpacity={0.16} strokeWidth={2} />
                  <Area type="monotone" dataKey="resolved" name="Resolved" stroke="var(--ok)" fill="var(--ok)" fillOpacity={0.16} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            ) : <Skeleton h={240} />}
          </div>
          <p className="hint" style={{ marginTop: 8 }}>Days are grouped in UTC by incident creation and resolution time.</p>
        </section>

        <section className="card marked" aria-label="Service health distribution">
          <div className="card-head"><h2>Service health</h2></div>
          {healthData.length === 0 ? <EmptyState icon={ServerCog} title="No services yet" text="Register a service to see its health here." /> : (
            <div className="chart-box donut-wrap" role="img" aria-label={`Service health: ${healthData.map((d) => `${d.value} ${d.name}`).join(', ')}`}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={healthData} dataKey="value" nameKey="name" cy="45%" innerRadius={58} outerRadius={88} paddingAngle={2} stroke="var(--surface)">
                    {healthData.map((d) => <Cell key={d.name} fill={HEALTH_COLORS[d.name]} />)}
                  </Pie>
                  <Tooltip {...tooltipProps} formatter={(v, n) => [v, titleCase(String(n))]} /><Legend formatter={(v) => legendText(titleCase(String(v)))} />
                </PieChart>
              </ResponsiveContainer>
              <div className="donut-center"><div className="num">{t.services}</div><div className="lbl">services</div></div>
            </div>
          )}
        </section>
      </div>

      <div className="grid two" style={{ marginTop: 18 }}>
        <section className="card marked">
          <div className="card-head"><h2>Severity distribution</h2></div>
          {s.severityDistribution.every((d) => d.value === 0) ? <EmptyState icon={Siren} title="No incidents recorded" text="Severity counts appear once incidents exist." /> : (
            <div className="chart-box" style={{ height: 220 }} role="img" aria-label="Incidents by severity">
              <ResponsiveContainer>
                <BarChart data={s.severityDistribution} margin={{ left: 0, right: 8 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
                  <XAxis dataKey="name" {...axisProps} /><YAxis allowDecimals={false} width={32} {...axisProps} />
                  <Tooltip {...tooltipProps} cursor={barCursor} />
                  <Bar dataKey="value" name="Incidents" radius={[2, 2, 0, 0]}>{s.severityDistribution.map((d) => <Cell key={d.name} fill={SEV_COLORS[d.name]} />)}</Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="card marked">
          <div className="card-head"><h2>Service overview</h2><Link to="/services" className="btn sm ghost">All services<ArrowRight size={14} /></Link></div>
          {s.services.length === 0 ? <EmptyState icon={ServerCog} title="Registry is empty" text="No services have been registered." /> : s.services.map((v) => (
            <div className="list-row" key={v._id}>
              <div className="grow"><Link className="title" to={`/services/${v._id}`} style={{ fontWeight: 500, color: 'var(--text)' }}>{v.name}</Link><div className="muted mono" style={{ fontSize: '0.75rem' }}>{v.environment} · checked {timeAgo(v.lastCheckedAt)}</div></div>
              <HealthBadge status={v.healthStatus} />
            </div>
          ))}
        </section>
      </div>

      <div className="split" style={{ marginTop: 18 }}>
        <section className="card marked">
          <div className="card-head"><h2>Recent incidents</h2><Link to="/incidents" className="btn sm ghost">All incidents<ArrowRight size={14} /></Link></div>
          {s.recentIncidents.length === 0 ? <EmptyState icon={Siren} title="All quiet" text="No incidents have been recorded yet." /> : s.recentIncidents.map((i) => (
            <div className="list-row" key={i._id}>
              <div className="grow">
                <div className="ellipsis"><span className="id">{i.incidentNumber}</span> <Link to={`/incidents/${i._id}`} style={{ color: 'var(--text)', fontWeight: 500 }}>{i.title}</Link> {i.origin === 'sample' && <SampleTag />}</div>
                <div className="muted" style={{ fontSize: '0.8rem' }}>{i.service?.name} · {timeAgo(i.createdAt)}</div>
              </div>
              <div className="actions" style={{ gap: 6 }}><SeverityBadge severity={i.severity} /><StatusBadge status={i.status} /></div>
            </div>
          ))}
        </section>

        <div className="grid">
          <section className="card marked">
            <div className="card-head"><h2>Quick actions</h2></div>
            <div className="grid" style={{ gap: 8 }}>
              {can.runChecks && <Link className="btn" to="/services"><Zap size={16} />Run a simulated check</Link>}
              <Link className="btn" to="/services"><ServerCog size={16} />Browse services</Link>
              <Link className="btn" to="/alerts">Review signal feed</Link>
              <Link className="btn" to="/reports">Open reports</Link>
            </div>
          </section>
          <section className="card marked">
            <div className="card-head"><h2>Recent activity</h2></div>
            {s.recentActivity.length === 0 ? <p className="muted">No activity recorded.</p> : s.recentActivity.map((a) => (
              <div className="list-row" key={a._id} style={{ alignItems: 'flex-start' }}>
                <div className="grow"><div style={{ fontSize: '0.9rem' }}>{a.actorName} · {humanizeAction(a.action)}</div><div className="muted mono" style={{ fontSize: '0.72rem' }}>{formatDateTime(a.timestamp)}</div></div>
              </div>
            ))}
          </section>
        </div>
      </div>
    </>
  );
}
