// news-image-20261204 — "The World in One Day", Friday 4 December 2026.
// Draws a dense newspaper front page (1024x1024 PNG) with Node 22 stdlib only.
// No network, fully deterministic: two runs write byte-identical output.
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;

// ---- palette ----
const PAPER: number[] = [247, 243, 232];
const CARD: number[] = [255, 255, 255];
const INK: number[] = [17, 17, 17];
const RED: number[] = [178, 34, 34];
const BLUE: number[] = [30, 58, 95];
const GRAY: number[] = [88, 88, 88];
const LIGHT: number[] = [200, 200, 190];
const SEA: number[] = [158, 196, 222];
const DEEPSEA: number[] = [52, 96, 140];
const LAND: number[] = [216, 206, 176];
const LANDBORDER: number[] = [150, 138, 105];
const ORANGE: number[] = [232, 118, 26];
const YELLOW: number[] = [245, 196, 66];
const GREEN: number[] = [46, 125, 50];
const WHITE: number[] = [255, 255, 255];
const DARK: number[] = [40, 40, 40];

// ---- pixel buffer ----
const px = new Uint8Array(W * H * 3);
for (let i = 0; i < W * H; i++) {
  px[i * 3] = PAPER[0];
  px[i * 3 + 1] = PAPER[1];
  px[i * 3 + 2] = PAPER[2];
}

function setPixel(x: number, y: number, c: number[]): void {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const o = (y * W + x) * 3;
  px[o] = c[0];
  px[o + 1] = c[1];
  px[o + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: number[]): void {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w);
  const y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    let o = (yy * W + x0) * 3;
    for (let xx = x0; xx < x1; xx++) {
      px[o] = c[0];
      px[o + 1] = c[1];
      px[o + 2] = c[2];
      o += 3;
    }
  }
}

function rectBorder(x: number, y: number, w: number, h: number, c: number[]): void {
  fillRect(x, y, w, 2, c);
  fillRect(x, y + h - 2, w, 2, c);
  fillRect(x, y, 2, h, c);
  fillRect(x + w - 2, y, 2, h, c);
}

function drawLine(x0: number, y0: number, x1: number, y1: number, c: number[]): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    setPixel(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

function fillCircle(cx: number, cy: number, r: number, c: number[]): void {
  for (let y = -r; y <= r; y++) {
    const w = Math.floor(Math.sqrt(r * r - y * y));
    for (let x = -w; x <= w; x++) setPixel(cx + x, cy + y, c);
  }
}

function fillPolygon(pts: [number, number][], c: number[]): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of pts) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  for (let y = Math.max(0, Math.floor(minY)); y <= Math.min(H - 1, Math.ceil(maxY)); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = Math.max(0, Math.ceil(xs[k]));
      const x1 = Math.min(W - 1, Math.floor(xs[k + 1]));
      for (let x = x0; x <= x1; x++) setPixel(x, y, c);
    }
  }
}

// ---- 5x7 bitmap font, hand-written in this session ----
// Each glyph: 7 rows, each a 5-bit number (bit 4 = leftmost column).
const FONT: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  "3": [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 0x0c, 0x0c],
  ",": [0, 0, 0, 0, 0x0c, 0x04, 0x08],
  "-": [0, 0, 0, 0x0e, 0, 0, 0],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  ":": [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  ";": [0, 0x0c, 0x0c, 0, 0x0c, 0x04, 0x08],
  "!": [0x04, 0x04, 0x04, 0x04, 0x04, 0, 0x04],
  "?": [0x0e, 0x11, 0x01, 0x02, 0x04, 0, 0x04],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  "/": [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  "%": [0x19, 0x19, 0x02, 0x04, 0x08, 0x13, 0x13],
  $: [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
  "&": [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d],
  "+": [0, 0x04, 0x04, 0x0e, 0x04, 0x04, 0],
  "=": [0, 0, 0x1f, 0, 0x1f, 0, 0],
  '"': [0x0a, 0x0a, 0x0a, 0, 0, 0, 0],
  "#": [0x0a, 0x0a, 0x1f, 0x0a, 0x1f, 0x0a, 0x0a],
  "*": [0, 0x04, 0x15, 0x0e, 0x15, 0x04, 0],
  "~": [0, 0, 0, 0x08, 0x15, 0x02, 0],
};

function drawChar(x: number, y: number, ch: string, scale: number, c: number[]): void {
  const glyph = FONT[ch];
  if (!glyph) return;
  for (let row = 0; row < 7; row++) {
    const bits = glyph[row];
    for (let col = 0; col < 5; col++) {
      if (bits & (1 << (4 - col))) {
        fillRect(x + col * scale, y + row * scale, scale, scale, c);
      }
    }
  }
}

function textWidth(text: string, scale: number): number {
  return Math.max(0, text.length * 6 * scale - scale);
}

function drawText(x: number, y: number, text: string, scale: number, c: number[]): void {
  const s = text.toUpperCase();
  let cx = x;
  for (const ch of s) {
    drawChar(cx, y, ch, scale, c);
    cx += 6 * scale;
  }
}

function drawTextCentered(cx: number, y: number, text: string, scale: number, c: number[]): void {
  drawText(cx - Math.floor(textWidth(text, scale) / 2), y, text, scale, c);
}

// ---- PNG encoding (zlib deflate, CRC32) ----
const CRC_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t.push(c >>> 0);
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function encodePNG(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const comp = zlib.deflateSync(raw, { level: 9 });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", comp),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- story copy (all facts from NEWS_RESEARCH.md, 4 Dec 2026) ----
// Lines are hand-wrapped to fit their panels at scale 2 (14px glyphs).

type Lead = {
  n: number;
  tag: string;
  head: string[];
  body: string[];
  scene: "hormuz" | "sarov" | "papua";
};

const LEADS: Lead[] = [
  {
    n: 1,
    tag: "STRAIT OF HORMUZ",
    head: ["THREE TANKERS", "HIT BY MINES"],
    body: ["IRGC NAVY REPORTS", "TANKERS ON FIRE"],
    scene: "hormuz",
  },
  {
    n: 2,
    tag: "RUSSIA'S NUCLEAR CENTRE",
    head: ["BLAST AT", "NUCLEAR CENTRE"],
    body: ["5 DEAD IN SAROV", "NO RADIATION LEAK"],
    scene: "sarov",
  },
  {
    n: 3,
    tag: "INDONESIA",
    head: ["PAPUA UNREST", "TOLL RISES TO 62"],
    body: ["62 KILLED IN", "ANNIVERSARY UNREST"],
    scene: "papua",
  },
];

type Medium = { n: number; tag: string; head: string[]; body: string[] };
const MEDIUM: Medium[] = [
  { n: 4, tag: "KYIV", head: ["RUSSIAN STRIKE", "HITS KYIV MALL"], body: ["5 CIVILIANS", "KILLED"] },
  { n: 5, tag: "UK / FRANCE", head: ["FAKE BURNHAM-", "MACRON CALL"], body: ["ENVOYS SUMMONED", "ALLIES DENY IT"] },
  { n: 6, tag: "BEIJING", head: ["KIM ENDS RARE", "CHINA VISIT"], body: ["TOURS NEW CITY", "PROJECTS"] },
  { n: 7, tag: "SAUDI ARABIA", head: ["HOUTHI STRIKE", "ON SAUDI BASE"], body: ["SYRIAN NAVY", "CHIEF + 3 DEAD"] },
  { n: 8, tag: "BEIRUT", head: ["BEIRUT ROADS", "BLOCKED"], body: ["HEZBOLLAH", "BACKERS PROTEST"] },
  { n: 9, tag: "MANILA", head: ["PHILIPPINE VP", "TESTIFIES"], body: ["AT IMPEACHMENT", "TRIAL"] },
  { n: 10, tag: "OSLO", head: ["NOBEL CHIEF", "DENIED 2ND TERM"], body: ["RARE MOVE BY", "COMMITTEE"] },
  { n: 11, tag: "CARACAS", head: ["GONZALEZ BACK", "FROM EXILE"], body: ["ELECTION WINNER", "RETURNS HOME"] },
  { n: 12, tag: "PARIS", head: ["'HUMAN ZOO'", "REMAINS RETURN"], body: ["6 REMAINS HOME", "AFTER 134 YEARS"] },
  { n: 13, tag: "CALIFORNIA", head: ["CALIFORNIA", "STORM KILLS 3"], body: ["MUD, RESCUES", "CROSSING SHUT"] },
];

type Econ = { n: number; title: string; body: string };
const ECON: Econ[] = [
  { n: 14, title: "OPENAI TRAILS TARGETS", body: "$50B, FLAT FOR 2 MONTHS" },
  { n: 15, title: "NVIDIA 10-Q DELAYED", body: "SHARES FALL; HUANG PRESSED" },
  { n: 16, title: "BITCOIN -13% TO $51,600", body: "ETH -8.6%, SOL -12.2%" },
  { n: 17, title: "COGNITION RAISES $3B+", body: "VALUED AT $78 BILLION" },
  { n: 18, title: "ARTEX AI BREACHES US", body: "CIA, FBI, AGRI DEPT. HIT" },
  { n: 19, title: "DOORDASH AI CYBERATTACK", body: "CUSTOMER DATA EXPOSED" },
  { n: 20, title: "US SHEDS 6,000 JOBS", body: "UNEMPLOYMENT AT 4%" },
  { n: 21, title: "ANTHROPIC IN NASDAQ-100", body: "IN DECEMBER RECONSTITUTION" },
  { n: 22, title: "TSMC BREAKS GROUND", body: "ARIZONA: $12B NOW $265B" },
];

type Also = { n: number; lines: string[] };
const ALSO: Also[] = [
  { n: 23, lines: ["INDIA: WOMEN'S", "BILLS PASS"] },
  { n: 24, lines: ["GUKESH DRAWS", "GAME 7"] },
  { n: 25, lines: ["NEPAL: MISSING", "DECLARED DEAD"] },
  { n: 26, lines: ["TIGERS DEAD IN", "MAHARASHTRA"] },
  { n: 27, lines: ["EL SALVADOR ECONOMY", "BOOMS, MANY LEFT BEHIND"] },
  { n: 28, lines: ["REBEL VIOLENCE RAGES", "IN CONGO"] },
  { n: 29, lines: ["ITALY HIT BY", "NATIONWIDE STRIKE"] },
];

// ---- lead scenes (simple shape illustrations) ----
function flame(x: number, y: number, s: number): void {
  // s = flame height in px
  fillPolygon(
    [
      [x, y],
      [x + Math.floor(s / 2), y - s],
      [x + s, y],
    ],
    ORANGE,
  );
  fillPolygon(
    [
      [x + Math.floor(s / 4), y],
      [x + Math.floor(s / 2), y - Math.floor(s / 2)],
      [x + Math.floor((3 * s) / 4), y],
    ],
    YELLOW,
  );
}

function drawHormuzScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SEA);
  // sky band
  fillRect(x, y, w, 22, [232, 238, 242]);
  // sun
  fillCircle(x + w - 34, y + 16, 9, YELLOW);
  // sea waves
  for (let i = 0; i < 5; i++) {
    fillRect(x + 8 + i * 62, y + h - 14, 40, 3, DEEPSEA);
  }
  // three tankers, hull + funnel + flames
  const hulls = [x + 12, x + w / 2 - 34, x + w - 82];
  for (let i = 0; i < 3; i++) {
    const hx = Math.floor(hulls[i]);
    const hy = y + h - 34;
    fillRect(hx, hy, 68, 14, DARK); // hull
    fillRect(hx + 8, hy - 12, 10, 12, DARK); // funnel
    fillRect(hx + 44, hy - 8, 8, 8, DARK); // bridge
    flame(hx + 12, hy - 10, 22);
    flame(hx + 40, hy - 6, 16);
    // smoke
    fillCircle(hx + 14, hy - 26, 7, GRAY);
    fillCircle(hx + 24, hy - 32, 6, GRAY);
  }
}

function drawSarovScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [232, 232, 226]);
  // nuclear centre building
  const bx = x + 18;
  const by = y + h - 52;
  fillRect(bx, by, 120, 52, [120, 120, 116]);
  fillRect(bx + 120, by + 14, 60, 38, [140, 140, 136]);
  // dome
  fillCircle(bx + 60, by, 26, [150, 150, 146]);
  fillRect(bx + 34, by, 52, 10, [150, 150, 146]);
  // windows
  for (let i = 0; i < 4; i++) fillRect(bx + 12 + i * 26, by + 12, 12, 14, [40, 40, 40]);
  for (let i = 0; i < 2; i++) fillRect(bx + 132 + i * 26, by + 26, 12, 12, [40, 40, 40]);
  // blast starburst over the roof
  const cx = x + w - 78;
  const cy = y + 30;
  fillPolygon(
    [
      [cx, cy - 26],
      [cx + 8, cy - 8],
      [cx + 26, cy - 10],
      [cx + 12, cy + 2],
      [cx + 20, cy + 20],
      [cx + 2, cy + 12],
      [cx - 8, cy + 24],
      [cx - 10, cy + 6],
      [cx - 26, cy + 8],
      [cx - 14, cy - 4],
      [cx - 24, cy - 20],
      [cx - 6, cy - 10],
    ],
    ORANGE,
  );
  fillCircle(cx, cy, 9, YELLOW);
  // smoke plume
  fillCircle(cx - 34, cy - 12, 8, GRAY);
  fillCircle(cx - 44, cy - 24, 6, GRAY);
}

function drawPapuaScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SEA);
  // Papua island shape (stylised)
  fillPolygon(
    [
      [x + 12, y + 26],
      [x + 60, y + 12],
      [x + 120, y + 18],
      [x + 170, y + 10],
      [x + 210, y + 22],
      [x + 196, y + 44],
      [x + 150, y + 52],
      [x + 110, y + 44],
      [x + 70, y + 56],
      [x + 30, y + 48],
    ],
    GREEN,
  );
  // unrest markers
  const dots: [number, number][] = [
    [x + 60, y + 30],
    [x + 110, y + 28],
    [x + 150, y + 34],
    [x + 90, y + 44],
    [x + 180, y + 30],
  ];
  for (const [dx, dy] of dots) fillCircle(dx, dy, 5, RED);
  // big toll number
  drawText(x + w - 96, y + h - 44, "62", 4, RED);
  drawText(x + w - 96, y + h - 14, "DEAD", 2, RED);
}

// ---- panels ----
function numberBadge(x: number, y: number, n: number): void {
  fillRect(x, y, 24, 18, RED);
  drawTextCentered(x + 12, y + 2, String(n), 2, WHITE);
}

function drawLead(x: number, y: number, w: number, h: number, lead: Lead): void {
  fillRect(x, y, w, h, CARD);
  rectBorder(x, y, w, h, INK);
  numberBadge(x + 8, y + 8, lead.n);
  drawText(x + 38, y + 10, lead.tag, 2, RED);
  const sx = x + 8;
  const sy = y + 32;
  const sw = w - 16;
  const sh = 74;
  if (lead.scene === "hormuz") drawHormuzScene(sx, sy, sw, sh);
  else if (lead.scene === "sarov") drawSarovScene(sx, sy, sw, sh);
  else drawPapuaScene(sx, sy, sw, sh);
  rectBorder(sx, sy, sw, sh, INK);
  let ty = y + 114;
  for (const ln of lead.head) {
    drawText(x + 8, ty, ln, 3, INK);
    ty += 25;
  }
  for (const ln of lead.body) {
    drawText(x + 8, ty, ln, 2, GRAY);
    ty += 17;
  }
}

function drawMedium(x: number, y: number, w: number, h: number, s: Medium): void {
  fillRect(x, y, w, h, CARD);
  rectBorder(x, y, w, h, INK);
  numberBadge(x + 6, y + 6, s.n);
  drawText(x + 34, y + 8, s.tag, 2, RED);
  let ty = y + 30;
  for (const ln of s.head) {
    drawText(x + 6, ty, ln, 2, INK);
    ty += 17;
  }
  for (const ln of s.body) {
    drawText(x + 6, ty, ln, 2, GRAY);
    ty += 17;
  }
}

function drawEconCell(x: number, y: number, w: number, h: number, e: Econ): void {
  fillRect(x, y, w, h, CARD);
  rectBorder(x, y, w, h, INK);
  drawText(x + 8, y + 6, e.n + ". " + e.title, 2, BLUE);
  drawText(x + 8, y + 25, e.body, 2, GRAY);
}

function drawAlsoCell(x: number, y: number, w: number, h: number, a: Also): void {
  fillRect(x, y, w, h, CARD);
  rectBorder(x, y, w, h, INK);
  fillRect(x + 6, y + 6, 24, 18, BLUE);
  drawTextCentered(x + 18, y + 8, String(a.n), 2, WHITE);
  let ty = y + 6;
  for (const ln of a.lines) {
    drawText(x + 36, ty, ln, 2, INK);
    ty += 17;
  }
}

// ---- world map ----
const MAP_X0 = 8;
const MAP_X1 = 1016;
const MAP_Y0 = 842;
const MAP_Y1 = 1002;
const LAT_TOP = 75;
const LAT_BOT = -55;

function lonLat(lon: number, lat: number): [number, number] {
  const x = MAP_X0 + ((lon + 180) / 360) * (MAP_X1 - MAP_X0);
  const y = MAP_Y0 + ((LAT_TOP - lat) / (LAT_TOP - LAT_BOT)) * (MAP_Y1 - MAP_Y0);
  return [Math.round(x), Math.round(y)];
}

function mapPoly(lonLatPts: [number, number][]): [number, number][] {
  return lonLatPts.map(([lo, la]) => lonLat(lo, la));
}

const CONTINENTS: [number, number][][] = [
  // North America
  [
    [-168, 65], [-155, 58], [-140, 60], [-130, 55], [-125, 48], [-122, 37],
    [-114, 29], [-108, 23], [-100, 18], [-94, 17], [-88, 14], [-83, 9],
    [-79, 9], [-76, 7], [-72, 11], [-68, 17], [-64, 18], [-60, 14],
    [-58, 7], [-54, 6], [-58, 10], [-62, 16], [-66, 21], [-70, 25],
    [-75, 32], [-80, 31], [-84, 30], [-89, 30], [-93, 30], [-97, 26],
    [-100, 22], [-105, 20], [-110, 24], [-114, 28], [-118, 33], [-123, 40],
    [-125, 48], [-130, 55], [-140, 60], [-152, 58], [-162, 58],
  ],
  // South America
  [
    [-79, 9], [-76, 7], [-72, 11], [-68, 12], [-62, 10], [-58, 7],
    [-52, 5], [-50, 0], [-44, -3], [-38, -5], [-35, -8], [-38, -15],
    [-40, -22], [-46, -27], [-52, -32], [-58, -35], [-64, -38], [-68, -42],
    [-70, -50], [-72, -54], [-74, -50], [-73, -40], [-72, -30], [-71, -20],
    [-75, -15], [-79, -8], [-81, -4], [-80, 1], [-79, 6],
  ],
  // Europe
  [
    [-10, 36], [-9, 43], [-2, 48], [-4, 50], [0, 51], [3, 53], [8, 57],
    [10, 59], [18, 56], [21, 55], [24, 58], [28, 60], [30, 62], [30, 66],
    [35, 68], [40, 67], [44, 68], [48, 66], [50, 60], [44, 55], [40, 50],
    [38, 46], [33, 44], [28, 42], [24, 40], [22, 38], [18, 40], [14, 42],
    [10, 44], [6, 43], [2, 42], [0, 39], [-2, 37], [-6, 36], [-9, 37],
  ],
  // Africa
  [
    [-17, 15], [-16, 20], [-12, 26], [-9, 30], [-5, 35], [0, 36], [8, 37],
    [11, 34], [15, 32], [20, 32], [25, 31], [30, 31], [32, 29], [35, 28],
    [38, 22], [40, 15], [43, 12], [48, 11], [51, 11], [48, 5], [44, 0],
    [40, -5], [38, -12], [35, -18], [33, -25], [30, -30], [26, -34],
    [20, -35], [17, -32], [14, -28], [12, -18], [12, -10], [9, -4],
    [9, 4], [4, 6], [-2, 5], [-8, 5], [-12, 8], [-16, 12],
  ],
  // Asia (large, overlaps Europe edge — same fill, harmless)
  [
    [30, 36], [36, 36], [40, 38], [44, 39], [48, 30], [50, 29], [54, 26],
    [57, 27], [60, 25], [62, 25], [66, 25], [70, 23], [74, 20], [78, 18],
    [80, 13], [77, 8], [80, 10], [85, 19], [88, 22], [91, 22], [94, 17],
    [97, 16], [100, 13], [101, 8], [104, 2], [103, 1], [105, 9], [107, 11],
    [109, 13], [108, 18], [106, 20], [108, 22], [110, 20], [114, 22],
    [116, 23], [118, 25], [120, 28], [121, 32], [120, 35], [122, 38],
    [124, 40], [127, 40], [129, 38], [130, 42], [132, 43], [135, 44],
    [138, 46], [140, 48], [141, 52], [142, 55], [142, 59], [144, 60],
    [150, 60], [156, 59], [158, 56], [162, 60], [162, 62], [166, 65],
    [170, 66], [178, 65], [178, 68], [170, 67], [162, 68], [158, 70],
    [150, 72], [140, 73], [130, 72], [120, 73], [110, 74], [100, 75],
    [90, 75], [80, 73], [70, 72], [60, 69], [55, 68], [50, 68], [45, 68],
    [40, 67], [35, 66], [32, 64], [30, 62], [28, 60], [25, 59], [22, 56],
    [20, 54], [18, 55], [15, 54], [12, 54], [10, 54], [8, 57], [5, 58],
    [2, 57], [0, 55], [0, 52], [3, 50], [5, 49], [8, 48], [10, 46],
    [12, 44], [14, 42], [16, 40], [18, 40], [20, 40], [23, 40], [26, 40],
    [28, 41], [30, 40], [32, 38], [30, 36],
  ],
  // Australia
  [
    [113, -22], [114, -30], [118, -35], [124, -33], [130, -32], [135, -35],
    [140, -38], [146, -39], [150, -37], [153, -32], [153, -27], [150, -22],
    [146, -19], [142, -11], [137, -12], [132, -12], [126, -14], [122, -17],
    [118, -20],
  ],
  // New Guinea / Papua
  [
    [131, -1], [136, -2], [141, -3], [146, -6], [150, -9], [147, -9],
    [142, -8], [137, -6], [132, -4],
  ],
  // Borneo
  [
    [109, 1], [113, 4], [117, 6], [119, 1], [116, -3], [111, -3],
  ],
  // Sumatra
  [
    [95, 5], [98, 3], [101, 0], [104, -3], [106, -6], [103, -4], [100, 0], [97, 4],
  ],
  // Java
  [
    [105, -6], [110, -7], [114, -8], [112, -8], [107, -7],
  ],
  // Japan
  [
    [130, 31], [132, 33], [134, 34], [137, 35], [139, 37], [141, 39],
    [141, 41], [140, 43], [142, 45], [144, 44], [141, 42], [139, 38],
    [137, 35], [134, 33], [131, 31],
  ],
  // UK
  [
    [-5, 50], [-3, 53], [-5, 56], [-3, 58], [-1, 57], [0, 53], [1, 51], [-3, 50],
  ],
  // Madagascar
  [
    [44, -16], [47, -15], [50, -16], [49, -20], [47, -24], [45, -25], [43, -22], [43, -18],
  ],
  // New Zealand
  [
    [167, -45], [170, -43], [173, -41], [175, -38], [177, -38], [174, -41], [171, -43], [168, -46],
  ],
  // Iceland
  [
    [-22, 64], [-18, 63], [-14, 64], [-16, 66], [-20, 66], [-23, 65],
  ],
];

// Map pins: [story number, lon, lat, optional drawn-at lon/lat when crowded]
const PINS: [number, number, number, [number, number]?][] = [
  [1, 57, 26],
  [2, 43.5, 55],
  [3, 141, -4],
  [4, 30.5, 50.4],
  [5, -0.1, 51.5],
  [6, 116.4, 39.9],
  [7, 46.7, 24.6],
  [8, 35.5, 33.9],
  [9, 121, 14.6],
  [10, 10.7, 59.9],
  [11, -66.9, 10.5],
  [12, 2.35, 48.85, [-8, 47]],
  [13, -117, 33.5],
  [23, 77.2, 28.6],
  [25, 86, 28.4],
  [26, 77, 20.5, [64, 13]],
  [27, -89, 13.8],
  [28, 25, -2],
  [29, 12.5, 42],
];

function drawPin(n: number, lon: number, lat: number, at?: [number, number]): void {
  const [tx, ty] = lonLat(lon, lat);
  const [px0, py0] = at ? lonLat(at[0], at[1]) : [tx, ty];
  if (at) {
    drawLine(px0, py0, tx, ty, GRAY);
    fillCircle(tx, ty, 2, RED);
  }
  fillCircle(px0, py0, 9, RED);
  fillCircle(px0, py0, 8, [200, 40, 40]);
  const label = String(n);
  drawText(px0 - Math.floor(textWidth(label, 1) / 2), py0 - 3, label, 1, WHITE);
}

function drawMap(): void {
  fillRect(MAP_X0, MAP_Y0, MAP_X1 - MAP_X0, MAP_Y1 - MAP_Y0, SEA);
  rectBorder(MAP_X0, MAP_Y0, MAP_X1 - MAP_X0, MAP_Y1 - MAP_Y0, INK);
  // graticule
  for (let lo = -150; lo <= 150; lo += 30) {
    const [x] = lonLat(lo, 0);
    drawLine(x, MAP_Y0, x, MAP_Y1, [190, 205, 220]);
  }
  for (let la = -30; la <= 60; la += 30) {
    const [, y] = lonLat(0, la);
    drawLine(MAP_X0, y, MAP_X1, y, [190, 205, 220]);
  }
  for (const cont of CONTINENTS) {
    fillPolygon(mapPoly(cont), LAND);
  }
  for (const [n, lo, la, at] of PINS) drawPin(n, lo, la, at);
}

// ---- page layout ----
function drawPage(): void {
  // masthead
  fillRect(0, 0, W, 4, INK);
  drawTextCentered(W / 2, 10, "THE WORLD IN ONE DAY", 3, INK);
  drawTextCentered(W / 2, 35, "FRIDAY 4 DECEMBER 2026", 5, RED);
  drawTextCentered(W / 2, 74, "29 STORIES FROM SIX CONTINENTS", 2, BLUE);
  fillRect(8, 94, W - 16, 3, INK);
  fillRect(8, 99, W - 16, 1, INK);

  // 3 leads
  const leadW = 330;
  const leadGap = 8;
  const leadX = 8;
  const leadY = 106;
  const leadH = 206;
  for (let i = 0; i < 3; i++) {
    drawLead(leadX + i * (leadW + leadGap), leadY, leadW, leadH, LEADS[i]);
  }

  // 10 medium panels, 2 rows x 5
  const medW = 196;
  const medGap = 8;
  const medY1 = 320;
  const medY2 = 434;
  const medH = 108;
  for (let i = 0; i < 10; i++) {
    const col = i % 5;
    const row = Math.floor(i / 5);
    drawMedium(8 + col * (medW + medGap), row === 0 ? medY1 : medY2, medW, medH, MEDIUM[i]);
  }

  // economy / tech strip
  fillRect(8, 550, W - 16, 20, BLUE);
  drawText(16, 553, "MARKETS, MONEY AND MACHINES", 2, WHITE);
  const econW = 330;
  const econGap = 8;
  const econY = 574;
  const econH = 44;
  for (let i = 0; i < 9; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    drawEconCell(8 + col * (econW + econGap), econY + row * econH, econW, econH, ECON[i]);
  }

  // also strip
  fillRect(8, 712, W - 16, 18, INK);
  drawText(16, 715, "ALSO ON FRIDAY", 2, WHITE);
  const alsoY = 734;
  const alsoH = 40;
  // row 1: 4 items, row 2: 3 items
  const row1W = 248;
  for (let i = 0; i < 4; i++) {
    drawAlsoCell(8 + i * (row1W + 8), alsoY, row1W, alsoH, ALSO[i]);
  }
  const row2W = 330;
  for (let i = 0; i < 3; i++) {
    drawAlsoCell(8 + i * (row2W + 8), alsoY + alsoH + 4, row2W, alsoH, ALSO[4 + i]);
  }

  // world map
  fillRect(8, 820, W - 16, 18, RED);
  drawText(16, 823, "WHERE IT HAPPENED", 2, WHITE);
  drawText(W - 16 - textWidth("NUMBERS MATCH THE STORIES ABOVE", 2), 823, "NUMBERS MATCH THE STORIES ABOVE", 2, WHITE);
  drawMap();

  // footer
  drawTextCentered(
    W / 2,
    1008,
    "ALL EVENTS HAPPENED OR WERE FIRST REPORTED ON FRIDAY 4 DECEMBER 2026",
    2,
    GRAY,
  );
}

function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR;
  if (!outDir) throw new Error("MAKEFUN_OUTPUT_DIR is not set");
  drawPage();
  const png = encodePNG();
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "entry.png"), png);
}

main();
