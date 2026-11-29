/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';

import licenceText from '../../../public/licence.txt?raw';
import { PASSENGER_KINDS } from '../../../src/games/bus/logic/busPassengers';
import {
  BUS_IMAGE,
  BUS_WINDOWS,
  PASSENGER_IMAGES,
  STREET_IMAGE,
} from '../../../src/games/bus/logic/busStage';
import { readWebpAlpha } from '../../shared/webpAlpha';

/**
 * Testy k #202 AC6: obrázky Autobusu z ElevenLabs (GPT Image 2.5) jsou
 * malé soubory WebP ve složce hry: autobus z boku, šest různých
 * cestujících s průhledným pozadím a ulice se zastávkou. Okna autobusu
 * jsou průsvitná, aby byli vidět cestující za nimi. Původ je
 * v `public/licence.txt`. Obrázky se stáhnou až po otevření hry: importuje
 * je jen vstup hry (scéna), ne údaje pro menu ani startovní soubor.
 */

const IMAGES: Record<string, Uint8Array> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../../../src/games/bus/images/*', {
      query: '?inline',
      import: 'default',
      eager: true,
    }),
  ).map(([path, dataUrl]) => [
    path.replace('../../../src/games/bus/images/', ''),
    bytesOf(dataUrl),
  ]),
);

const SOURCES: Record<string, string> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../../../src/**/*.ts', {
      query: '?raw',
      import: 'default',
      eager: true,
    }),
  ).map(([path, text]) => [path.replace('../../../', ''), text]),
);

/** Jeden obrázek nejvýš 40 KiB, všechny dohromady nejvýš 140 KiB. */
const MAX_IMAGE_BYTES = 40 * 1024;
const MAX_TOTAL_BYTES = 140 * 1024;

/** Sklo oken je průsvitné: krytí výrazně pod plným, ale ne nulové. */
const GLASS_ALPHA_MIN = 30;
const GLASS_ALPHA_MAX = 120;

function bytesOf(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.slice(start, start + length));
}

const EXPECTED_FILES = [
  'bus.webp',
  'street.webp',
  ...PASSENGER_KINDS.map((kind) => `${kind}.webp`),
];

describe('#202 AC6: obrázky Autobusu', () => {
  it('ve složce images/ je autobus, ulice a šest cestujících a nic navíc', () => {
    expect(Object.keys(IMAGES).sort()).toEqual([...EXPECTED_FILES].sort());
  });

  it('každý obrázek je WebP', () => {
    for (const [name, bytes] of Object.entries(IMAGES)) {
      expect(ascii(bytes, 0, 4), name).toBe('RIFF');
      expect(ascii(bytes, 8, 4), name).toBe('WEBP');
    }
  });

  it('obrázky jsou malé: každý nejvýš 40 KiB a všechny dohromady nejvýš 140 KiB', () => {
    let total = 0;
    for (const [name, bytes] of Object.entries(IMAGES)) {
      expect(bytes.length, name).toBeLessThanOrEqual(MAX_IMAGE_BYTES);
      total += bytes.length;
    }
    expect(total).toBeLessThanOrEqual(MAX_TOTAL_BYTES);
  });

  it('autobus a cestující mají průhledné pozadí a rozměry, se kterými hra počítá', () => {
    const transparent: Array<[string, { width: number; height: number }]> = [
      ['bus.webp', BUS_IMAGE],
      ...PASSENGER_KINDS.map((kind): [string, { width: number; height: number }] => [
        `${kind}.webp`,
        PASSENGER_IMAGES[kind],
      ]),
    ];
    for (const [name, size] of transparent) {
      const plane = readWebpAlpha(IMAGES[name] ?? new Uint8Array());
      expect({ width: plane.width, height: plane.height }, name).toEqual({
        width: size.width,
        height: size.height,
      });
      expect(plane.alpha[0], `${name}: levý horní roh`).toBe(0);
      expect(plane.alpha.includes(255), `${name}: má neprůhledné body`).toBe(true);
    }
  });

  it('okna autobusu jsou průsvitná, aby byli vidět cestující za nimi', () => {
    const plane = readWebpAlpha(IMAGES['bus.webp'] ?? new Uint8Array());
    for (const window of BUS_WINDOWS) {
      const x = Math.round(window.left + window.width / 2);
      const y = Math.round(window.top + window.height / 2);
      const alpha = plane.alpha[y * plane.width + x] ?? 0;
      expect(alpha, `okno u x ${x}`).toBeGreaterThanOrEqual(GLASS_ALPHA_MIN);
      expect(alpha, `okno u x ${x}`).toBeLessThanOrEqual(GLASS_ALPHA_MAX);
    }
  });

  it('ulice má rozměr, se kterým hra počítá', () => {
    const bytes = IMAGES['street.webp'] ?? new Uint8Array();
    // Ztrátový WebP: šířka a výška za značkou 9D 01 2A.
    expect(ascii(bytes, 12, 4)).toBe('VP8 ');
    const width = ((bytes[26] ?? 0) | ((bytes[27] ?? 0) << 8)) & 0x3fff;
    const height = ((bytes[28] ?? 0) | ((bytes[29] ?? 0) << 8)) & 0x3fff;
    expect({ width, height }).toEqual({ width: STREET_IMAGE.width, height: STREET_IMAGE.height });
  });

  it('původ obrázků (ElevenLabs, GPT Image 2.5, generace) je v public/licence.txt', () => {
    const licence = licenceText.replace(/\s+/g, ' ');
    expect(licence).toContain('src/games/bus/images/');
    expect(licence).toContain('src/games/bus/tile.webp');
    expect(licence).toContain('GPT Image 2.5');
    for (const generation of [
      'inBFEMLk2O2o1KV5Pwxi',
      'vZImUMsOvjSG8jFZri3D',
      'tD83M1Fg7eNL2lCnpDpq',
    ]) {
      expect(licence).toContain(generation);
    }
  });
});

describe('#202 AC6: obrázky se stáhnou až po otevření hry', () => {
  it('obrázky hry importuje jen scéna hry, ne meta.ts, menu, seznam her ani vstup stránky', () => {
    const importers = Object.entries(SOURCES)
      .filter(([, text]) => /from '[^']*images\/[a-z]+\.webp'/.test(text))
      .filter(([path]) => path.startsWith('src/games/bus/') || !path.startsWith('src/games/'))
      .map(([path]) => path);
    expect(importers).toEqual(['src/games/bus/scenes/busTextures.ts']);
  });
});
