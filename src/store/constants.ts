export const CURRENT_USER = { name: 'Bilal Hassan', role: 'Super Admin', email: 'bilal@levotrade.io' };
export const DEMO_PASSWORD = 'demo1234';
export const PLATFORM_DOMAIN = 'levotrade.com';

/** Fixed industry / commodity list (Clients Management BRD). Packaging Types map to these. */
export const INDUSTRIES = ['Seafood', 'Vegetables & Fruits', 'Rice', 'Crops', 'Pink Salt', 'Leather', 'Dairy Products', 'Ethanol', 'Guar Gum'] as const;

export const SHIPMENT_MODES = ['Containerize', 'Bulk Non-Liquid', 'RO-RO', 'Bulk Liquid'] as const;

export const PORT_TYPES = ['Seaport', 'Airport', 'ICD'] as const;
export const PORT_TYPE_LABEL: Record<string, string> = { Seaport: 'Seaport', Airport: 'Airport', ICD: 'Inland Container Depot (ICD)' };

/** Site Settings defaults: the Levotrade brand (DS tokens --brand-primary and --accent). */
export const DEFAULT_PRIMARY = '#183538';
export const DEFAULT_SECONDARY = '#F2FC2A';
