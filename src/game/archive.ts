import { addDays, LAUNCH_DAY } from './daily';

/**
 * The days the archive offers: from the first puzzle up to yesterday,
 * newest first. Today is the daily's (and counts), so it is never here.
 */
export function archiveDays(today: string): string[] {
  const days: string[] = [];
  for (let d = addDays(today, -1); d >= LAUNCH_DAY; d = addDays(d, -1)) days.push(d);
  return days;
}
