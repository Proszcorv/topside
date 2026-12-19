/**
 * Builds the autocomplete icon sprite: every champion, item and monster
 * icon, 24 x 24, in one PNG (src/data/icons.png), with where each sits
 * (src/data/icons.json). The game loads the sprite only when the first
 * suggestion list opens, and never calls out at run time.
 *
 * Sources: Riot Data Dragon (champions and items, at the patch of
 * meta.json) and the CommunityDragon portraits monsters.json already uses.
 *
 *   npm run fetch-icons
 */
import { readFile, writeFile } from 'node:fs/promises';
import { decodePng, encodePng, resize, type Rgba } from './png.ts';

const SIZE = 24;
const COLS = 32;
const UA = { 'User-Agent': 'topside-data-script' };

const json = async <T>(path: string): Promise<T> => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8')) as T;
const meta = await json<{ patch: string }>('../src/data/meta.json');
const champions = await json<{ id: string }[]>('../src/data/champions.json');
const items = await json<{ id: string }[]>('../src/data/items.json');
const { monsters } = await json<{ monsters: { id: string; icon: string }[] }>('../src/data/monsters.json');

const CDN = `https://ddragon.leagueoflegends.com/cdn/${meta.patch}/img`;
const wanted: { key: string; url: string }[] = [
  ...champions.map((c) => ({ key: `champion:${c.id}`, url: `${CDN}/champion/${c.id}.png` })),
  ...items.map((i) => ({ key: `item:${i.id}`, url: `${CDN}/item/${i.id}.png` })),
  ...monsters.map((m) => ({ key: `monster:${m.id}`, url: m.icon })),
];

async function icon(url: string): Promise<Rgba> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: UA });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return resize(decodePng(new Uint8Array(await res.arrayBuffer())), SIZE, SIZE);
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

// a few at a time, to be gentle with the CDNs
const icons: Rgba[] = new Array(wanted.length);
let next = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (next < wanted.length) {
    const i = next++;
    icons[i] = await icon(wanted[i].url);
  }
}));

const rows = Math.ceil(wanted.length / COLS);
const sheet: Rgba = { width: COLS * SIZE, height: rows * SIZE, data: new Uint8Array(COLS * SIZE * rows * SIZE * 4) };
const index: Record<string, number> = {};
wanted.forEach(({ key }, n) => {
  index[key] = n;
  const ox = (n % COLS) * SIZE;
  const oy = Math.floor(n / COLS) * SIZE;
  for (let y = 0; y < SIZE; y++) {
    const from = y * SIZE * 4;
    sheet.data.set(icons[n].data.subarray(from, from + SIZE * 4), ((oy + y) * sheet.width + ox) * 4);
  }
});

// Round colors to steps of QUANT (and near-clear/near-solid alpha to 0/255): invisible
// at 24 px, and it makes the sheet about a third smaller.
const QUANT = 6;
for (let i = 0; i < sheet.data.length; i++) {
  const v = sheet.data[i];
  sheet.data[i] = i % 4 === 3 ? (v < 8 ? 0 : v > 247 ? 255 : v) : Math.min(255, Math.round(v / QUANT) * QUANT);
}

const png = encodePng(sheet);
await writeFile(new URL('../src/data/icons.png', import.meta.url), png);
await writeFile(
  new URL('../src/data/icons.json', import.meta.url),
  `${JSON.stringify({ patch: meta.patch, size: SIZE, cols: COLS, rows, sources: { dataDragon: CDN, communityDragon: 'monster portraits as in monsters.json' }, index })}\n`,
);
console.log(`${wanted.length} icons, ${COLS} x ${rows} sheet, ${Math.round(png.length / 1024)} KB`);
