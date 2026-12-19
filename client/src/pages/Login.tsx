import { FormEvent, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import AuthLayout from '../layouts/AuthLayout';
import { Field, PasswordInput } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../services/api';

// Development-only seed accounts (see docs/README). Shown only in dev builds, never in production bundles.
const DEMO = [
  ['Admin', 'admin@opspulse.local'],
  ['Engineer', 'engineer@opspulse.local'],
  ['Viewer', 'viewer@opspulse.local']
] as const;

export default function Login() {
  const { user, login } = useAuth();
  const loc = useLocation();
  const from = (loc.state as { from?: string } | null)?.from ?? '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Once signed in (here or in another tab) go straight to the page the user originally asked for.
  if (user) return <Navigate to={from} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email || !password) return setError('Enter your email and password.');
    setBusy(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout>
      <form className="card marked" onSubmit={submit} noValidate>
        <h1 style={{ fontSize: '1.7rem' }}>Sign in</h1>
        <p className="muted" style={{ margin: '6px 0 22px' }}>Use your OpsPulse account to open the console.</p>
        {error && <div className="alert-box" role="alert">{error}</div>}
        <Field label="Email" htmlFor="email"><input id="email" className="input" type="email" inputMode="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password" htmlFor="password"><PasswordInput id="password" autoComplete="current-password" value={password} onChange={setPassword} /></Field>
        <button className="btn primary" style={{ width: '100%' }} disabled={busy}><LogIn size={16} />{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="muted" style={{ marginTop: 16, fontSize: '0.9rem' }}>No account? <Link to="/register">Create one</Link> (new accounts start as viewers).</p>
        {import.meta.env.DEV && (
          <div className="demo-list">
            <span className="hint">Development demo accounts (fill the email, then type the seed password from the README):</span>
            {DEMO.map(([role, mail]) => (
              <button type="button" key={mail} className="demo-btn" onClick={() => setEmail(mail)}><span>{role}</span><span className="mono muted">{mail}</span></button>
            ))}
          </div>
        )}
      </form>
    </AuthLayout>
  );
}
