import { ReactNode } from 'react';
import { Activity } from 'lucide-react';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <aside className="auth-art" aria-hidden="false">
        <div className="brand" style={{ padding: 0, border: 0 }}>
          <div className="brand-mark"><Activity size={20} /></div>
          <div><div className="brand-name">OpsPulse</div><div className="brand-sub">service reliability &amp; incident management</div></div>
        </div>
        <div>
          <h2 className="auth-headline">Every outage, on the record.</h2>
          <p>Register services, run simulated health checks, and follow each incident from first signal to written resolution.</p>
        </div>
        <div className="specs">
          <span>Monitoring mode: simulated</span>
          <span>Incident lifecycle: open, acknowledged, investigating, resolved, closed</span>
          <span>Audit ledger: append-only</span>
        </div>
      </aside>
      <main className="auth-form" id="main">
        <div className="auth-inner">
          {/* The art panel is hidden on small screens, so the brand is repeated here. */}
          <div className="auth-brand-mobile">
            <div className="brand-mark"><Activity size={20} /></div>
            <div><div className="brand-name">OpsPulse</div><div className="brand-sub">reliability bureau</div></div>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
