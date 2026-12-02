import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { L } from '../ds';
import { getDb, signIn, useDb } from '../store/db';
import { DEMO_PASSWORD } from '../store/constants';
import { EMAIL } from '../engine/form';

/** Public entry point: reads Company Name, Tagline, Main Logo and the brand colour from Site Settings. */
export function AuthLayout({ children }: { children: React.ReactNode }) {
  const { site } = useDb();
  return (
    <div className="ca-auth">
      <aside className="ca-auth__brand">
        <i className="lt-glow lt-glow--a" aria-hidden="true" />
        <i className="lt-glow lt-glow--b" aria-hidden="true" />
        {site.mainLogo?.dataUrl ? <img className="adm-auth__logo" src={site.mainLogo.dataUrl} alt={site.companyName} /> : <L.Logo variant="full" />}
        <div className="ca-auth__brand-text">
          <L.WorkspaceTag role="admin" name="LevoAdmin" />
          <h2>{site.companyName || 'Levotrade'} Admin</h2>
          <p>{site.tagline}</p>
        </div>
        <p className="ca-auth__foot">© 2026 {site.companyName || 'Levotrade'} · {site.contactEmail}</p>
      </aside>
      <main className="ca-auth__main">{children}</main>
    </div>
  );
}

export function LoginPage() {
  const nav = useNavigate();
  const site = useDb();
  const [sp] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const errs: typeof errors = {};
    if (!email.trim()) errs.email = 'Enter your email address';
    else if (!EMAIL.test(email.trim())) errs.email = 'Enter a valid email address, for example name@company.com';
    if (!password) errs.password = 'Enter your password';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      const acc = getDb().account;
      if (email.trim().toLowerCase() !== acc.email.toLowerCase() || password !== acc.password) {
        setErrors({ password: 'Email or password is incorrect' });
        return;
      }
      signIn(remember);
      nav(sp.get('next') || '/', { replace: true });
    }, 600);
  };

  return (
    <AuthLayout>
      <form className="ca-auth__card" onSubmit={submit} noValidate>
        <div>
          <h1 className="type-page-title ca-auth__title">Sign in</h1>
          <p className="ca-auth__sub">Sign in to the LevoAdmin master admin portal.</p>
        </div>
        <L.Field label="Email Address" required error={errors.email}>
          <L.TextInput type="email" value={email} onChange={setEmail} placeholder="name@levotrade.io" autoComplete="username" icon="mail" />
        </L.Field>
        <L.Field label="Password" required error={errors.password}>
          <L.PasswordInput value={password} onChange={setPassword} placeholder="Enter your password" autoComplete="current-password" />
        </L.Field>
        <div className="ca-auth__row">
          <L.CheckboxField label="Keep me signed in" checked={remember} onChange={setRemember} />
          <button type="button" className="ca-link" onClick={() => setErrors({ password: 'Ask another Super Admin to reset your password' })}>Forgot password?</button>
        </div>
        <L.Button type="submit" variant="primary" label="Sign in" icon="login" loading={busy} className="ca-auth__submit" />
        <div className="ca-auth__demo">
          <div className="ca-auth__demo-text">
            <span className="ca-auth__demo-label">Demo account</span>
            <span><code>{site.account.email}</code> · <code>{site.account.password === DEMO_PASSWORD ? DEMO_PASSWORD : 'your new password'}</code></span>
          </div>
          <L.Button size="sm" variant="secondary-outline" label="Fill in" onClick={() => { setEmail(site.account.email); setPassword(site.account.password === DEMO_PASSWORD ? DEMO_PASSWORD : ''); setErrors({}); }} />
        </div>
      </form>
    </AuthLayout>
  );
}
