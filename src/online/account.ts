import { isSynced, mergeSaves, sameSaves, type Saves } from '../game/saveMerge';
import { online, playerId, rpc, type RpcResult } from './api';

/**
 * Profiles (supabase/accounts.sql): a username and a password, no email.
 * A profile keeps the progress on every device signed in to it, and puts
 * the player on the leaderboard and in groups. Until that SQL has run,
 * `accountsReady` resolves false and the game hides profiles.
 */

const PLAYER_KEY = 'leghajo:player';
const NAME_KEY = 'leghajo:name';
const ACCOUNT_KEY = 'leghajo:account';

export const USERNAME_PATTERN = /^[A-Za-z0-9 _.-]{2,16}$/;
export const PASSWORD_MIN = 6;
/** How long a username stays after a change, as in accounts.sql. */
export const RENAME_DAYS = 7;

export interface Account {
  username: string;
  /** ISO time of the last username change, or null. */
  renamedAt: string | null;
}

let ready: Promise<boolean> | null = null;

/** Whether profiles work here (online, and accounts.sql installed). Asked once. */
export function accountsReady(): Promise<boolean> {
  if (!online) return Promise.resolve(false);
  ready ??= rpc<boolean>('accounts_ready', {}).then((r) => r.ok && r.data === true);
  return ready;
}

/** The profile this device is signed in to, as last known here (no server call). */
export function cachedAccount(): Account | null {
  try {
    const a = JSON.parse(localStorage.getItem(ACCOUNT_KEY) ?? 'null') as Account | null;
    return a && typeof a.username === 'string' ? a : null;
  } catch {
    return null;
  }
}

function remember(a: Account | null): void {
  try {
    if (a) {
      localStorage.setItem(ACCOUNT_KEY, JSON.stringify(a));
      localStorage.setItem(NAME_KEY, a.username);
    } else localStorage.removeItem(ACCOUNT_KEY);
  } catch {
    // no storage
  }
}

type Row = { username: string; renamed_at: string | null };
const toAccount = (r: Row): Account => ({ username: r.username, renamedAt: r.renamed_at });

/** Ask the server which profile this device is (also catches a rename made elsewhere). */
export async function refreshAccount(): Promise<Account | null> {
  const r = await rpc<Row[]>('my_account', { p_player: playerId() });
  if (!r.ok) return cachedAccount(); // offline: trust what we knew
  const a = r.data[0] ? toAccount(r.data[0]) : null;
  remember(a);
  return a;
}

/** When the username may change next (null: now). */
export function nextRename(a: Account, now = Date.now()): Date | null {
  if (!a.renamedAt) return null;
  const at = new Date(a.renamedAt).getTime() + RENAME_DAYS * 86_400_000;
  return at > now ? new Date(at) : null;
}

export function checkUsername(u: string): string | null {
  return USERNAME_PATTERN.test(u.trim()) ? null : 'A name has 2-16 letters, digits, spaces, _ . -';
}

export function checkPassword(p: string): string | null {
  return p.length >= PASSWORD_MIN && p.length <= 72 ? null : `A password has ${PASSWORD_MIN}-72 characters.`;
}

/** Make a profile for this device's player (its progress so far stays). */
export async function createAccount(username: string, password: string): Promise<RpcResult<Account>> {
  const r = await rpc<Row[]>('create_account', { p_player: playerId(), p_username: username.trim(), p_password: password });
  if (!r.ok) return r;
  const a = toAccount(r.data[0]);
  remember(a);
  await syncSaves();
  return { ok: true, data: a };
}

/** Sign in: this device becomes the profile's player, and its progress joins the profile's. */
export async function signIn(username: string, password: string): Promise<RpcResult<Account>> {
  const r = await rpc<{ player: string | null; error: string | null }[]>('sign_in', { p_username: username.trim(), p_password: password });
  if (!r.ok) return r;
  const row = r.data[0];
  if (!row?.player) return { ok: false, error: row?.error ?? 'Wrong name or password.' };
  try {
    localStorage.setItem(PLAYER_KEY, row.player);
  } catch {
    return { ok: false, error: 'This browser does not keep saves, so it cannot sign in.' };
  }
  const a = await refreshAccount();
  if (!a) return { ok: false, error: 'Signing in did not work: try again.' };
  await syncSaves();
  return { ok: true, data: a };
}

export async function renameAccount(username: string): Promise<RpcResult<Account>> {
  const r = await rpc<Row[]>('rename_account', { p_player: playerId(), p_username: username.trim() });
  if (!r.ok) return r;
  const a = toAccount(r.data[0]);
  remember(a);
  return { ok: true, data: a };
}

export async function setPassword(password: string): Promise<RpcResult<null>> {
  return rpc<null>('set_password', { p_player: playerId(), p_password: password });
}

/**
 * Sign out: this device starts over as a new player without a profile.
 * Its progress is with the profile and comes back on signing in.
 */
export function signOut(): void {
  try {
    const gone: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (isSynced(k) || k === ACCOUNT_KEY || k === NAME_KEY || k === PLAYER_KEY)) gone.push(k);
    }
    gone.forEach((k) => localStorage.removeItem(k));
  } catch {
    // no storage
  }
}

// ------------------------------------------------------------ save sync

/** This device's progress (the keys that follow the profile). */
export function localSaves(store: Pick<Storage, 'length' | 'key' | 'getItem'>): Saves {
  const out: Saves = {};
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (!k || !isSynced(k)) continue;
    const v = store.getItem(k);
    if (v !== null) out[k] = v;
  }
  return out;
}

/** Write merged progress into this device; true if anything changed. */
export function applyMerged(store: Storage, merged: Saves): boolean {
  let changed = false;
  for (const [k, v] of Object.entries(merged)) {
    if (store.getItem(k) !== v) {
      store.setItem(k, v);
      changed = true;
    }
  }
  return changed;
}

let syncing: Promise<boolean> | null = null;

/**
 * Bring this device and the profile together: fetch the profile's saves,
 * merge them with this device's, keep the result on both. Resolves true if
 * this device's progress changed (the screen should then be redrawn).
 * Does nothing without a profile or offline.
 */
export function syncSaves(): Promise<boolean> {
  if (syncing) return syncing;
  const run = (async () => {
    try {
      if (!cachedAccount()) return false;
      const r = await rpc<Saves | null>('saves_get', { p_player: playerId() });
      if (!r.ok) return false;
      const remote = r.data && typeof r.data === 'object' ? r.data : {};
      const local = localSaves(localStorage);
      const merged = mergeSaves(local, remote);
      const changed = applyMerged(localStorage, merged);
      if (!sameSaves(merged, Object.fromEntries(Object.entries(remote).filter(([k]) => isSynced(k))))) {
        await rpc<null>('saves_put', { p_player: playerId(), p_saves: merged });
      }
      return changed;
    } catch {
      return false;
    }
  })();
  syncing = run;
  void run.finally(() => {
    if (syncing === run) syncing = null;
  });
  return run;
}

let pushTimer = 0;

/** After a save is written: sync a moment later (several writes in a row make one sync). */
export function syncSoon(): void {
  if (!online || !cachedAccount()) return;
  clearTimeout(pushTimer);
  pushTimer = window.setTimeout(() => void syncSaves(), 1500);
}
