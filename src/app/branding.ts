import { useEffect } from 'react';
import { L } from '../ds';
import { useDb } from '../store/db';
import type { SiteSettings } from '../store/types';

export const HEX = /^#[0-9a-fA-F]{6}$/;

/** Mix a #rrggbb colour with black (amount < 0) or white (amount > 0). */
export function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount));
  return '#' + ch.map((c) => c.toString(16).padStart(2, '0')).join('');
}

export interface BrandCheck { ok: boolean; onPrimary: string | null; contrast: number; warnings: string[]; error: string | null }
export function checkColor(hex: string): BrandCheck | null {
  if (!HEX.test(hex)) return null;
  return L.checkBrand(hex) as BrandCheck;
}

/** Platform branding: primary → buttons, links, active states and navigation background (DS brand tokens);
 *  secondary → accent highlights (selection indicator, accent notices). Mapping per open item AI-01 (assumption). */
export function applyBranding(s: Pick<SiteSettings, 'primaryColor' | 'secondaryColor' | 'siteTitle' | 'favicon' | 'siteIcon'>) {
  if (HEX.test(s.primaryColor)) {
    L.applyTenantTheme({ brandPrimary: s.primaryColor, brandPrimaryHover: shade(s.primaryColor, -0.1), sidebarBg: s.primaryColor });
  }
  const root = document.documentElement.style;
  if (HEX.test(s.secondaryColor)) {
    root.setProperty('--accent', s.secondaryColor);
    root.setProperty('--accent-deep', shade(s.secondaryColor, -0.18));
    root.setProperty('--accent-shade', shade(s.secondaryColor, -0.55));
  }
  if (s.siteTitle) document.title = `LevoAdmin · ${s.siteTitle}`;
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
  const icon = s.favicon?.dataUrl || '/favicon.svg';
  if (link.href !== icon) { link.removeAttribute('type'); link.href = icon; }
}

/** Keeps the running app in step with the saved Site Settings (stands in for cache invalidation). */
export function BrandingSync() {
  const db = useDb();
  const s = db.site;
  useEffect(() => { applyBranding(s); }, [s.primaryColor, s.secondaryColor, s.siteTitle, s.favicon, s.siteIcon, s.cacheVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
