import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

type Theme = 'light' | 'dark';
const KEY = 'opspulse-theme';
const Ctx = createContext<{ theme: Theme; toggle: () => void } | null>(null);

/** A saved choice wins; otherwise follow the operating-system preference. */
function initial(): Theme {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch { /* storage unavailable */ }
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(initial);
  useEffect(() => { document.documentElement.setAttribute('data-theme', theme); }, [theme]);
  // Persist only when the user actually chooses, so the OS preference keeps applying until then.
  const toggle = useCallback(() => setTheme((t) => {
    const next: Theme = t === 'light' ? 'dark' : 'light';
    try { localStorage.setItem(KEY, next); } catch { /* storage unavailable */ }
    return next;
  }), []);
  const value = useMemo(() => ({ theme, toggle }), [theme, toggle]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useTheme must be used inside ThemeProvider');
  return c;
}
