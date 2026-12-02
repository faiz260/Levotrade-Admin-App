import type { Activity, Client, ClientTypeRec, Notification } from './types';
import { MODULES } from './modules';

const ADMIN = 'Bilal Hassan';
const OTHER = 'Sana Iqbal';
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const daysAgo = (d: number, h = 11) => { const t = new Date(); t.setDate(t.getDate() - d); t.setHours(h, 0, 0, 0); return t.toISOString(); };
const plus48 = (iso: string) => new Date(new Date(iso).getTime() + 48 * 3600_000).toISOString();
export const newToken = () => Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 8)).join('');
export const issueToken = (at = new Date().toISOString()) => ({ value: newToken(), issuedAt: at, expiresAt: plus48(at) });

const released = (t: 'EX' | 'CA') => MODULES.filter((m) => m.type === t && !m.unreleased).map((m) => m.id);

/** Deterministic record counts per module, so live modules show realistic numbers. */
function recordsFor(mods: string[], seed: number) {
  const r: Record<string, number> = {};
  mods.forEach((m, i) => {
    const n = ((seed * 37 + i * 53) % 400) + 5;
    r[m] = /users|roles|workspace/.test(m) ? (seed % 6) + 3 : /activity/.test(m) ? n * 4 : n;
  });
  return r;
}

export function buildClientSeed() {
  const EX = released('EX');
  const CA = released('CA');
  const clientTypes: ClientTypeRec[] = [
    { id: 'EX', name: 'Exporter', phase1: true, modules: EX, description: 'Export houses: products, stock, trade documents, shipments and remittances.', updatedAt: daysAgo(40), updatedBy: ADMIN },
    { id: 'CA', name: 'Clearing Agent', phase1: true, modules: CA, description: 'Customs clearing and freight agents: shipper orders, bookings, billing and settlements.', updatedAt: daysAgo(40), updatedBy: ADMIN },
    { id: 'IM', name: 'Importer', phase1: false, modules: [], description: 'Import houses. Workspace deferred to a future release.', updatedAt: daysAgo(90), updatedBy: ADMIN },
    { id: 'TR', name: 'Trader', phase1: false, modules: [], description: 'Trading houses. Workspace deferred to a future release.', updatedAt: daysAgo(90), updatedBy: ADMIN },
  ];

  const base = (id: string, d: number, by = ADMIN) => ({ id, createdAt: daysAgo(d), createdBy: by, updatedAt: daysAgo(Math.max(d - 3, 0), 15), updatedBy: by });
  const mukhiMods = EX.filter((m) => !['ex-remittance', 'ex-financials', 'ex-print-stock'].includes(m));
  const mnsIssued = hoursAgo(10);
  const habibIssued = hoursAgo(50);

  const clients: Client[] = [
    {
      ...base('c1', 64), name: 'Mukhi Exports', clientType: 'EX', subdomain: 'mukhi', industries: ['Seafood'], shipmentModes: ['Containerize'],
      countryId: 'pk', cityId: 'ct1', address: 'Plot 14, West Wharf Road, Karachi', ntn: '4271935-6', stn: '17-00-4271-935-11', chal: '',
      currency: 'PKR', plan: 'Yearly', adminName: 'Imran Mukhi', adminEmail: 'imran@mukhiexports.pk', adminPhone: '+92 300 2214567',
      status: 'active', activation: 'active', token: null, activatedAt: daysAgo(63),
      modules: mukhiMods, records: { ...recordsFor(mukhiMods, 3), 'ex-remittance': 320, 'ex-financials': 85 },
      revoked: { 'ex-remittance': { at: daysAgo(14, 16), records: 320 }, 'ex-financials': { at: daysAgo(14, 16), records: 85 } },
    },
    {
      ...base('c2', 1), name: 'MNS Seafood', clientType: 'EX', subdomain: 'mns', industries: ['Seafood', 'Dairy Products'], shipmentModes: ['Containerize'],
      countryId: 'pk', cityId: 'ct1', address: 'Fish Harbour, Karachi', ntn: '5310442-1', stn: '', chal: '',
      currency: 'PKR', plan: 'Monthly', adminName: 'Farah Siddiqui', adminEmail: 'farah@mnsseafood.pk', adminPhone: '+92 321 7788990',
      status: 'active', activation: 'pending', token: { value: 'mns7k2q9xt4b', issuedAt: mnsIssued, expiresAt: plus48(mnsIssued) },
      modules: EX, records: {}, revoked: {},
    },
    {
      ...base('c3', 120), name: 'Ocean Gate', clientType: 'CA', subdomain: 'oceangate', industries: ['Seafood', 'Rice', 'Vegetables & Fruits'], shipmentModes: ['Containerize', 'Bulk Non-Liquid'],
      countryId: 'pk', cityId: 'ct1', address: 'Suite 402, Business Avenue, Shahrah-e-Faisal, Karachi', ntn: '3829104-2', stn: '17-00-3829-104-33', chal: 'CHAL-KHI-0457',
      currency: 'PKR', plan: 'Yearly', adminName: 'Ahmad Mukhtar', adminEmail: 'ahmad@oceangate.pk', adminPhone: '+92 300 8123456',
      status: 'active', activation: 'active', token: null, activatedAt: daysAgo(119),
      modules: CA, records: recordsFor(CA, 7), revoked: {},
    },
    {
      ...base('c4', 3, OTHER), name: 'Al-Habib Clearing Services', clientType: 'CA', subdomain: 'alhabib', industries: ['Rice', 'Crops'], shipmentModes: ['Containerize', 'Bulk Non-Liquid'],
      countryId: 'pk', cityId: 'ct1', address: 'Keamari, Karachi', ntn: '6620981-4', stn: '', chal: 'CHAL-KHI-1189',
      currency: 'PKR', plan: 'Monthly', adminName: 'Usman Habib', adminEmail: 'usman@alhabibclearing.pk', adminPhone: '+92 333 4455667',
      status: 'active', activation: 'pending', token: { value: 'ahb3m8r1zq0w', issuedAt: habibIssued, expiresAt: plus48(habibIssued) },
      modules: CA, records: {}, revoked: {},
    },
    {
      ...base('c5', 200), name: 'Sapphire Rice Exports', clientType: 'EX', subdomain: 'sapphire-rice', industries: ['Rice'], shipmentModes: ['Containerize', 'Bulk Non-Liquid'],
      countryId: 'pk', cityId: 'ct2', address: '22-B Gulberg III, Lahore', ntn: '2290315-7', stn: '03-00-2290-315-18', chal: '',
      currency: 'USD', plan: 'Monthly', adminName: 'Hamza Qureshi', adminEmail: 'hamza@sapphirerice.com', adminPhone: '+92 302 5566778',
      status: 'inactive', activation: 'active', token: null, activatedAt: daysAgo(198),
      modules: EX, records: recordsFor(EX, 11), revoked: {},
    },
    {
      ...base('c6', 45), name: 'Indus Pink Salt Co.', clientType: 'EX', subdomain: 'indus-salt', industries: ['Pink Salt'], shipmentModes: ['Containerize', 'Bulk Non-Liquid'],
      countryId: 'pk', cityId: 'ct3', address: 'Sector I-9/2, Islamabad', ntn: '7712004-9', stn: '', chal: '',
      currency: 'USD', plan: 'Yearly', adminName: 'Ayesha Malik', adminEmail: 'ayesha@induspinksalt.com', adminPhone: '+92 345 1122334',
      status: 'active', activation: 'active', token: null, activatedAt: daysAgo(44),
      modules: EX, records: recordsFor(EX, 5), revoked: {},
    },
    {
      ...base('c7', 30, OTHER), name: 'Gulf Line Clearing', clientType: 'CA', subdomain: 'gulfline', industries: ['Ethanol', 'Guar Gum'], shipmentModes: ['Bulk Liquid', 'Containerize'],
      countryId: 'pk', cityId: 'ct1', address: 'Port Qasim Authority Road, Karachi', ntn: '8130557-3', stn: '17-00-8130-557-02', chal: 'CHAL-KHI-0921',
      currency: 'PKR', plan: 'Monthly', adminName: 'Saad Rehman', adminEmail: 'saad@gulflineclearing.pk', adminPhone: '+92 312 9988776',
      status: 'active', activation: 'active', token: null, activatedAt: daysAgo(29),
      modules: CA.filter((m) => m !== 'ca-carrier-ledger'), records: recordsFor(CA.filter((m) => m !== 'ca-carrier-ledger'), 2), revoked: {},
    },
  ];

  const activity: Activity[] = [
    ...clients.map((c): Activity => ({ id: 'cc_' + c.id, module: 'clients', recordId: c.id, user: c.createdBy, at: c.createdAt, action: 'created', text: `onboarded ${c.name} and sent the activation link to ${c.adminEmail}` })),
    ...clients.filter((c) => c.activatedAt).map((c): Activity => ({ id: 'ca_' + c.id, module: 'clients', recordId: c.id, user: c.adminName, at: c.activatedAt!, action: 'enabled', text: `activated the ${c.name} workspace`, changes: [{ field: 'Activation Status', from: 'Pending Activation', to: 'Activated' }] })),
    { id: 'cr_c1', module: 'clients', recordId: 'c1', user: ADMIN, at: daysAgo(14, 16), action: 'updated', text: 'changed module permissions for Mukhi Exports', changes: [{ field: 'Remittance', from: 'Associated', to: 'Disassociated (320 records retained)' }, { field: 'Financials', from: 'Associated', to: 'Disassociated (85 records retained)' }] },
    { id: 'cr_c4', module: 'clients', recordId: 'c4', user: OTHER, at: habibIssued, action: 'email', text: 'sent the activation link to usman@alhabibclearing.pk' },
    { id: 'cs_c5', module: 'clients', recordId: 'c5', user: ADMIN, at: daysAgo(9, 12), action: 'disabled', text: 'deactivated Sapphire Rice Exports', changes: [{ field: 'Tenant Status', from: 'Active', to: 'Inactive' }] },
    { id: 'ct_ex', module: 'client-types', recordId: 'EX', user: ADMIN, at: daysAgo(40), action: 'updated', text: 'updated the Exporter module template', changes: [{ field: 'Stock Reports', from: 'Not included', to: 'Included' }] },
  ];

  const notifications: Notification[] = [
    { id: 'nc1', at: hoursAgo(2), unread: true, module: 'warning', moduleLabel: 'Clients', icon: 'schedule', message: 'The activation link for Al-Habib Clearing Services expired before Usman Habib signed in. Resend it from the Clients grid.', href: '/clients/c4' },
    { id: 'nc2', at: hoursAgo(10), unread: true, module: 'clients', moduleLabel: 'Clients', icon: 'group_add', message: 'MNS Seafood was onboarded. Waiting for Farah Siddiqui to activate the workspace.', href: '/clients/c2' },
  ];

  return { clientTypes, clients, released: [] as string[], activity, notifications };
}
