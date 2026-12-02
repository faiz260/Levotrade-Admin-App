/* Workspace module catalog per Client Type, with prerequisite rules.
   ASSUMPTION (BRD gap): the BRDs give only the counts (Exporter 27, Clearing Agent 15) and a few dependency
   examples (Products → Storage / Print Stock; masters → Proforma Invoice / Remittance / Financials / Shipments).
   The Clearing Agent list is the Clearance Agent prototype's menu; the Exporter list is a draft to confirm. */

export type ClientTypeCode = 'EX' | 'CA' | 'IM' | 'TR';

export interface ModuleDef {
  id: string;
  label: string;
  group: string;
  type: ClientTypeCode;
  /** Every listed module must be selected first (prerequisite gating). */
  requires?: string[];
  /** Mandatory core sub-dependency: auto-selected as soon as its prerequisites are selected. */
  core?: boolean;
  /** Not yet released: shown in the catalog; publishing adds it to the template and every client of the type. */
  unreleased?: boolean;
  description?: string;
}

const ex = (id: string, label: string, group: string, o: Partial<ModuleDef> = {}): ModuleDef => ({ id: 'ex-' + id, label, group, type: 'EX', ...o, requires: o.requires?.map((r) => 'ex-' + r) });
const ca = (id: string, label: string, group: string, o: Partial<ModuleDef> = {}): ModuleDef => ({ id: 'ca-' + id, label, group, type: 'CA', ...o, requires: o.requires?.map((r) => 'ca-' + r) });

export const MODULES: ModuleDef[] = [
  // ---------- Exporter (27 released + 1 unreleased) ----------
  ex('customers', 'Customers (Consignees)', 'Master Data'),
  ex('products', 'Products', 'Master Data'),
  ex('suppliers', 'Suppliers', 'Master Data'),
  ex('warehouses', 'Warehouses', 'Master Data'),
  ex('banks', 'Banks & Accounts', 'Master Data'),
  ex('agents', 'Clearance Agents', 'Master Data', { description: 'Connected Clearance Agent workspaces' }),
  ex('storage', 'Storage', 'Inventory', { requires: ['products', 'warehouses'], core: true }),
  ex('print-stock', 'Print Stock', 'Inventory', { requires: ['products'] }),
  ex('stock-adjust', 'Stock Adjustments', 'Inventory', { requires: ['storage'] }),
  ex('proforma', 'Proforma Invoice', 'Sales & Documents', { requires: ['customers', 'products'] }),
  ex('commercial', 'Commercial Invoice', 'Sales & Documents', { requires: ['proforma'], core: true }),
  ex('packing', 'Packing List', 'Sales & Documents', { requires: ['commercial'], core: true }),
  ex('coo', 'Certificate of Origin', 'Sales & Documents', { requires: ['commercial'] }),
  ex('purchase', 'Purchase Orders', 'Sales & Documents', { requires: ['suppliers', 'products'] }),
  ex('shipments', 'Shipments', 'Shipments', { requires: ['proforma', 'agents'] }),
  ex('si', 'Shipping Instructions', 'Shipments', { requires: ['shipments'], core: true }),
  ex('inspections', 'Inspections', 'Shipments', { requires: ['shipments'] }),
  ex('customs', 'Customs Declarations', 'Shipments', { requires: ['shipments'] }),
  ex('ship-docs', 'Shipment Documents', 'Shipments', { requires: ['shipments'], core: true }),
  ex('remittance', 'Remittance', 'Finance', { requires: ['proforma', 'banks'] }),
  ex('financials', 'Financials', 'Finance', { requires: ['remittance'] }),
  ex('expenses', 'Expenses', 'Finance', { requires: ['shipments'] }),
  ex('lc', 'Letters of Credit', 'Finance', { requires: ['proforma', 'banks'], unreleased: true }),
  ex('export-reports', 'Export Reports', 'Reports', { requires: ['shipments'] }),
  ex('stock-reports', 'Stock Reports', 'Reports', { requires: ['storage'] }),
  ex('users', 'Users', 'Administration'),
  ex('roles', 'Roles', 'Administration', { requires: ['users'], core: true }),
  ex('activity', 'Activity Log', 'Administration'),

  // ---------- Clearing Agent (15 released + 1 unreleased) ----------
  ca('shippers', 'My Shippers', 'Master Data'),
  ca('commodities', 'Commodities', 'Master Data'),
  ca('pickup', 'Container Pickup Locations', 'Master Data'),
  ca('lines', 'Shipping Line & Vessel', 'Master Data'),
  ca('carriers', 'Carrier Management', 'Master Data'),
  ca('orders', 'Orders', 'Operations', { requires: ['shippers', 'commodities', 'pickup', 'lines', 'carriers'] }),
  ca('billing', 'Order Billings', 'Finance', { requires: ['orders'] }),
  ca('settlements', 'Settlements', 'Finance', { requires: ['billing'] }),
  ca('shipper-ledger', 'Shipper’s Ledger', 'Finance', { requires: ['billing'], core: true }),
  ca('carrier-ledger', 'Carrier Service Ledger', 'Finance', { requires: ['billing', 'carriers'] }),
  ca('reports', 'System Reports', 'Reports', { requires: ['orders'] }),
  ca('tracking', 'Container Tracking', 'Operations', { requires: ['orders'], unreleased: true }),
  ca('users', 'Users', 'Administration'),
  ca('roles', 'Roles', 'Administration', { requires: ['users'], core: true }),
  ca('activity', 'Activity Log', 'Administration'),
  ca('workspace', 'Workspace Settings', 'Administration'),
];

export const moduleById = (id: string) => MODULES.find((m) => m.id === id);
export const moduleLabel = (id: string) => moduleById(id)?.label || id;

/** Modules offered for a Client Type: released ones plus any published later. */
export function catalogFor(type: ClientTypeCode, released: string[]) {
  return MODULES.filter((m) => m.type === type && (!m.unreleased || released.includes(m.id)));
}

/** Prerequisites of `id` that are not in `sel`. */
export const missingPrereqs = (id: string, sel: string[]) => (moduleById(id)?.requires || []).filter((r) => !sel.includes(r));

/** Every module that depends on `id`, directly or further down. */
export function dependentsOf(id: string, within: ModuleDef[]): string[] {
  const out = new Set<string>();
  const walk = (x: string) => within.forEach((m) => { if (m.requires?.includes(x) && !out.has(m.id)) { out.add(m.id); walk(m.id); } });
  walk(id);
  return within.filter((m) => out.has(m.id)).map((m) => m.id);
}

/** Select `id` and auto-select every mandatory core module whose prerequisites are now met (repeats until stable). */
export function selectWithCore(id: string, sel: string[], within: ModuleDef[]) {
  const next = new Set([...sel, id]);
  const auto: string[] = [];
  let grew = true;
  while (grew) {
    grew = false;
    within.forEach((m) => {
      if (m.core && !next.has(m.id) && (m.requires || []).length && (m.requires || []).every((r) => next.has(r)) && (m.requires || []).some((r) => r === id || auto.includes(r))) {
        next.add(m.id); auto.push(m.id); grew = true;
      }
    });
  }
  return { sel: within.filter((m) => next.has(m.id)).map((m) => m.id), auto };
}

/** Modules in `sel` whose prerequisites are missing (must be empty to save). */
export const brokenIn = (sel: string[]) => sel.filter((id) => missingPrereqs(id, sel).length);
