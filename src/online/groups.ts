import { BANDS } from '../game/scoring';
import type { Band } from '../game/types';
import { online, playerId, rpc, type RpcResult } from './api';

/**
 * Friend groups (supabase/groups.sql). They show only once that SQL has run
 * in the project: until then `groupsReady` resolves false and the game hides
 * every trace of them.
 */

/** 6 characters, no look-alikes (0/O, 1/I/L), as the server makes them. */
export const CODE_PATTERN = /^[A-HJKMNP-Z2-9]{6}$/;
export const GROUP_NAME_PATTERN = /^[A-Za-z0-9 _.-]{2,24}$/;
/** As in groups.sql. */
export const MAX_GROUPS = 3;

export interface Group {
  code: string;
  name: string;
  members: number;
}

export interface GroupRow {
  name: string;
  altitude: number | null;
  bands: Band[] | null;
  mine: boolean;
}

/** Tidy a typed or linked code: upper case, without spaces and dashes. Null if it cannot be one. */
export function normalizeCode(s: string): string | null {
  const c = s.toUpperCase().replace(/[\s-]/g, '');
  return CODE_PATTERN.test(c) ? c : null;
}

/** The invite link: the game's address with ?group=CODE. */
export function groupLink(code: string, base: string): string {
  return `${base}?group=${code}`;
}

/** The group code in a page's query string (?group=CODE), if any. */
export function codeFromSearch(search: string): string | null {
  const v = new URLSearchParams(search).get('group');
  return v ? normalizeCode(v) : null;
}

const toGroup = (r: { code: string; name: string; members: number | string }): Group => ({ code: r.code, name: r.name, members: Number(r.members) });

let ready: Promise<boolean> | null = null;

/** Whether groups work here (online, and the group SQL is installed). Asked once. */
export function groupsReady(): Promise<boolean> {
  if (!online) return Promise.resolve(false);
  ready ??= rpc<unknown[]>('my_groups', { p_player: playerId() }).then((r) => r.ok && Array.isArray(r.data));
  return ready;
}

export async function myGroups(): Promise<Group[] | null> {
  const r = await rpc<Group[]>('my_groups', { p_player: playerId() });
  return r.ok ? r.data.map(toGroup) : null;
}

export async function groupInfo(code: string): Promise<Group | null> {
  const r = await rpc<Group[]>('group_info', { p_code: code });
  return r.ok && r.data[0] ? toGroup(r.data[0]) : null;
}

const one = (r: RpcResult<Group[]>): RpcResult<Group> =>
  r.ok ? (r.data[0] ? { ok: true, data: toGroup(r.data[0]) } : { ok: false, error: 'no such group' }) : r;

export async function createGroup(name: string): Promise<RpcResult<Group>> {
  return one(await rpc<Group[]>('create_group', { p_player: playerId(), p_name: name.trim() }));
}

export async function joinGroup(code: string): Promise<RpcResult<Group>> {
  return one(await rpc<Group[]>('join_group', { p_player: playerId(), p_code: code }));
}

export async function leaveGroup(code: string): Promise<boolean> {
  return (await rpc<null>('leave_group', { p_player: playerId(), p_code: code })).ok;
}

/** Every member's result on `day`, best first (null altitude: not flown yet). */
export async function groupDay(code: string, day: string): Promise<GroupRow[] | null> {
  const r = await rpc<{ name: string; altitude: number | null; bands: string | null; mine: boolean }[]>('group_day', { p_player: playerId(), p_code: code, p_day: day });
  if (!r.ok) return null;
  return r.data.map((x) => ({
    name: x.name,
    altitude: x.altitude,
    bands: x.bands ? [...x.bands].map((d) => BANDS[Number(d)] ?? 'miss') : null,
    mine: x.mine,
  }));
}
