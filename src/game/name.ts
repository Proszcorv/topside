/**
 * The game's display name: Zaun's word for Piltover, where the airship is
 * heading. Only shown text uses it: the
 * daily seed and the localStorage keys keep the old `leghajo:` prefix, so
 * renaming never changes the puzzles or loses saves.
 */
export const GAME_NAME = 'Topside';

/** One line saying what the game is, under the name. */
export const TAGLINE = 'A daily League of Legends number game';

/** Riot's fan-project notice, required wherever the game shows. */
export const LEGAL = `${GAME_NAME} isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games and all associated properties are trademarks or registered trademarks of Riot Games, Inc.`;

/** The game's address for links to share: this page's own, except on the old GitHub Pages one. */
export const homeUrl = (at: Pick<Location, 'origin' | 'hostname' | 'pathname'>): string =>
  at.hostname.endsWith('.github.io') ? 'https://playtopside.pages.dev/' : at.origin + at.pathname;
