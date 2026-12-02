import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { L } from '../ds';
import { AuthLayout } from './Login';
import { mutate, useDb } from '../store/db';
import { uid } from '../lib/format';
import { PLATFORM_DOMAIN } from '../store/constants';

const RULES = [
  { id: 'len', label: 'At least 8 characters', test: (v: string) => v.length >= 8 },
  { id: 'case', label: 'Upper and lower case letters', test: (v: string) => /[a-z]/.test(v) && /[A-Z]/.test(v) },
  { id: 'num', label: 'At least one number', test: (v: string) => /\d/.test(v) },
  { id: 'sym', label: 'At least one symbol', test: (v: string) => /[^A-Za-z0-9]/.test(v) },
];

/** Client Admin side of CL-FR-08: the 48-hour activation link from the onboarding email. */
export function ActivationPage() {
  const { token } = useParams();
  const db = useDb();
  const nav = useNavigate();
  const client = db.clients.find((c) => c.token?.value === token);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [errors, setErrors] = useState<{ pw?: string; pw2?: string }>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ email: string; url: string } | null>(null);

  if (done) {
    return (
      <AuthLayout>
        <div className="ca-auth__card ca-auth__card--center">
          <span className="ca-auth__ok" aria-hidden="true"><L.Icon name="check_circle" size={40} /></span>
          <h1 className="type-page-title ca-auth__title">Workspace activated</h1>
          <p className="ca-auth__sub">Sign in at <b>{done.url}</b> with <b>{done.email}</b> and your new password.</p>
          <L.Button variant="primary" icon="login" label="Back to LevoAdmin" className="ca-auth__submit" onClick={() => nav('/clients')} />
        </div>
      </AuthLayout>
    );
  }

  const expired = !!client?.token && new Date(client.token.expiresAt).getTime() < Date.now();
  if (!client || expired) {
    return (
      <AuthLayout>
        <div className="ca-auth__card ca-auth__card--center">
          <L.EmptyState icon="lock" title={expired ? 'Activation link has expired' : 'This link is no longer valid'}
            description={expired ? 'Activation link has expired. Please contact your LevoAdmin to resend link.' : 'A newer activation link may have been sent, or the workspace is already active. Check your latest email or contact your LevoAdmin.'} />
        </div>
      </AuthLayout>
    );
  }

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const errs: typeof errors = {};
    if (!pw) errs.pw = 'Enter a new password';
    else if (!RULES.every((r) => r.test(pw))) errs.pw = 'Your password doesn’t meet every rule below';
    if (!pw2) errs.pw2 = 'Enter the password again';
    else if (pw && pw2 !== pw) errs.pw2 = 'The passwords don’t match';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setTimeout(() => {
      const at = new Date().toISOString();
      mutate((d) => {
        d.clients = d.clients.map((c) => (c.id === client.id ? { ...c, activation: 'active', token: null, activatedAt: at, updatedAt: at, updatedBy: c.adminName } : c));
        d.activity = [{ id: uid('a'), module: 'clients', recordId: client.id, action: 'enabled', text: `activated the ${client.name} workspace`, user: client.adminName, at, changes: [{ field: 'Activation Status', from: 'Pending Activation', to: 'Activated' }] }, ...d.activity];
        d.notifications = [{ id: uid('n'), at, unread: true, module: 'success', moduleLabel: 'Clients', icon: 'check_circle', message: `${client.adminName} activated the ${client.name} workspace.`, href: `/clients/${client.id}` }, ...d.notifications];
      });
      setBusy(false);
      setDone({ email: client.adminEmail, url: `${client.subdomain}.${PLATFORM_DOMAIN}` });
    }, 700);
  };

  return (
    <AuthLayout>
      <form className="ca-auth__card" onSubmit={submit} noValidate>
        <div>
          <h1 className="type-page-title ca-auth__title">Activate your workspace</h1>
          <p className="ca-auth__sub">Welcome, {client.adminName.split(' ')[0]}. Set a password for <b>{client.adminEmail}</b> to activate <b>{client.name}</b> at {client.subdomain}.{PLATFORM_DOMAIN}.</p>
        </div>
        <L.Field label="New Password" required error={errors.pw}>
          <L.PasswordInput value={pw} onChange={setPw} strength rules={RULES} placeholder="Enter a new password" autoComplete="new-password" />
        </L.Field>
        <L.Field label="Confirm Password" required error={errors.pw2}>
          <L.PasswordInput value={pw2} onChange={setPw2} placeholder="Enter the password again" autoComplete="new-password" />
        </L.Field>
        <L.Button type="submit" variant="primary" label="Activate workspace" icon="lock" loading={busy} className="ca-auth__submit" />
      </form>
    </AuthLayout>
  );
}
