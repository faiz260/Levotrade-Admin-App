import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { L } from '../ds';
import { Shell } from '../app/Shell';
import { useDb } from '../store/db';
import { NAV, P } from '../app/nav';
import { MODULES } from '../store/modules';
import { dayLabel, fmtDateTime, fmtTime } from '../lib/format';
import { activationOf, isExpired, resendLink } from '../modules/clients/clients';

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

interface Attention { id: string; icon: string; tone: string; title: string; text: string; action: ReactNode }

export function HomePage() {
  const db = useDb();
  const nav = useNavigate();
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const count = (f: (c: (typeof db.clients)[number]) => boolean) => db.clients.filter(f).length;

  const attention: Attention[] = [
    ...db.clients.filter(isExpired).map((c) => ({
      id: 'exp-' + c.id, icon: 'schedule', tone: 'danger', title: `${c.name}: activation link expired`,
      text: `Sent to ${c.adminEmail} on ${fmtDateTime(c.token?.issuedAt)}. ${c.adminName} can’t activate until you resend it.`,
      action: <L.Button size="sm" icon="send" label="Resend Link" onClick={() => resendLink(c)} />,
    })),
    ...db.clients.filter((c) => c.activation === 'pending' && !isExpired(c)).map((c) => ({
      id: 'pen-' + c.id, icon: 'hourglass_top', tone: 'warning', title: `${c.name}: waiting for activation`,
      text: `Link expires ${fmtDateTime(c.token?.expiresAt)}.`,
      action: <L.Button size="sm" label="View" onClick={() => nav(`${P.clients}/${c.id}?tab=admin`)} />,
    })),
    ...db.clients.filter((c) => c.status === 'inactive').map((c) => ({
      id: 'ina-' + c.id, icon: 'block', tone: 'neutral', title: `${c.name}: tenant inactive`,
      text: 'User logins are blocked. Data is kept.',
      action: <L.Button size="sm" label="View" onClick={() => nav(`${P.clients}/${c.id}`)} />,
    })),
    ...MODULES.filter((m) => m.unreleased && !db.released.includes(m.id)).map((m) => ({
      id: 'mod-' + m.id, icon: 'apps', tone: 'info', title: `${m.label}: ready to publish`,
      text: `Not released to ${m.type === 'EX' ? 'Exporter' : 'Clearing Agent'} clients yet.`,
      action: <L.Button size="sm" label="Open Catalog" onClick={() => nav(`${P.clientTypes}/${m.type}?tab=catalog`)} />,
    })),
  ];

  const recent = [...db.activity].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6).map((e) => ({
    id: e.id, group: dayLabel(e.at), user: e.user, action: e.action, text: e.text, changes: e.changes?.slice(0, 2), time: fmtTime(e.at), datetime: e.at, full: fmtDateTime(e.at),
  }));

  const sections = NAV.filter((s) => s.id !== 'main').map((s) => ({
    id: s.id,
    title: s.label,
    modules: s.items.flatMap((i) => (i.children ? i.children.map((c) => ({ id: c.id, title: c.label, icon: i.icon, href: c.path, module: MODULE_TONE[s.id] })) : [{ id: i.id, title: i.label, icon: i.icon, href: i.path, module: MODULE_TONE[s.id] }]))
      .map((m) => ({ ...m, description: DESCRIPTIONS[m.id] })),
  }));

  return (
    <Shell>
      <L.WelcomeBanner
        title={`${greet}, ${db.account.name.split(' ')[0]}`}
        subtitle={`LevoAdmin · ${db.site.companyName} master admin portal`}
        widgets={[
          { id: 'clients', value: count((c) => c.status === 'active'), label: 'Active clients' },
          { id: 'pending', value: count((c) => c.activation === 'pending'), label: 'Pending activation' },
        ]}
      />
      <L.StatGroup items={[
        { id: 'ex', icon: 'groups', label: 'Exporter clients', value: count((c) => c.clientType === 'EX') },
        { id: 'ca', icon: 'local_shipping', label: 'Clearing Agent clients', value: count((c) => c.clientType === 'CA') },
        { id: 'yearly', icon: 'calendar_month', label: 'Yearly subscriptions', value: count((c) => c.plan === 'Yearly') },
        { id: 'ports', icon: 'directions_boat', label: 'Active ports', value: db.ports.filter((p) => p.status === 'active').length },
      ]} />
      <div className="adm-home-grid">
        <section className="lt-card adm-home-card" aria-labelledby="h-attention">
          <header className="adm-home-card__head">
            <h2 id="h-attention">Needs attention</h2>
            {attention.length ? <span className="adm-home-card__count">{attention.length}</span> : null}
          </header>
          {attention.length ? (
            <ul className="adm-attn">
              {attention.slice(0, 6).map((a) => (
                <li key={a.id} className={'adm-attn__row is-' + a.tone}>
                  <span className="adm-attn__icon"><L.Icon name={a.icon} size={20} /></span>
                  <span className="adm-attn__text"><b>{a.title}</b><small>{a.text}</small></span>
                  {a.action}
                </li>
              ))}
            </ul>
          ) : <L.EmptyState icon="check_circle" title="All clear" description="No expired links, pending activations or inactive tenants." compact />}
          {attention.length > 6 ? <div className="adm-home-card__foot"><L.Button variant="ghost" size="sm" label={`View all ${db.clients.length} clients`} onClick={() => nav(P.clients)} /></div> : null}
        </section>
        <section className="lt-card adm-home-card" aria-labelledby="h-recent">
          <header className="adm-home-card__head">
            <h2 id="h-recent">Recent activity</h2>
            <L.Button variant="ghost" size="sm" icon="history" label="Activity Log" onClick={() => nav(P.activityLog)} />
          </header>
          <div className="adm-home-feed">{recent.length ? <L.ActivityFeed items={recent} /> : <L.EmptyState icon="history" title="No activity yet" compact />}</div>
        </section>
      </div>
      <div className="adm-home-clients">
        {(['EX', 'CA'] as const).map((t) => {
          const list = db.clients.filter((c) => c.clientType === t);
          const tmpl = db.clientTypes.find((x) => x.id === t)!;
          return (
            <section key={t} className="lt-card adm-home-card">
              <header className="adm-home-card__head">
                <h2>{tmpl.name} clients</h2>
                <L.Button variant="ghost" size="sm" label="Template" icon="account_tree" onClick={() => nav(`${P.clientTypes}/${t}`)} />
              </header>
              <ul className="adm-home-list">
                {list.map((c) => (
                  <li key={c.id}>
                    <a href={`${P.clients}/${c.id}`}>{c.name}</a>
                    <span className="adm-home-list__meta">{c.modules.length}/{tmpl.modules.length} modules · {c.plan}</span>
                    {activationOf(c).tag}
                    <L.StatusBadge status={c.status} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <L.QuickAccess sections={sections} onOpen={(m: { href?: string }) => m.href && nav(m.href)} />
    </Shell>
  );
}
