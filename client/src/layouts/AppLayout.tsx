import { Suspense, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Activity, BarChart3, BellRing, BookText, LayoutDashboard, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, ServerCog, Sun, Siren } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { RoleBadge, Skeleton } from '../components/ui';
import ErrorBoundary from '../components/ErrorBoundary';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/services', label: 'Service registry', icon: ServerCog },
  { to: '/incidents', label: 'Incidents', icon: Siren },
  { to: '/alerts', label: 'Signal feed', icon: BellRing },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/audit', label: 'Audit ledger', icon: BookText, admin: true }
];

const MOBILE_QUERY = '(max-width: 960px)';
function useIsMobile() {
  const [m, setM] = useState(() => window.matchMedia(MOBILE_QUERY).matches);
  useEffect(() => {
    const q = window.matchMedia(MOBILE_QUERY);
    const on = () => setM(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return m;
}

function PageFallback() {
  return <div aria-busy="true" aria-label="Loading page"><Skeleton h={30} w={260} /><div style={{ height: 18 }} /><div className="card"><Skeleton h={160} /></div></div>;
}

export default function AppLayout() {
  const { user, logout, can } = useAuth();
  const { theme, toggle } = useTheme();
  const loc = useLocation();
  const mobile = useIsMobile();
  const reduce = useReducedMotion();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const asideRef = useRef<HTMLElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const firstRender = useRef(true);

  const drawerOpen = mobile && drawer;
  const narrow = collapsed && !mobile;
  const width = narrow ? 72 : 248;
  const items = NAV.filter((n) => !n.admin || can.viewAudit);

  // Close the drawer on navigation, and whenever the layout stops being mobile.
  useEffect(() => { setDrawer(false); }, [loc.pathname, mobile]);

  // Move focus to the new page on route change so keyboard and screen-reader users land on the content.
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [loc.pathname]);

  // A closed off-canvas drawer must not be reachable by keyboard or assistive tech.
  useEffect(() => {
    const el = asideRef.current;
    if (!el) return;
    if (mobile && !drawer) el.setAttribute('inert', ''); else el.removeAttribute('inert');
  }, [mobile, drawer]);

  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setDrawer(false); menuBtnRef.current?.focus(); } };
    document.addEventListener('keydown', onKey);
    asideRef.current?.querySelector<HTMLElement>('nav a')?.focus();
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', onKey); };
  }, [drawerOpen]);

  return (
    <div className="shell">
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }}>Skip to content</a>
      {drawerOpen && <div className="scrim" onClick={() => setDrawer(false)} aria-hidden />}
      <motion.aside ref={asideRef} className="sidebar" aria-label="Primary"
        initial={false}
        // x is always set so a window resized from mobile to desktop cannot leave the sidebar translated off-screen.
        animate={mobile ? { x: drawer ? 0 : -280 } : { x: 0, width }}
        transition={{ duration: reduce ? 0 : 0.22, ease: [0.22, 0.8, 0.3, 1] }}
        style={mobile ? undefined : { width }}>
        <div className="brand">
          <div className="brand-mark"><Activity size={20} /></div>
          {!narrow && <div><div className="brand-name">OpsPulse</div><div className="brand-sub">reliability bureau</div></div>}
        </div>
        <nav className="nav" aria-label="Main">
          {items.map(({ to, label, icon: I, end }) => (
            <NavLink key={to} to={to} end={end} title={narrow ? label : undefined} aria-label={narrow ? label : undefined}><I size={19} aria-hidden />{!narrow && label}</NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="user-chip" title={user?.email}>
            <div className="avatar" aria-hidden>{user?.name.charAt(0).toUpperCase()}</div>
            {!narrow && <div style={{ minWidth: 0 }}><div className="ellipsis">{user?.name}</div>{user && <RoleBadge role={user.role} />}</div>}
          </div>
          <button className="btn sm" onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} title="Toggle colour theme">
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}{!narrow && (theme === 'dark' ? 'Archival theme' : 'Console theme')}
          </button>
          <button className="btn sm" onClick={logout} aria-label="Sign out" title="Sign out"><LogOut size={15} />{!narrow && 'Sign out'}</button>
          {!mobile && <button className="btn sm" onClick={() => setCollapsed((c) => !c)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed}>
            {collapsed ? <PanelLeftOpen size={15} /> : <><PanelLeftClose size={15} />Collapse</>}
          </button>}
        </div>
      </motion.aside>

      <div className="main">
        <div className="topbar">
          <button ref={menuBtnRef} className="btn icon ghost" onClick={() => setDrawer(true)} aria-label="Open navigation" aria-expanded={drawerOpen}><Menu size={20} /></button>
          <span className="brand-name" style={{ fontSize: '1.15rem' }}>OpsPulse</span>
        </div>
        {/* Keyed fade-in only. The previous AnimatePresence + <Outlet/> exit animation re-rendered the NEW route inside the
            outgoing page (double mount, double fetch), so the exit animation was dropped. */}
        <motion.main ref={mainRef} id="main" tabIndex={-1} key={loc.pathname} className="page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
          <ErrorBoundary resetKey={loc.pathname}>
            <Suspense fallback={<PageFallback />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </motion.main>
      </div>
    </div>
  );
}
