import { useNavigate } from 'react-router-dom';
import { L } from '../../ds';
import { getDb } from '../../store/db';
import type { City, DB, Incoterm, InspectionType, Packaging, PaymentTerm, Port } from '../../store/types';
import { P } from '../../app/nav';
import { INDUSTRIES, PORT_TYPES, PORT_TYPE_LABEL } from '../../store/constants';
import { F, Grid, Spacer, StatusF, req, type Form } from '../../engine/form';
import { masterModule, maxLen, same } from './engine';

const HIDE = 'It will be hidden from new dropdowns in Exporter and Clearance Agent workspaces. Documents that already use it keep it.';
const countryName = (db: DB, id: string) => db.countries.find((c) => c.id === id)?.name || '';
const cityName = (db: DB, id: string) => db.cities.find((c) => c.id === id)?.name || '';
const industryOptions = INDUSTRIES.map((i) => ({ value: i, label: i }));
export const countryOptions = (db: DB) => db.countries.map((c) => ({ value: c.id, label: c.name, flag: c.code }));

/* ================= Inspection Types ================= */
type ITForm = { name: string; status: string };
export const inspectionRoutes = masterModule<InspectionType, ITForm>({
  coll: 'inspectionTypes', mod: 'inspection', title: 'Inspection Types', singular: 'Inspection Type', path: P.inspection, icon: 'done_all',
  info: 'Pre-shipment inspection categories offered to exporters. Inspection fees are recorded on each shipment, not here.',
  nameOf: (r) => r.name, nameLabel: 'Inspection Category Name',
  row: () => ({}), columns: () => [],
  searchPlaceholder: 'Search inspection type',
  exportHeaders: ['Inspection category name'], exportRow: (r) => [r.name],
  empty: { title: 'No inspection types yet', description: 'Add the pre-shipment inspection categories exporters can choose.' },
  consequence: (r) => `${r.name}: ${HIDE}`,
  initial: (ex) => ({ name: ex?.name || '', status: ex?.status || 'active' }),
  rules: (v, db, ex) => ({
    name: req(v.name, 'Enter the inspection category name') || maxLen(v.name, 100, 'Inspection category name')
      || (db.inspectionTypes.some((r) => r.id !== ex?.id && same(r.name, v.name)) ? 'Inspection Type name already exists.' : undefined),
  }),
  form: (form) => (
    <L.FormSection icon="assignment" title="Inspection Type Details">
      <Grid>
        <F form={form} name="name" label="Inspection Category Name" required><L.TextInput placeholder="e.g. Phytosanitary Inspection" /></F>
        <StatusF form={form} />
        <Spacer />
      </Grid>
    </L.FormSection>
  ),
  toData: (v) => ({ name: v.name.trim(), status: v.status as 'active' }),
  labels: { name: 'Inspection category name', status: 'Status' },
  details: (r) => [{ label: 'Inspection Category Name', value: r.name }],
});

/* ================= Payment Terms ================= */
type PTForm = { title: string; status: string };
export const paymentTermRoutes = masterModule<PaymentTerm, PTForm>({
  coll: 'paymentTerms', mod: 'payment-terms', title: 'Payment Terms', singular: 'Payment Term', path: P.paymentTerms, icon: 'payments',
  nameOf: (r) => r.title, nameLabel: 'Title',
  row: () => ({}), columns: () => [],
  searchPlaceholder: 'Search payment term',
  exportHeaders: ['Title'], exportRow: (r) => [r.title],
  empty: { title: 'No payment terms yet', description: 'Add the payment arrangements tenants can use on trade documents.' },
  consequence: (r) => `${r.title}: ${HIDE}`,
  initial: (ex) => ({ title: ex?.title || '', status: ex?.status || 'active' }),
  rules: (v, db, ex) => ({
    title: req(v.title, 'Enter the payment term title') || maxLen(v.title, 100, 'Title')
      || (db.paymentTerms.some((r) => r.id !== ex?.id && same(r.title, v.title)) ? 'Payment term title already exists.' : undefined),
  }),
  form: (form) => (
    <L.FormSection icon="payments" title="Payment Term Details">
      <Grid>
        <F form={form} name="title" label="Title" required><L.TextInput placeholder="e.g. LC at Sight" /></F>
        <StatusF form={form} />
        <Spacer />
      </Grid>
    </L.FormSection>
  ),
  toData: (v) => ({ title: v.title.trim(), status: v.status as 'active' }),
  labels: { title: 'Title', status: 'Status' },
  details: (r) => [{ label: 'Title', value: r.title }],
});

/* ================= Incoterms ================= */
type ICForm = { code: string; description: string; status: string };
export const incotermRoutes = masterModule<Incoterm, ICForm>({
  coll: 'incoterms', mod: 'incoterms', title: 'Incoterms', singular: 'Incoterm', path: P.incoterms, icon: 'description',
  info: 'ICC International Commercial Terms offered on Proforma and Commercial Invoices.',
  nameOf: (r) => r.code, nameLabel: 'Incoterm Code',
  row: (r) => ({ description: r.description }),
  columns: () => [{ id: 'description', label: 'Full Name', priority: 'high', minWidth: 240 }],
  searchPlaceholder: 'Search code or name',
  exportHeaders: ['Incoterm code', 'Full name'], exportRow: (r) => [r.code, r.description],
  empty: { title: 'No incoterms yet', description: 'Add the ICC trade terms tenants can choose.' },
  consequence: (r) => `${r.code}: ${HIDE}`,
  initial: (ex) => ({ code: ex?.code || '', description: ex?.description || '', status: ex?.status || 'active' }),
  rules: (v, db, ex) => ({
    code: req(v.code, 'Enter the incoterm code') || maxLen(v.code, 20, 'Incoterm code')
      || (db.incoterms.some((r) => r.id !== ex?.id && same(r.code, v.code)) ? 'Incoterm already exists.' : undefined),
    description: maxLen(v.description, 100, 'Full name'),
  }),
  form: (form) => (
    <L.FormSection icon="description" title="Incoterm Details">
      <Grid>
        <F form={form} name="code" label="Incoterm Code" required hint="Saved in capitals"><UpperInput placeholder="e.g. FOB" /></F>
        <F form={form} name="description" label="Full Name" qualifier="(optional)"><L.TextInput placeholder="e.g. Free on Board" /></F>
        <StatusF form={form} />
      </Grid>
    </L.FormSection>
  ),
  toData: (v) => ({ code: v.code.trim().toUpperCase(), description: v.description.trim(), status: v.status as 'active' }),
  labels: { code: 'Incoterm code', description: 'Full name', status: 'Status' },
  details: (r) => [{ label: 'Incoterm Code', value: r.code }, { label: 'Full Name', value: r.description }],
});

function UpperInput(props: { value?: string; onChange?: (v: string) => void; id?: string; placeholder?: string; invalid?: boolean; describedBy?: string }) {
  return <L.TextInput {...props} onChange={(v: string) => props.onChange?.(v.toUpperCase().replace(/\s+/g, ' '))} />;
}

/* ================= Packaging Types ================= */
type PKForm = { title: string; industries: string[]; status: string };
export const packagingRoutes = masterModule<Packaging, PKForm>({
  coll: 'packaging', mod: 'packaging', title: 'Packaging Types', singular: 'Packaging', path: P.packaging, icon: 'package_2',
  info: 'Exporters only see the packaging mapped to their industry.',
  nameOf: (r) => r.title, nameLabel: 'Packaging Title',
  row: (r) => ({ industries: r.industries }),
  columns: () => [{ id: 'industries', label: 'Industries', type: 'chips', maxTags: 3, priority: 'high', minWidth: 280 }],
  filters: () => [{ id: 'industries', label: 'Industry', options: industryOptions, accessor: (r: { industries: string[] }) => r.industries }],
  searchPlaceholder: 'Search packaging title',
  exportHeaders: ['Packaging title', 'Industries'], exportRow: (r) => [r.title, r.industries.join('; ')],
  empty: { title: 'No packaging types yet', description: 'Add packaging and map it to the industries that use it.' },
  consequence: (r) => `${r.title}: ${HIDE}`,
  initial: (ex) => ({ title: ex?.title || '', industries: ex?.industries || [], status: ex?.status || 'active' }),
  rules: (v, db, ex) => ({
    title: req(v.title, 'Enter the packaging title') || maxLen(v.title, 50, 'Packaging title')
      || (db.packaging.some((r) => r.id !== ex?.id && same(r.title, v.title) && r.industries.some((i) => v.industries.includes(i))) ? 'Packaging title already exists for this industry.' : undefined),
    industries: req(v.industries, 'Select at least one industry vertical.'),
  }),
  form: (form) => (
    <L.FormSection icon="inventory" title="Packaging Details">
      <Grid>
        <F form={form} name="title" label="Packaging Title" required><L.TextInput placeholder="e.g. Insulated Styrofoam Box" /></F>
        <F form={form} name="industries" label="Commodity / Industry" required hint="Exporters in these industries see this option"><L.MultiSelect options={industryOptions} placeholder="Select industries" /></F>
        <StatusF form={form} />
      </Grid>
    </L.FormSection>
  ),
  toData: (v) => ({ title: v.title.trim(), industries: INDUSTRIES.filter((i) => v.industries.includes(i)), status: v.status as 'active' }),
  labels: { title: 'Packaging title', industries: 'Industries', status: 'Status' },
  details: (r) => [
    { label: 'Packaging Title', value: r.title },
    { label: 'Commodity / Industry', value: <L.TagList items={r.industries.map((i) => ({ label: i, variant: 'outline' as const, color: 'teal' as const }))} />, span: 2 },
  ],
});

/* ================= Cities ================= */
type CTForm = { name: string; countryId: string; status: string };
export const cityRoutes = masterModule<City, CTForm>({
  coll: 'cities', mod: 'cities', title: 'Cities', singular: 'City', path: P.cities, icon: 'apartment',
  nameOf: (r) => r.name, nameLabel: 'City Name',
  row: (r, db) => ({ country: { label: countryName(db, r.countryId), code: db.countries.find((c) => c.id === r.countryId)?.code }, countryId: r.countryId, countryText: countryName(db, r.countryId), ports: db.ports.filter((p) => p.cityId === r.id).length }),
  columns: () => [
    { id: 'country', label: 'Country', type: 'flag', priority: 'high', minWidth: 200 },
    { id: 'ports', label: 'Ports', type: 'number', align: 'right', priority: 'medium' },
  ],
  filters: (db) => {
    const used = Array.from(new Set(db.cities.map((c) => c.countryId)));
    return [{ id: 'countryId', label: 'Country', options: used.map((id) => ({ value: id, label: countryName(db, id), flag: db.countries.find((c) => c.id === id)?.code })).sort((a, b) => a.label.localeCompare(b.label)) }];
  },
  searchPlaceholder: 'Search city or country',
  exportHeaders: ['City name', 'Country', 'Ports'], exportRow: (r, db) => [r.name, countryName(db, r.countryId), db.ports.filter((p) => p.cityId === r.id).length],
  empty: { title: 'No cities yet', description: 'Add cities and link them to a country.' },
  consequence: (r) => `${r.name} will be hidden from new address and port forms. Clients, ports and documents that already use it keep it.`,
  initial: (ex) => ({ name: ex?.name || '', countryId: ex?.countryId || new URLSearchParams(window.location.search).get('country') || 'pk', status: ex?.status || 'active' }),
  rules: (v, db, ex) => ({
    name: req(v.name, 'Enter the city name') || maxLen(v.name, 100, 'City name')
      || (db.cities.some((r) => r.id !== ex?.id && r.countryId === v.countryId && same(r.name, v.name)) ? 'City name already exists for this country.' : undefined),
    countryId: v.countryId && db.countries.some((c) => c.id === v.countryId) ? undefined : 'Select a valid country.',
  }),
  form: (form, db) => (
    <L.FormSection icon="location" title="City Details">
      <Grid>
        <F form={form} name="name" label="City Name" required><L.TextInput placeholder="e.g. Gwadar" /></F>
        <F form={form} name="countryId" label="Linked Country" required><L.Combobox options={countryOptions(db)} placeholder="Select country" /></F>
        <StatusF form={form} />
      </Grid>
    </L.FormSection>
  ),
  toData: (v) => ({ name: v.name.trim(), countryId: v.countryId, status: v.status as 'active' }),
  labels: { name: 'City name', countryId: 'Country', status: 'Status' },
  formatDiff: (k, x, db) => (k === 'countryId' ? countryName(db, String(x)) : String(x ?? '')),
  details: (r, db) => [
    { label: 'City Name', value: r.name },
    { label: 'Country', value: countryName(db, r.countryId), flag: db.countries.find((c) => c.id === r.countryId)?.code },
    { label: 'Ports', value: String(db.ports.filter((p) => p.cityId === r.id).length) },
  ],
  extraTabs: (r, db, nav) => [{ id: 'ports', label: 'Ports', count: db.ports.filter((p) => p.cityId === r.id).length, actions: [{ icon: 'add', label: 'Add Port', onClick: () => nav(`${P.ports}/new?city=${r.id}`) }], content: <PortsTable db={db} ports={db.ports.filter((p) => p.cityId === r.id)} addHref={`${P.ports}/new?city=${r.id}`} /> }],
});

/* ================= Ports ================= */
type POForm = { name: string; type: string; countryId: string; cityId: string; status: string };
const typeTag = (t: string) => <L.Tag label={t} variant="outline" color={t === 'Seaport' ? 'teal' : t === 'Airport' ? 'blue' : 'purple'} />;
export const portRoutes = masterModule<Port, POForm>({
  coll: 'ports', mod: 'ports', title: 'Ports', singular: 'Port', path: P.ports, icon: 'directions_boat',
  info: 'Ports of loading and discharge. Each port has its own status, so one port in a city can be switched off while another stays open.',
  nameOf: (r) => r.name, nameLabel: 'Port Name',
  row: (r, db) => ({ type: r.type, cityText: cityName(db, r.cityId), country: { label: countryName(db, r.countryId), code: db.countries.find((c) => c.id === r.countryId)?.code }, countryId: r.countryId, countryText: countryName(db, r.countryId) }),
  columns: () => [
    { id: 'type', label: 'Port Type', priority: 'high', render: (r: { type: string }) => typeTag(r.type) },
    { id: 'cityText', label: 'City', priority: 'high' },
    { id: 'country', label: 'Country', type: 'flag', priority: 'high', minWidth: 200 },
  ],
  filters: (db) => {
    const used = Array.from(new Set(db.ports.map((c) => c.countryId)));
    return [
      { id: 'type', label: 'Port Type', options: PORT_TYPES.map((t) => ({ value: t, label: PORT_TYPE_LABEL[t] })) },
      { id: 'countryId', label: 'Country', options: used.map((id) => ({ value: id, label: countryName(db, id), flag: db.countries.find((c) => c.id === id)?.code })).sort((a, b) => a.label.localeCompare(b.label)) },
    ];
  },
  searchPlaceholder: 'Search port, city or country',
  exportHeaders: ['Port name', 'Port type', 'City', 'Country'], exportRow: (r, db) => [r.name, r.type, cityName(db, r.cityId), countryName(db, r.countryId)],
  empty: { title: 'No ports yet', description: 'Add seaports, airports and dry ports for each city.' },
  consequence: (r) => `${r.name} will no longer be offered as a port of loading or discharge in shipping instructions. Documents that already use it keep it.`,
  initial: (ex) => {
    if (ex) return { name: ex.name, type: ex.type, countryId: ex.countryId, cityId: ex.cityId, status: ex.status };
    // Opened from a city's Ports tab (?city=…): country and city are filled in.
    const city = getDb().cities.find((c) => c.id === new URLSearchParams(window.location.search).get('city'));
    return { name: '', type: 'Seaport', countryId: city?.countryId || 'pk', cityId: city?.id || '', status: 'active' };
  },
  rules: (v, db, ex) => ({
    name: req(v.name, 'Port name is required.') || maxLen(v.name, 100, 'Port name')
      || (db.ports.some((r) => r.id !== ex?.id && r.cityId === v.cityId && same(r.name, v.name)) ? 'A port with this name already exists in this city.' : undefined),
    countryId: v.countryId ? undefined : 'Select a valid Country and City.',
    cityId: v.cityId && db.cities.some((c) => c.id === v.cityId && c.countryId === v.countryId) ? undefined : 'Select a valid Country and City.',
  }),
  form: (form, db, ex) => <PortFields form={form} db={db} editing={!!ex} />,
  toData: (v) => ({ name: v.name.trim(), type: v.type as Port['type'], countryId: v.countryId, cityId: v.cityId, status: v.status as 'active' }),
  labels: { name: 'Port name', type: 'Port type', countryId: 'Country', cityId: 'City', status: 'Status' },
  formatDiff: (k, x, db) => (k === 'countryId' ? countryName(db, String(x)) : k === 'cityId' ? cityName(db, String(x)) : String(x ?? '')),
  details: (r, db) => [
    { label: 'Port Name', value: r.name },
    { label: 'Port Type', value: typeTag(r.type) },
    { label: 'City', value: cityName(db, r.cityId) },
    { label: 'Country', value: countryName(db, r.countryId), flag: db.countries.find((c) => c.id === r.countryId)?.code },
  ],
});

function PortFields({ form, db }: { form: Form<POForm>; db: DB; editing: boolean }) {
  const v = form.values;
  const cities = db.cities.filter((c) => c.countryId === v.countryId && (c.status === 'active' || c.id === v.cityId));
  return (
    <L.FormSection icon="shipping" title="Port Details">
      <Grid>
        <F form={form} name="name" label="Port Name" required><L.TextInput placeholder="e.g. Karachi Port (KPT)" /></F>
        <F form={form} name="type" label="Port Type" required><L.SelectInput options={PORT_TYPES.map((t) => ({ value: t, label: PORT_TYPE_LABEL[t] }))} /></F>
        <StatusF form={form} />
      </Grid>
      <Grid>
        <div className="ca-field" onBlur={() => form.touch('countryId')}>
          <L.Field label="Country" required error={form.errors.countryId}>
            <L.Combobox id="f-countryId" options={countryOptions(db)} value={v.countryId} placeholder="Select country"
              onChange={(id: string) => form.setMany({ countryId: id || '', cityId: db.cities.some((c) => c.id === v.cityId && c.countryId === id) ? v.cityId : '' })} />
          </L.Field>
        </div>
        <F form={form} name="cityId" label="City" required hint={v.countryId && !cities.length ? 'No active cities in this country yet. Add one under Cities.' : undefined}>
          <L.SelectInput options={cities.map((c) => ({ value: c.id, label: c.name }))} placeholder={v.countryId ? 'Select city' : 'Select a country first'} disabled={!v.countryId} />
        </F>
        <Spacer />
      </Grid>
    </L.FormSection>
  );
}

/** Ports table used on the City and Country pages. */
export function PortsTable({ db, ports, addHref }: { db: DB; ports: Port[]; addHref: string }) {
  const nav = useNavigate();
  const rows = ports.map((p) => ({ id: p.id, name: p.name, type: p.type, city: cityName(db, p.cityId), status: p.status }));
  type R = (typeof rows)[number];
  return (
    <L.DataTableCard selectable={false} pageSize={10} rows={rows} searchPlaceholder="Search ports"
      tabs={[{ id: 'all', label: 'All', count: rows.length }, { id: 'active', label: 'Active', count: rows.filter((r) => r.status === 'active').length, filter: (r: R) => r.status === 'active' }, { id: 'inactive', label: 'Inactive', count: rows.filter((r) => r.status === 'inactive').length, filter: (r: R) => r.status === 'inactive' }]}
      columns={[
        { id: 'name', label: 'Port Name', type: 'link', priority: 'high', href: (r: R) => `${P.ports}/${r.id}` },
        { id: 'type', label: 'Port Type', render: (r: R) => typeTag(r.type) },
        { id: 'city', label: 'City' },
        { id: 'status', label: 'Status', render: (r: R) => <L.StatusBadge status={r.status} /> },
      ]}
      empty={<L.EmptyState icon="directions_boat" title="No ports yet" description="Add the seaports, airports and dry ports here." action={{ label: 'Add Port', icon: 'add', variant: 'primary', onClick: () => nav(addHref) }} />}
    />
  );
}
