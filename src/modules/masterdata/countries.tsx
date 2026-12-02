import { useNavigate, useParams } from 'react-router-dom';
import { L } from '../../ds';
import { useDb } from '../../store/db';
import { P } from '../../app/nav';
import { DetailPage, DetailsGrid, ExportButton, HOME, ListPage } from '../../engine/pages';
import { NotFound } from '../common';
import { PortsTable } from './index';

const TITLE = 'Countries';
const crumbs = (extra: { label: string; href?: string }[] = []) => [HOME, { label: 'Master Data' }, { label: TITLE, href: P.countries }, ...extra];
const readOnlyTag = <L.Tag label="System data · read-only" variant="gray" />;

function CountryList() {
  const db = useDb();
  const rows = db.countries.map((c) => ({
    id: c.id,
    country: { label: c.name, code: c.code },
    name: c.name,
    iso: c.code.toUpperCase(),
    cities: db.cities.filter((x) => x.countryId === c.id).length,
    ports: db.ports.filter((x) => x.countryId === c.id).length,
  }));
  type Row = (typeof rows)[number];
  return (
    <ListPage
      title={TITLE}
      crumbs={crumbs()}
      status={readOnlyTag}
      info="Pre-populated global directory. Countries can’t be added, edited or removed; add cities and ports under them instead."
      loadingKey="countries"
      actions={[<ExportButton key="ex" fileName="countries" headers={['Country', 'ISO code', 'Cities', 'Ports']} rows={() => rows.map((r) => [r.name, r.iso, r.cities, r.ports])} />]}
      table={{
        rows,
        tabs: [
          { id: 'all', label: 'All', count: rows.length },
          { id: 'cities', label: 'With cities', count: rows.filter((r) => r.cities).length, filter: (r: Row) => r.cities > 0 },
          { id: 'ports', label: 'With ports', count: rows.filter((r) => r.ports).length, filter: (r: Row) => r.ports > 0 },
        ],
        searchPlaceholder: 'Search country or ISO code',
        columns: [
          { id: 'country', label: 'Country', type: 'flag', priority: 'high', sticky: 'start', minWidth: 260, locked: true, accessor: (r: Row) => r.name, render: (r: Row) => <a className="adm-flag-link" href={`${P.countries}/${r.id}`}><L.FlagName label={r.name} code={r.country.code} /></a> },
          { id: 'iso', label: 'ISO Code', priority: 'high', width: 120 },
          { id: 'cities', label: 'Cities', type: 'number', align: 'right', priority: 'medium' },
          { id: 'ports', label: 'Ports', type: 'number', align: 'right', priority: 'medium' },
          {
            id: 'actions', label: '', sticky: 'end', width: 64, locked: true,
            render: (r: Row) => <ViewMenu id={r.id} />,
          },
        ],
      }}
      empty={{ icon: 'domain', title: 'No countries', description: 'The global country directory is loaded by the system.' }}
    />
  );
}

function ViewMenu({ id }: { id: string }) {
  const nav = useNavigate();
  return (
    <L.RowActionsButton
      actions={[{ id: 'view', label: 'View', icon: 'visibility' }, { id: 'city', label: 'Add City', icon: 'add' }]}
      onAction={(a: string) => nav(a === 'view' ? `${P.countries}/${id}` : `${P.cities}/new?country=${id}`)}
    />
  );
}

function CountryPage() {
  const { id } = useParams();
  const db = useDb();
  const nav = useNavigate();
  const c = db.countries.find((x) => x.id === id);
  if (!c) return <NotFound module={TITLE} href={P.countries} />;
  const cities = db.cities.filter((x) => x.countryId === c.id);
  const ports = db.ports.filter((x) => x.countryId === c.id);
  const crows = cities.map((x) => ({ id: x.id, name: x.name, ports: ports.filter((p) => p.cityId === x.id).length, status: x.status }));
  type CR = (typeof crows)[number];
  return (
    <DetailPage
      title={c.name}
      crumbs={crumbs([{ label: c.name }])}
      status={readOnlyTag}
      actions={[]}
      tabs={[
        {
          id: 'details', label: 'Country Details',
          content: <DetailsGrid items={[
            { label: 'Country', value: c.name, flag: c.code },
            { label: 'ISO Code', value: c.code.toUpperCase() },
            { label: 'Cities', value: String(cities.length) },
            { label: 'Ports', value: String(ports.length) },
            { label: 'Source', value: 'System-managed global directory' },
          ]} />,
        },
        {
          id: 'cities', label: 'Cities', count: cities.length,
          actions: [{ icon: 'add', label: 'Add City', onClick: () => nav(`${P.cities}/new?country=${c.id}`) }],
          content: (
            <L.DataTableCard selectable={false} pageSize={10} rows={crows} searchPlaceholder="Search cities"
              tabs={[{ id: 'all', label: 'All', count: crows.length }, { id: 'active', label: 'Active', count: crows.filter((r) => r.status === 'active').length, filter: (r: CR) => r.status === 'active' }, { id: 'inactive', label: 'Inactive', count: crows.filter((r) => r.status === 'inactive').length, filter: (r: CR) => r.status === 'inactive' }]}
              columns={[
                { id: 'name', label: 'City Name', type: 'link', priority: 'high', href: (r: CR) => `${P.cities}/${r.id}` },
                { id: 'ports', label: 'Ports', type: 'number', align: 'right' },
                { id: 'status', label: 'Status', render: (r: CR) => <L.StatusBadge status={r.status} /> },
              ]}
              empty={<L.EmptyState icon="apartment" title="No cities yet" description={`Add cities in ${c.name} so tenants can use them in addresses and ports.`} action={{ label: 'Add City', icon: 'add', variant: 'primary', onClick: () => nav(`${P.cities}/new?country=${c.id}`) }} />}
            />
          ),
        },
        {
          id: 'ports', label: 'Ports', count: ports.length,
          actions: [{ icon: 'add', label: 'Add Port', onClick: () => nav(`${P.ports}/new`) }],
          content: <PortsTable db={db} ports={ports} addHref={`${P.ports}/new`} />,
        },
      ]}
    />
  );
}

export const countryRoutes = [
  { path: P.countries, element: <CountryList /> },
  { path: `${P.countries}/:id`, element: <CountryPage /> },
];
