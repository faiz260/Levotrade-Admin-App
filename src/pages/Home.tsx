import { useNavigate } from 'react-router-dom';
import { L } from '../ds';
import { Shell } from '../app/Shell';
import { useDb } from '../store/db';
import { NAV } from '../app/nav';
import { CURRENT_USER } from '../store/constants';

const DESCRIPTIONS: Record<string, string> = {
  clients: 'Tenant onboarding, sub-domains and module access',
  'client-types': 'Default module packages per client role',
  inspection: 'Pre-shipment inspection categories',
  'payment-terms': 'Trade payment arrangements',
  incoterms: 'ICC trade terms',
  packaging: 'Packaging mapped to industries',
  countries: 'Global country directory (read-only)',
  cities: 'Cities linked to countries',
  ports: 'Seaports, airports and dry ports',
  site: 'Platform details, colours and logos',
  'activity-log': 'Everything that changed in LevoAdmin',
};
const MODULE_TONE: Record<string, string> = { clients: 'clients', md: 'masterdata', settings: 'config' };

export function HomePage() {
  const db = useDb();
  const nav = useNavigate();
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const active = <T extends { status: string }>(l: T[]) => l.filter((r) => r.status === 'active').length;
  const sections = NAV.filter((s) => s.id !== 'main').map((s) => ({
    id: s.id,
    title: s.label,
    modules: s.items.flatMap((i) => (i.children ? i.children.map((c) => ({ id: c.id, title: c.label, icon: i.icon, href: c.path, module: MODULE_TONE[s.id] })) : [{ id: i.id, title: i.label, icon: i.icon, href: i.path, module: MODULE_TONE[s.id] }]))
      .map((m) => ({ ...m, description: DESCRIPTIONS[m.id] })),
  }));
  return (
    <Shell>
      <L.WelcomeBanner
        title={`${greet}, ${CURRENT_USER.name.split(' ')[0]}`}
        subtitle={`LevoAdmin · ${db.site.companyName} master admin portal`}
        widgets={[
          { id: 'clients', value: active(db.clients), label: 'Active clients' },
          { id: 'pending', value: db.clients.filter((c) => c.activation === 'pending').length, label: 'Pending activation' },
        ]}
      />
      <L.QuickAccess sections={sections} onOpen={(m: { href?: string }) => m.href && nav(m.href)} />
    </Shell>
  );
}
