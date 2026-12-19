import type { ReactNode } from 'react';

/** Shared chart styling. Colours are CSS variables so charts follow the light/dark theme. */
export const HEALTH_COLORS: Record<string, string> = { healthy: 'var(--ok)', degraded: 'var(--warn)', down: 'var(--bad)', maintenance: 'var(--info)' };
export const SEV_COLORS: Record<string, string> = { 'SEV-1': 'var(--bad)', 'SEV-2': 'var(--warn)', 'SEV-3': 'var(--info)', 'SEV-4': 'var(--sage)' };

/**
 * Recharts falls back to black (#000) tooltip item text when a series has no explicit colour (e.g. bars coloured
 * per <Cell>), which is unreadable on the dark theme. Setting itemStyle/labelStyle keeps it legible in both themes.
 */
export const tooltipProps = {
  contentStyle: { background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 3, color: 'var(--text)', fontSize: 13, boxShadow: 'var(--shadow)' },
  itemStyle: { color: 'var(--text)' },
  labelStyle: { color: 'var(--text-muted)', marginBottom: 4 }
} as const;

export const barCursor = { fill: 'var(--surface-2)', opacity: 0.6 } as const;
export const axisProps = { stroke: 'var(--text-muted)', fontSize: 12, tickLine: false } as const;

/** Legend labels are coloured by series by default; use the normal text colour so they stay readable. */
export const legendText = (label: ReactNode) => <span style={{ color: 'var(--text)' }}>{label}</span>;
