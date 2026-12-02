import { useNavigate } from 'react-router-dom';
import { L, toast } from '../ds';
import { diff, getDb, mutate, useDb } from '../store/db';
import { P } from '../app/nav';
import { ActivityPage, DetailPage, DetailsGrid, FormPage, HOME, useSaving } from '../engine/pages';
import { EMAIL, F, Grid, PkPhone, ReadOnlyF, Spacer, fmtPhone, phoneErr, req, useForm } from '../engine/form';
import { addActivity } from '../engine/records';
import { fmtDateTime } from '../lib/format';

const TITLE = 'Account Settings';
const MOD = 'account';
const crumbs = (extra: { label: string; href?: string }[] = []) => [HOME, { label: TITLE, href: P.account }, ...extra];

export const PASSWORD_RULES = [
  { id: 'len', label: 'At least 8 characters', test: (v: string) => v.length >= 8 },
  { id: 'case', label: 'Upper and lower case letters', test: (v: string) => /[a-z]/.test(v) && /[A-Z]/.test(v) },
  { id: 'num', label: 'At least one number', test: (v: string) => /\d/.test(v) },
  { id: 'sym', label: 'At least one symbol', test: (v: string) => /[^A-Za-z0-9]/.test(v) },
];

function AccountPage() {
  const db = useDb();
  const nav = useNavigate();
  const a = db.account;
  const mine = db.activity.filter((x) => x.user === a.name).length;
  return (
    <DetailPage
      title={TITLE}
      crumbs={crumbs()}
      actions={[
        <L.Button key="ac" icon="history" label="My Activity" onClick={() => nav(`${P.account}/activity`)} />,
        <L.Button key="pw" icon="lock" label="Change Password" onClick={() => nav(`${P.account}/password`)} />,
        <L.Button key="ed" variant="primary" icon="edit" label="Edit Profile" onClick={() => nav(`${P.account}/edit`)} />,
      ]}
      tabs={[
        {
          id: 'profile', label: 'Profile',
          content: <DetailsGrid items={[
            { label: 'Full Name', value: a.name },
            { label: 'Email Address', value: a.email },
            { label: 'Mobile Number', value: fmtPhone(a.phone) },
            { label: 'Designation', value: a.designation },
            { label: 'Role', value: <L.Tag label={a.role} variant="outline" color="navy" /> },
            { label: 'Access', value: 'Full LevoAdmin access (single Super Admin)' },
            { label: 'Changes Made', value: `${mine} recorded in the Activity Log` },
            { label: 'Last Updated', value: fmtDateTime(a.updatedAt) },
          ]} />,
        },
        {
          id: 'security', label: 'Security',
          actions: [{ icon: 'lock', label: 'Change Password', onClick: () => nav(`${P.account}/password`) }],
          content: <DetailsGrid items={[
            { label: 'Sign-in Email', value: a.email },
            { label: 'Password', value: '••••••••' },
            { label: 'Password Last Changed', value: fmtDateTime(a.passwordChangedAt) },
            { label: 'Password Rules', value: PASSWORD_RULES.map((r) => r.label).join(' · '), span: 2 },
          ]} />,
        },
      ]}
    />
  );
}

type PForm = { name: string; email: string; phone: string; designation: string };
function ProfileForm() {
  const db = useDb();
  const nav = useNavigate();
  const a = db.account;
  const { saving, run } = useSaving();
  const form = useForm<PForm>({ name: a.name, email: a.email, phone: a.phone, designation: a.designation }, (v) => ({
    name: !v.name.trim() || v.name.trim().length < 2 || v.name.trim().length > 80 || !/^[A-Za-z][A-Za-z .'-]*$/.test(v.name.trim()) ? 'Enter your full name (letters only, 2–80 characters)' : undefined,
    email: req(v.email, 'Enter your email address') || (EMAIL.test(v.email.trim()) ? undefined : 'Enter a valid email address, for example name@levotrade.io'),
    phone: req(v.phone, 'Enter your mobile number') || phoneErr(v.phone, 'mobile number'),
    designation: v.designation.trim().length > 80 ? 'Designation can be up to 80 characters' : undefined,
  }));
  const save = () => {
    if (!form.validate()) return;
    const v = form.values;
    run(() => {
      const before = getDb().account;
      const next = { ...before, name: v.name.trim(), email: v.email.trim().toLowerCase(), phone: v.phone.trim(), designation: v.designation.trim(), updatedAt: new Date().toISOString() };
      const changes = diff(before as unknown as Record<string, unknown>, next as unknown as Record<string, unknown>, { name: 'Full Name', email: 'Email Address', phone: 'Mobile Number', designation: 'Designation' }, (k, x) => (k === 'phone' ? fmtPhone(String(x || '')) : String(x ?? '')));
      mutate((d) => {
        // Keep "my" earlier activity attributed after a name change.
        if (before.name !== next.name) d.activity = d.activity.map((x) => (x.user === before.name ? { ...x, user: next.name } : x));
        d.account = next;
      });
      if (changes.length) addActivity({ module: MOD, recordId: 'me', action: 'updated', text: 'updated their profile', changes });
      toast.success('Profile saved', before.email !== next.email ? `Sign in with ${next.email} from now on.` : next.name);
      nav(P.account);
    });
  };
  return (
    <FormPage title="Edit Profile" crumbs={crumbs([{ label: 'Edit Profile' }])} backTo={P.account} dirty={form.dirty} saving={saving} onSave={save}>
      <L.FormSection icon="person" title="Profile">
        <Grid>
          <F form={form} name="name" label="Full Name" required><L.TextInput placeholder="e.g. Bilal Hassan" /></F>
          <F form={form} name="email" label="Email Address" required hint="Also your sign-in email"><L.TextInput type="email" icon="mail" placeholder="name@levotrade.io" /></F>
          <F form={form} name="phone" label="Mobile Number" required><PkPhone /></F>
        </Grid>
        <Grid>
          <F form={form} name="designation" label="Designation" qualifier="(optional)"><L.TextInput placeholder="e.g. Platform Operations Lead" /></F>
          <ReadOnlyF label="Role" value={a.role} hint="Single Super Admin while staff roles are pending (AI-02)" />
          <Spacer />
        </Grid>
      </L.FormSection>
    </FormPage>
  );
}

type PwForm = { current: string; next: string; confirm: string };
function PasswordForm() {
  const nav = useNavigate();
  const { saving, run } = useSaving();
  const form = useForm<PwForm>({ current: '', next: '', confirm: '' }, (v) => ({
    current: req(v.current, 'Enter your current password'),
    next: !v.next ? 'Enter a new password' : !PASSWORD_RULES.every((r) => r.test(v.next)) ? 'Your password doesn’t meet every rule below' : v.next === v.current ? 'Choose a password different from the current one' : undefined,
    confirm: !v.confirm ? 'Enter the new password again' : v.confirm !== v.next ? 'The passwords don’t match' : undefined,
  }));
  const save = () => {
    if (!form.validate()) return;
    if (form.values.current !== getDb().account.password) { form.fail('current', 'Current password is incorrect'); return; }
    run(() => {
      const at = new Date().toISOString();
      mutate((d) => { d.account = { ...d.account, password: form.values.next, passwordChangedAt: at, updatedAt: at }; });
      addActivity({ module: MOD, recordId: 'me', action: 'updated', text: 'changed their password', changes: [{ field: 'Password', to: 'Changed' }] });
      toast.success('Password changed', 'Use the new password the next time you sign in.');
      nav(`${P.account}?tab=security`);
    });
  };
  return (
    <FormPage title="Change Password" crumbs={crumbs([{ label: 'Change Password' }])} backTo={`${P.account}?tab=security`} dirty={form.dirty} saving={saving} onSave={save}>
      <L.FormSection icon="info" title="Password">
        <Grid>
          <F form={form} name="current" label="Current Password" required><L.PasswordInput placeholder="Enter your current password" autoComplete="current-password" /></F>
          <F form={form} name="next" label="New Password" required><L.PasswordInput strength rules={PASSWORD_RULES} placeholder="Enter a new password" autoComplete="new-password" /></F>
          <F form={form} name="confirm" label="Confirm New Password" required><L.PasswordInput placeholder="Enter the new password again" autoComplete="new-password" /></F>
        </Grid>
      </L.FormSection>
    </FormPage>
  );
}

function MyActivity() {
  const db = useDb();
  return <ActivityPage title="My Activity" crumbs={crumbs([{ label: 'My Activity' }])} entries={db.activity.filter((a) => a.user === db.account.name)} />;
}

export const accountRoutes = [
  { path: P.account, element: <AccountPage /> },
  { path: `${P.account}/edit`, element: <ProfileForm /> },
  { path: `${P.account}/password`, element: <PasswordForm /> },
  { path: `${P.account}/activity`, element: <MyActivity /> },
];
