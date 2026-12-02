import { useSyncExternalStore } from 'react';
import { buildSeed, SCHEMA_VERSION, seedAccount } from './seed';
import { buildClientSeed } from './seedClients';
import { CURRENT_USER } from './constants';
import type { Activity, ActivityAction, DB, Notification } from './types';
import { uid } from '../lib/format';

/* Seeded in-memory store, persisted to localStorage (one copy per browser). */
const KEY = 'levotrade-admin-demo';
const SESSION_KEY = 'levotrade-admin-session';
const VERSION = SCHEMA_VERSION;

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DB;
      if (parsed.version === VERSION) return parsed;
      // One migration per build chat that adds collections; the browser's earlier edits are kept.
      if (parsed.version === 1) return migrate2to3(migrate1to2(parsed));
      if (parsed.version === 2) return migrate2to3(parsed);
    }
  } catch {
    /* fall through to seed */
  }
  return buildSeed();
}

/** v1 (master data + site settings) → v2: add Client Types, Clients and module releases. */
function migrate1to2(old: DB): DB {
  const c = buildClientSeed();
  return {
    ...old,
    version: 2,
    clientTypes: c.clientTypes,
    clients: c.clients,
    released: c.released,
    activity: [...c.activity, ...old.activity].sort((a, b) => b.at.localeCompare(a.at)),
    notifications: [...c.notifications, ...old.notifications],
  };
}

/** v2 → v3: add the signed-in admin's account (Account Settings). */
function migrate2to3(old: DB): DB {
  return { ...old, version: 3, account: seedAccount() };
}

/** Keep the shared CURRENT_USER (used for "by …" stamps and the user menu) in step with Account Settings. */
function syncMe(d: DB) {
  if (d.account) Object.assign(CURRENT_USER, { name: d.account.name, email: d.account.email, role: d.account.role });
}

let state: DB = load();
syncMe(state);
const listeners = new Set<() => void>();

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full (large uploads) — keep working in memory */
  }
}
persist();
function emit() {
  syncMe(state);
  persist();
  listeners.forEach((l) => l());
}

export function getDb(): DB {
  return state;
}
export function useDb(): DB {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
  );
}

/** Replace the whole state through a producer (immutable update). */
export function mutate(fn: (draft: DB) => DB | void) {
  const copy: DB = { ...state };
  const out = fn(copy);
  state = out || copy;
  emit();
}

export function resetDemoData() {
  state = buildSeed();
  emit();
}

const now = () => new Date().toISOString();
export const stamp = () => ({ updatedAt: now(), updatedBy: CURRENT_USER.name });
export const created = () => ({ id: uid(), createdAt: now(), createdBy: CURRENT_USER.name, updatedAt: now(), updatedBy: CURRENT_USER.name });

type Coll = { id: string } & Record<string, unknown>;

export function insert<T extends Coll>(coll: keyof DB, rec: T) {
  mutate((d) => {
    (d as unknown as Record<string, unknown>)[coll as string] = [rec, ...((d[coll] as unknown as T[]) || [])];
  });
  return rec;
}

export function update<T extends Coll>(coll: keyof DB, id: string, patch: Partial<T>) {
  mutate((d) => {
    const list = (d[coll] as unknown as T[]) || [];
    (d as unknown as Record<string, unknown>)[coll as string] = list.map((r) => (r.id === id ? { ...r, ...patch, ...stamp() } : r));
  });
}

export function remove(coll: keyof DB, id: string) {
  mutate((d) => {
    const list = (d[coll] as unknown as Coll[]) || [];
    (d as unknown as Record<string, unknown>)[coll as string] = list.filter((r) => r.id !== id);
  });
}

export function logActivity(a: { module: string; recordId: string; action: ActivityAction; text: string; changes?: Activity['changes'] }) {
  mutate((d) => {
    d.activity = [{ id: uid('a'), user: CURRENT_USER.name, at: now(), ...a }, ...d.activity];
  });
}

export function notify(n: Omit<Notification, 'id' | 'at' | 'unread'>) {
  mutate((d) => {
    d.notifications = [{ id: uid('n'), at: now(), unread: true, ...n }, ...d.notifications];
  });
}

/** Field-level diff for the activity log. */
export function diff(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  labels: Record<string, string>,
  format: (key: string, v: unknown) => string = (_k, v) => (Array.isArray(v) ? v.join(', ') : v == null ? '' : String(v)),
) {
  const out: { field: string; from?: string; to?: string }[] = [];
  for (const k of Object.keys(labels)) {
    const a = format(k, before[k]);
    const b = format(k, after[k]);
    if (a !== b) out.push({ field: labels[k], from: a || undefined, to: b || '—' });
  }
  return out;
}

/* ---------- Session (fake login) ---------- */
export function isSignedIn(): boolean {
  return sessionStorage.getItem(SESSION_KEY) === '1' || localStorage.getItem(SESSION_KEY) === '1';
}
export function signIn(remember: boolean) {
  (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, '1');
}
export function signOut() {
  sessionStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(SESSION_KEY);
}
