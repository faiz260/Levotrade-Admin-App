import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { L, toast } from '../ds';
import { Shell } from '../app/Shell';
import { P } from '../app/nav';
import { HEX, checkColor } from '../app/branding';
import { diff, getDb, mutate, notify, useDb } from '../store/db';
import type { SiteSettings, StoredFile } from '../store/types';
import { DEFAULT_PRIMARY, DEFAULT_SECONDARY } from '../store/constants';
import { ActivityPage, HOME, useSaving } from '../engine/pages';
import { EMAIL, F, Grid, PkPhone, Spacer, phoneErr, req, useForm } from '../engine/form';
import { ConfirmDialog, DiscardConfirm } from '../engine/Confirm';
import { addActivity } from '../engine/records';
import { useDirtyGuard } from '../engine/dirtyGuard';
import { fmtDateTime } from '../lib/format';
import { CURRENT_USER } from '../store/constants';

const MOD = 'site';
const TITLE = 'Site Settings';
const crumbs = (extra: { label: string; href?: string }[] = []) => [HOME, { label: TITLE, href: P.site }, ...extra];

/* ================= Asset rules ================= */
type AssetKey = 'mainLogo' | 'emailLogo' | 'siteIcon' | 'favicon';
interface AssetRule { label: string; use: string; exts: string[]; maxBytes: number; maxLabel: string; square?: boolean; minW: number; minH: number; message: string }
const MB = 1024 * 1024;
export const ASSETS: Record<AssetKey, AssetRule> = {
  mainLogo: { label: 'Main Logo', use: 'Portal header navigation', exts: ['png', 'svg', 'webp'], maxBytes: 2 * MB, maxLabel: '2MB', minW: 120, minH: 32, message: 'Main logo must be PNG, SVG, or WebP under 2MB.' },
  emailLogo: { label: 'Email Logo', use: 'Notification and subscription invoice headers', exts: ['png', 'jpg', 'jpeg', 'webp'], maxBytes: 1 * MB, maxLabel: '1MB', minW: 120, minH: 32, message: 'Email logo must be PNG, JPEG, or WebP under 1MB.' },
  siteIcon: { label: 'Site Icon', use: 'Small UI badges', exts: ['png', 'svg', 'webp'], maxBytes: 1 * MB, maxLabel: '1MB', square: true, minW: 64, minH: 64, message: 'Site icon must be a square PNG, SVG, or WebP under 1MB.' },
  favicon: { label: 'Favicon', use: 'Browser tab icon', exts: ['ico', 'png', 'svg'], maxBytes: 512 * 1024, maxLabel: '512KB', square: true, minW: 16, minH: 16, message: 'Favicon must be a square ICO, PNG, or SVG under 512KB.' },
};
const caption = (r: AssetRule) => `${r.exts.filter((e) => e !== 'jpeg').map((e) => e.toUpperCase().replace('JPG', 'JPEG')).join(', ')} · up to ${r.maxLabel}${r.square ? ' · square' : ''} · at least ${r.minW}×${r.minH}px`;
const accept = (r: AssetRule) => r.exts.map((e) => '.' + e).join(',');

type Upload = StoredFile & { status?: 'uploading' | 'done' | 'error'; progress?: number; error?: string };

function readImage(f: File): Promise<{ dataUrl: string; w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read'));
    reader.onload = () => {
      const dataUrl = String(reader.result);
      if (/\.ico$/i.test(f.name)) { resolve({ dataUrl, w: 32, h: 32 }); return; }
      const img = new Image();
      img.onload = () => resolve({ dataUrl, w: img.naturalWidth || 0, h: img.naturalHeight || 0 });
      img.onerror = () => reject(new Error('decode'));
      img.src = dataUrl;
    };
    reader.readAsDataURL(f);
  });
}

function AssetSlot({ k, value, onChange, error, onError }: { k: AssetKey; value: Upload | null; onChange: (f: Upload | null) => void; error?: string; onError: (msg?: string) => void }) {
  const r = ASSETS[k];
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);
  const take = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    if (!r.exts.includes(ext) || f.size > r.maxBytes) { onError(r.message); return; }
    let img: { dataUrl: string; w: number; h: number };
    try { img = await readImage(f); } catch { onError(`${r.label} could not be read. Try another file.`); return; }
    const svg = ext === 'svg';
    if (!svg && (img.w < r.minW || img.h < r.minH)) { onError(`${r.label} must be at least ${r.minW}×${r.minH}px. This file is ${img.w}×${img.h}px.`); return; }
    if (r.square && !svg && img.w !== img.h) { onError(`${r.label} must be square. This file is ${img.w}×${img.h}px.`); return; }
    onError(undefined);
    let p = 0;
    onChange({ name: f.name, size: f.size, type: f.type, status: 'uploading', progress: 0 });
    timer.current = window.setInterval(() => {
      p += 25;
      if (p >= 100) {
        if (timer.current) clearInterval(timer.current);
        onChange({ name: f.name, size: f.size, type: f.type, status: 'done', progress: 100, dataUrl: img.dataUrl });
      } else onChange({ name: f.name, size: f.size, type: f.type, status: 'uploading', progress: p });
    }, 150);
  };
  return (
    <div className="ca-field" id={'f-' + k}>
      <L.Field label={r.label} hint={error ? undefined : r.use} error={error}>
        {value ? (
          <div className="adm-asset">
            {value.status === 'done' && value.dataUrl ? <div className={'adm-asset__thumb' + (r.square ? ' is-square' : '')}><img src={value.dataUrl} alt={`${r.label} preview`} /></div> : null}
            <L.FileList files={[value]} columns={1} onRemove={() => onChange(null)} onRetry={() => onChange(null)} />
          </div>
        ) : (
          <L.FileDropzone title={`Upload ${r.label.toLowerCase()}`} caption={caption(r)} accept={accept(r)} onFiles={take} buttonLabel="Browse" />
        )}
      </L.Field>
    </div>
  );
}

/* ================= Colour field ================= */
function ColorInput({ id, value, onChange, invalid, describedBy }: { id?: string; value?: string; onChange?: (v: string) => void; invalid?: boolean; describedBy?: string }) {
  const v = value || '';
  const norm = (s: string) => { let t = s.trim().replace(/[^#0-9a-fA-F]/g, ''); if (t && !t.startsWith('#')) t = '#' + t; return t.slice(0, 7).toUpperCase(); };
  return (
    <span className={'lt-input lt-input--prefix adm-color' + (invalid ? ' is-invalid' : '')}>
      <span className="lt-input__prefix adm-color__swatch-wrap">
        <input type="color" className="adm-color__picker" aria-label="Pick a colour" value={HEX.test(v) ? v.toLowerCase() : '#000000'} onChange={(e) => onChange?.(e.target.value.toUpperCase())} tabIndex={-1} />
        <span className="adm-color__swatch" style={{ background: HEX.test(v) ? v : 'transparent' }} aria-hidden="true" />
      </span>
      <input id={id} className="type-field-value" value={v} placeholder="#1E3A8A" maxLength={7} spellCheck={false} aria-invalid={invalid || undefined} aria-describedby={describedBy} onChange={(e) => onChange?.(norm(e.target.value))} />
    </span>
  );
}
const contrastHint = (hex: string) => {
  const c = checkColor(hex);
  if (!c || c.error) return undefined;
  return `Text and icons on this colour: ${c.onPrimary === '#ffffff' ? 'white' : 'dark'} · contrast ${c.contrast.toFixed(1)}:1${c.warnings.length ? ' · ' + c.warnings[0] : ''}`;
};

/* ================= Preview ================= */
function BrandPreview({ v }: { v: SForm }) {
  const primary = HEX.test(v.primaryColor) ? v.primaryColor : DEFAULT_PRIMARY;
  const secondary = HEX.test(v.secondaryColor) ? v.secondaryColor : DEFAULT_SECONDARY;
  const on = checkColor(primary)?.onPrimary || '#ffffff';
  const logo = v.mainLogo?.status === 'done' ? v.mainLogo.dataUrl : undefined;
  const mail = v.emailLogo?.status === 'done' ? v.emailLogo.dataUrl : undefined;
  return (
    <div className="adm-preview">
      <figure className="adm-preview__ws" aria-label="Workspace navigation preview">
        <div className="adm-preview__nav" style={{ background: primary, color: on }}>
          <div className="adm-preview__brand">{logo ? <img src={logo} alt="" /> : <L.Logo variant="mark" />}<span>{v.companyName || 'Levotrade'}</span></div>
          {['Home', 'Proforma Invoices', 'Shipments', 'Orders'].map((x, i) => (
            <div key={x} className={'adm-preview__item' + (i === 1 ? ' is-active' : '')} style={i === 1 ? { background: 'rgba(255,255,255,0.12)', boxShadow: `inset 3px 0 0 ${secondary}` } : undefined}>{x}</div>
          ))}
        </div>
        <div className="adm-preview__body">
          <div className="adm-preview__bar" />
          <div className="adm-preview__line" /><div className="adm-preview__line is-short" />
          <span className="adm-preview__btn" style={{ background: primary, color: on }}>Save</span>
          <span className="adm-preview__chip" style={{ background: secondary, color: checkColor(secondary)?.onPrimary || '#111827' }}>New</span>
        </div>
        <figcaption>Exporter / Clearance Agent workspace</figcaption>
      </figure>
      <figure className="adm-preview__mail" aria-label="Email header preview">
        <div className="adm-preview__mailhead" style={{ borderBottomColor: secondary }}>{mail ? <img src={mail} alt="" /> : <span className="adm-preview__mailbrand"><L.Logo variant="mark" />{v.companyName || 'Levotrade'}</span>}</div>
        <div className="adm-preview__mailbody">
          <div className="adm-preview__line" /><div className="adm-preview__line is-short" />
          <p>{v.companyName || 'Levotrade'} · {v.contactEmail || 'support@…'} · {v.supportPhone || '+92 …'}</p>
        </div>
        <figcaption>System email and subscription invoice header</figcaption>
      </figure>
    </div>
  );
}

/* ================= Page ================= */
type SForm = {
  companyName: string; siteTitle: string; tagline: string; contactEmail: string; supportPhone: string; whatsapp: string;
  primaryColor: string; secondaryColor: string;
  mainLogo: Upload | null; emailLogo: Upload | null; siteIcon: Upload | null; favicon: Upload | null;
};
const LABELS: Record<string, string> = {
  companyName: 'Company Name', siteTitle: 'Site Title', tagline: 'Tagline', contactEmail: 'Primary Contact Email', supportPhone: 'Support Phone Number', whatsapp: 'Official WhatsApp Number',
  primaryColor: 'Primary Color', secondaryColor: 'Secondary Color', mainLogo: 'Main Logo', emailLogo: 'Email Logo', siteIcon: 'Site Icon', favicon: 'Favicon',
};
const done = (f: StoredFile | null): Upload | null => (f ? { ...f, status: 'done', progress: 100 } : null);
const fromSite = (s: SiteSettings): SForm => ({
  companyName: s.companyName, siteTitle: s.siteTitle, tagline: s.tagline, contactEmail: s.contactEmail, supportPhone: s.supportPhone, whatsapp: s.whatsapp,
  primaryColor: s.primaryColor, secondaryColor: s.secondaryColor,
  mainLogo: done(s.mainLogo), emailLogo: done(s.emailLogo), siteIcon: done(s.siteIcon), favicon: done(s.favicon),
});
const colorErr = (v: string, what: string) => req(v, `Enter the ${what} as a HEX code`) || (HEX.test(v) ? (checkColor(v)?.error ? `${what} doesn’t give readable text or icons. Pick a darker or lighter shade.` : undefined) : 'Enter a 6-character HEX code, for example #1E3A8A');

function SiteSettingsPage() {
  const db = useDb();
  const nav = useNavigate();
  const { saving, run } = useSaving();
  const [confirm, setConfirm] = useState(false);
  const [askDiscard, setAskDiscard] = useState(false);
  const [assetErr, setAssetErr] = useState<Partial<Record<AssetKey, string>>>({});
  const len = (v: string, n: number, w: string) => (v.trim().length > n ? `${w} can be up to ${n} characters` : undefined);
  const form = useForm<SForm>(fromSite(db.site), (v) => ({
    companyName: req(v.companyName, 'Enter the company name') || (v.companyName.trim().length < 2 ? 'Company name needs at least 2 characters' : len(v.companyName, 100, 'Company name')),
    siteTitle: req(v.siteTitle, 'Enter the site title') || len(v.siteTitle, 120, 'Site title'),
    tagline: len(v.tagline, 160, 'Tagline'),
    contactEmail: req(v.contactEmail, 'Enter the primary contact email') || (EMAIL.test(v.contactEmail.trim()) ? undefined : 'Enter a valid email address, for example support@levotrade.io'),
    supportPhone: req(v.supportPhone, 'Enter the support phone number') || phoneErr(v.supportPhone, 'support phone number'),
    whatsapp: req(v.whatsapp, 'Enter the official WhatsApp number') || phoneErr(v.whatsapp, 'WhatsApp number'),
    primaryColor: colorErr(v.primaryColor, 'Primary color'),
    secondaryColor: colorErr(v.secondaryColor, 'Secondary color'),
  }));
  const v = form.values;
  useDirtyGuard(form.dirty);
  const uploading = (['mainLogo', 'emailLogo', 'siteIcon', 'favicon'] as AssetKey[]).some((k) => v[k]?.status === 'uploading');

  const save = () => {
    if (!form.validate()) return;
    if (uploading) { toast.info('Upload in progress', 'Wait for the files to finish uploading.'); return; }
    const firstAssetErr = (Object.keys(assetErr) as AssetKey[]).find((k) => assetErr[k]);
    if (firstAssetErr) { document.getElementById('f-' + firstAssetErr)?.scrollIntoView({ block: 'center' }); return; }
    if (!form.dirty) { toast.info('No changes to save', 'Site Settings already match what’s live.'); return; }
    setConfirm(true);
  };
  const commit = () => {
    setConfirm(false);
    run(() => {
      const before = getDb().site;
      const keep = (u: Upload | null): StoredFile | null => (u && u.status === 'done' ? { name: u.name, size: u.size, type: u.type, dataUrl: u.dataUrl } : null);
      const next: SiteSettings = {
        ...before,
        companyName: v.companyName.trim(), siteTitle: v.siteTitle.trim(), tagline: v.tagline.trim(), contactEmail: v.contactEmail.trim().toLowerCase(),
        supportPhone: v.supportPhone.trim(), whatsapp: v.whatsapp.trim(), primaryColor: v.primaryColor.toUpperCase(), secondaryColor: v.secondaryColor.toUpperCase(),
        mainLogo: keep(v.mainLogo), emailLogo: keep(v.emailLogo), siteIcon: keep(v.siteIcon), favicon: keep(v.favicon),
        updatedAt: new Date().toISOString(), updatedBy: CURRENT_USER.name, cacheVersion: before.cacheVersion + 1,
      };
      mutate((d) => { d.site = next; });
      const changes = diff(before as unknown as Record<string, unknown>, next as unknown as Record<string, unknown>, LABELS,
        (k, x) => (['mainLogo', 'emailLogo', 'siteIcon', 'favicon'].includes(k) ? ((x as StoredFile | null)?.name || '') : String(x ?? '')));
      addActivity({ module: MOD, recordId: 'site', action: 'updated', text: 'updated Site Settings', changes });
      notify({ module: 'config', moduleLabel: TITLE, icon: 'settings', message: `Site Settings were updated (${changes.length} change${changes.length === 1 ? '' : 's'}). The platform cache was refreshed.`, href: P.site });
      form.reset(fromSite(next));
      toast.success('Site Settings saved', 'Cache refreshed. Login pages, workspace navigation and system emails now use the new settings.');
    }, 900);
  };

  const s = db.site;
  return (
    <Shell width="form">
      <div className="lt-form ca-form">
        <L.PageHeader
          variant="detail"
          breadcrumb={crumbs()}
          title={TITLE}
          info="Platform-wide details, colours and logos. They apply to every login page, Exporter and Clearance Agent workspace and system email. Tenant letterheads, signatures and stamps on trade documents are set in each workspace and are never overridden."
          actions={[
            <L.Button key="act" icon="history" label="Activity" onClick={() => nav(`${P.site}/activity`)} />,
            <L.Button key="discard" label="Discard" disabled={!form.dirty || saving} disabledReason="Nothing to discard" onClick={() => setAskDiscard(true)} />,
            <L.Button key="save" variant="primary" icon="tick" label="Save" loading={saving} onClick={save} />,
          ]}
        />
        <p className="adm-saved-line">Last saved {fmtDateTime(s.updatedAt)} by {s.updatedBy}</p>
        <form className="ca-form__sections" onSubmit={(e) => { e.preventDefault(); save(); }} noValidate>
          <L.FormSection icon="info" title="Site Information">
            <Grid>
              <F form={form} name="companyName" label="Company Name" required><L.TextInput placeholder="e.g. Levotrade" /></F>
              <F form={form} name="siteTitle" label="Site Title" required hint="Shown in the browser tab"><L.TextInput placeholder="e.g. Levotrade — Export Trade Platform" /></F>
              <F form={form} name="tagline" label="Tagline" qualifier="(optional)"><L.TextInput placeholder="One line under the company name" /></F>
            </Grid>
            <Grid>
              <F form={form} name="contactEmail" label="Primary Contact Email" required><L.TextInput type="email" placeholder="support@levotrade.io" icon="mail" /></F>
              <F form={form} name="supportPhone" label="Support Phone Number" required><PkPhone placeholder="21 3456 7890" /></F>
              <F form={form} name="whatsapp" label="Official WhatsApp Number" required><PkPhone placeholder="300 1234567" /></F>
            </Grid>
          </L.FormSection>

          <L.FormSection icon="notes" title="Branding & Colors">
            <Grid>
              <F form={form} name="primaryColor" label="Primary Color" required hint={contrastHint(v.primaryColor) || 'Buttons, links, active states and the navigation bar'}><ColorInput /></F>
              <F form={form} name="secondaryColor" label="Secondary Color" required hint={contrastHint(v.secondaryColor) || 'Highlights and the selected menu marker'}><ColorInput /></F>
              <div className="ca-field adm-reset">
                <L.Button size="sm" variant="ghost" icon="restart_alt" label="Use Levotrade defaults" disabled={v.primaryColor === DEFAULT_PRIMARY && v.secondaryColor === DEFAULT_SECONDARY}
                  onClick={() => form.setMany({ primaryColor: DEFAULT_PRIMARY, secondaryColor: DEFAULT_SECONDARY })} />
              </div>
            </Grid>
            <BrandPreview v={v} />
          </L.FormSection>

          <L.FormSection icon="attachment" title="Global Assets">
            <Grid>
              {(['mainLogo', 'emailLogo', 'siteIcon'] as AssetKey[]).map((k) => (
                <AssetSlot key={k} k={k} value={v[k]} onChange={form.set(k)} error={assetErr[k]} onError={(m) => setAssetErr((e) => ({ ...e, [k]: m }))} />
              ))}
            </Grid>
            <Grid>
              <AssetSlot k="favicon" value={v.favicon} onChange={form.set('favicon')} error={assetErr.favicon} onError={(m) => setAssetErr((e) => ({ ...e, favicon: m }))} />
              <Spacer />
              <Spacer />
            </Grid>
          </L.FormSection>
          <button type="submit" hidden />
        </form>
      </div>
      <ConfirmDialog
        open={confirm}
        title="Save Site Settings?"
        description="Are you sure you want to save these changes? Updated branding and metadata will apply platform-wide across all workspaces."
        confirmLabel="Confirm"
        confirmIcon="tick"
        onCancel={() => setConfirm(false)}
        onConfirm={commit}
      />
      <DiscardConfirm open={askDiscard} onKeep={() => setAskDiscard(false)} onDiscard={() => { setAskDiscard(false); form.reset(fromSite(getDb().site)); setAssetErr({}); }} />
    </Shell>
  );
}

function SiteActivity() {
  const db = useDb();
  return <ActivityPage title="Activity" crumbs={crumbs([{ label: 'Activity' }])} entries={db.activity.filter((a) => a.module === MOD)} />;
}

export const siteRoutes = [
  { path: P.site, element: <SiteSettingsPage /> },
  { path: `${P.site}/activity`, element: <SiteActivity /> },
];
