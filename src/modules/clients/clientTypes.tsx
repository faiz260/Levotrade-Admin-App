import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { L, toast } from '../../ds';
import { getDb, mutate, notify, useDb } from '../../store/db';
import type { Client, ClientTypeRec, DB } from '../../store/types';
import { P } from '../../app/nav';
import { brokenIn, catalogFor, MODULES, moduleLabel, type ClientTypeCode } from '../../store/modules';
import { ActivityPage, DetailPage, DetailsGrid, FormPage, HOME, ListPage, useSaving } from '../../engine/pages';
import { ReadOnlyF, Grid } from '../../engine/form';
import { ConfirmDialog } from '../../engine/Confirm';
import { addActivity } from '../../engine/records';
import { fmtDateTime } from '../../lib/format';
import { CURRENT_USER } from '../../store/constants';
import { NotFound } from '../common';
import { ModuleMatrix } from './matrix';

const TITLE = 'Client Types';
const MOD = 'client-types';
const crumbs = (extra: { label: string; href?: string }[] = []) => [HOME, { label: TITLE, href: P.clientTypes }, ...extra];
export const workspaceTag = (t: ClientTypeRec) => (t.phase1 ? <L.Tag label="Phase 1 workspace" variant="outline" color="green" /> : <L.Tag label="Future release" variant="gray" />);
const listNames = (ids: string[]) => (ids.length ? ids.map(moduleLabel).join(', ') : '—');

/** Apply a module set to a client: removed modules keep their records (soft-hidden), re-added ones get them back. */
export function applyModules(c: Client, next: string[], at = new Date().toISOString()) {
  const before = new Set(c.modules);
  const after = new Set(next);
  const revoked = { ...c.revoked };
  const removed = c.modules.filter((m) => !after.has(m));
  const added = next.filter((m) => !before.has(m));
  removed.forEach((m) => { revoked[m] = { at, records: c.records[m] || 0 }; });
  const restored = added.filter((m) => revoked[m]).map((m) => ({ id: m, records: revoked[m].records }));
  added.forEach((m) => { delete revoked[m]; });
  const changes = [
    ...added.map((m) => ({ field: moduleLabel(m), from: 'Not associated', to: restored.find((r) => r.id === m) ? `Re-associated (${restored.find((r) => r.id === m)!.records.toLocaleString()} records restored)` : 'Associated' })),
    ...removed.map((m) => ({ field: moduleLabel(m), from: 'Associated', to: `Disassociated${c.records[m] ? ` (${c.records[m].toLocaleString()} records retained)` : ''}` })),
  ];
  return { client: { ...c, modules: next, revoked, updatedAt: at, updatedBy: CURRENT_USER.name }, added, removed, restored, changes };
}

/* ================= List ================= */
function ClientTypeList() {
  const db = useDb();
  const nav = useNavigate();
  const rows = db.clientTypes.map((t) => {
    const cat = catalogFor(t.id, db.released);
    return { id: t.id, name: t.name, code: t.id, modules: t.phase1 ? `${t.modules.length} of ${cat.length}` : '—', clients: db.clients.filter((c) => c.clientType === t.id).length, phase: t.phase1 ? 'phase1' : 'future', updated: `${fmtDateTime(t.updatedAt)} · ${t.updatedBy}`, rec: t };
  });
  type Row = (typeof rows)[number];
  return (
    <ListPage
      title={TITLE}
      crumbs={crumbs()}
      info="The four client types are fixed. Each one carries the default module package new clients of that type receive."
      loadingKey="client-types"
      activityHref={`${P.clientTypes}/activity`}
      actions={[]}
      table={{
        rows,
        tabs: [
          { id: 'all', label: 'All', count: rows.length },
          { id: 'phase1', label: 'Phase 1', count: rows.filter((r) => r.phase === 'phase1').length, filter: (r: Row) => r.phase === 'phase1' },
          { id: 'future', label: 'Future release', count: rows.filter((r) => r.phase === 'future').length, filter: (r: Row) => r.phase === 'future' },
        ],
        searchPlaceholder: 'Search client type or code',
        columns: [
          { id: 'name', label: 'Client Type Name', type: 'link', priority: 'high', sticky: 'start', minWidth: 200, locked: true, href: (r: Row) => `${P.clientTypes}/${r.id}` },
          { id: 'code', label: 'Code', priority: 'high', width: 100 },
          { id: 'modules', label: 'Default Modules', priority: 'high' },
          { id: 'clients', label: 'Clients', type: 'number', align: 'right', priority: 'medium' },
          { id: 'phase', label: 'Workspace', priority: 'medium', render: (r: Row) => workspaceTag(r.rec) },
          { id: 'updated', label: 'Last Updated', priority: 'low', minWidth: 220 },
          {
            id: 'actions', label: '', sticky: 'end', width: 64, locked: true,
            render: (r: Row) => (
              <L.RowActionsButton
                actions={[{ id: 'edit', label: 'Edit', icon: 'edit', disabled: !r.rec.phase1, description: r.rec.phase1 ? undefined : 'Workspace deferred to a future release' }]}
                onAction={() => nav(`${P.clientTypes}/${r.id}/edit`)}
              />
            ),
          },
        ],
      }}
      empty={{ icon: 'account_tree', title: 'No client types', description: 'Client types are loaded by the system.' }}
    />
  );
}

/* ================= Detail ================= */
function ClientTypePage() {
  const { id } = useParams();
  const db = useDb();
  const nav = useNavigate();
  const [sync, setSync] = useState(false);
  const [publish, setPublish] = useState<string | null>(null);
  const t = db.clientTypes.find((x) => x.id === id);
  if (!t) return <NotFound module={TITLE} href={P.clientTypes} />;
  const cat = catalogFor(t.id, db.released);
  const clients = db.clients.filter((c) => c.clientType === t.id);
  const differing = clients.filter((c) => c.modules.slice().sort().join() !== t.modules.slice().sort().join());
  const allMods = MODULES.filter((m) => m.type === t.id);
  const catRows = allMods.map((m) => ({ id: m.id, name: m.label, group: m.group, requires: (m.requires || []).map(moduleLabel).join(', ') || 'Independent', released: !m.unreleased || db.released.includes(m.id), inTemplate: t.modules.includes(m.id), clients: clients.filter((c) => c.modules.includes(m.id)).length }));
  type CatRow = (typeof catRows)[number];
  const crows = clients.map((c) => ({ id: c.id, name: c.name, sub: c.subdomain, modules: c.modules.length, custom: differing.includes(c), status: c.status }));
  type CRow = (typeof crows)[number];

  const doSync = () => {
    const at = new Date().toISOString();
    let n = 0;
    mutate((d) => {
      d.clients = d.clients.map((c) => {
        if (c.clientType !== t.id) return c;
        const r = applyModules(c, t.modules, at);
        if (!r.changes.length) return c;
        n += 1;
        d.activity = [{ id: 'a_' + Math.random().toString(36).slice(2), module: 'clients', recordId: c.id, user: CURRENT_USER.name, at, action: 'updated', text: `synced ${c.name} to the ${t.name} template`, changes: r.changes }, ...d.activity];
        return r.client;
      });
    });
    addActivity({ module: MOD, recordId: t.id, action: 'updated', text: `synced the ${t.name} template to existing clients`, changes: [{ field: 'Clients updated', to: String(n) }] });
    setSync(false);
    toast.success('Template synced', n ? `${n} ${t.name} client${n === 1 ? '' : 's'} now match the template. Removed modules keep their records.` : 'Every client already matched the template.');
  };

  const doPublish = (mid: string) => {
    const m = MODULES.find((x) => x.id === mid)!;
    const at = new Date().toISOString();
    const n = getDb().clients.filter((c) => c.clientType === t.id).length;
    mutate((d) => {
      d.released = [...d.released, mid];
      d.clientTypes = d.clientTypes.map((x) => (x.id === t.id ? { ...x, modules: [...x.modules, ...(m.requires || []).filter((r) => !x.modules.includes(r)), mid], updatedAt: at, updatedBy: CURRENT_USER.name } : x));
      d.clients = d.clients.map((c) => {
        if (c.clientType !== t.id || c.modules.includes(mid)) return c;
        const next = [...c.modules, ...(m.requires || []).filter((r) => !c.modules.includes(r)), mid];
        const r = applyModules(c, next, at);
        d.activity = [{ id: 'a_' + Math.random().toString(36).slice(2), module: 'clients', recordId: c.id, user: CURRENT_USER.name, at, action: 'updated', text: `received the new module ${m.label}`, changes: r.changes }, ...d.activity];
        return r.client;
      });
    });
    addActivity({ module: MOD, recordId: t.id, action: 'created', text: `published the module ${m.label} to all ${t.name} clients`, changes: [{ field: m.label, from: 'Not released', to: `Released to ${n} clients` }] });
    notify({ module: 'clients', moduleLabel: TITLE, icon: 'apps', message: `${m.label} was published. It is now available to all ${n} ${t.name} clients.`, href: `${P.clientTypes}/${t.id}?tab=catalog` });
    setPublish(null);
    toast.success(`${m.label} published`, `Available to all ${n} ${t.name} clients, including custom module setups.`);
  };

  const pubMod = publish ? MODULES.find((m) => m.id === publish) : undefined;
  return (
    <DetailPage
      title={t.name}
      crumbs={crumbs([{ label: t.name }])}
      status={workspaceTag(t)}
      actions={[
        <L.Button key="ac" icon="history" label="Activity" onClick={() => nav(`${P.clientTypes}/${t.id}/activity`)} />,
        t.phase1
          ? <L.Button key="sy" icon="sync" label="Sync to Existing Clients" disabled={!differing.length} disabledReason="Every client already matches the template" onClick={() => setSync(true)} />
          : null,
        t.phase1
          ? <L.Button key="ed" variant="primary" icon="edit" label="Edit" onClick={() => nav(`${P.clientTypes}/${t.id}/edit`)} />
          : <L.Button key="ed" variant="primary" icon="edit" label="Edit" disabled disabledReason={`${t.name} workspace features are deferred to future releases`} />,
      ].filter(Boolean)}
      tabs={[
        {
          id: 'details', label: 'Client Type Details',
          content: <DetailsGrid items={[
            { label: 'Client Type Name', value: t.name },
            { label: 'Client Type Code', value: t.id },
            { label: 'Workspace', value: workspaceTag(t) },
            { label: 'Default Modules', value: t.phase1 ? `${t.modules.length} of ${cat.length}` : 'None yet' },
            { label: 'Description', value: t.description, span: 2 },
            { label: 'Clients', value: String(clients.length) },
            { label: 'Clients with Custom Modules', value: String(differing.length) },
            { label: 'Last Updated', value: `${fmtDateTime(t.updatedAt)} by ${t.updatedBy}` },
          ]} />,
        },
        {
          id: 'modules', label: 'Default Modules', count: t.modules.length,
          actions: t.phase1 ? [{ icon: 'edit', label: 'Edit Modules', onClick: () => nav(`${P.clientTypes}/${t.id}/edit`) }] : undefined,
          content: t.phase1
            ? <ModuleMatrix catalog={cat} value={t.modules} readOnly />
            : <section className="lt-card ca-placeholder"><L.EmptyState icon="apps" title="No workspace modules yet" description={`${t.name} workspace features are deferred to future releases. Phase 1 covers Exporter and Clearing Agent.`} /></section>,
        },
        {
          id: 'catalog', label: 'Module Catalog', count: allMods.length,
          content: (
            <L.DataTableCard selectable={false} pageSize={10} rows={catRows} searchPlaceholder="Search modules"
              tabs={[{ id: 'all', label: 'All', count: catRows.length }, { id: 'rel', label: 'Released', count: catRows.filter((r) => r.released).length, filter: (r: CatRow) => r.released }, { id: 'unrel', label: 'Not released', count: catRows.filter((r) => !r.released).length, filter: (r: CatRow) => !r.released }]}
              columns={[
                { id: 'name', label: 'Module', priority: 'high', minWidth: 200 },
                { id: 'group', label: 'Group', priority: 'medium' },
                { id: 'requires', label: 'Requires', priority: 'medium', minWidth: 220 },
                { id: 'clients', label: 'Clients Using', type: 'number', align: 'right' },
                { id: 'rel', label: 'Release', render: (r: CatRow) => (r.released ? <L.Tag label={r.inTemplate ? 'Released · in template' : 'Released'} variant="outline" color="green" /> : <L.Tag label="Not released" variant="gray" />) },
                {
                  id: 'actions', label: '', sticky: 'end', width: 64,
                  render: (r: CatRow) => (r.released ? null : <L.RowActionsButton actions={[{ id: 'pub', label: 'Publish to All Clients', icon: 'send' }]} onAction={() => setPublish(r.id)} />),
                },
              ]}
              empty={<L.EmptyState icon="apps" title="No modules for this client type" description="Modules arrive with the workspace release." />}
            />
          ),
        },
        {
          id: 'clients', label: 'Clients', count: clients.length,
          content: (
            <L.DataTableCard selectable={false} pageSize={10} rows={crows} searchPlaceholder="Search clients"
              tabs={[{ id: 'all', label: 'All', count: crows.length }, { id: 'custom', label: 'Custom modules', count: crows.filter((r) => r.custom).length, filter: (r: CRow) => r.custom }]}
              columns={[
                { id: 'name', label: 'Client Name', type: 'link', priority: 'high', href: (r: CRow) => `${P.clients}/${r.id}` },
                { id: 'sub', label: 'Sub-domain', render: (r: CRow) => `${r.sub}.levotrade.com` },
                { id: 'modules', label: 'Modules', type: 'number', align: 'right' },
                { id: 'custom', label: 'Module Set', render: (r: CRow) => (r.custom ? <L.Tag label="Custom" variant="outline" color="purple" /> : <L.Tag label="Matches template" variant="gray" />) },
                { id: 'status', label: 'Tenant Status', render: (r: CRow) => <L.StatusBadge status={r.status} /> },
              ]}
              empty={<L.EmptyState icon="groups" title={`No ${t.name} clients yet`} description="Clients of this type appear here once onboarded." action={{ label: 'Add Client', icon: 'add', variant: 'primary', onClick: () => nav(`${P.clients}/new`) }} />}
            />
          ),
        },
      ]}
    >
      <ConfirmDialog
        open={sync}
        title={`Sync ${differing.length} client${differing.length === 1 ? '' : 's'} to the ${t.name} template?`}
        description={<>
          These clients get exactly the template’s {t.modules.length} modules: {differing.map((c) => c.name).join(', ')}. Modules removed from a client are hidden from its workspace; their records are kept and come back if the module is re-associated.
        </>}
        confirmLabel="Sync clients"
        confirmIcon="sync"
        onCancel={() => setSync(false)}
        onConfirm={doSync}
      />
      <ConfirmDialog
        open={!!pubMod}
        title={pubMod ? `Publish ${pubMod.label}?` : ''}
        description={pubMod ? `${pubMod.label} becomes available to all ${clients.length} ${t.name} clients right away, including clients with custom module setups, and joins the ${t.name} template.${pubMod.requires?.length ? ` Its prerequisites (${listNames(pubMod.requires)}) are added where a client doesn’t have them.` : ''}` : ''}
        confirmLabel="Publish"
        confirmIcon="send"
        onCancel={() => setPublish(null)}
        onConfirm={() => doPublish(publish!)}
      />
    </DetailPage>
  );
}

/* ================= Edit template ================= */
function ClientTypeForm() {
  const { id } = useParams();
  const db = useDb();
  const nav = useNavigate();
  const t = db.clientTypes.find((x) => x.id === id);
  const [mods, setMods] = useState<string[]>(t?.modules || []);
  const [auto, setAuto] = useState<string[]>([]);
  const [cascaded, setCascaded] = useState<string[]>([]);
  const [err, setErr] = useState<string | undefined>();
  const [confirm, setConfirm] = useState(false);
  const { saving, run } = useSaving();
  if (!t) return <NotFound module={TITLE} href={P.clientTypes} />;
  if (!t.phase1) return <NotFound module={TITLE} href={P.clientTypes} />;
  const cat = catalogFor(t.id as ClientTypeCode, db.released);
  const added = mods.filter((m) => !t.modules.includes(m));
  const removed = t.modules.filter((m) => !mods.includes(m));
  const dirty = added.length > 0 || removed.length > 0;
  const clients = db.clients.filter((c) => c.clientType === t.id);

  const onChange = (next: string[]) => {
    setMods(next);
    if (next.length) setErr(undefined);
  };
  const save = () => {
    if (!mods.length) { setErr('At least one module must be selected.'); document.getElementById('f-modules')?.focus(); return; }
    const broken = brokenIn(mods);
    if (broken.length) { setErr(`Select the prerequisites for ${listNames(broken)} first.`); return; }
    if (!dirty) { toast.info('No changes to save', `The ${t.name} template is unchanged.`); return; }
    setConfirm(true);
  };
  const commit = () => {
    setConfirm(false);
    run(() => {
      const at = new Date().toISOString();
      mutate((d: DB) => { d.clientTypes = d.clientTypes.map((x) => (x.id === t.id ? { ...x, modules: mods, updatedAt: at, updatedBy: CURRENT_USER.name } : x)); });
      const casc = removed.filter((m) => cascaded.includes(m));
      addActivity({
        module: MOD, recordId: t.id, action: 'updated', text: `updated the ${t.name} module template`,
        changes: [
          ...added.map((m) => ({ field: moduleLabel(m), from: 'Not included', to: auto.includes(m) ? 'Included (auto-selected)' : 'Included' })),
          ...removed.map((m) => ({ field: moduleLabel(m), from: 'Included', to: casc.includes(m) ? 'Removed (cascaded)' : 'Removed' })),
        ],
      });
      toast.success('Template saved', `New ${t.name} clients get these ${mods.length} modules. Existing clients keep theirs until you sync.`);
      nav(`${P.clientTypes}/${t.id}?tab=modules`);
    });
  };
  const autoNow = auto.filter((a) => mods.includes(a));
  return (
    <FormPage
      title={`Edit ${t.name}`}
      crumbs={crumbs([{ label: t.name, href: `${P.clientTypes}/${t.id}` }, { label: 'Edit' }])}
      backTo={`${P.clientTypes}/${t.id}`}
      dirty={dirty}
      saving={saving}
      onSave={save}
      overlays={
        <ConfirmDialog
          open={confirm}
          title={`Save the ${t.name} module template?`}
          description={<div>
            <p>{mods.length} modules are in the template: {listNames(mods)}.</p>
            {added.length ? <p><b>Added:</b> {listNames(added)}</p> : null}
            {autoNow.length ? <p><b>Auto-selected dependencies:</b> {listNames(autoNow)}</p> : null}
            {removed.length ? <p><b>Removed:</b> {listNames(removed)}</p> : null}
            <p>New clients get this template. The {clients.length} existing {t.name} clients keep their modules until you run Sync to Existing Clients.</p>
          </div>}
          confirmLabel="Confirm & Save"
          confirmIcon="tick"
          onCancel={() => setConfirm(false)}
          onConfirm={commit}
        />
      }
    >
      <L.FormSection icon="assignment" title="Client Type">
        <Grid>
          <ReadOnlyF label="Client Type Name" value={t.name} hint="Client types are fixed" />
          <ReadOnlyF label="Client Type Code" value={t.id} />
          <ReadOnlyF label="Clients of This Type" value={String(clients.length)} />
        </Grid>
      </L.FormSection>
      <L.FormSection icon="inventory" title="Default Modules" count={mods.length}>
        <div>
          <ModuleMatrix catalog={cat} value={mods} onChange={onChange} auto={auto} onAuto={setAuto} onCascade={(_p, deps) => setCascaded((c) => Array.from(new Set([...c, ...deps])))} invalid={!!err}
            footnote="Dependent modules unlock once their prerequisites are selected. Core modules are selected automatically with their prerequisites." />
          {err ? <p className="ca-perm-msg"><L.Icon name="error" size={16} />{err}</p> : null}
        </div>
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
  const t = db.clientTypes.find((x) => x.id === id);
  if (!t) return <NotFound module={TITLE} href={P.clientTypes} />;
  return <ActivityPage title="Activity" crumbs={crumbs([{ label: t.name, href: `${P.clientTypes}/${t.id}` }, { label: 'Activity' }])} entries={db.activity.filter((a) => a.module === MOD && a.recordId === t.id)} />;
}

export const clientTypeRoutes = [
  { path: P.clientTypes, element: <ClientTypeList /> },
  { path: `${P.clientTypes}/activity`, element: <ModuleActivity /> },
  { path: `${P.clientTypes}/:id`, element: <ClientTypePage /> },
  { path: `${P.clientTypes}/:id/edit`, element: <ClientTypeForm /> },
  { path: `${P.clientTypes}/:id/activity`, element: <RecordActivity /> },
];
