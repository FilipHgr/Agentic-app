/* global console, process, Buffer, TextEncoder, URL */
/**
 * Kontrola oblastí obrysů Omalovánek (#201):
 *
 *   node tools/design/outline-regions.mjs <složka-pro-snímky> [obrys.png …]
 *
 * Bez seznamu souborů projde všechny obrysy PNG ve složce
 * `src/games/coloring/pictures`. Každý obrys rozloží na oblasti přesně jako
 * hra (`buildRegionMap(outlineFromImage(…))` z `regionMap.ts`). Hra obrys
 * vykreslí do plátna 1024 × 768 na každém zařízení (iPad i telefon), obrys
 * se tedy nezmenšuje a mapa oblastí je na všech zařízeních stejná.
 *
 * Vypíše pro každý obrys:
 * - počet oblastí bez slabých míst čáry (jako před #201) a teď,
 * - oblasti rozdělené slabou čárou: místa, kde čára klesne jen na
 *   poloprůhledné pixely pod prahem obrysu (128), a velikosti obou částí,
 * - kolik oblastí by bylo při spojení přes rohy pixelů (8 sousedů); hra
 *   spojuje jen přes hrany, šikmá čára proto nic nepustí,
 * - drobné oblasti pod 50 px.
 *
 * Do zadané složky uloží snímky `<id>-regions.png`: každá oblast má vlastní
 * barvu, obrys je tmavý a místa slabé čáry, která oblast rozdělila, jsou
 * v červeném kroužku. Nástroj nepotřebuje žádnou závislost.
 */

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

import { buildRegionMap, outlineFromImage } from '../../src/games/coloring/logic/regionMap.ts';
// Čtení PNG s paletou 4 bity (formát obrysů) má pomůcka testů, ne nástroj převodu.
import { decodePng } from '../../tests/games/coloring/pngReader.mjs';

const PICTURES_DIR = fileURLToPath(new URL('../../src/games/coloring/pictures', import.meta.url));
/** Oblast menší než tolik pixelů je podezřele drobná (#128 AC2). */
const SMALLEST_REGION = 50;
/** Poloměr červeného kroužku kolem slabého místa čáry ve snímku. */
const MARK_RADIUS = 16;
const OUTLINE_RGB = [0x1d, 0x1d, 0x1f];
const MARK_RGB = [255, 0, 0];

// ---------------------------------------------------------------------------
// Oblasti
// ---------------------------------------------------------------------------

/** Počet souvislých částí volného místa při spojení přes hrany i rohy (8 sousedů). */
function countEightConnected(outline, width, height) {
  const seen = new Uint8Array(outline.length);
  const pending = new Int32Array(outline.length);
  let count = 0;
  for (let start = 0; start < outline.length; start += 1) {
    if (outline[start] === 1 || seen[start] === 1) {
      continue;
    }
    count += 1;
    seen[start] = 1;
    let pendingCount = 0;
    pending[pendingCount++] = start;
    while (pendingCount > 0) {
      const index = pending[--pendingCount];
      const x = index % width;
      const y = (index - x) / width;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
            continue;
          }
          const next = ny * width + nx;
          if (outline[next] === 0 && seen[next] === 0) {
            seen[next] = 1;
            pending[pendingCount++] = next;
          }
        }
      }
    }
  }
  return count;
}

/** Velikost každé oblasti mapy (index je číslo oblasti). */
function regionSizes(map) {
  const sizes = new Array(map.regionCount + 1).fill(0);
  for (const region of map.regionIds) {
    sizes[region] += 1;
  }
  return sizes;
}

/**
 * Rozdělení oblastí slabou čárou: oblast mapy bez slabých míst `before`,
 * která má teď víc oblastí, a místa slabé čáry mezi nimi (pixely slabé
 * čáry, jejichž sousedé patří do dvou různých nových oblastí).
 */
function splitsOf(before, after, bitmap) {
  const { width, height } = before;
  const newRegions = new Map();
  for (let index = 0; index < before.regionIds.length; index += 1) {
    const old = before.regionIds[index];
    if (old === 0) {
      continue;
    }
    if (!newRegions.has(old)) {
      newRegions.set(old, new Set());
    }
    newRegions.get(old).add(after.regionIds[index]);
  }
  const sizes = regionSizes(after);
  const splits = [...newRegions]
    .filter(([, parts]) => parts.size > 1)
    .map(([old, parts]) => ({ old, parts: [...parts].map((region) => sizes[region]) }));

  const spots = [];
  for (let index = 0; index < after.regionIds.length; index += 1) {
    if (bitmap.faintLine[index] !== 1) {
      continue;
    }
    const x = index % width;
    const y = (index - x) / width;
    const around = new Set();
    for (const [nx, ny] of [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ]) {
      if (nx >= 0 && ny >= 0 && nx < width && ny < height) {
        const region = after.regionIds[ny * width + nx];
        if (region !== 0) {
          around.add(region);
        }
      }
    }
    if (around.size > 1) {
      addToCluster(spots, x, y);
    }
  }
  return { splits, spots };
}

/** Přidá místo (x, y) k blízkému shluku míst, nebo založí nový. */
function addToCluster(spots, x, y) {
  const near = spots.find((spot) => Math.hypot(spot.x - x, spot.y - y) < MARK_RADIUS);
  if (near === undefined) {
    spots.push({ x, y, pixels: 1 });
  } else {
    near.pixels += 1;
  }
}

// ---------------------------------------------------------------------------
// Snímek oblastí
// ---------------------------------------------------------------------------

/** Stálá barva oblasti z jejího čísla. */
function regionColor(region) {
  const hash = Math.imul(region, 2654435761) >>> 0;
  return [80 + (hash & 127), 80 + ((hash >>> 8) & 127), 80 + ((hash >>> 16) & 127)];
}

function overlayPixels(map, spots) {
  const { width, height, regionIds } = map;
  const rgb = new Uint8Array(width * height * 3);
  for (let index = 0; index < regionIds.length; index += 1) {
    const region = regionIds[index];
    rgb.set(region === 0 ? OUTLINE_RGB : regionColor(region), index * 3);
  }
  for (const spot of spots) {
    for (let step = 0; step < 360; step += 1) {
      const angle = (step * Math.PI) / 180;
      for (const radius of [MARK_RADIUS - 1, MARK_RADIUS, MARK_RADIUS + 1]) {
        const x = Math.round(spot.x + radius * Math.cos(angle));
        const y = Math.round(spot.y + radius * Math.sin(angle));
        if (x >= 0 && y >= 0 && x < width && y < height) {
          rgb.set(MARK_RGB, (y * width + x) * 3);
        }
      }
    }
  }
  return rgb;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, content) {
  const out = Buffer.alloc(12 + content.length);
  out.writeUInt32BE(content.length, 0);
  out.set(new TextEncoder().encode(type), 4);
  out.set(content, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + content.length)), 8 + content.length);
  return out;
}

/** RGB pixely jako PNG (bez filtrů, stačí na kontrolní snímek). */
function encodeRgbPng(rgb, width, height) {
  const raw = Buffer.alloc(height * (width * 3 + 1));
  for (let y = 0; y < height; y += 1) {
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Příkazová řádka
// ---------------------------------------------------------------------------

function checkOutline(path, outputDir) {
  const image = decodePng(new Uint8Array(readFileSync(path)));
  const bitmap = outlineFromImage(image);
  const before = buildRegionMap({ ...bitmap, faintLine: undefined });
  const after = buildRegionMap(bitmap);
  const { splits, spots } = splitsOf(before, after, bitmap);
  const eight = countEightConnected(bitmap.outline, image.width, image.height);
  const tiny = regionSizes(after)
    .slice(1)
    .filter((size) => size < SMALLEST_REGION).length;
  const id = basename(path).replace(/\.png$/, '');
  console.log(
    `${id}: oblastí před #201 ${before.regionCount}, teď ${after.regionCount}, ` +
      `přes rohy ${eight}, drobných ${tiny}`,
  );
  for (const split of splits) {
    console.log(
      `  slabá čára rozdělila oblast ${split.old} na části ${split.parts.join(' + ')} px`,
    );
  }
  for (const spot of spots) {
    console.log(`  slabé místo čáry u (${spot.x}, ${spot.y}), ${spot.pixels} px`);
  }
  const overlay = encodeRgbPng(overlayPixels(after, spots), image.width, image.height);
  writeFileSync(join(outputDir, `${id}-regions.png`), overlay);
}

function main(args) {
  const [outputDir, ...files] = args;
  if (outputDir === undefined) {
    console.error('použití: node tools/design/outline-regions.mjs <složka> [obrys.png …]');
    return 2;
  }
  mkdirSync(outputDir, { recursive: true });
  const paths =
    files.length > 0
      ? files
      : readdirSync(PICTURES_DIR)
          .filter((name) => name.endsWith('.png'))
          .sort()
          .map((name) => join(PICTURES_DIR, name));
  let status = 0;
  for (const path of paths) {
    try {
      checkOutline(path, outputDir);
    } catch (error) {
      console.error(`${path}: ${error instanceof Error ? error.message : String(error)}`);
      status = 1;
    }
  }
  return status;
}

process.exitCode = main(process.argv.slice(2));
