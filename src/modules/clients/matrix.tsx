import { useState, type ReactNode } from 'react';
import { L } from '../../ds';
import { ConfirmDialog } from '../../engine/Confirm';
import { dependentsOf, missingPrereqs, moduleLabel, selectWithCore, type ModuleDef } from '../../store/modules';

const names = (ids: string[]) => ids.map(moduleLabel).join(', ');

/** Dependency-aware module checklist shared by Client Types (template) and Clients (tenant permissions).
 *  - A module stays locked until every prerequisite is selected.
 *  - Selecting a module auto-selects its mandatory core sub-dependencies (tagged "Auto-selected").
 *  - Unchecking a module that others depend on asks first, then unchecks every downstream module. */
export function ModuleMatrix({ catalog, value, onChange, readOnly, auto = [], onAuto, onCascade, meta, metaLabel, invalid, footnote }: {
  catalog: ModuleDef[];
  value: string[];
  onChange?: (next: string[]) => void;
  readOnly?: boolean;
  /** Modules auto-selected in this editing session. */
  auto?: string[];
  onAuto?: (auto: string[]) => void;
  /** Called when unchecking a parent also unchecked its dependents. */
  onCascade?: (parent: string, deps: string[]) => void;
  /** Extra column per module (records, retained data…). */
  meta?: (m: ModuleDef) => ReactNode;
  metaLabel?: string;
  invalid?: boolean;
  footnote?: ReactNode;
}) {
  const [cascade, setCascade] = useState<{ id: string; deps: string[] } | null>(null);
  const groups = Array.from(new Set(catalog.map((m) => m.group)));
  const has = (id: string) => value.includes(id);
  const order = (ids: string[]) => catalog.filter((m) => ids.includes(m.id)).map((m) => m.id);

  const check = (id: string) => {
    const r = selectWithCore(id, value, catalog);
    onChange?.(order(r.sel));
    onAuto?.(Array.from(new Set([...auto.filter((a) => a !== id), ...r.auto])));
  };
  const uncheck = (id: string) => {
    const deps = dependentsOf(id, catalog).filter(has);
    if (deps.length) { setCascade({ id, deps }); return; }
    onChange?.(value.filter((x) => x !== id));
    onAuto?.(auto.filter((a) => a !== id));
  };
  const selectAll = () => {
    const all = catalog.map((m) => m.id);
    onAuto?.(Array.from(new Set([...auto, ...catalog.filter((m) => m.core && !has(m.id)).map((m) => m.id)])));
    onChange?.(all);
  };
  const cols = 3 + (meta ? 1 : 0);

  return (
    <div className={'ca-perm-wrap adm-matrix' + (invalid ? ' is-invalid' : '')} id="f-modules" tabIndex={-1}>
      {!readOnly ? (
        <div className="adm-matrix__bar">
          <span><b>{value.length}</b> of {catalog.length} modules selected</span>
          <L.Button size="sm" variant="ghost" icon="done_all" label="Select all" disabled={value.length === catalog.length} onClick={selectAll} />
        </div>
      ) : null}
      <table className="ca-perm-table adm-matrix__table">
        <thead>
          <tr>
            {readOnly ? null : <th className="is-c adm-matrix__cb" aria-label="Selected" />}
            <th>Module</th>
            <th>Requires</th>
            {meta ? <th className="adm-matrix__meta">{metaLabel}</th> : null}
            {readOnly ? <th className="is-c">Included</th> : null}
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => [
            <tr key={'g-' + g}><td className="is-group" colSpan={cols}>{g}</td></tr>,
            ...catalog.filter((m) => m.group === g).map((m) => {
              const missing = missingPrereqs(m.id, value);
              const locked = missing.length > 0;
              const on = has(m.id);
              const lockText = locked ? `Select prerequisite module ${names(missing)} first to enable ${m.label}.` : '';
              return (
                <tr key={m.id} className={(locked && !on ? 'is-locked' : '') + (on ? ' is-on' : '')} data-module={m.id}>
                  {readOnly ? null : (
                    <td className="is-c adm-matrix__cb">
                      {locked && !on ? (
                        <L.Tooltip content={lockText}><span className="adm-matrix__lock" tabIndex={0} aria-label={lockText}><L.Checkbox ariaLabel={m.label} checked={false} disabled /></span></L.Tooltip>
                      ) : (
                        <L.Checkbox ariaLabel={m.label} checked={on} onChange={(c: boolean) => (c ? check(m.id) : uncheck(m.id))} />
                      )}
                    </td>
                  )}
                  <td>
                    <span className="adm-matrix__name">{m.label}</span>
                    {m.core ? <L.Tag label="Core" variant="gray" /> : null}
                    {auto.includes(m.id) && on ? <L.Tag label="Auto-selected" variant="outline" color="teal" /> : null}
                    {locked && !on && !readOnly ? <span className="adm-matrix__hint"><L.Icon name="lock" size={16} />{lockText}</span> : null}
                  </td>
                  <td className="adm-matrix__req">{m.requires?.length ? m.requires.map((r) => <span key={r} className={value.includes(r) ? '' : 'is-missing'}>{moduleLabel(r)}</span>) : <span className="is-none">Independent</span>}</td>
                  {meta ? <td className="adm-matrix__meta">{meta(m)}</td> : null}
                  {readOnly ? <td className="is-c">{on ? <span className="ca-perm-yes" aria-label="Included"><L.Icon name="check_circle" size={20} /></span> : <span className="ca-perm-no" aria-label="Not included">—</span>}</td> : null}
                </tr>
              );
            }),
          ])}
        </tbody>
      </table>
      {footnote ? <div className="adm-matrix__foot">{footnote}</div> : null}
      <ConfirmDialog
        open={!!cascade}
        tone="danger"
        title={cascade ? `Uncheck ${moduleLabel(cascade.id)}?` : ''}
        description={cascade ? `Warning: Unchecking ${moduleLabel(cascade.id)} will also disable dependent modules: ${names(cascade.deps)}. Confirm to proceed.` : ''}
        confirmLabel={cascade ? `Uncheck ${cascade.deps.length + 1} modules` : 'Uncheck'}
        confirmIcon="block"
        onCancel={() => setCascade(null)}
        onConfirm={() => {
          const drop = new Set([cascade!.id, ...cascade!.deps]);
          onChange?.(value.filter((x) => !drop.has(x)));
          onAuto?.(auto.filter((a) => !drop.has(a)));
          onCascade?.(cascade!.id, cascade!.deps);
          setCascade(null);
        }}
      />
    </div>
  );
}
