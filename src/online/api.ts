import { BANDS } from '../game/scoring';
import type { Band } from '../game/types';
import { SUPABASE_KEY, SUPABASE_URL } from './config';

/** Online features are on only when a project is configured. */
export const online = Boolean(SUPABASE_URL && SUPABASE_KEY);

const PLAYER_KEY = 'leghajo:player';
const NAME_KEY = 'leghajo:name';
const SENT_KEY = 'leghajo:sent';

/** A random id for this browser; it ties results together without an account. */
export function playerId(): string {
  try {
    let id = localStorage.getItem(PLAYER_KEY);
    if (!id) {
      id = crypto.randomUUID?.() ?? fallbackUuid();
      localStorage.setItem(PLAYER_KEY, id);
    }
    return id;
  } catch {
    return fallbackUuid();
  }
}

function fallbackUuid(): string {
  const h = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export function savedName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export const NAME_PATTERN = /^[A-Za-z0-9 _.-]{2,16}$/;

async function call<T>(path: string, body: unknown, prefer?: string): Promise<T | null> {
  if (!online) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const headers: Record<string, string> = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };
    // legacy anon keys are JWTs and also go in Authorization; new publishable keys do not
    if (SUPABASE_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SUPABASE_KEY}`;
    if (prefer) headers.Prefer = prefer;
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { method: 'POST', headers, body: JSON.stringify(body), signal: ctrl.signal });
    if (res.status === 409) return null; // already sent
    if (!res.ok) return null;
    const text = await res.text();
    return (text ? JSON.parse(text) : null) as T | null;
  } catch {
    return null; // offline, blocked or slow: the game goes on without it
  } finally {
    clearTimeout(timer);
  }
}

/** A plain insert; the HTTP status, or 0 if the server could not be reached. */
async function post(path: string, body: unknown, prefer: string): Promise<number> {
  if (!online) return 0;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const headers: Record<string, string> = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', Prefer: prefer };
    if (SUPABASE_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SUPABASE_KEY}`;
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { method: 'POST', headers, body: JSON.stringify(body), signal: ctrl.signal });
    return res.status;
  } catch {
    return 0;
  } finally {
    clearTimeout(timer);
  }
}

/** An RPC result with the server's message on failure (for errors worth showing). */
export type RpcResult<T> = { ok: true; data: T } | { ok: false; error: string; missing?: boolean };

export async function rpc<T>(fn: string, body: unknown): Promise<RpcResult<T>> {
  if (!online) return { ok: false, error: 'offline', missing: true };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const headers: Record<string, string> = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };
    if (SUPABASE_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SUPABASE_KEY}`;
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(body), signal: ctrl.signal });
    const text = await res.text();
    const json = text ? (JSON.parse(text) as unknown) : null;
    if (res.ok) return { ok: true, data: json as T };
    const msg = (json as { message?: string; code?: string } | null);
    // PGRST202: no such function (the SQL was not run in this project)
    return { ok: false, error: msg?.message ?? `error ${res.status}`, missing: res.status === 404 || msg?.code === 'PGRST202' };
  } catch {
    return { ok: false, error: 'The server cannot be reached right now.' };
  } finally {
    clearTimeout(timer);
  }
}

const bandDigits = (bands: readonly Band[]) => bands.map((b) => BANDS.indexOf(b)).join('');

function sentDays(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SENT_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

/**
 * Send a finished daily once per player; the server works out the altitude from the bands.
 * A day counts as sent only once the server has it, under this player id (signing in
 * changes the id, so a day flown before that goes up again under the profile).
 */
export async function sendDaily(day: string, bands: readonly Band[]): Promise<void> {
  if (!online || bands.length !== 7) return;
  const mark = `${day}:${playerId()}`;
  if (sentDays().includes(mark)) return;
  const status = await post('daily_results', { day, player: playerId(), bands: bandDigits(bands) }, 'return=minimal');
  if (status !== 201 && status !== 409) return; // try again next time
  try {
    localStorage.setItem(SENT_KEY, JSON.stringify([...sentDays(), mark].slice(-60)));
  } catch {
    // ignore
  }
}

/** Make sure today's and yesterday's finished dailies are on the server (the only days it takes). */
export async function sendRecent(history: Record<string, { bands: readonly Band[] }>, today: string, yesterday: string): Promise<void> {
  for (const day of [yesterday, today]) {
    const rec = history[day];
    if (rec) await sendDaily(day, rec.bands);
  }
}

export interface DailyCompare {
  players: number;
  below: number;
  equal: number;
  average: number;
  best: number;
}

export async function compareDaily(day: string, altitude: number): Promise<DailyCompare | null> {
  const rows = await call<DailyCompare[]>('rpc/daily_compare', { p_day: day, p_altitude: altitude });
  return rows?.[0] ?? null;
}

/** Share of the others you beat, ties counted half (0-100). */
export function betterThan(c: { players: number; below: number; equal?: number }): number {
  const others = c.players - 1;
  if (others <= 0) return 100;
  return Math.round((100 * (c.below + 0.5 * Math.max(0, (c.equal ?? 1) - 1))) / others);
}

export async function sendEndless(run: { seconds: number; answers: number; peak: number }): Promise<void> {
  await call('endless_runs', { player: playerId(), seconds: Math.round(run.seconds * 10) / 10, answers: run.answers, peak: Math.round(run.peak) }, 'return=minimal');
}

export interface EndlessCompare {
  players: number;
  below: number;
  rank: number;
}

export async function compareEndless(seconds: number): Promise<EndlessCompare | null> {
  const rows = await call<EndlessCompare[]>('rpc/endless_compare', { p_seconds: Math.round(seconds * 10) / 10 });
  return rows?.[0] ?? null;
}

export interface LeaderRow {
  name: string;
  seconds: number;
  answers: number;
  peak: number;
  mine: boolean;
}

export async function leaderboard(since: Date): Promise<LeaderRow[] | null> {
  return call<LeaderRow[]>('rpc/endless_top', { p_since: since.toISOString(), p_limit: 20, p_player: playerId() });
}

/** Save the leaderboard name (here and on the server). */
export async function setName(name: string): Promise<boolean> {
  const clean = name.trim();
  if (!NAME_PATTERN.test(clean)) return false;
  try {
    localStorage.setItem(NAME_KEY, clean);
  } catch {
    // ignore
  }
  await call('rpc/set_name', { p_player: playerId(), p_name: clean });
  return true;
}
