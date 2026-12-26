/**
 * Keeps an old page from playing the wrong daily. A tab left open overnight
 * still has yesterday's date, and one kept or cached across a deploy draws
 * the questions with the old rules. Both are cured by loading the page again.
 */

/** Don't ask the server again within this time. */
const RECHECK_MS = 60_000;
/** A slow or missing network must not hold up the flight. */
const TIMEOUT_MS = 1500;
/** The build this tab last reloaded for (sessionStorage), so it never reloads in a loop. */
const TRIED_KEY = 'topside:reloaded-for';

/** The hashed main script of a built page ("main-CsVSW1nr.js"), or null (dev server, error page). */
export function buildOf(html: string): string | null {
  return /\bsrc="[^"]*?(main-[\w-]+\.js)"/.exec(html)?.[1] ?? null;
}

export interface PageState {
  /** The day this page was loaded for, and the day it is now. */
  pageDay: string;
  nowDay: string;
  /** The day has a save already: its answers belong to the questions this build draws. */
  started: boolean;
  /** This page's build and the one the server has now (null: unknown). */
  build: string | null;
  latest: string | null;
  /** The build this tab already reloaded for. */
  tried: string | null;
}

/** Whether to load the page again, and why. */
export function staleReason(s: PageState): 'day' | 'build' | null {
  if (s.pageDay !== s.nowDay) return 'day';
  if (s.started || !s.build || !s.latest || s.build === s.latest || s.tried === s.latest) return null;
  return 'build';
}

let checkedAt = -Infinity;
let latest: string | null = null;

async function latestBuild(): Promise<string | null> {
  if (performance.now() - checkedAt < RECHECK_MS) return latest;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(location.pathname, { cache: 'no-store', signal: ctrl.signal });
    if (!res.ok) return null;
    latest = buildOf(await res.text());
    checkedAt = performance.now();
    return latest;
  } catch {
    return null; // offline: fly with what we have
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Reload the page if it is stale. Resolves to true when a reload is on its
 * way. `stillIdle` is asked again after the network answer, so a flight that
 * began meanwhile is never cut off.
 */
export async function reloadIfStale(day: () => Pick<PageState, 'pageDay' | 'nowDay' | 'started'>, stillIdle: () => boolean): Promise<boolean> {
  let state = day();
  if (state.pageDay === state.nowDay) {
    const build = buildOf([...document.scripts].map((s) => `src="${s.src}"`).join(' '));
    if (!build || state.started) return false;
    const newest = await latestBuild();
    if (!stillIdle()) return false;
    state = day();
    let tried: string | null;
    try {
      tried = sessionStorage.getItem(TRIED_KEY);
      if (staleReason({ ...state, build, latest: newest, tried }) === null) return false;
      if (newest) sessionStorage.setItem(TRIED_KEY, newest);
    } catch {
      return false; // no memory of the last try: don't risk a loop
    }
  }
  location.reload();
  return true;
}
