import { useState } from 'react';
import { BookText } from 'lucide-react';
import { api } from '../services/api';
import { useAsync, usePage } from '../hooks/useAsync';
import { EmptyState, ErrorBanner, PageHeader, Pager, TableSkeleton } from '../components/ui';
import { formatDateTime, humanizeAction, titleCase } from '../utils/format';

function summarize(m: Record<string, unknown>): string {
  return Object.entries(m).filter(([, v]) => v !== null && v !== undefined && typeof v !== 'object').slice(0, 4).map(([k, v]) => `${k}: ${String(v)}`).join(' · ');
}

export default function Audit() {
  const [type, setType] = useState('');
  const [page, setPage] = usePage(type);
  const list = useAsync(() => api.audit({ resourceType: type, page, limit: 20 }), [type, page]);

  return (
    <>
      <PageHeader title="Audit ledger" annot="Append-only record" subtitle="Every important change, with who did it and when. Entries cannot be edited or deleted through the application." />
      <div className="filters">
        <select className="select" aria-label="Filter by resource type" value={type} onChange={(e) => setType(e.target.value)}><option value="">All resource types</option>{['user', 'service', 'incident', 'alert'].map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}</select>
      </div>
      {list.error && <ErrorBanner message={list.error} onRetry={list.reload} />}
      {list.loading && !list.data ? <TableSkeleton cols={5} rows={8} /> : list.data && list.data.data.length === 0 ? <EmptyState icon={BookText} title="No audit entries" text="Entries appear as people register, change services and work incidents." /> : list.data && (
        <>
          <div className="table-wrap"><table className="responsive">
            <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Resource</th><th>Details</th></tr></thead>
            <tbody>{list.data.data.map((a) => (
              <tr key={a._id}>
                <td data-label="Time" className="mono muted" style={{ whiteSpace: 'nowrap' }}>{formatDateTime(a.timestamp)}</td><td data-label="Actor">{a.actorName}</td>
                <td data-label="Action"><span className="badge b-neutral">{humanizeAction(a.action)}</span></td>
                <td data-label="Resource"><div><div>{titleCase(a.resourceType)}</div><div className="id" style={{ fontSize: '0.72rem' }}>{a.resourceId}</div></div></td>
                <td data-label="Details" className="muted" style={{ maxWidth: 320 }}>{summarize(a.metadata)}</td>
              </tr>))}</tbody></table></div>
          <Pager p={list.data.pagination} onPage={setPage} />
        </>
      )}
    </>
  );
}
