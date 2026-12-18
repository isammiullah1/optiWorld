import {
  dataUrlBytes,
  MAX_LOGO_BYTES,
  MAX_LOGO_DATA_URL_CHARS,
  type LogoPlacement,
} from '@optiworld/shared';
import UPNG from 'upng-js';

const OUTPUT_SIDES = [512, 384, 320, 256, 192, 128, 96] as const;

export type LogoPixels = {
  width: number;
  height: number;
  rgba: Uint8Array;
};

export function decodePng(bytes: Uint8Array): LogoPixels {
  let decoded: { width: number; height: number };
  try {
    decoded = UPNG.decode(tightBuffer(bytes));
  } catch {
    throw new Error('The logo could not be read.');
  }
  const frame = UPNG.toRGBA8(decoded)[0];
  if (!frame || decoded.width < 1 || decoded.height < 1) {
    throw new Error('The logo could not be read.');
  }
  return { width: decoded.width, height: decoded.height, rgba: new Uint8Array(frame) };
}

export function framedLogoDataUrl(
  pixels: LogoPixels,
  placement: LogoPlacement,
  frame: number,
): string {
  for (const side of OUTPUT_SIDES) {
    const rgba = renderFrame(pixels, placement, frame, side);
    const png = UPNG.encode([tightBuffer(rgba)], side, side, 0);
    const url = `data:image/png;base64,${bytesToBase64(new Uint8Array(png))}`;
    if (url.length <= MAX_LOGO_DATA_URL_CHARS && dataUrlBytes(url) <= MAX_LOGO_BYTES) {
      return url;
    }
  }
  throw new Error('The logo must be under 1 MB.');
}

export function bytesToBase64(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = index + 1 < bytes.length ? (bytes[index + 1] ?? 0) : 0;
    const third = index + 2 < bytes.length ? (bytes[index + 2] ?? 0) : 0;
    const triple = (first << 16) | (second << 8) | third;
    out += alphabet[(triple >> 18) & 63] ?? '';
    out += alphabet[(triple >> 12) & 63] ?? '';
    out += index + 1 < bytes.length ? (alphabet[(triple >> 6) & 63] ?? '') : '=';
    out += index + 2 < bytes.length ? (alphabet[triple & 63] ?? '') : '=';
  }
  return out;
}

export function base64ToBytes(value: string): Uint8Array {
  const body = (value.includes(',') ? value.slice(value.indexOf(',') + 1) : value).replace(
    /\s/g,
    '',
  );
  const pad = body.endsWith('==') ? 2 : body.endsWith('=') ? 1 : 0;
  const out = new Uint8Array(Math.max(0, Math.floor((body.length * 3) / 4) - pad));
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let cursor = 0;
  for (let index = 0; index < body.length; index += 4) {
    const a = alphabet.indexOf(body[index] ?? 'A');
    const b = alphabet.indexOf(body[index + 1] ?? 'A');
    const c = body[index + 2] === '=' ? 0 : alphabet.indexOf(body[index + 2] ?? 'A');
    const d = body[index + 3] === '=' ? 0 : alphabet.indexOf(body[index + 3] ?? 'A');
    const triple =
      ((a < 0 ? 0 : a) << 18) | ((b < 0 ? 0 : b) << 12) | ((c < 0 ? 0 : c) << 6) | (d < 0 ? 0 : d);
    if (cursor < out.length) {
      out[cursor] = (triple >> 16) & 255;
      cursor += 1;
    }
    if (body[index + 2] !== '=' && cursor < out.length) {
      out[cursor] = (triple >> 8) & 255;
      cursor += 1;
    }
    if (body[index + 3] !== '=' && cursor < out.length) {
      out[cursor] = triple & 255;
      cursor += 1;
    }
  }
  return out;
}

function renderFrame(
  pixels: LogoPixels,
  placement: LogoPlacement,
  frame: number,
  side: number,
): Uint8Array {
  const dest = new Uint8Array(side * side * 4);
  const ratio = side / frame;
  const originX = placement.x * ratio;
  const originY = placement.y * ratio;
  const displayW = pixels.width * placement.scale * ratio;
  const displayH = pixels.height * placement.scale * ratio;
  if (!(displayW > 0) || !(displayH > 0)) {
    return dest;
  }
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      const sx = ((x + 0.5 - originX) / displayW) * pixels.width - 0.5;
      const sy = ((y + 0.5 - originY) / displayH) * pixels.height - 0.5;
      const color = sample(pixels, sx, sy);
      const index = (y * side + x) * 4;
      dest[index] = color[0];
      dest[index + 1] = color[1];
      dest[index + 2] = color[2];
      dest[index + 3] = color[3];
    }
  }
  return dest;
}

function sample(pixels: LogoPixels, x: number, y: number): [number, number, number, number] {
  if (x < -1 || y < -1 || x > pixels.width || y > pixels.height) {
    return [0, 0, 0, 0];
  }
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = x - x0;
  const ty = y - y0;
  const c00 = pixel(pixels, x0, y0);
  const c10 = pixel(pixels, x0 + 1, y0);
  const c01 = pixel(pixels, x0, y0 + 1);
  const c11 = pixel(pixels, x0 + 1, y0 + 1);
  return [
    mix(mix(c00[0], c10[0], tx), mix(c01[0], c11[0], tx), ty),
    mix(mix(c00[1], c10[1], tx), mix(c01[1], c11[1], tx), ty),
    mix(mix(c00[2], c10[2], tx), mix(c01[2], c11[2], tx), ty),
    mix(mix(c00[3], c10[3], tx), mix(c01[3], c11[3], tx), ty),
  ];
}

function pixel(pixels: LogoPixels, x: number, y: number): [number, number, number, number] {
  if (x < 0 || y < 0 || x >= pixels.width || y >= pixels.height) {
    return [0, 0, 0, 0];
  }
  const index = (y * pixels.width + x) * 4;
  return [
    pixels.rgba[index] ?? 0,
    pixels.rgba[index + 1] ?? 0,
    pixels.rgba[index + 2] ?? 0,
    pixels.rgba[index + 3] ?? 0,
  ];
}

function mix(start: number, end: number, t: number): number {
  return Math.round(start + (end - start) * t);
}

function tightBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}
