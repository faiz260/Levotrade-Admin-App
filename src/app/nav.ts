/* LevoAdmin side menu. Menu label = page title = breadcrumb label. */
export interface NavLeafDef { id: string; label: string; path: string }
export interface NavItemDef { id: string; label: string; icon: string; path?: string; children?: NavLeafDef[] }
export interface NavSectionDef { id: string; label: string; items: NavItemDef[] }

const MD = '/master-data';

/** Module paths used across the app. */
export const P = {
  home: '/',
  clients: '/clients',
  clientTypes: '/client-types',
  inspection: `${MD}/inspection-types`,
  paymentTerms: `${MD}/payment-terms`,
  incoterms: `${MD}/incoterms`,
  packaging: `${MD}/packaging-types`,
  countries: `${MD}/countries`,
  cities: `${MD}/cities`,
  ports: `${MD}/ports`,
  site: '/site-settings',
  activityLog: '/system-utility/activity-log',
  account: '/account-settings',
};

export const NAV: NavSectionDef[] = [
  { id: 'main', label: 'Main', items: [{ id: 'home', label: 'Home', icon: 'dashboard', path: P.home }] },
  {
    id: 'clients', label: 'Clients', items: [
      { id: 'clients', label: 'Clients', icon: 'groups', path: P.clients },
      { id: 'client-types', label: 'Client Types', icon: 'account_tree', path: P.clientTypes },
    ],
  },
  {
    id: 'md', label: 'Master Data', items: [
      { id: 'inspection', label: 'Inspection Types', icon: 'done_all', path: P.inspection },
      { id: 'payment-terms', label: 'Payment Terms', icon: 'payments', path: P.paymentTerms },
      { id: 'incoterms', label: 'Incoterms', icon: 'description', path: P.incoterms },
      { id: 'packaging', label: 'Packaging Types', icon: 'package_2', path: P.packaging },
      { id: 'countries', label: 'Countries', icon: 'domain', path: P.countries },
      { id: 'cities', label: 'Cities', icon: 'apartment', path: P.cities },
      { id: 'ports', label: 'Ports', icon: 'directions_boat', path: P.ports },
    ],
  },
  {
    id: 'settings', label: 'Settings', items: [
      { id: 'site', label: 'Site Settings', icon: 'settings', path: P.site },
      { id: 'utility', label: 'System Utility', icon: 'database', children: [
        { id: 'activity-log', label: 'Activity Log', path: P.activityLog },
      ] },
    ],
  },
];

const flat: { id: string; path: string }[] = [];
NAV.forEach((s) => s.items.forEach((i) => {
  if (i.path) flat.push({ id: i.id, path: i.path });
  (i.children || []).forEach((c) => flat.push({ id: c.id, path: c.path }));
}));

export function pathFor(id: string): string | undefined {
  return flat.find((f) => f.id === id)?.path;
}

/** Longest matching menu path wins. */
export function activeIdFor(pathname: string): string {
  let best = { id: pathname === '/' ? 'home' : '', len: 0 };
  for (const f of flat) {
    if (f.path === '/') continue;
    if ((pathname === f.path || pathname.startsWith(f.path + '/')) && f.path.length > best.len) best = { id: f.id, len: f.path.length };
  }
  return best.id;
}
