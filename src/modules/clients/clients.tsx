import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { L, toast } from '../../ds';
import { diff, getDb, mutate, notify, useDb } from '../../store/db';
import type { Client, DB } from '../../store/types';
import { P } from '../../app/nav';
import { CURRENT_USER, INDUSTRIES, PLATFORM_DOMAIN, SHIPMENT_MODES } from '../../store/constants';
import { brokenIn, catalogFor, moduleLabel, type ModuleDef } from '../../store/modules';
import { issueToken } from '../../store/seedClients';
import { ActivityPage, DetailPage, DetailsGrid, ExportButton, FormPage, HOME, ListPage, auditItems, statusCell, useSaving, type RowAction } from '../../engine/pages';
import { EMAIL, F, Grid, PkPhone, ReadOnlyF, Spacer, StatusF, fmtPhone, phoneErr, req, useForm } from '../../engine/form';
import { ConfirmDialog, StatusConfirm } from '../../engine/Confirm';
import { addActivity, meta } from '../../engine/records';
import { fmtDate, fmtDateTime } from '../../lib/format';
import { NotFound } from '../common';
import { countryOptions } from '../masterdata';
import { ModuleMatrix } from './matrix';
import { applyModules } from './clientTypes';

const TITLE = 'Clients';
const MOD = 'clients';
const crumbs = (extra: { label: string; href?: string }[] = []) => [HOME, { label: TITLE, href: P.clients }, ...extra];
const TYPE_NAME: Record<string, string> = { EX: 'Exporter', CA: 'Clearing Agent', IM: 'Importer', TR: 'Trader' };
const typeTag = (t: string) => <L.Tag label={TYPE_NAME[t]} variant="outline" color={t === 'EX' ? 'teal' : t === 'CA' ? 'blue' : 'purple'} />;
export const url = (sub: string) => `${sub}.${PLATFORM_DOMAIN}`;
const LIVE_WARNING = 'Warning: Disassociating this active module will immediately restrict workspace access and hide associated capabilities for this tenant. Existing records will be safely retained.';

export const isExpired = (c: Client) => c.activation === 'pending' && !!c.token && new Date(c.token.expiresAt).getTime() < Date.now();
export function activationOf(c: Client) {
  if (c.activation === 'active') return { id: 'active', label: 'Activated', tag: <L.StatusBadge status="active" label="Activated" tone="success" /> };
  if (isExpired(c)) return { id: 'expired', label: 'Link expired', tag: <L.StatusBadge status="overdue" label="Link expired" tone="danger" /> };
  return { id: 'pending', label: 'Pending Activation', tag: <L.StatusBadge status="pending" label="Pending Activation" tone="warning" /> };
}
const hoursLeft = (c: Client) => (c.token ? Math.max(0, Math.round((new Date(c.token.expiresAt).getTime() - Date.now()) / 3600_000)) : 0);

/* ================= Shared actions ================= */
export function resendLink(c: Client) {
  const token = issueToken();
  mutate((d) => { d.clients = d.clients.map((x) => (x.id === c.id ? { ...x, token, updatedAt: token.issuedAt, updatedBy: CURRENT_USER.name } : x)); });
  addActivity({ module: MOD, recordId: c.id, action: 'email', text: `resent the activation link to ${c.adminEmail}`, changes: [{ field: 'Activation link', from: c.token ? `expires ${fmtDateTime(c.token.expiresAt)}` : undefined, to: `new link, expires ${fmtDateTime(token.expiresAt)}` }] });
  toast.success('Activation link has been resent to the Client Admin.', `${c.adminEmail} · valid for 48 hours. Earlier links no longer work.`);
}

function useClientActions() {
  const nav = useNavigate();
  const [toggle, setToggle] = useState<Client | null>(null);
  const run = (c: Client, a: string) => {
    if (a === 'view') nav(`${P.clients}/${c.id}`);
    if (a === 'edit') nav(`${P.clients}/${c.id}/edit`);
    if (a === 'perm') nav(`${P.clients}/${c.id}/permissions`);
    if (a === 'resend') resendLink(c);
    if (a === 'link' && c.token) window.open(`/activate/${c.token.value}`, '_blank');
    if (a === 'toggle') setToggle(c);
  };
  const el = (
    <StatusConfirm
      open={!!toggle}
      activate={toggle?.status === 'inactive'}
      name={toggle?.name || ''}
      consequence={toggle ? `User logins across the ${toggle.name} workspace (${url(toggle.subdomain)}) will be blocked. All of its data is kept.` : ''}
      onCancel={() => setToggle(null)}
      onConfirm={() => {
        const c = toggle!;
        const to = c.status === 'active' ? 'inactive' : 'active';
        mutate((d) => { d.clients = d.clients.map((x) => (x.id === c.id ? { ...x, status: to, ...meta.touch() } : x)); });
        addActivity({ module: MOD, recordId: c.id, action: to === 'active' ? 'enabled' : 'disabled', text: `${to === 'active' ? 'activated' : 'deactivated'} ${c.name}`, changes: [{ field: 'Tenant Status', from: to === 'active' ? 'Inactive' : 'Active', to: to === 'active' ? 'Active' : 'Inactive' }] });
        if (to === 'inactive') toast.success('Tenant workspace deactivated. User logins are now blocked.', c.name);
        else toast.success('Tenant workspace activated', `${c.name} users can sign in again.`);
        setToggle(null);
      }}
    />
  );
  const actionsFor = (c: Client): RowAction[] => [
    { id: 'view', label: 'View', icon: 'visibility' },
    { id: 'edit', label: 'Edit', icon: 'edit' },
    { id: 'perm', label: 'Permissions', icon: 'key' },
    ...(c.activation === 'pending' ? [{ id: 'resend', label: 'Resend Activation Link', icon: 'send' }] : []),
    { id: 'sep', label: '', separator: true },
    c.status === 'active' ? { id: 'toggle', label: 'Deactivate', icon: 'block', danger: true } : { id: 'toggle', label: 'Activate', icon: 'toggle_on' },
  ];
  return { run, el, actionsFor };
}

/* ================= List ================= */
function ClientList() {
  const db = useDb();
  const nav = useNavigate();
  const ca = useClientActions();
  const rows = db.clients.map((c) => ({
    id: c.id, status: c.status, name: c.name, type: c.clientType, typeName: TYPE_NAME[c.clientType], sub: url(c.subdomain), plan: c.plan,
    activation: activationOf(c).id, activationLabel: activationOf(c).label, industries: c.industries, admin: c.adminEmail, rec: c,
  }));
  type Row = (typeof rows)[number];
  return (
    <>
      <ListPage
        title={TITLE}
        crumbs={crumbs()}
        info="Tenant organizations: onboarding, sub-domains, subscription cycle, activation links and module access per workspace."
        loadingKey="clients"
        activityHref={`${P.clients}/activity`}
        actions={[
          <ExportButton key="ex" fileName="clients" headers={['Client name', 'Client type', 'Sub-domain', 'Subscription plan', 'Activation status', 'Tenant status', 'Client Admin email']}
            rows={() => rows.map((r) => [r.name, r.typeName, r.sub, r.plan, r.activationLabel, r.status === 'active' ? 'Active' : 'Inactive', r.admin])} />,
          <L.Button key="add" variant="primary" icon="add" label="Add Client" onClick={() => nav(`${P.clients}/new`)} />,
        ]}
        table={{
          rows,
          tabs: [
            { id: 'all', label: 'All', count: rows.length },
            { id: 'active', label: 'Active', count: rows.filter((r) => r.status === 'active').length, filter: (r: Row) => r.status === 'active' },
            { id: 'inactive', label: 'Inactive', count: rows.filter((r) => r.status === 'inactive').length, filter: (r: Row) => r.status === 'inactive' },
            { id: 'pending', label: 'Pending Activation', count: rows.filter((r) => r.activation !== 'active').length, filter: (r: Row) => r.activation !== 'active' },
          ],
          searchPlaceholder: 'Search client, sub-domain or admin email',
          filters: [
            { id: 'type', label: 'Client Type', options: Object.entries(TYPE_NAME).map(([value, label]) => ({ value, label })) },
            { id: 'plan', label: 'Subscription Plan', options: [{ value: 'Monthly', label: 'Monthly' }, { value: 'Yearly', label: 'Yearly' }] },
            { id: 'activation', label: 'Activation Status', options: [{ value: 'active', label: 'Activated' }, { value: 'pending', label: 'Pending Activation' }, { value: 'expired', label: 'Link expired' }] },
            { id: 'industries', label: 'Industry', options: INDUSTRIES.map((i) => ({ value: i, label: i })), accessor: (r: Row) => r.industries },
          ],
          columns: [
            { id: 'name', label: 'Client Name', type: 'link', priority: 'high', sticky: 'start', minWidth: 220, locked: true, href: (r: Row) => `${P.clients}/${r.id}` },
            { id: 'type', label: 'Client Type', priority: 'high', render: (r: Row) => typeTag(r.type) },
            { id: 'sub', label: 'Sub-domain', priority: 'medium', minWidth: 200 },
            { id: 'plan', label: 'Subscription Plan', priority: 'medium' },
            { id: 'activation', label: 'Activation Status', priority: 'high', render: (r: Row) => activationOf(r.rec).tag },
            { id: 'status', label: 'Tenant Status', priority: 'high', sticky: 'end', width: 170, locked: true, render: statusCell<Row>((r) => ({ status: r.status }), (r) => ca.actionsFor(r.rec), (r, a) => ca.run(r.rec, a)) },
          ],
        }}
        empty={{ icon: 'groups', title: 'No clients yet', description: 'Onboard an Exporter or Clearing Agent to provision their workspace.', actionLabel: 'Add Client', onAction: () => nav(`${P.clients}/new`) }}
      />
      {ca.el}
    </>
  );
}

/* ================= Add / Edit ================= */
type CForm = {
  name: string; clientType: string; subdomain: string; industries: string[]; shipmentModes: string[];
  countryId: string; cityId: string; address: string; ntn: string; stn: string; chal: string;
  currency: string; plan: string; adminName: string; adminEmail: string; adminPhone: string; status: string;
};
const LABELS: Record<string, string> = {
  name: 'Organization Name', clientType: 'Client Type', industries: 'Industry / Commodity', shipmentModes: 'Shipment Deal In', countryId: 'Country', cityId: 'City', address: 'Business Address',
  ntn: 'NTN', stn: 'STN', chal: 'CHAL Number', currency: 'Billing Currency', plan: 'Subscription Plan', adminName: 'Admin Full Name', adminEmail: 'Admin Email Address', adminPhone: 'Admin Contact Number', status: 'Tenant Status',
};
const RESERVED = ['admin', 'www', 'api', 'app', 'mail', 'levoadmin', 'support'];
const SUB = /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/;
const TAX = /^[A-Za-z0-9-]{5,20}$/;
const slug = (s: string) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/, '');

function ClientForm() {
  const { id } = useParams();
  const db = useDb();
  const nav = useNavigate();
  const ex = id ? db.clients.find((c) => c.id === id) : undefined;
  const { saving, run } = useSaving();
  const [subTouched, setSubTouched] = useState(!!ex);
  const emailLocked = !!ex && ex.activation === 'active';
  const form = useForm<CForm>(
    ex
      ? { name: ex.name, clientType: ex.clientType, subdomain: ex.subdomain, industries: ex.industries, shipmentModes: ex.shipmentModes, countryId: ex.countryId, cityId: ex.cityId, address: ex.address, ntn: ex.ntn, stn: ex.stn, chal: ex.chal, currency: ex.currency, plan: ex.plan, adminName: ex.adminName, adminEmail: ex.adminEmail, adminPhone: ex.adminPhone, status: ex.status }
      : { name: '', clientType: '', subdomain: '', industries: [], shipmentModes: [], countryId: 'pk', cityId: '', address: '', ntn: '', stn: '', chal: '', currency: 'PKR', plan: '', adminName: '', adminEmail: '', adminPhone: '', status: 'active' },
    (v) => {
      const d = getDb();
      const others = d.clients.filter((c) => c.id !== ex?.id);
      const nm = v.name.trim();
      return {
        name: !nm ? 'Enter a valid organization name.' : nm.length < 2 || nm.length > 100 || !/^[A-Za-z0-9][A-Za-z0-9 .,&'()-]*$/.test(nm) ? 'Enter a valid organization name.' : others.some((c) => c.name.trim().toLowerCase() === nm.toLowerCase()) ? 'An organization with this name is already registered.' : undefined,
        clientType: req(v.clientType, 'Select a valid Client Type.'),
        subdomain: ex ? undefined : !v.subdomain || !SUB.test(v.subdomain) || v.subdomain.includes('--') || RESERVED.includes(v.subdomain) || others.some((c) => c.subdomain === v.subdomain) ? 'Sub-domain is invalid or already in use.' : undefined,
        industries: req(v.industries, 'Select at least one industry/commodity.'),
        shipmentModes: req(v.shipmentModes, 'Select at least one shipment mode.'),
        countryId: req(v.countryId, 'Select operating country.'),
        cityId: v.cityId && d.cities.some((c) => c.id === v.cityId && c.countryId === v.countryId) ? undefined : 'Select operating city.',
        address: v.address.length > 250 ? 'Address cannot exceed 250 characters.' : undefined,
        ntn: v.countryId === 'pk' && !v.ntn.trim() ? 'Enter a valid NTN.' : v.ntn.trim() && !TAX.test(v.ntn.trim()) ? 'Enter a valid NTN.' : undefined,
        stn: v.stn.trim() && !TAX.test(v.stn.trim()) ? 'Enter a valid STN format.' : undefined,
        chal: v.clientType === 'CA' && !v.chal.trim() ? 'CHAL Number is required for Clearing Agents.' : v.chal.trim() && !TAX.test(v.chal.trim()) ? 'Enter a valid CHAL Number.' : undefined,
        currency: req(v.currency, 'Select operating currency.'),
        plan: v.plan === 'Monthly' || v.plan === 'Yearly' ? undefined : 'Select a valid subscription plan (Monthly or Yearly).',
        adminName: !v.adminName.trim() || v.adminName.trim().length < 2 || v.adminName.trim().length > 80 || !/^[A-Za-z][A-Za-z .'-]*$/.test(v.adminName.trim()) ? 'Enter Client Admin full name.' : undefined,
        adminEmail: emailLocked ? undefined : !EMAIL.test(v.adminEmail.trim()) ? 'Enter a valid email address, for example admin@client.com' : others.some((c) => c.adminEmail.toLowerCase() === v.adminEmail.trim().toLowerCase()) ? 'Admin email already registered in system (must be unique even for sister entities).' : undefined,
        adminPhone: req(v.adminPhone, 'Enter a valid contact number.') || (phoneErr(v.adminPhone) ? 'Enter a valid contact number.' : undefined),
      };
    },
  );
  if (id && !ex) return <NotFound module={TITLE} href={P.clients} />;
  const v = form.values;
  const template = db.clientTypes.find((t) => t.id === v.clientType);
  const cities = db.cities.filter((c) => c.countryId === v.countryId && (c.status === 'active' || c.id === v.cityId));
  const typeHint = !v.clientType ? 'Sets the starting module package'
    : template && !template.phase1 ? `${template.name} workspace features are deferred to future releases. The client is created without modules.`
      : template ? `Starts with the ${template.modules.length} ${template.name} template modules` : undefined;

  const save = () => {
    if (!form.validate()) return;
    run(() => {
      const data = {
        name: v.name.trim(), industries: INDUSTRIES.filter((i) => v.industries.includes(i)), shipmentModes: SHIPMENT_MODES.filter((s) => v.shipmentModes.includes(s)),
        countryId: v.countryId, cityId: v.cityId, address: v.address.trim(), ntn: v.ntn.trim(), stn: v.stn.trim(), chal: v.clientType === 'CA' ? v.chal.trim() : v.chal.trim(),
        currency: v.currency, plan: v.plan as Client['plan'], adminName: v.adminName.trim(), adminEmail: emailLocked ? ex!.adminEmail : v.adminEmail.trim().toLowerCase(), adminPhone: v.adminPhone.trim(), status: v.status as Client['status'],
      };
      if (ex) {
        const emailChanged = data.adminEmail !== ex.adminEmail;
        const rec: Client = { ...ex, ...data, ...(emailChanged ? { token: issueToken() } : {}), ...meta.touch() };
        mutate((d) => { d.clients = d.clients.map((c) => (c.id === ex.id ? rec : c)); });
        const db2 = getDb();
        const fmt = (k: string, x: unknown) => (k === 'countryId' ? db2.countries.find((c) => c.id === x)?.name || '' : k === 'cityId' ? db2.cities.find((c) => c.id === x)?.name || '' : k === 'status' ? (x === 'active' ? 'Active' : 'Inactive') : k === 'adminPhone' ? fmtPhone(String(x || '')) : k === 'clientType' ? TYPE_NAME[String(x)] : Array.isArray(x) ? x.join(', ') : String(x ?? ''));
        const changes = diff(ex as unknown as Record<string, unknown>, rec as unknown as Record<string, unknown>, LABELS, fmt);
        if (changes.length) addActivity({ module: MOD, recordId: rec.id, action: 'updated', text: `updated ${rec.name}`, changes });
        if (emailChanged) addActivity({ module: MOD, recordId: rec.id, action: 'email', text: `sent a new activation link to ${rec.adminEmail}; the link sent to ${ex.adminEmail} no longer works` });
        toast.success('Changes saved', emailChanged ? `A new activation link was sent to ${rec.adminEmail}.` : rec.name);
        nav(`${P.clients}/${rec.id}`);
      } else {
        const tmpl = getDb().clientTypes.find((t) => t.id === v.clientType)!;
        const rec: Client = {
          ...meta.create(), ...data, clientType: v.clientType as Client['clientType'], subdomain: v.subdomain,
          activation: 'pending', token: issueToken(), modules: [...tmpl.modules], records: {}, revoked: {},
        };
        mutate((d: DB) => { d.clients = [rec, ...d.clients]; });
        addActivity({ module: MOD, recordId: rec.id, action: 'created', text: `onboarded ${rec.name} (${TYPE_NAME[rec.clientType]}) with ${rec.modules.length} modules from the ${tmpl.name} template` });
        addActivity({ module: MOD, recordId: rec.id, action: 'email', text: `sent the activation link to ${rec.adminEmail}` });
        notify({ module: 'clients', moduleLabel: TITLE, icon: 'group_add', message: `${rec.name} was onboarded. Waiting for ${rec.adminName} to activate ${url(rec.subdomain)}.`, href: `${P.clients}/${rec.id}` });
        toast.success('Client added', `Workspace ${url(rec.subdomain)} is provisioned. The activation link was sent to ${rec.adminEmail} and expires in 48 hours.`);
        nav(`${P.clients}/${rec.id}`);
      }
    }, 900);
  };

  const title = ex ? 'Edit Client' : 'Add Client';
  return (
    <FormPage title={title} crumbs={crumbs(ex ? [{ label: ex.name, href: `${P.clients}/${ex.id}` }, { label: 'Edit' }] : [{ label: title }])} backTo={ex ? `${P.clients}/${ex.id}` : P.clients} dirty={form.dirty} saving={saving} onSave={save}>
      <L.FormSection icon="company" title="Organization Profile">
        <Grid>
          <div className="ca-field" onBlur={() => form.touch('name')}>
            <L.Field label="Client / Organization Name" required error={form.errors.name}>
              <L.TextInput id="f-name" value={v.name} placeholder="e.g. Mukhi Exports" onChange={(x: string) => form.setMany({ name: x, ...(!subTouched && !ex ? { subdomain: slug(x) } : {}) })} />
            </L.Field>
          </div>
          {ex ? <ReadOnlyF label="Client Type" value={TYPE_NAME[ex.clientType]} hint="Fixed after onboarding" />
            : <F form={form} name="clientType" label="Client Type" required hint={typeHint}><L.SelectInput placeholder="Select client type" options={db.clientTypes.map((t) => ({ value: t.id, label: t.phase1 ? t.name : `${t.name} (future release)` }))} /></F>}
          {ex ? <ReadOnlyF label="Sub-domain / Workspace URL" value={url(ex.subdomain)} hint="Read-only after creation" />
            : (
              <div className="ca-field" onBlur={() => form.touch('subdomain')}>
                <L.Field label="Sub-domain / Workspace URL" required error={form.errors.subdomain} hint={form.errors.subdomain ? undefined : v.subdomain ? `Workspace URL: ${url(v.subdomain)}` : 'Lowercase letters, numbers and hyphens, 3–30 characters'}>
                  <L.TextInput id="f-subdomain" value={v.subdomain} placeholder="e.g. mukhi" onChange={(x: string) => { setSubTouched(true); form.set('subdomain')(x.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30)); }} />
                </L.Field>
              </div>
            )}
        </Grid>
        <Grid>
          <StatusF form={form} label="Tenant Status" />
          <Spacer />
          <Spacer />
        </Grid>
      </L.FormSection>

      <L.FormSection icon="inventory" title="Operational Scope">
        <Grid>
          <F form={form} name="industries" label="Industry / Commodity" required><L.MultiSelect options={INDUSTRIES.map((i) => ({ value: i, label: i }))} placeholder="Select industries" /></F>
          <F form={form} name="shipmentModes" label="Shipment Deal In" required><L.MultiSelect options={SHIPMENT_MODES.map((i) => ({ value: i, label: i }))} placeholder="Select shipment modes" /></F>
          <Spacer />
        </Grid>
      </L.FormSection>

      <L.FormSection icon="location" title="Location & Address">
        <Grid>
          <div className="ca-field" onBlur={() => form.touch('countryId')}>
            <L.Field label="Country" required error={form.errors.countryId}>
              <L.Combobox id="f-countryId" options={countryOptions(db)} value={v.countryId} placeholder="Select country"
                onChange={(cid: string) => form.setMany({ countryId: cid || '', cityId: db.cities.some((c) => c.id === v.cityId && c.countryId === cid) ? v.cityId : '' })} />
            </L.Field>
          </div>
          <F form={form} name="cityId" label="City" required hint={v.countryId && !cities.length ? 'No active cities in this country. Add one under Master Data › Cities.' : undefined}>
            <L.SelectInput options={cities.map((c) => ({ value: c.id, label: c.name }))} placeholder={v.countryId ? 'Select city' : 'Select a country first'} disabled={!v.countryId} />
          </F>
          <F form={form} name="address" label="Business Address" qualifier="(optional)" hint={`${v.address.length}/250`}><L.TextArea rows={2} placeholder="Street, area, city" /></F>
        </Grid>
      </L.FormSection>

      <L.FormSection icon="document" title="Statutory & Regulatory">
        <Grid>
          <F form={form} name="ntn" label="NTN (National Tax Number)" required={v.countryId === 'pk'} qualifier={v.countryId === 'pk' ? undefined : '(optional)'} hint={v.countryId === 'pk' ? 'Required for Pakistan-based entities' : undefined}><L.TextInput placeholder="e.g. 4271935-6" /></F>
          <F form={form} name="stn" label="STN (Sales Tax Number)" qualifier="(optional)"><L.TextInput placeholder="e.g. 17-00-4271-935-11" /></F>
          <F form={form} name="chal" label="CHAL Number" required={v.clientType === 'CA'} qualifier={v.clientType === 'CA' ? undefined : '(optional)'} hint="Customs House Agent Licence; required for Clearing Agents"><L.TextInput placeholder="e.g. CHAL-KHI-0457" /></F>
        </Grid>
      </L.FormSection>

      <L.FormSection icon="payments" title="Billing">
        <Grid>
          <F form={form} name="currency" label="Billing Currency" required><L.SelectInput options={['PKR', 'USD']} /></F>
          <F form={form} name="plan" label="Subscription Plan" required hint="Fixed subscription cycles only"><L.SelectInput placeholder="Select plan" options={['Monthly', 'Yearly']} /></F>
          <Spacer />
        </Grid>
      </L.FormSection>

      <L.FormSection icon="person" title="Client Admin">
        <Grid>
          <F form={form} name="adminName" label="Admin Full Name" required><L.TextInput placeholder="e.g. Imran Mukhi" /></F>
          {emailLocked ? <ReadOnlyF label="Admin Email Address" value={ex!.adminEmail} hint="Locked once the Client Admin activated the workspace" />
            : <F form={form} name="adminEmail" label="Admin Email Address" required hint={ex ? 'Changing it sends a new activation link' : 'Must be unique across all clients'}><L.TextInput type="email" icon="mail" placeholder="admin@client.com" /></F>}
          <F form={form} name="adminPhone" label="Admin Contact Number" required><PkPhone placeholder="3XX XXXXXXX" /></F>
        </Grid>
      </L.FormSection>
    </FormPage>
  );
}

/* ================= Module meta (records / retained) ================= */
function moduleMeta(c: Client, templateMods: string[], current: string[]) {
  return (m: ModuleDef) => {
    const rev = c.revoked[m.id];
    const on = current.includes(m.id);
    const recs = c.records[m.id] || 0;
    const custom = on !== templateMods.includes(m.id);
    const tag = custom ? <L.Tag label={on ? 'Added for this client' : 'Removed for this client'} variant="outline" color="purple" /> : null;
    if (rev && !on) return <span className="adm-meta-retained">Access removed {fmtDate(rev.at)}<small>{rev.records.toLocaleString()} records retained</small>{tag}</span>;
    if (rev && on) return <span className="adm-meta-retained">Will be restored<small>{rev.records.toLocaleString()} records come back</small></span>;
    if (on && recs) return <span>{recs.toLocaleString()} records · live {tag}</span>;
    return <span className="adm-meta-muted">{on ? 'No records yet' : '—'} {tag}</span>;
  };
}

/* ================= Detail ================= */
function ClientPage() {
  const { id } = useParams();
  const db = useDb();
  const nav = useNavigate();
  const ca = useClientActions();
  const c = db.clients.find((x) => x.id === id);
  if (!c) return <NotFound module={TITLE} href={P.clients} />;
  const t = db.clientTypes.find((x) => x.id === c.clientType)!;
  const cat = catalogFor(c.clientType, db.released);
  const act = activationOf(c);
  const country = db.countries.find((x) => x.id === c.countryId);
  const city = db.cities.find((x) => x.id === c.cityId);
  const revokedCount = Object.keys(c.revoked).filter((m) => !c.modules.includes(m)).length;
  return (
    <DetailPage
      title={c.name}
      crumbs={crumbs([{ label: c.name }])}
      status={<span className="adm-status-row"><L.StatusBadge status={c.status} />{act.tag}</span>}
      actions={[
        c.status === 'active'
          ? <L.Button key="tg" variant="danger-soft" icon="block" label="Deactivate" onClick={() => ca.run(c, 'toggle')} />
          : <L.Button key="tg" variant="success-soft" icon="toggle_on" label="Activate" onClick={() => ca.run(c, 'toggle')} />,
        <L.Button key="ac" icon="history" label="Activity" onClick={() => nav(`${P.clients}/${c.id}/activity`)} />,
        <L.Button key="pm" icon="key" label="Permissions" onClick={() => nav(`${P.clients}/${c.id}/permissions`)} />,
        <L.Button key="ed" variant="primary" icon="edit" label="Edit" onClick={() => nav(`${P.clients}/${c.id}/edit`)} />,
      ]}
      overflow={c.activation === 'pending' ? [
        { id: 'resend', label: 'Resend Activation Link', icon: 'send' },
        { id: 'link', label: 'Open activation link (demo)', icon: 'open_in_full', description: 'What the Client Admin sees' },
      ] : undefined}
      onOverflowSelect={(a: string) => ca.run(c, a)}
      tabs={[
        {
          id: 'details', label: 'Client Details',
          content: <DetailsGrid items={[
            { label: 'Organization Name', value: c.name },
            { label: 'Client Type', value: typeTag(c.clientType) },
            { label: 'Workspace URL', value: url(c.subdomain) },
            { label: 'Tenant Status', value: <L.StatusBadge status={c.status} /> },
            { label: 'Industry / Commodity', value: <L.TagList items={c.industries.map((i) => ({ label: i, variant: 'outline' as const, color: 'teal' as const }))} />, span: 2 },
            { label: 'Shipment Deal In', value: <L.TagList items={c.shipmentModes} />, span: 2 },
            { label: 'Country', value: country?.name, flag: country?.code },
            { label: 'City', value: city?.name },
            { label: 'Business Address', value: c.address, span: 2 },
            { label: 'NTN', value: c.ntn },
            { label: 'STN', value: c.stn },
            { label: 'CHAL Number', value: c.chal },
            { label: 'Billing Currency', value: c.currency },
            { label: 'Subscription Plan', value: c.plan },
            { label: 'Modules', value: `${c.modules.length} of ${cat.length}${revokedCount ? ` · ${revokedCount} removed with records retained` : ''}` },
            ...auditItems(c),
          ]} />,
        },
        {
          id: 'admin', label: 'Client Admin',
          actions: c.activation === 'pending' ? [{ icon: 'send', label: 'Resend Activation Link', onClick: () => resendLink(c) }] : undefined,
          content: <DetailsGrid items={[
            { label: 'Admin Full Name', value: c.adminName },
            { label: 'Admin Email Address', value: c.adminEmail },
            { label: 'Admin Contact Number', value: fmtPhone(c.adminPhone) },
            { label: 'Activation Status', value: act.tag },
            ...(c.activation === 'active'
              ? [{ label: 'Activated On', value: fmtDateTime(c.activatedAt) }]
              : [
                { label: 'Link Sent', value: fmtDateTime(c.token?.issuedAt) },
                { label: 'Link Expires', value: c.token ? `${fmtDateTime(c.token.expiresAt)}${isExpired(c) ? ' · expired' : ` · ${hoursLeft(c)} h left`}` : '—' },
                { label: 'Link Validity', value: '48 hours from sending' },
              ]),
          ]} />,
        },
        {
          id: 'modules', label: 'Modules', count: c.modules.length,
          actions: t.phase1 ? [{ icon: 'key', label: 'Manage Permissions', onClick: () => nav(`${P.clients}/${c.id}/permissions`) }] : undefined,
          content: t.phase1
            ? <ModuleMatrix catalog={cat} value={c.modules} readOnly meta={moduleMeta(c, t.modules, c.modules)} metaLabel="Records" />
            : <section className="lt-card ca-placeholder"><L.EmptyState icon="apps" title="No workspace modules" description={`${t.name} workspace features are deferred to future releases.`} /></section>,
        },
      ]}
    >
      {ca.el}
    </DetailPage>
  );
}

/* ================= Permissions (tenant module entitlements) ================= */
function PermissionsPage() {
  const { id } = useParams();
  const db = useDb();
  const nav = useNavigate();
  const c = db.clients.find((x) => x.id === id);
  const [mods, setMods] = useState<string[]>(c?.modules || []);
  const [auto, setAuto] = useState<string[]>([]);
  const [err, setErr] = useState<string | undefined>();
  const [warn, setWarn] = useState(false);
  const { saving, run } = useSaving();
  if (!c) return <NotFound module={TITLE} href={P.clients} />;
  const t = db.clientTypes.find((x) => x.id === c.clientType)!;
  const cat = catalogFor(c.clientType, db.released);
  const removed = c.modules.filter((m) => !mods.includes(m));
  const added = mods.filter((m) => !c.modules.includes(m));
  const liveRemoved = removed.filter((m) => (c.records[m] || 0) > 0);
  const dirty = removed.length + added.length > 0;

  const commit = () => {
    setWarn(false);
    run(() => {
      const r = applyModules(getDb().clients.find((x) => x.id === c.id)!, mods);
      mutate((d) => { d.clients = d.clients.map((x) => (x.id === c.id ? r.client : x)); });
      addActivity({ module: MOD, recordId: c.id, action: 'updated', text: `changed module permissions for ${c.name}`, changes: r.changes });
      const parts = [
        r.added.length ? `${r.added.length} associated` : '',
        r.removed.length ? `${r.removed.length} disassociated` : '',
        r.restored.length ? `${r.restored.reduce((s, x) => s + x.records, 0).toLocaleString()} records restored` : '',
      ].filter(Boolean).join(' · ');
      toast.success('Permissions saved', `${c.name}: ${parts}. The ${t.name} template is unchanged.`);
      nav(`${P.clients}/${c.id}?tab=modules`);
    });
  };
  const save = () => {
    if (!mods.length && t.phase1) { setErr('At least one module must be selected.'); return; }
    const broken = brokenIn(mods);
    if (broken.length) { setErr(`Select the prerequisites for ${broken.map(moduleLabel).join(', ')} first.`); return; }
    setErr(undefined);
    if (!dirty) { toast.info('No changes to save', `${c.name}’s modules are unchanged.`); return; }
    if (liveRemoved.length) { setWarn(true); return; }
    commit();
  };

  return (
    <FormPage
      title="Permissions"
      status={<span className="adm-status-row">{typeTag(c.clientType)}</span>}
      crumbs={crumbs([{ label: c.name, href: `${P.clients}/${c.id}` }, { label: 'Permissions' }])}
      backTo={`${P.clients}/${c.id}`}
      dirty={dirty}
      saving={saving}
      onSave={save}
      overlays={
        <ConfirmDialog
          open={warn}
          tone="danger"
          title={`Disassociate ${liveRemoved.length} live module${liveRemoved.length === 1 ? '' : 's'}?`}
          description={<div>
            <p>{LIVE_WARNING}</p>
            <ul className="adm-list-plain">{liveRemoved.map((m) => <li key={m}><b>{moduleLabel(m)}</b> · {(c.records[m] || 0).toLocaleString()} records retained</li>)}</ul>
            <p>Re-associating a module later brings back every record created up to now.</p>
          </div>}
          confirmLabel="Disassociate & Save"
          confirmIcon="block"
          onCancel={() => setWarn(false)}
          onConfirm={commit}
        />
      }
    >
      <L.FormSection icon="company" title="Client">
        <Grid>
          <ReadOnlyF label="Client Name" value={c.name} />
          <ReadOnlyF label="Workspace URL" value={url(c.subdomain)} />
          <ReadOnlyF label="Client Type Template" value={`${t.name} · ${t.modules.length} modules`} hint="Changes here affect this client only" />
        </Grid>
      </L.FormSection>
      <L.FormSection icon="inventory" title="Workspace Modules" count={mods.length}>
        {t.phase1 ? (
          <div>
            <ModuleMatrix catalog={cat} value={mods} onChange={(n) => { setMods(n); setErr(undefined); }} auto={auto} onAuto={setAuto} invalid={!!err}
              meta={moduleMeta(c, t.modules, mods)} metaLabel="Records"
              footnote="Disassociating hides a module from this workspace and its role permissions. Records stay in the database and return if the module is associated again." />
            {err ? <p className="ca-perm-msg"><L.Icon name="error" size={16} />{err}</p> : null}
          </div>
        ) : (
          <L.EmptyState icon="apps" title="No workspace modules" description={`${t.name} workspace features are deferred to future releases.`} compact />
        )}
      </L.FormSection>
    </FormPage>
  );
}

function ModuleActivity() {
  const db = useDb();
  return <ActivityPage title="Activity" crumbs={crumbs([{ label: 'Activity' }])} entries={db.activity.filter((a) => a.module === MOD)} />;
}
function RecordActivity() {
  const { id } = useParams();
  const db = useDb();
  const c = db.clients.find((x) => x.id === id);
  if (!c) return <NotFound module={TITLE} href={P.clients} />;
  return <ActivityPage title="Activity" crumbs={crumbs([{ label: c.name, href: `${P.clients}/${c.id}` }, { label: 'Activity' }])} entries={db.activity.filter((a) => a.module === MOD && a.recordId === c.id)} />;
}

export const clientRoutes = [
  { path: P.clients, element: <ClientList /> },
  { path: `${P.clients}/new`, element: <ClientForm /> },
  { path: `${P.clients}/activity`, element: <ModuleActivity /> },
  { path: `${P.clients}/:id`, element: <ClientPage /> },
  { path: `${P.clients}/:id/edit`, element: <ClientForm key="edit" /> },
  { path: `${P.clients}/:id/permissions`, element: <PermissionsPage /> },
  { path: `${P.clients}/:id/activity`, element: <RecordActivity /> },
];
