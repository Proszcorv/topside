import { online, playerId, rpc, type RpcResult } from './api';
import { normalizeCode } from './groups';

/**
 * Play on another device (supabase/link.sql): the device you have played on
 * gets a short code and uploads its saves with it; the other device enters
 * the code and becomes the same player with the same progress.
 */

const PREFIX = 'leghajo:';
const PLAYER_KEY = 'leghajo:player';
/** How long a code works, as in link.sql. */
export const LINK_MINUTES = 10;

let ready: Promise<boolean> | null = null;

/** Whether the device link works here (online, and link.sql installed). Asked once. */
export function linkReady(): Promise<boolean> {
  if (!online) return Promise.resolve(false);
  ready ??= rpc<boolean>('link_ready', {}).then((r) => r.ok && r.data === true);
  return ready;
}

/** Every save of this device (the player id travels on its own). */
export function collectSaves(store: Pick<Storage, 'length' | 'key' | 'getItem'>): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (!k || !k.startsWith(PREFIX) || k === PLAYER_KEY) continue;
    const v = store.getItem(k);
    if (v !== null) out[k] = v;
  }
  return out;
}

/** Replace this device's saves with the handed-over ones and take the player id. */
export function applySaves(store: Storage, player: string, saves: Record<string, unknown>): void {
  const old: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k?.startsWith(PREFIX)) old.push(k);
  }
  old.forEach((k) => store.removeItem(k));
  for (const [k, v] of Object.entries(saves)) {
    if (k.startsWith(PREFIX) && k !== PLAYER_KEY && typeof v === 'string') store.setItem(k, v);
  }
  store.setItem(PLAYER_KEY, player);
}

/** Whether this device has flown any daily (then a code would replace that). */
export function hasProgress(store: Pick<Storage, 'length' | 'key'>): boolean {
  for (let i = 0; i < store.length; i++) if (store.key(i)?.startsWith(`${PREFIX}daily:`)) return true;
  return false;
}

/** A code for the other device, with this device's saves. */
export async function createLink(): Promise<RpcResult<string>> {
  let saves: Record<string, string> = {};
  try {
    saves = collectSaves(localStorage);
  } catch {
    // no storage: hand over the player alone
  }
  return rpc<string>('create_link', { p_player: playerId(), p_save: saves });
}

/** Use a code from the other device: this device becomes that player. */
export async function claimLink(code: string): Promise<RpcResult<null>> {
  const c = normalizeCode(code);
  if (!c) return { ok: false, error: 'A code is 6 letters and digits.' };
  const r = await rpc<{ player: string; save: Record<string, unknown> }[]>('claim_link', { p_code: c });
  if (!r.ok) return r;
  const row = r.data[0];
  if (!row) return { ok: false, error: 'This code is wrong or has expired: get a new one on your other device.' };
  try {
    applySaves(localStorage, row.player, row.save ?? {});
  } catch {
    return { ok: false, error: 'This browser does not keep saves, so it cannot take them over.' };
  }
  return { ok: true, data: null };
}

/** The device code in a page's query string (?link=CODE), if any. */
export function linkFromSearch(search: string): string | null {
  const v = new URLSearchParams(search).get('link');
  return v ? normalizeCode(v) : null;
}

/** The link that opens the game on the other device with the code filled in. */
export function deviceLink(code: string, base: string): string {
  return `${base}?link=${code}`;
}
