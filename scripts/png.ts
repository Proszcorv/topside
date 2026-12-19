/**
 * Just enough PNG for the icon sprite: decode the icons the CDNs serve
 * (8-bit, non-interlaced: greyscale, RGB, palette, grey+alpha, RGBA), scale
 * them down, and encode one RGBA image. Node's zlib only, no dependencies.
 */
import { deflateSync, inflateSync } from 'node:zlib';

export interface Rgba {
  width: number;
  height: number;
  /** width * height * 4 bytes, straight (not premultiplied) alpha. */
  data: Uint8Array;
}

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function decodePng(buf: Uint8Array): Rgba {
  const b = Buffer.from(buf);
  if (!b.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG');
  let pos = 8;
  let width = 0, height = 0, depth = 0, type = 0, interlace = 0;
  let palette: Buffer | null = null;
  let trns: Buffer | null = null;
  const idat: Buffer[] = [];
  while (pos < b.length) {
    const len = b.readUInt32BE(pos);
    const kind = b.toString('latin1', pos + 4, pos + 8);
    const body = b.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (kind === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      depth = body[8];
      type = body[9];
      interlace = body[12];
    } else if (kind === 'PLTE') palette = body;
    else if (kind === 'tRNS') trns = body;
    else if (kind === 'IDAT') idat.push(body);
    else if (kind === 'IEND') break;
  }
  if (depth !== 8 || interlace !== 0) throw new Error(`unsupported PNG (depth ${depth}, interlace ${interlace})`);
  const channels = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[type];
  if (!channels) throw new Error(`unsupported PNG color type ${type}`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const px = new Uint8Array(height * stride);
  // undo the per-row filters
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? px[row + x - channels] : 0;
      const up = y > 0 ? px[row - stride + x] : 0;
      const c = x >= channels && y > 0 ? px[row - stride + x - channels] : 0;
      let v = raw[src + x];
      if (f === 1) v += a;
      else if (f === 2) v += up;
      else if (f === 3) v += (a + up) >> 1;
      else if (f === 4) {
        const p = a + up - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c;
      }
      px[row + x] = v & 255;
    }
  }
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const s = i * channels;
    let r = 0, g = 0, bl = 0, al = 255;
    if (type === 0) r = g = bl = px[s];
    else if (type === 4) { r = g = bl = px[s]; al = px[s + 1]; }
    else if (type === 2) { r = px[s]; g = px[s + 1]; bl = px[s + 2]; }
    else if (type === 6) { r = px[s]; g = px[s + 1]; bl = px[s + 2]; al = px[s + 3]; }
    else {
      const k = px[s];
      if (!palette) throw new Error('palette PNG without PLTE');
      r = palette[k * 3]; g = palette[k * 3 + 1]; bl = palette[k * 3 + 2];
      al = trns && k < trns.length ? trns[k] : 255;
    }
    data.set([r, g, bl, al], i * 4);
  }
  return { width, height, data };
}

/** Area-average resample to w x h (alpha-weighted, so edges do not darken). */
export function resize(img: Rgba, w: number, h: number): Rgba {
  const out = new Uint8Array(w * h * 4);
  const fx = img.width / w, fy = img.height / h;
  for (let ty = 0; ty < h; ty++) {
    for (let tx = 0; tx < w; tx++) {
      let r = 0, g = 0, b = 0, a = 0, area = 0;
      const x0 = tx * fx, x1 = x0 + fx, y0 = ty * fy, y1 = y0 + fy;
      for (let y = Math.floor(y0); y < Math.ceil(y1); y++) {
        const wy = Math.min(y + 1, y1) - Math.max(y, y0);
        for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
          const wgt = wy * (Math.min(x + 1, x1) - Math.max(x, x0));
          const i = (y * img.width + x) * 4;
          const al = img.data[i + 3] * wgt;
          r += img.data[i] * al; g += img.data[i + 1] * al; b += img.data[i + 2] * al;
          a += al; area += wgt;
        }
      }
      const o = (ty * w + tx) * 4;
      if (a > 0) out.set([Math.round(r / a), Math.round(g / a), Math.round(b / a), Math.round(a / area)], o);
    }
  }
  return { width: w, height: h, data: out };
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (const byte of b) c = CRC_TABLE[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(kind: string, body: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(kind, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
  return Buffer.concat([head, body, crc]);
}

/** Encode RGBA pixels as a PNG, picking for each row the filter that compresses best (smallest sum). */
export function encodePng(img: Rgba): Buffer {
  const stride = img.width * 4;
  const raw = Buffer.alloc((stride + 1) * img.height);
  const cand = Array.from({ length: 5 }, () => Buffer.alloc(stride));
  for (let y = 0; y < img.height; y++) {
    const row = y * stride;
    for (let x = 0; x < stride; x++) {
      const v = img.data[row + x];
      const a = x >= 4 ? img.data[row + x - 4] : 0;
      const up = y > 0 ? img.data[row - stride + x] : 0;
      const c = x >= 4 && y > 0 ? img.data[row - stride + x - 4] : 0;
      const p = a + up - c;
      const pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
      cand[0][x] = v;
      cand[1][x] = (v - a) & 255;
      cand[2][x] = (v - up) & 255;
      cand[3][x] = (v - ((a + up) >> 1)) & 255;
      cand[4][x] = (v - (pa <= pb && pa <= pc ? a : pb <= pc ? up : c)) & 255;
    }
    let best = 0, bestSum = Infinity;
    cand.forEach((b, f) => {
      let sum = 0;
      for (const v of b) sum += v < 128 ? v : 256 - v;
      if (sum < bestSum) { bestSum = sum; best = f; }
    });
    raw[y * (stride + 1)] = best;
    cand[best].copy(raw, y * (stride + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(img.width, 0);
  ihdr.writeUInt32BE(img.height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
