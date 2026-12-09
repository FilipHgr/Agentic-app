/**
 * Pevné odstíny barev Omalovánek podle čísla barvy a pevný stav úložiště
 * se zlatými a stříbrnými třpytkami, obojí z verze hry před #219 (sprint 5,
 * po #116 a #151).
 *
 * `COLOR_HEXES_BEFORE_219[n]` je odstín, kterým hra před #219 ukazovala
 * barvu číslo `n` v obrázku (46 barev sad, #116). Obrázky ukládají jen
 * čísla barev, proto je obrázek uložený před #219 pixel po pixelu stejný,
 * jen když má každé číslo dál stejný odstín (#219 AC4).
 *
 * Úložiště hry jednoho profilu (klíče i hodnoty) zapsala verze před #219
 * na obrysu `twoHalves()` ze `savedPictureHelpers.ts` (svislá čára x 150
 * a 151): štětec modrou (místo 5) tah v oblasti A, třpytky zlatou (tehdy
 * místo 3) tah přes oblast A, třpytky stříbrnou (tehdy místo 11) tah
 * přes oblast B, nakonec třpytky zlatou (`LEGACY_BEFORE_219_GOLD_STORAGE`),
 * nebo stříbrnou (`LEGACY_BEFORE_219_SILVER_STORAGE`) a zavřený panel.
 * Hra uložila stav sama (`suspend`), záznamy i pixely jsou opsané z jejího
 * úložiště a vrstvy barev. Obrázek je v obou stavech stejný.
 *
 * Jak vznikly (jen pro představu, znovu se negenerují): jednorázový výpis
 * nad verzí hry před #219. Nic se nesmí přegenerovat z nové verze hry.
 */

import { twoHalves } from './savedPictureHelpers';

/** Odstín barvy podle čísla barvy (0 až 45) před #219. */
export const COLOR_HEXES_BEFORE_219: readonly string[] = [
  '#FF3B30',
  '#FF9500',
  '#FFCC00',
  '#34C759',
  '#007AFF',
  '#AF52DE',
  '#A2845E',
  '#2C2C2E',
  '#F75A9C',
  '#DE9670',
  '#8E8E93',
  '#44B6EC',
  '#A8000C',
  '#00843C',
  '#0040DD',
  '#720C93',
  '#AB005D',
  '#E9762B',
  '#5E9E3A',
  '#3D74C4',
  '#9B6AC0',
  '#8A5A35',
  '#FF7E1A',
  '#1BBBA2',
  '#D63AF9',
  '#00A8C6',
  '#FC7542',
  '#00C08A',
  '#395AFF',
  '#ED3FE4',
  '#FF039F',
  '#06A2FF',
  '#C7252B',
  '#3F9B4A',
  '#2057A8',
  '#2E8FD8',
  '#C9A227',
  '#8E44AD',
  '#9C6B30',
  '#D4708F',
  '#8D9FC3',
  '#FF1F4B',
  '#FF6A00',
  '#4CBB17',
  '#1E90FF',
  '#9933FF',
];

/** Obrys, ke kterému záznamy patří. */
export const legacyBefore219Regions = twoHalves;

/** Úložiště hry, ve kterém si třpytky pamatují zlatou (barva 36). */
export const LEGACY_BEFORE_219_GOLD_STORAGE: ReadonlyArray<readonly [string, string]> = [
  ['toolColors.house', '4,14,18,22,30,35,36,45'],
  [
    'picture.house',
    [
      'p5|house|1|3',
      '00|200|36|\u1000\u1000',
      '\u106d\u73d1\u5c00\u1003\u28e8\u31a7\u6e70\u100d\u67b1\u1c60\u102f\u5a3b',
      '\u6005\u8ed8\u3d99\u251b\u258b\u1000\u122c\u794c\u74aa\u86f1\u605a\u8b87',
      '\u36bb\u50d3\u707d\u336d\u5766\u1854\u2c02\u4c23\u119c\u244c\u3b64\u8564',
      '\u3dbd\u7c18\u32bc\u1df1\u558e\u30f5\u46a6\u50b4\u6594\u20a1\u6f43\u45de',
      '\u1272\u8f95\u5d9a\u2736\u1739\u8b54\u1260\u40c1\u3631\u60eb\u20a7\u26f1',
      '\u5709\u720d\u5514\u66cc\u8956\u8462\u37e3\u2940\u3256\u5194\u3de7\u73c9',
      '\u30bf\u1380\u3a17\u6773\u65c1\u7b09\u2eb9\u354d\u4d17\u1311\u2873\u38ca',
      '\u69f3\u1d88\u7a90\u6d68\u8a52\u6924\u80bf\u6fd2\u866e\u6293\u7f5c\u836c',
      '\u5632\u8934\u5c62\u6eac\u486c\u8613\u88df\u50d9\u661c\u67f4\u3cbd\u1e48',
      '\u6ded\u1f96\u1667\u4ab2\u8e6f\u10f2\u89cb\u1672\u3425\u706a\u359d\u4037',
      '\u2832\u5e90\u86de\u5928\u2fa2\u74b9\u76ef\u4fea\u303d\u6103\u45d9\u53f1',
      '\u143e\u7aff\u1000\u1ad2\u4511\u4908\u5807\u13de\u2f5a\u65fe\u8c12\u6130',
      '\u6e09\u71f0\u5214\u5710\u72ec\u4f1f\u21dd\u61c6\u524a\u7dc4\u4530\u6b4b',
      '\u4063\u7c1d\u375f\u43b0\u58c7\u3084\u41ed\u5867\u192e\u8ade\u8ba2\u5ec7',
      '\u4cf1\u28d4\u74f9\u68ea\u772f\u45c2\u52a0\u8981\u207c\u78a4\u232d\u2aa7',
      '\u1f36\u3bb5\u4216\u2902\u68f4\u1ab7\u2931\u3a6d\u824e\u6dd1\u1265\u2267',
      '\u21dd\u37d9\u7eb5\u5a2f\u7474\u601c\u449c\u2ca0\u1530\u1496\u7b11\u56ab',
      '\u4ba7\u805b\u1dbf\u4191\u1fb8\u21f3\u543e\u6def\u740f\u58e2\u383b\u88fa',
      '\u752a\u375f\u668a\u41a6\u5065\u1f4a\u176e\u10c1\u39f5\u8260\u1000\u1000',
      '|cd084212',
    ].join(''),
  ],
];

/** Úložiště hry, ve kterém si třpytky pamatují stříbrnou (barva 40). */
export const LEGACY_BEFORE_219_SILVER_STORAGE: ReadonlyArray<readonly [string, string]> = [
  ['toolColors.house', '4,14,18,22,30,35,40,45'],
  [
    'picture.house',
    [
      'p5|house|1|3',
      '00|200|40|\u1000\u1000',
      '\u106d\u73d1\u5c00\u1003\u28e8\u31a7\u6e70\u100d\u67b1\u1c60\u102f\u5a3b',
      '\u6005\u8ed8\u3d99\u251b\u258b\u1000\u122c\u794c\u74aa\u86f1\u605a\u8b87',
      '\u36bb\u50d3\u707d\u336d\u5766\u1854\u2c02\u4c23\u119c\u244c\u3b64\u8564',
      '\u3dbd\u7c18\u32bc\u1df1\u558e\u30f5\u46a6\u50b4\u6594\u20a1\u6f43\u45de',
      '\u1272\u8f95\u5d9a\u2736\u1739\u8b54\u1260\u40c1\u3631\u60eb\u20a7\u26f1',
      '\u5709\u720d\u5514\u66cc\u8956\u8462\u37e3\u2940\u3256\u5194\u3de7\u73c9',
      '\u30bf\u1380\u3a17\u6773\u65c1\u7b09\u2eb9\u354d\u4d17\u1311\u2873\u38ca',
      '\u69f3\u1d88\u7a90\u6d68\u8a52\u6924\u80bf\u6fd2\u866e\u6293\u7f5c\u836c',
      '\u5632\u8934\u5c62\u6eac\u486c\u8613\u88df\u50d9\u661c\u67f4\u3cbd\u1e48',
      '\u6ded\u1f96\u1667\u4ab2\u8e6f\u10f2\u89cb\u1672\u3425\u706a\u359d\u4037',
      '\u2832\u5e90\u86de\u5928\u2fa2\u74b9\u76ef\u4fea\u303d\u6103\u45d9\u53f1',
      '\u143e\u7aff\u1000\u1ad2\u4511\u4908\u5807\u13de\u2f5a\u65fe\u8c12\u6130',
      '\u6e09\u71f0\u5214\u5710\u72ec\u4f1f\u21dd\u61c6\u524a\u7dc4\u4530\u6b4b',
      '\u4063\u7c1d\u375f\u43b0\u58c7\u3084\u41ed\u5867\u192e\u8ade\u8ba2\u5ec7',
      '\u4cf1\u28d4\u74f9\u68ea\u772f\u45c2\u52a0\u8981\u207c\u78a4\u232d\u2aa7',
      '\u1f36\u3bb5\u4216\u2902\u68f4\u1ab7\u2931\u3a6d\u824e\u6dd1\u1265\u2267',
      '\u21dd\u37d9\u7eb5\u5a2f\u7474\u601c\u449c\u2ca0\u1530\u1496\u7b11\u56ab',
      '\u4ba7\u805b\u1dbf\u4191\u1fb8\u21f3\u543e\u6def\u740f\u58e2\u383b\u88fa',
      '\u752a\u375f\u668a\u41a6\u5065\u1f4a\u176e\u10c1\u39f5\u8260\u1000\u1000',
      '|56d86f79',
    ].join(''),
  ],
];

/** Číslo zlaté a stříbrné barvy v obou záznamech (barvy třpytek před #219). */
export const LEGACY_BEFORE_219_GOLD = 36;
export const LEGACY_BEFORE_219_SILVER = 40;

/** Pixely obrázku po řádcích: běhy `barva*počet`, prázdné `-počet`. */
const LEGACY_BEFORE_219_PIXEL_RUNS = [
  '-7518 4*114 -184 4*118 -182 4*118 -181 4*120 -180 4*120 -180 4*120',
  '-180 4*120 -181 4*118 -182 4*118 -33 40*3 -148 4*114 -36 40*1 -299',
  '40*1 -299 40*1 -6 40*2 -887 40*1 -14 40*1 -284 40*1 -14 40*1 -284 40*1',
  '-298 40*3 -297 40*6 -6 40*1 -288 40*2 -9 40*1 -299 40*1 -298 40*3 -294',
  '40*9 -294 40*3 -9 40*1 -288 40*1 -10 40*1 -288 40*1 -10 40*1 -288 40*1',
  '-9 40*3 -294 40*9 -294 40*3 -298 40*1 -299 40*1 -299 40*1 -9 40*1 -296',
  '40*5 -298 40*3 -282 40*1 -15 40*1 -283 40*1 -15 40*1 -283 40*1 -15',
  '40*1 -284 40*1 -300 40*3 -306 40*1 -299 40*1 -299 40*1 -298 40*3 -294',
  '40*9 -294 40*3 -9 40*1 -288 40*1 -10 40*1 -288 40*1 -10 40*1 -288 40*1',
  '-9 40*3 -294 40*9 -294 40*3 -9 40*1 -288 40*1 -10 40*1 -288 40*1 -9',
  '40*3 -287 40*1 -6 40*8 -295 40*3 -298 40*1 -299 40*1 -299 40*1 -306',
  '40*2 -587 40*1 -299 40*1 -14 40*1 -284 40*1 -14 40*1 -283 40*3 -296',
  '40*7 -294 40*3 -9 40*1 -288 40*1 -10 40*1 -299 40*1 -298 40*3 -294',
  '40*9 -294 40*3 -9 40*1 -288 40*1 -10 40*1 -80 36*3 -6 36*1 -198 40*1',
  '-10 40*1 -89 36*1 -198 40*1 -9 40*3 -88 36*1 -205 40*9 -84 36*3 -207',
  '40*3 -84 36*9 -205 40*1 -88 36*3 -9 36*1 -198 40*1 -89 36*1 -10 36*1',
  '-198 40*1 -6 40*4 -79 36*1 -10 36*1 -208 40*2 -78 36*1 -9 36*3 -208',
  '40*1 -85 36*9 -189 40*1 -15 40*1 -88 36*3 -9 36*1 -182 40*1 -15 40*1',
  '-89 36*1 -10 36*1 -182 40*1 -105 36*1 -10 36*1 -183 40*1 -104 36*1 -9',
  '36*3 -183 40*3 -6 40*1 -101 36*9 -189 40*1 -104 36*3 -9 36*1 -182 40*1',
  '-89 36*1 -15 36*1 -10 36*1 -181 40*3 -104 36*1 -9 36*3 -177 40*9 -101',
  '36*1 -6 36*9 -177 40*3 -9 40*1 -104 36*3 -181 40*1 -10 40*1 -105 36*1',
  '-182 40*1 -10 40*1 -89 36*1 -15 36*1 -10 36*1 -171 40*1 -9 40*3 -88',
  '36*1 -15 36*1 -9 36*3 -177 40*9 -108 36*9 -177 40*3 -114 36*3 -181',
  '40*1 -10 40*1 -90 36*1 -14 36*1 -182 40*1 -10 40*1 -90 36*1 -14 36*1',
  '-182 40*1 -9 40*3 -89 36*1 -14 36*1 -9 36*3 -177 40*8 -86 36*3 -20',
  '36*7 -179 40*3 -89 36*5 -20 36*3 -181 40*1 -101 36*1 -14 36*1 -182',
  '40*1 -101 36*1 -14 36*1 -182 40*1 -6 40*1 -94 36*1 -14 36*1 -6 36*4',
  '-273 36*3 -23 36*2 -272 36*6 -21 36*1 -166 40*1 -106 36*2 -9 36*1 -14',
  '36*1 -166 40*1 -15 40*1 -101 36*1 -14 36*1 -166 40*1 -117 36*1 -21',
  '36*2 -157 40*3 -115 36*3 -23 36*1 -155 40*6 -6 40*1 -103 36*8 -6 36*1',
  '-14 36*1 -155 40*2 -9 40*1 -105 36*3 -9 36*1 -14 36*1 -166 40*1 -106',
  '36*1 -10 36*1 -14 36*1 -165 40*3 -115 36*3 -176 40*9 -109 36*9 -176',
  '40*3 -10 40*1 -104 36*3 -9 36*1 -170 40*1 -11 40*1 -105 36*1 -10 36*1',
  '-14 36*1 -155 40*1 -11 40*1 -105 36*1 -10 36*1 -14 36*1 -155 40*1 -10',
  '40*3 -104 36*1 -9 36*3 -177 40*9 -108 36*9 -177 40*3 -114 36*3 -9 36*1',
  '-171 40*1 -116 36*1 -10 36*1 -171 40*1 -116 36*1 -10 36*1 -171 40*1',
  '-116 36*1 -9 36*3 -177 40*4 -113 36*9 -6 36*1 -170 40*2 -115 36*3 -9',
  '36*1 -155 40*1 -15 40*1 -116 36*1 -10 36*1 -155 40*1 -15 40*1 -116',
  '36*1 -9 36*3 -154 40*1 -15 40*1 -116 36*1 -6 36*9 -151 40*2 -141 36*3',
  '-9 36*1 -145 40*4 -139 36*1 -10 36*1 -155 40*1 -132 36*1 -10 36*1 -155',
  '40*1 -132 36*1 -9 36*3 -154 40*1 -139 36*9 -150 40*3 -141 36*3 -150',
  '40*9 -139 36*1 -154 40*3 -9 40*1 -132 36*1 -155 40*1 -10 40*1 -132',
  '36*1 -155 40*1 -10 40*1 -139 36*2 -147 40*1 -9 40*3 -294 40*5 -298',
  '40*1 -10205',
].join(' ');

/** Pixely obrázku po řádcích tak, jak je ukázala verze před #219. */
export function legacyBefore219Pixels(): Array<number | null> {
  const pixels: Array<number | null> = [];
  for (const run of LEGACY_BEFORE_219_PIXEL_RUNS.split(' ')) {
    const empty = run.startsWith('-');
    const [color, count] = empty ? ['', run.slice(1)] : run.split('*');
    for (let step = 0; step < Number(count); step += 1) {
      pixels.push(empty ? null : Number(color));
    }
  }
  return pixels;
}
