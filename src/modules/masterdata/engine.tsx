/* Shared Master Data sub-module: list → add / edit page form → detail page (tabs) → module and record activity.
   Every sub-module is a config passed to masterModule(). */
import { useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { L, toast } from '../../ds';
import { diff, getDb, useDb } from '../../store/db';
import type { DB } from '../../store/types';
import { ActivityPage, DetailPage, DetailsGrid, ExportButton, FormPage, HOME, ListPage, STATUS_TABS, auditItems, recordActions, statusCell, useSaving, type DetailTabDef, type RowAction } from '../../engine/pages';
import { useForm, type Errors, type Form } from '../../engine/form';
import { StatusConfirm } from '../../engine/Confirm';
import { addActivity, meta, saveRecord, statusLabel, toggleStatus } from '../../engine/records';
import { NotFound } from '../common';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type MasterRec = { id: string; status: 'active' | 'inactive'; createdAt: string; createdBy: string; updatedAt: string; updatedBy: string } & Record<string, any>;
type Coll = 'inspectionTypes' | 'paymentTerms' | 'incoterms' | 'packaging' | 'cities' | 'ports';
type Values = Record<string, unknown> & { status: string };

export interface MasterConfig<R extends MasterRec, V extends Values> {
  coll: Coll;
  /** Activity module key. */
  mod: string;
  title: string;
  singular: string;
  path: string;
  icon: string;
  info?: string;
  nameOf: (r: R) => string;
  nameLabel: string;
  /** Row values for extra columns (search runs over every string value). */
  row: (r: R, db: DB) => Record<string, unknown>;
  columns: (db: DB) => Record<string, unknown>[];
  filters?: (db: DB) => Record<string, unknown>[];
  searchPlaceholder: string;
  exportHeaders: string[];
  exportRow: (r: R, db: DB) => (string | number)[];
  empty: { title: string; description: string };
  /** What happens to tenants when the record is deactivated. */
  consequence: (r: R) => string;
  initial: (ex?: R) => V;
  rules: (v: V, db: DB, ex?: R) => Errors<V>;
  /** Form sections. */
  form: (form: Form<V>, db: DB, ex?: R) => ReactNode;
  toData: (v: V) => Partial<R>;
  labels: Record<string, string>;
  formatDiff?: (k: string, v: unknown, db: DB) => string;
  details: (r: R, db: DB) => { label: string; value?: ReactNode; flag?: string; span?: number }[];
  extraTabs?: (r: R, db: DB, nav: (to: string) => void) => DetailTabDef[];
  /** Notification for added records (Quick feedback in the bell). */
  notifyIcon?: string;
}

export function masterModule<R extends MasterRec, V extends Values>(c: MasterConfig<R, V>) {
  const list = (db: DB) => db[c.coll] as unknown as R[];
  const crumbs = (extra: { label: string; href?: string }[] = []) => [HOME, { label: 'Master Data' }, { label: c.title, href: c.path }, ...extra];

  function useToggle() {
    const [rec, setRec] = useState<R | null>(null);
    const el = (
      <StatusConfirm
        open={!!rec}
        activate={rec?.status === 'inactive'}
        name={rec ? c.nameOf(rec) : ''}
        consequence={rec ? c.consequence(rec) : ''}
        onCancel={() => setRec(null)}
        onConfirm={() => {
          const to = toggleStatus(c.coll, rec!.id, c.mod, rec!.id, c.nameOf(rec!));
          toast.success(`${c.singular} ${to === 'active' ? 'activated' : 'deactivated'}`, to === 'active' ? `${c.nameOf(rec!)} is available in tenant dropdowns again.` : `${c.nameOf(rec!)} is hidden from new tenant forms.`);
          setRec(null);
        }}
      />
    );
    return { ask: setRec, el };
  }

  function List() {
    const db = useDb();
    const nav = useNavigate();
    const t = useToggle();
    const rows = list(db).map((r) => ({ id: r.id, status: r.status, name: c.nameOf(r), ...c.row(r, db), rec: r }));
    type Row = (typeof rows)[number];
    const actions = (r: Row): RowAction[] => [
      { id: 'view', label: 'View', icon: 'visibility' }, { id: 'edit', label: 'Edit', icon: 'edit' }, { id: 'sep', label: '', separator: true },
      r.status === 'active' ? { id: 'toggle', label: 'Deactivate', icon: 'block', danger: true } : { id: 'toggle', label: 'Activate', icon: 'toggle_on' },
    ];
    const onAction = (r: Row, a: string) => (a === 'view' ? nav(`${c.path}/${r.id}`) : a === 'edit' ? nav(`${c.path}/${r.id}/edit`) : t.ask(r.rec as R));
    return (
      <>
        <ListPage
          title={c.title}
          crumbs={crumbs()}
          info={c.info}
          loadingKey={c.coll}
          activityHref={`${c.path}/activity`}
          actions={[
            <ExportButton key="ex" fileName={c.coll} headers={[...c.exportHeaders, 'Status']} rows={() => list(getDb()).map((r) => [...c.exportRow(r, getDb()), statusLabel(r.status)])} />,
            <L.Button key="add" variant="primary" icon="add" label={`Add ${c.singular}`} onClick={() => nav(`${c.path}/new`)} />,
          ]}
          table={{
            rows,
            tabs: STATUS_TABS(rows),
            searchPlaceholder: c.searchPlaceholder,
            filters: c.filters?.(db),
            columns: [
              { id: 'name', label: c.nameLabel, type: 'link', priority: 'high', sticky: 'start', minWidth: 220, locked: true, href: (r: Row) => `${c.path}/${r.id}` },
              ...c.columns(db),
              { id: 'updated', label: 'Last Updated', priority: 'low', render: (r: Row) => `${new Date(r.rec.updatedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} · ${r.rec.updatedBy}` },
              { id: 'status', label: 'Status', priority: 'high', sticky: 'end', width: 160, locked: true, render: statusCell<Row>((r) => ({ status: r.status }), actions, onAction) },
            ],
          }}
          empty={{ icon: c.icon, title: c.empty.title, description: c.empty.description, actionLabel: `Add ${c.singular}`, onAction: () => nav(`${c.path}/new`) }}
        />
        {t.el}
      </>
    );
  }

  function FormView() {
    const { id } = useParams();
    const db = useDb();
    const nav = useNavigate();
    const ex = id ? list(db).find((r) => r.id === id) : undefined;
    const { saving, run } = useSaving();
    const form = useForm<V>(c.initial(ex), (v) => c.rules(v, getDb(), ex));
    if (id && !ex) return <NotFound module={c.title} href={c.path} />;
    const save = () => {
      if (!form.validate()) return;
      const data = c.toData(form.values);
      run(() => {
        if (ex) {
          const rec = { ...ex, ...data, ...meta.touch() } as R;
          saveRecord(c.coll, rec, false);
          const fmt = (k: string, x: unknown) => (k === 'status' ? statusLabel(String(x)) : c.formatDiff ? c.formatDiff(k, x, getDb()) : Array.isArray(x) ? x.join(', ') : String(x ?? ''));
          const changes = diff(ex as Record<string, unknown>, rec as Record<string, unknown>, c.labels, fmt);
          if (changes.length) addActivity({ module: c.mod, recordId: rec.id, action: 'updated', text: `updated ${c.nameOf(rec)}`, changes });
          toast.success('Changes saved', `${c.nameOf(rec)} is updated across tenant workspaces.`);
          nav(`${c.path}/${rec.id}`);
        } else {
          const rec = { ...meta.create(), ...data } as R;
          saveRecord(c.coll, rec, true);
          addActivity({ module: c.mod, recordId: rec.id, action: 'created', text: `added ${c.singular.toLowerCase()} ${c.nameOf(rec)}` });
          toast.success(`${c.singular} added`, rec.status === 'active' ? `${c.nameOf(rec)} is now available to tenant workspaces.` : `${c.nameOf(rec)} is saved as Inactive.`);
          nav(`${c.path}/${rec.id}`);
        }
      });
    };
    const title = ex ? `Edit ${c.singular}` : `Add ${c.singular}`;
    return (
      <FormPage title={title} crumbs={crumbs(ex ? [{ label: c.nameOf(ex), href: `${c.path}/${ex.id}` }, { label: 'Edit' }] : [{ label: title }])} backTo={ex ? `${c.path}/${ex.id}` : c.path} dirty={form.dirty} saving={saving} onSave={save}>
        {c.form(form, db, ex)}
      </FormPage>
    );
  }

  function Detail() {
    const { id } = useParams();
    const db = useDb();
    const nav = useNavigate();
    const t = useToggle();
    const r = list(db).find((x) => x.id === id);
    if (!r) return <NotFound module={c.title} href={c.path} />;
    return (
      <DetailPage
        title={c.nameOf(r)}
        crumbs={crumbs([{ label: c.nameOf(r) }])}
        status={{ status: r.status }}
        actions={recordActions({ active: r.status === 'active', onToggle: () => t.ask(r), onActivity: () => nav(`${c.path}/${r.id}/activity`), onEdit: () => nav(`${c.path}/${r.id}/edit`) })}
        tabs={[
          { id: 'details', label: `${c.singular} Details`, content: <DetailsGrid items={[...c.details(r, db), { label: 'Status', value: <L.StatusBadge status={r.status} /> }, ...auditItems(r)]} /> },
          ...(c.extraTabs?.(r, db, nav) || []),
        ]}
      >
        {t.el}
      </DetailPage>
    );
  }

  function ModuleActivity() {
    const db = useDb();
    return <ActivityPage title="Activity" crumbs={crumbs([{ label: 'Activity' }])} entries={db.activity.filter((a) => a.module === c.mod)} />;
  }
  function RecordActivity() {
    const { id } = useParams();
    const db = useDb();
    const r = list(db).find((x) => x.id === id);
    if (!r) return <NotFound module={c.title} href={c.path} />;
    return <ActivityPage title="Activity" crumbs={crumbs([{ label: c.nameOf(r), href: `${c.path}/${r.id}` }, { label: 'Activity' }])} entries={db.activity.filter((a) => a.module === c.mod && a.recordId === r.id)} />;
  }

  return [
    { path: c.path, element: <List /> },
    { path: `${c.path}/new`, element: <FormView /> },
    { path: `${c.path}/activity`, element: <ModuleActivity /> },
    { path: `${c.path}/:id`, element: <Detail /> },
    { path: `${c.path}/:id/edit`, element: <FormView key="edit" /> },
    { path: `${c.path}/:id/activity`, element: <RecordActivity /> },
  ];
}

/** Case-insensitive duplicate test. */
export const same = (a?: string, b?: string) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
export const maxLen = (v: string, n: number, what: string) => (v.trim().length > n ? `${what} can be up to ${n} characters` : undefined);
