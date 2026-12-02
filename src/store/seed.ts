import type { Activity, City, Country, DB, Incoterm, InspectionType, Notification, Packaging, PaymentTerm, Port } from './types';
import { COUNTRY_LIST } from './countries';
import { DEFAULT_PRIMARY, DEFAULT_SECONDARY } from './constants';
import { buildClientSeed } from './seedClients';

export const SCHEMA_VERSION = 3;

export const seedAccount = () => ({ name: 'Bilal Hassan', email: 'bilal@levotrade.io', phone: '+92 300 5551234', designation: 'Platform Operations Lead', role: 'Super Admin', password: 'demo1234', passwordChangedAt: daysAgoISO(75), updatedAt: daysAgoISO(75) });
function daysAgoISO(d: number) { const t = new Date(); t.setDate(t.getDate() - d); t.setHours(10, 0, 0, 0); return t.toISOString(); }

const ADMIN = 'Bilal Hassan';
const OTHER = 'Sana Iqbal';
const daysAgo = (d: number, h = 10, m = 0) => {
  const t = new Date();
  t.setDate(t.getDate() - d);
  t.setHours(h, m, 0, 0);
  return t.toISOString();
};
const audit = (id: string, d: number, by = ADMIN, upd = d, updBy = by) => ({ id, createdAt: daysAgo(d), createdBy: by, updatedAt: daysAgo(upd, 15, 20), updatedBy: updBy });

export function buildSeed(): DB {
  const countries: Country[] = COUNTRY_LIST.map(([code, name]) => ({ id: code, code, name }));

  const inspectionTypes: InspectionType[] = [
    ['it1', 'Phytosanitary Inspection', 'active'],
    ['it2', 'Veterinary / Health Check', 'active'],
    ['it3', 'SGS Quality Inspection', 'active'],
    ['it4', 'Fumigation Certificate Check', 'active'],
    ['it5', 'Halal Compliance Audit', 'active'],
    ['it6', 'Pre-shipment Weight Survey', 'inactive'],
  ].map(([id, name, status], i) => ({ ...audit(id, 80 - i * 6), name, status: status as 'active' | 'inactive' }));

  const paymentTerms: PaymentTerm[] = [
    ['pt1', '100% Advance TT', 'active'],
    ['pt2', 'LC at Sight', 'active'],
    ['pt3', 'DP 30 Days', 'active'],
    ['pt4', 'DA 60 Days', 'active'],
    ['pt5', '30% Advance, 70% against BL Copy', 'active'],
    ['pt6', 'Open Account 90 Days', 'inactive'],
  ].map(([id, title, status], i) => ({ ...audit(id, 78 - i * 5), title, status: status as 'active' | 'inactive' }));

  const incoterms: Incoterm[] = [
    ['EXW', 'Ex Works'], ['FCA', 'Free Carrier'], ['CPT', 'Carriage Paid To'], ['CIP', 'Carriage and Insurance Paid To'],
    ['DAP', 'Delivered at Place'], ['DPU', 'Delivered at Place Unloaded'], ['DDP', 'Delivered Duty Paid'],
    ['FAS', 'Free Alongside Ship'], ['FOB', 'Free on Board'], ['CFR', 'Cost and Freight'], ['CIF', 'Cost, Insurance and Freight'],
  ].map(([code, description], i) => ({ ...audit('ic' + (i + 1), 90), code, description, status: code === 'DPU' ? 'inactive' : 'active' }));

  const packaging: Packaging[] = [
    ['pk1', 'Insulated Styrofoam Box', ['Seafood']],
    ['pk2', 'Master Carton', ['Seafood', 'Vegetables & Fruits', 'Dairy Products']],
    ['pk3', 'Corrugated Box', ['Vegetables & Fruits']],
    ['pk4', 'Plastic Crate', ['Vegetables & Fruits']],
    ['pk5', 'PP Woven Bag 50 kg', ['Rice', 'Crops', 'Guar Gum']],
    ['pk6', 'Jute Bag', ['Rice', 'Crops']],
    ['pk7', 'Jumbo Bag (FIBC)', ['Pink Salt', 'Crops', 'Guar Gum']],
    ['pk8', 'Wooden Pallet', ['Pink Salt', 'Leather']],
    ['pk9', 'Flexitank', ['Ethanol']],
    ['pk10', 'ISO Tank', ['Ethanol']],
    ['pk11', 'Wet-blue Bale', ['Leather']],
    ['pk12', 'Block Frozen Carton', ['Seafood'], 'inactive'],
  ].map(([id, title, industries, status], i) => ({ ...audit(id as string, 70 - i * 3), title: title as string, industries: industries as string[], status: (status as 'inactive') || 'active' }));

  const cityDefs: [string, string, string, ('active' | 'inactive')?][] = [
    ['ct1', 'Karachi', 'pk'], ['ct2', 'Lahore', 'pk'], ['ct3', 'Islamabad', 'pk'], ['ct4', 'Faisalabad', 'pk'], ['ct5', 'Sialkot', 'pk'],
    ['ct6', 'Multan', 'pk'], ['ct7', 'Peshawar', 'pk'], ['ct8', 'Quetta', 'pk'], ['ct9', 'Hyderabad', 'pk'], ['ct10', 'Rawalpindi', 'pk'],
    ['ct11', 'Gujranwala', 'pk'], ['ct12', 'Sukkur', 'pk', 'inactive'],
    ['ct13', 'Dubai', 'ae'], ['ct14', 'Jebel Ali', 'ae'], ['ct15', 'Abu Dhabi', 'ae'], ['ct16', 'Jeddah', 'sa'], ['ct17', 'Dammam', 'sa'],
    ['ct18', 'Shanghai', 'cn'], ['ct19', 'Ningbo', 'cn'], ['ct20', 'Rotterdam', 'nl'], ['ct21', 'Hamburg', 'de'], ['ct22', 'Felixstowe', 'gb'],
    ['ct23', 'Port Klang', 'my'], ['ct24', 'Singapore', 'sg'], ['ct25', 'Colombo', 'lk'], ['ct26', 'Hamad', 'qa'], ['ct27', 'Sohar', 'om'],
    ['ct28', 'New York', 'us'], ['ct29', 'Busan', 'kr'], ['ct30', 'Ho Chi Minh City', 'vn'],
  ];
  const cities: City[] = cityDefs.map(([id, name, countryId, status], i) => ({ ...audit(id, 100 - i), name, countryId, status: status || 'active' }));

  const portDefs: [string, string, string, string, string, Port['type'], ('active' | 'inactive')?][] = [
    ['po1', 'Karachi Port (KPT)', 'PKKHI', 'pk', 'ct1', 'Seaport'],
    ['po2', 'Port Muhammad Bin Qasim', 'PKBQM', 'pk', 'ct1', 'Seaport'],
    ['po3', 'Jinnah International Airport', 'PKKHI-A', 'pk', 'ct1', 'Airport'],
    ['po4', 'Lahore Dry Port (Mughalpura)', 'PKLHE-D', 'pk', 'ct2', 'ICD'],
    ['po5', 'Allama Iqbal International Airport', 'PKLHE-A', 'pk', 'ct2', 'Airport'],
    ['po6', 'Faisalabad Dry Port', 'PKLYP-D', 'pk', 'ct4', 'ICD'],
    ['po7', 'Sialkot Dry Port', 'PKSKT-D', 'pk', 'ct5', 'ICD'],
    ['po8', 'Multan Dry Port', 'PKMUX-D', 'pk', 'ct6', 'ICD', 'inactive'],
    ['po9', 'Peshawar Dry Port', 'PKPEW-D', 'pk', 'ct7', 'ICD'],
    ['po10', 'Islamabad International Airport', 'PKISB-A', 'pk', 'ct3', 'Airport'],
    ['po11', 'Jebel Ali Port', 'AEJEA', 'ae', 'ct14', 'Seaport'],
    ['po12', 'Port Rashid', 'AEDXB', 'ae', 'ct13', 'Seaport'],
    ['po13', 'Jeddah Islamic Port', 'SAJED', 'sa', 'ct16', 'Seaport'],
    ['po14', 'King Abdulaziz Port', 'SADMM', 'sa', 'ct17', 'Seaport'],
    ['po15', 'Port of Shanghai', 'CNSHA', 'cn', 'ct18', 'Seaport'],
    ['po16', 'Ningbo-Zhoushan Port', 'CNNGB', 'cn', 'ct19', 'Seaport'],
    ['po17', 'Port of Rotterdam', 'NLRTM', 'nl', 'ct20', 'Seaport'],
    ['po18', 'Port of Hamburg', 'DEHAM', 'de', 'ct21', 'Seaport'],
    ['po19', 'Port of Felixstowe', 'GBFXT', 'gb', 'ct22', 'Seaport'],
    ['po20', 'Port Klang (Westports)', 'MYPKG', 'my', 'ct23', 'Seaport'],
    ['po21', 'Port of Singapore', 'SGSIN', 'sg', 'ct24', 'Seaport'],
    ['po22', 'Port of Colombo', 'LKCMB', 'lk', 'ct25', 'Seaport'],
    ['po23', 'Hamad Port', 'QAHMD', 'qa', 'ct26', 'Seaport'],
    ['po24', 'Port of Sohar', 'OMSOH', 'om', 'ct27', 'Seaport'],
    ['po25', 'Port of New York and New Jersey', 'USNYC', 'us', 'ct28', 'Seaport'],
    ['po26', 'Port of Busan', 'KRPUS', 'kr', 'ct29', 'Seaport'],
    ['po27', 'Cat Lai Terminal', 'VNSGN', 'vn', 'ct30', 'Seaport'],
  ];
  const ports: Port[] = portDefs.map(([id, name, _code, countryId, cityId, type, status], i) => ({ ...audit(id, 95 - i), name, countryId, cityId, type, status: status || 'active' }));

  const activity: Activity[] = [
    { id: 'a1', module: 'site', recordId: 'site', user: ADMIN, at: daysAgo(12, 11, 5), action: 'updated', text: 'updated Site Settings', changes: [{ field: 'Primary Contact Email', from: 'info@levotrade.io', to: 'support@levotrade.io' }] },
    { id: 'a2', module: 'ports', recordId: 'po8', user: OTHER, at: daysAgo(6, 14, 40), action: 'disabled', text: 'deactivated Multan Dry Port', changes: [{ field: 'Status', from: 'Active', to: 'Inactive' }] },
    { id: 'a3', module: 'packaging', recordId: 'pk2', user: ADMIN, at: daysAgo(4, 9, 15), action: 'updated', text: 'updated Master Carton', changes: [{ field: 'Industries', from: 'Seafood, Vegetables & Fruits', to: 'Seafood, Vegetables & Fruits, Dairy Products' }] },
    { id: 'a4', module: 'incoterms', recordId: 'ic6', user: ADMIN, at: daysAgo(3, 16, 2), action: 'disabled', text: 'deactivated DPU', changes: [{ field: 'Status', from: 'Active', to: 'Inactive' }] },
    { id: 'a5', module: 'cities', recordId: 'ct12', user: OTHER, at: daysAgo(2, 12, 30), action: 'disabled', text: 'deactivated Sukkur', changes: [{ field: 'Status', from: 'Active', to: 'Inactive' }] },
    { id: 'a6', module: 'inspection', recordId: 'it5', user: ADMIN, at: daysAgo(1, 10, 10), action: 'created', text: 'added inspection type Halal Compliance Audit' },
    { id: 'a7', module: 'payment-terms', recordId: 'pt5', user: ADMIN, at: daysAgo(0, 9, 45), action: 'created', text: 'added payment term 30% Advance, 70% against BL Copy' },
  ];
  // Created entries for every seeded record, so record activity pages aren't empty.
  const created = (module: string, id: string, at: string, by: string, text: string): Activity => ({ id: 'c_' + id, module, recordId: id, user: by, at, action: 'created', text });
  activity.push(
    ...inspectionTypes.filter((r) => r.id !== 'it5').map((r) => created('inspection', r.id, r.createdAt, r.createdBy, `added inspection type ${r.name}`)),
    ...paymentTerms.filter((r) => r.id !== 'pt5').map((r) => created('payment-terms', r.id, r.createdAt, r.createdBy, `added payment term ${r.title}`)),
    ...incoterms.map((r) => created('incoterms', r.id, r.createdAt, r.createdBy, `added incoterm ${r.code}`)),
    ...packaging.map((r) => created('packaging', r.id, r.createdAt, r.createdBy, `added packaging ${r.title}`)),
    ...cities.map((r) => created('cities', r.id, r.createdAt, r.createdBy, `added city ${r.name}`)),
    ...ports.map((r) => created('ports', r.id, r.createdAt, r.createdBy, `added port ${r.name}`)),
  );

  const notifications: Notification[] = [
    { id: 'n1', at: daysAgo(0, 9, 46), unread: true, module: 'masterdata', moduleLabel: 'Payment Terms', icon: 'payments', message: 'Bilal Hassan added the payment term 30% Advance, 70% against BL Copy.', href: '/master-data/payment-terms/pt5' },
    { id: 'n2', at: daysAgo(2, 12, 31), unread: true, module: 'masterdata', moduleLabel: 'Cities', icon: 'apartment', message: 'Sana Iqbal deactivated Sukkur. It no longer appears in tenant address forms.', href: '/master-data/cities/ct12' },
    { id: 'n3', at: daysAgo(6, 14, 41), unread: false, module: 'masterdata', moduleLabel: 'Ports', icon: 'directions_boat', message: 'Sana Iqbal deactivated Multan Dry Port.', href: '/master-data/ports/po8' },
    { id: 'n4', at: daysAgo(12, 11, 6), unread: false, module: 'config', moduleLabel: 'Site Settings', icon: 'settings', message: 'Site Settings were updated. The platform cache was refreshed.', href: '/site-settings' },
  ];

  const cs = buildClientSeed();
  activity.push(...cs.activity);
  notifications.unshift(...cs.notifications);
  return {
    version: SCHEMA_VERSION,
    clientTypes: cs.clientTypes, clients: cs.clients, released: cs.released, account: seedAccount(),
    inspectionTypes, paymentTerms, incoterms, packaging, countries, cities, ports,
    site: {
      companyName: 'Levotrade',
      siteTitle: 'Levotrade — Export Trade Platform',
      tagline: 'One platform for exporters and the agents who move their goods.',
      contactEmail: 'support@levotrade.io',
      supportPhone: '+92 21 3456 7890',
      whatsapp: '+92 300 1234567',
      primaryColor: DEFAULT_PRIMARY,
      secondaryColor: DEFAULT_SECONDARY,
      mainLogo: null, emailLogo: null, siteIcon: null, favicon: null,
      updatedAt: daysAgo(12, 11, 5),
      updatedBy: ADMIN,
      cacheVersion: 7,
    },
    activity: activity.sort((a, b) => b.at.localeCompare(a.at)),
    notifications: notifications.sort((a, b) => b.at.localeCompare(a.at)),
  };
}
