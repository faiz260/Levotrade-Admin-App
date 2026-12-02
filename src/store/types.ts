export type Status = 'active' | 'inactive';
export type ActivityAction = 'created' | 'updated' | 'enabled' | 'disabled' | 'email' | 'deleted' | 'status' | 'login';

export interface Activity {
  id: string;
  module: string;
  recordId: string;
  user: string;
  at: string;
  action: ActivityAction;
  text: string;
  changes?: { field: string; from?: string; to?: string }[];
}

export interface Notification {
  id: string;
  at: string;
  unread: boolean;
  module: 'clients' | 'billing' | 'config' | 'access' | 'masterdata' | 'success' | 'warning' | 'danger';
  moduleLabel: string;
  icon: string;
  message: string;
  href?: string;
}

export interface Audit {
  id: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface InspectionType extends Audit { name: string; status: Status }
export interface PaymentTerm extends Audit { title: string; status: Status }
export interface Incoterm extends Audit { code: string; description: string; status: Status }
export interface Packaging extends Audit { title: string; industries: string[]; status: Status }
/** Pre-populated, read-only. `code` is ISO 3166-1 alpha-2 (lowercase). */
export interface Country { id: string; code: string; name: string }
export interface City extends Audit { name: string; countryId: string; status: Status }
export interface Port extends Audit { name: string; countryId: string; cityId: string; type: 'Seaport' | 'Airport' | 'ICD'; status: Status }

export interface StoredFile { name: string; size: number; type?: string; dataUrl?: string }

export interface SiteSettings {
  companyName: string;
  siteTitle: string;
  tagline: string;
  contactEmail: string;
  supportPhone: string;
  whatsapp: string;
  primaryColor: string;
  secondaryColor: string;
  mainLogo: StoredFile | null;
  emailLogo: StoredFile | null;
  siteIcon: StoredFile | null;
  favicon: StoredFile | null;
  updatedAt: string;
  updatedBy: string;
  /** Bumped on every save: stands in for the global configuration cache key. */
  cacheVersion: number;
}

export interface DB {
  version: number;
  inspectionTypes: InspectionType[];
  paymentTerms: PaymentTerm[];
  incoterms: Incoterm[];
  packaging: Packaging[];
  countries: Country[];
  cities: City[];
  ports: Port[];
  site: SiteSettings;
  activity: Activity[];
  notifications: Notification[];
}
