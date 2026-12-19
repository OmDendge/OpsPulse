import { FormEvent, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import AuthLayout from '../layouts/AuthLayout';
import { Field, PasswordInput } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../services/api';

export default function Register() {
  const { user, register } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const v: Record<string, string> = {};
    if (f.name.trim().length < 2) v.name = 'Enter your full name (at least 2 characters).';
    if (!/^\S+@\S+\.\S+$/.test(f.email)) v.email = 'Enter a valid email address.';
    if (f.password.length < 8) v.password = 'Use at least 8 characters.';
    setErrors(v);
    setError('');
    if (Object.keys(v).length) return;
    setBusy(true);
    try {
      await register(f.name.trim(), f.email.trim(), f.password);
      nav('/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout>
      <form className="card marked" onSubmit={submit} noValidate>
        <h1 style={{ fontSize: '1.7rem' }}>Create account</h1>
        <p className="muted" style={{ margin: '6px 0 22px' }}>New accounts have read-only (viewer) access. An administrator can grant engineer or admin roles.</p>
        {error && <div className="alert-box" role="alert">{error}</div>}
        <Field label="Full name" htmlFor="name" error={errors.name}><input id="name" className={`input ${errors.name ? 'invalid' : ''}`} value={f.name} onChange={set('name')} autoComplete="name" autoFocus aria-invalid={!!errors.name || undefined} /></Field>
        <Field label="Email" htmlFor="email" error={errors.email}><input id="email" type="email" inputMode="email" className={`input ${errors.email ? 'invalid' : ''}`} value={f.email} onChange={set('email')} autoComplete="email" aria-invalid={!!errors.email || undefined} /></Field>
        <Field label="Password" htmlFor="password" error={errors.password} hint="At least 8 characters."><PasswordInput id="password" invalid={!!errors.password} value={f.password} onChange={(v) => setF((p) => ({ ...p, password: v }))} autoComplete="new-password" /></Field>
        <button className="btn primary" style={{ width: '100%' }} disabled={busy}><UserPlus size={16} />{busy ? 'Creating…' : 'Create account'}</button>
        <p className="muted" style={{ marginTop: 16, fontSize: '0.9rem' }}>Already registered? <Link to="/login">Sign in</Link></p>
      </form>
    </AuthLayout>
  );
}
