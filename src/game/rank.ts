import { GAME_NAME } from './name';
import type { Band } from './types';

/** Rank by final altitude (meters), lowest first. Tied to the city's zones. */
export const RANKS: readonly (readonly [number, string])[] = [
  [0, 'Stuck in the sewer'],
  [300, 'Lost in the Zaun fog'],
  [1000, 'Out of the smog'],
  [1700, 'Above Piltover'],
  [2300, 'To the stars'],
];

/** One emoji per rank, for the shared text. */
const RANK_EMOJI = ['🧪', '🌫️', '🏙️', '☁️', '✨'];

export function rankFor(altitude: number): string {
  let name = RANKS[0][1];
  for (const [min, n] of RANKS) if (altitude >= min) name = n;
  return name;
}

export const SQUARE: Record<Band, string> = {
  perfect: '🌟',
  great: '🟦',
  good: '🟨',
  ok: '🟩',
  bad: '🟫',
  miss: '⬛',
};

const num = new Intl.NumberFormat('en-US');

export interface ShareResult {
  day: number;
  altitude: number;
  bands: readonly Band[];
  url: string;
  /** Daily streak, shown from 2 days. */
  streak?: number;
  /** Longest run of perfect/great/good answers, shown from 2. */
  combo?: number;
  /** % of today's other players beaten, when online. */
  better?: number;
}

/** Spoiler-free result to paste anywhere. */
export function shareText(r: ShareResult): string {
  const rank = RANKS.reduce((i, [min], k) => (r.altitude >= min ? k : i), 0);
  const extras = [
    (r.streak ?? 0) >= 2 ? `🔥 ${r.streak}-day streak` : '',
    (r.combo ?? 0) >= 2 ? `⚡ ${r.combo} in a row` : '',
  ].filter(Boolean);
  return [
    `${GAME_NAME} #${r.day} – ${num.format(r.altitude)} m`,
    r.bands.map((b) => SQUARE[b]).join(''),
    `${RANK_EMOJI[rank]} ${RANKS[rank][1]}`,
    extras.join(' · '),
    r.better !== undefined ? `📈 Better than ${r.better}% of today's flyers` : '',
    r.url,
  ].filter(Boolean).join('\n');
}
