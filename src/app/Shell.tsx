import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { L, toast } from '../ds';
import { NAV, activeIdFor, pathFor, P } from './nav';
import { mutate, resetDemoData, signOut, useDb } from '../store/db';
import { CURRENT_USER } from '../store/constants';
import { dayLabel } from '../lib/format';
import { ConfirmDialog, DiscardConfirm } from '../engine/Confirm';
import { clearDirty, isDirty } from '../engine/dirtyGuard';

function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'Just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  const d = Math.floor(s / 86400);
  return d === 1 ? 'Yesterday' : d + ' days ago';
}

export function Shell({ width = 'full', children }: { width?: 'full' | 'detail' | 'form'; children: ReactNode }) {
  const nav = useNavigate();
  const loc = useLocation();
  const db = useDb();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('admin-sidebar') === '1');
  const [notifOpen, setNotifOpen] = useState(false);
  const [q, setQ] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  /** Navigation started from the shell asks first when a page form has unsaved changes. */
  const go = (to: string) => (isDirty() ? setLeaveTo(to) : nav(to));
  useEffect(() => {
    const onLeave = (e: Event) => setLeaveTo((e as CustomEvent<string>).detail);
    window.addEventListener('adm-leave', onLeave);
    return () => window.removeEventListener('adm-leave', onLeave);
  }, []);

  const sections = useMemo(() => NAV.map((s) => ({ id: s.id, label: s.label, items: s.items.map((i) => ({ id: i.id, label: i.label, icon: i.icon, children: i.children?.map((c) => ({ id: c.id, label: c.label })) })) })), []);
  const activeId = activeIdFor(loc.pathname);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return undefined;
    const m = (s?: string) => !!s && s.toLowerCase().includes(term);
    const country = (id: string) => db.countries.find((c) => c.id === id)?.name || '';
    const groups = [
      { label: 'Clients', items: db.clients.filter((r) => m(r.name) || m(r.subdomain) || m(r.adminEmail)).map((r) => ({ id: r.id, title: r.name, subtitle: `${r.subdomain}.levotrade.com · ${r.adminEmail}`, icon: 'groups', href: `${P.clients}/${r.id}` })) },
      { label: 'Client Types', items: db.clientTypes.filter((r) => m(r.name) || r.id.toLowerCase() === term).map((r) => ({ id: r.id, title: r.name, subtitle: `Code ${r.id}`, icon: 'account_tree', href: `${P.clientTypes}/${r.id}` })) },
      { label: 'Inspection Types', items: db.inspectionTypes.filter((r) => m(r.name)).map((r) => ({ id: r.id, title: r.name, subtitle: 'Inspection type', icon: 'done_all', href: `${P.inspection}/${r.id}` })) },
      { label: 'Payment Terms', items: db.paymentTerms.filter((r) => m(r.title)).map((r) => ({ id: r.id, title: r.title, subtitle: 'Payment term', icon: 'payments', href: `${P.paymentTerms}/${r.id}` })) },
      { label: 'Incoterms', items: db.incoterms.filter((r) => m(r.code) || m(r.description)).map((r) => ({ id: r.id, title: r.code, subtitle: r.description, icon: 'description', href: `${P.incoterms}/${r.id}` })) },
      { label: 'Packaging Types', items: db.packaging.filter((r) => m(r.title)).map((r) => ({ id: r.id, title: r.title, subtitle: r.industries.join(', '), icon: 'package_2', href: `${P.packaging}/${r.id}` })) },
      { label: 'Countries', items: db.countries.filter((r) => m(r.name) || r.code === term).map((r) => ({ id: r.id, title: r.name, subtitle: r.code.toUpperCase(), icon: 'domain', href: `${P.countries}/${r.id}` })) },
      { label: 'Cities', items: db.cities.filter((r) => m(r.name)).map((r) => ({ id: r.id, title: r.name, subtitle: country(r.countryId), icon: 'apartment', href: `${P.cities}/${r.id}` })) },
      { label: 'Ports', items: db.ports.filter((r) => m(r.name)).map((r) => ({ id: r.id, title: r.name, subtitle: `${r.type} · ${country(r.countryId)}`, icon: 'directions_boat', href: `${P.ports}/${r.id}` })) },
    ].filter((g) => g.items.length).map((g) => ({ ...g, items: g.items.slice(0, 5) }));
    return groups;
  }, [q, db]);

  const unread = db.notifications.filter((n) => n.unread).length;
  const notifItems = db.notifications.map((n) => ({ id: n.id, group: dayLabel(n.at), module: n.module, icon: n.icon, message: n.message, time: timeAgo(n.at), moduleLabel: n.moduleLabel, unread: n.unread }));
  const setRead = (ids: string[] | 'all', unreadVal = false) => mutate((d) => { d.notifications = d.notifications.map((n) => (ids === 'all' || ids.includes(n.id) ? { ...n, unread: unreadVal } : n)); });

  const quickCreate = {
    groups: [
      { label: 'Clients', items: [
        { id: `${P.clients}/new`, label: 'Add Client', module: 'clients', icon: 'group_add' },
      ] },
      { label: 'Master Data', items: [
        { id: `${P.inspection}/new`, label: 'Add Inspection Type', module: 'masterdata', icon: 'done_all' },
        { id: `${P.paymentTerms}/new`, label: 'Add Payment Term', module: 'masterdata', icon: 'payments' },
        { id: `${P.incoterms}/new`, label: 'Add Incoterm', module: 'masterdata', icon: 'description' },
        { id: `${P.packaging}/new`, label: 'Add Packaging', module: 'masterdata', icon: 'package_2' },
        { id: `${P.cities}/new`, label: 'Add City', module: 'masterdata', icon: 'apartment' },
        { id: `${P.ports}/new`, label: 'Add Port', module: 'masterdata', icon: 'directions_boat' },
      ] },
    ],
    onSelect: (item: { id: string }) => go(item.id),
  };

  const userMenu = (
    <L.Popover align="end" width={260} ariaLabel="Account" trigger={<L.UserMenu name={CURRENT_USER.name} role={CURRENT_USER.role} />}>
      {(close: () => void) => (
        <div className="ca-usermenu">
          <div className="ca-usermenu__head">
            <L.Avatar name={CURRENT_USER.name} />
            <div>
              <div className="ca-usermenu__name">{CURRENT_USER.name}</div>
              <div className="ca-usermenu__mail">{CURRENT_USER.email}</div>
            </div>
          </div>
          <L.ActionMenu
            static
            label="Account"
            actions={[
              { id: 'account', label: 'Account Settings', icon: 'manage_accounts' },
              { id: 'site', label: 'Site Settings', icon: 'settings' },
              { id: 'reset', label: 'Reset Demo Data', icon: 'restart_alt', description: 'Restore the seeded records' },
              { id: 'sep', separator: true },
              { id: 'signout', label: 'Sign Out', icon: 'logout' },
            ]}
            onSelect={(id: string) => {
              close();
              if (id === 'site') go(P.site);
              if (id === 'account') go(P.account);
              if (id === 'reset') setConfirmReset(true);
              if (id === 'signout') { clearDirty(); signOut(); nav('/login'); }
            }}
          />
        </div>
      )}
    </L.Popover>
  );

  return (
    <div className={'lt-app' + (collapsed ? ' is-collapsed' : '')}>
      <div className="lt-app__nav">
        <L.Sidebar
          sections={sections}
          activeId={activeId}
          collapsed={collapsed}
          onCollapsedChange={(c: boolean) => { setCollapsed(c); localStorage.setItem('admin-sidebar', c ? '1' : '0'); }}
          onSelect={(id: string) => { const p = pathFor(id); if (p) go(p); }}
        />
      </div>
      <div className="lt-app__main">
        <L.TopBar
          search={{ placeholder: 'Search for anything', value: q, onChange: setQ, results, onSelect: (it: { href?: string }) => { if (it.href) { go(it.href); setQ(''); } } }}
          workspace={{ role: 'admin', name: 'LevoAdmin' }}
          quickCreate={quickCreate}
          iconActions={[{ id: 'fs', icon: 'fullscreen', label: 'Full screen', onClick: () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); } }]}
          notifications={{ count: unread, onClick: () => setNotifOpen(true) }}
          end={userMenu}
        />
        <main className={'lt-container ' + (width === 'form' ? 'lt-container--form' : width === 'detail' ? 'lt-container--detail lt-detail-page' : 'lt-container--full ca-list-page')}>
          {children}
        </main>
      </div>
      <L.NotificationDrawer
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        items={notifItems}
        onMarkAllRead={() => setRead('all')}
        onOpen={(it: { id: string }) => {
          const n = db.notifications.find((x) => x.id === it.id);
          setRead([it.id]);
          setNotifOpen(false);
          if (n?.href) go(n.href);
        }}
        onItemAction={(action: string, it: { id: string; unread?: boolean }) => {
          if (action === 'toggle') setRead([it.id], !it.unread);
          if (action === 'open') { const n = db.notifications.find((x) => x.id === it.id); setRead([it.id]); setNotifOpen(false); if (n?.href) go(n.href); }
        }}
      />
      <DiscardConfirm open={!!leaveTo} onKeep={() => setLeaveTo(null)} onDiscard={() => { const to = leaveTo!; setLeaveTo(null); clearDirty(); nav(to); }} />
      <ConfirmDialog
        open={confirmReset}
        title="Reset demo data?"
        description="Every change you made in this browser is replaced by the seeded records. This can’t be undone."
        confirmLabel="Reset demo data"
        confirmIcon="restart_alt"
        tone="danger"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => { clearDirty(); resetDemoData(); setConfirmReset(false); toast.success('Demo data reset', 'The seeded records are back.'); nav('/'); }}
      />
    </div>
  );
}
