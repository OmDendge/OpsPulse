import { KeyboardEvent, ReactNode, useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { AlertTriangle, ChevronLeft, ChevronRight, Eye, EyeOff, Inbox, X } from 'lucide-react';
import type { Health, IncidentStatus, Pagination as PageInfo, Role, Severity } from '../types';
import { SEVERITY_LABEL, titleCase } from '../utils/format';

export function HealthBadge({ status }: { status: Health }) {
  const cls = { healthy: 'b-ok', degraded: 'b-warn', down: 'b-bad', maintenance: 'b-info' }[status];
  return <span className={`badge ${cls}`}><span className="dot" />{titleCase(status)}</span>;
}
export function SeverityBadge({ severity }: { severity: Severity }) {
  const cls = { 'SEV-1': 'b-bad', 'SEV-2': 'b-warn', 'SEV-3': 'b-info', 'SEV-4': 'b-neutral' }[severity];
  return <span className={`badge sev ${cls}`} title={SEVERITY_LABEL[severity]}>{severity} {SEVERITY_LABEL[severity]}</span>;
}
export function StatusBadge({ status }: { status: IncidentStatus }) {
  const cls = { OPEN: 'b-bad', ACKNOWLEDGED: 'b-warn', INVESTIGATING: 'b-info', RESOLVED: 'b-ok', CLOSED: 'b-neutral' }[status];
  return <span className={`badge ${cls}`}>{titleCase(status)}</span>;
}
export const RoleBadge = ({ role }: { role: Role }) => <span className="badge b-neutral">{titleCase(role)}</span>;
export const SampleTag = () => <span className="badge sample" title="Created by the demo seed script, not by live monitoring">sample</span>;

export function Skeleton({ h = 16, w = '100%' }: { h?: number; w?: number | string }) {
  return <div className="skeleton" style={{ height: h, width: w }} aria-hidden />;
}
export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="table-wrap" aria-busy="true" aria-label="Loading">
      <table className="responsive"><tbody>{Array.from({ length: rows }, (_, r) => (
        <tr key={r}>{Array.from({ length: cols }, (_, c) => <td key={c}><Skeleton h={14} w={c === 0 ? '80%' : '60%'} /></td>)}</tr>
      ))}</tbody></table>
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, text, action }: { icon?: typeof Inbox; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <Icon size={34} strokeWidth={1.4} />
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="alert-box" role="alert">
      <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}><AlertTriangle size={18} />{message}</span>
      {onRetry && <button className="btn sm" onClick={onRetry}>Retry</button>}
    </div>
  );
}

export function PageHeader({ title, annot, subtitle, children }: { title: string; annot?: string; subtitle?: string; children?: ReactNode }) {
  useEffect(() => { document.title = `${title} · OpsPulse`; }, [title]);
  return (
    <header className="page-head">
      <div>
        {annot && <div className="annot">{annot}</div>}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="actions">{children}</div>}
    </header>
  );
}

export function Pager({ p, onPage }: { p: PageInfo; onPage: (n: number) => void }) {
  if (p.total === 0) return null;
  const from = (p.page - 1) * p.limit + 1;
  return (
    <nav className="pager" aria-label="Pagination">
      <span className="muted mono" aria-live="polite">{from}–{Math.min(p.total, p.page * p.limit)} of {p.total}</span>
      <div className="actions">
        <button className="btn sm" disabled={p.page <= 1} onClick={() => onPage(p.page - 1)}><ChevronLeft size={14} />Previous</button>
        <span className="mono muted">{p.page} / {p.pages}</span>
        <button className="btn sm" disabled={p.page >= p.pages} onClick={() => onPage(p.page + 1)}>Next<ChevronRight size={14} /></button>
      </div>
    </nav>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible dialog: focuses the first form field on open, traps Tab inside, closes on Escape,
 * locks background scroll and returns focus to the trigger on close. `onClose` is read through a ref so a
 * parent re-render (new inline callback) never re-runs the effect and steals focus mid-typing.
 */
export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const titleId = useId();
  useEffect(() => { closeRef.current = onClose; });

  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const node = ref.current;
    const target = node?.querySelector<HTMLElement>('input:not([disabled]), select:not([disabled]), textarea:not([disabled])')
      ?? node?.querySelector<HTMLElement>('button.primary, button.danger')
      ?? node;
    target?.focus();

    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); return; }
      if (e.key !== 'Tab' || !node) return;
      const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) { e.preventDefault(); node.focus(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === node)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      if (trigger && document.contains(trigger)) trigger.focus();
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="modal-back" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onMouseDown={(e) => e.target === e.currentTarget && closeRef.current()}>
          <motion.div ref={ref} className="card marked modal" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
            initial={{ opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }} transition={{ duration: 0.2, ease: [0.22, 0.8, 0.3, 1] }}>
            <div className="card-head"><h2 id={titleId}>{title}</h2><button type="button" className="btn ghost icon" aria-label="Close dialog" onClick={() => closeRef.current()}><X size={18} /></button></div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel, busy, onConfirm, onClose }: {
  open: boolean; title: string; message: ReactNode; confirmLabel: string; busy?: boolean; onConfirm: () => void; onClose: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onClose}>
      <p style={{ marginBottom: 20 }}>{message}</p>
      <div className="actions" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="button" className="btn danger solid" onClick={onConfirm} disabled={busy}>{busy ? 'Working…' : confirmLabel}</button>
      </div>
    </Modal>
  );
}

export function Field({ label, error, hint, children, htmlFor }: { label: string; error?: string; hint?: string; children: ReactNode; htmlFor: string }) {
  return (
    <div className="field">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && !error && <span className="hint">{hint}</span>}
      {error && <span className="field-error" role="alert">{error}</span>}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, tabs, id, label }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: string }[]; id: string; label?: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  // Roving tabindex + arrow keys, as expected from a WAI-ARIA tablist.
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const jump = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
    if (!dir && jump === null) return;
    e.preventDefault();
    const next = jump ?? (i + dir + tabs.length) % tabs.length;
    onChange(tabs[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((t, i) => (
        <button key={t.value} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" aria-selected={value === t.value} tabIndex={value === t.value ? 0 : -1} className="tab" onClick={() => onChange(t.value)} onKeyDown={(e) => onKey(e, i)}>
          {value === t.value && <motion.span layoutId={`pill-${id}`} className="pill" transition={{ duration: 0.2 }} />}
          <span>{t.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Password input with a show/hide toggle. */
export function PasswordInput({ id, value, onChange, autoComplete, invalid }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; invalid?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw">
      <input id={id} className={`input ${invalid ? 'invalid' : ''}`} type={show ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid || undefined} />
      <button type="button" className="btn ghost icon pw-toggle" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={() => setShow((v) => !v)}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
    </div>
  );
}

/** Counts up to `value` on mount/change. Falls back to an instant update when reduced motion is requested. */
export function AnimatedNumber({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(reduce ? value : 0);
  const text = useTransform(mv, (v) => Math.round(v).toString());
  useEffect(() => {
    if (reduce) { mv.set(value); return; }
    const c = animate(mv, value, { duration: 0.7, ease: 'easeOut' });
    return () => c.stop();
  }, [value, reduce, mv]);
  return <motion.span>{text}</motion.span>;
}
