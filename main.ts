// Tiny Robot Coffee Buddy — a cozy procedural drawing.
// Draws one 1024x1024 PNG of a tiny robot buddy hugging a cup of coffee.
// Pure Node stdlib only (fs + zlib). No assets, no randomness: deterministic.
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;
const OUT = "/output/entry.png";

type RGB = [number, number, number];

// ---- palette (warm, cozy) -----------------------------------------------
const INK: RGB = [74, 50, 38]; // warm dark brown outline
const CREAM: RGB = [255, 246, 230];
const MINT: RGB = [142, 216, 198];
const MINT_LIGHT: RGB = [185, 234, 223];
const TEAL_DARK: RGB = [62, 140, 122];
const TEAL_DEEP: RGB = [46, 107, 94];
const CORAL: RGB = [226, 114, 79];
const CORAL_DARK: RGB = [194, 90, 58];
const COFFEE: RGB = [107, 66, 38];
const LATTE: RGB = [232, 200, 154];
const BLUSH: RGB = [244, 154, 168];
const TABLE: RGB = [201, 138, 90];
const TABLE_DARK: RGB = [176, 113, 63];
const BEAN: RGB = [122, 79, 45];
const WHITE: RGB = [255, 255, 255];
const SUN: RGB = [255, 214, 140];

// ---- pixel canvas --------------------------------------------------------
const px = new Uint8ClampedArray(W * H * 4);

function setPx(x: number, y: number, c: RGB, a = 1): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= W || iy >= H) return;
  const o = (iy * W + ix) * 4;
  const inv = 1 - a;
  px[o] = Math.round(c[0] * a + px[o] * inv);
  px[o + 1] = Math.round(c[1] * a + px[o + 1] * inv);
  px[o + 2] = Math.round(c[2] * a + px[o + 2] * inv);
  px[o + 3] = 255;
}

function fillRect(x0: number, y0: number, x1: number, y1: number, c: RGB, a = 1): void {
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, Math.ceil(y1)); y++) {
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, Math.ceil(x1)); x++) {
      setPx(x, y, c, a);
    }
  }
}

function circle(cx: number, cy: number, r: number, c: RGB, a = 1): void {
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= r2) setPx(x, y, c, a);
    }
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, a = 1): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) setPx(x, y, c, a);
    }
  }
}

// Rounded rectangle, filled. Corner radius clamped to half the small side.
function rrect(x: number, y: number, w: number, h: number, r: number, c: RGB, a = 1): void {
  const rr = Math.min(r, w / 2, h / 2);
  for (let py = Math.floor(y); py < Math.ceil(y + h); py++) {
    for (let pxx = Math.floor(x); pxx < Math.ceil(x + w); pxx++) {
      const cx = Math.min(Math.max(pxx + 0.5, x + rr), x + w - rr);
      const cy = Math.min(Math.max(py + 0.5, y + rr), y + h - rr);
      const dx = pxx + 0.5 - cx;
      const dy = py + 0.5 - cy;
      if (dx * dx + dy * dy <= rr * rr) setPx(pxx, py, c, a);
    }
  }
}

// Outlined rounded rect: draw a slightly larger one in the outline colour,
// then the inner one on top. Gives the clean sticker-book edge.
function rrectOutline(x: number, y: number, w: number, h: number, r: number, c: RGB, o = 7): void {
  rrect(x - o, y - o, w + o * 2, h + o * 2, r + o, INK);
  rrect(x, y, w, h, r, c);
}

function circleOutline(cx: number, cy: number, r: number, c: RGB, o = 7): void {
  circle(cx, cy, r + o, INK);
  circle(cx, cy, r, c);
}

function ellipseOutline(cx: number, cy: number, rx: number, ry: number, c: RGB, o = 7): void {
  ellipse(cx, cy, rx + o, ry + o, INK);
  ellipse(cx, cy, rx, ry, c);
}

// Scanline polygon fill.
function poly(points: Array<[number, number]>, c: RGB, a = 1): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of points) {
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[(i + 1) % points.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      for (let x = Math.ceil(xs[i]); x <= xs[i + 1]; x++) setPx(x, y, c, a);
    }
  }
}

// Thick line drawn as a chain of discs — smooth round caps included.
function thickLine(x1: number, y1: number, x2: number, y2: number, w: number, c: RGB, a = 1): void {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(1, Math.ceil(dist / (w / 4)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    circle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, w / 2, c, a);
  }
}

// Arc stroke: angles in degrees, 0 = east, going clockwise (screen coords).
function arcStroke(cx: number, cy: number, r: number, a0: number, a1: number, w: number, c: RGB, a = 1): void {
  const steps = Math.max(8, Math.ceil(Math.abs(a1 - a0) / 3));
  let px0 = cx + r * Math.cos((a0 * Math.PI) / 180);
  let py0 = cy + r * Math.sin((a0 * Math.PI) / 180);
  for (let i = 1; i <= steps; i++) {
    const ang = (a0 + ((a1 - a0) * i) / steps) * (Math.PI / 180);
    const x = cx + r * Math.cos(ang);
    const y = cy + r * Math.sin(ang);
    thickLine(px0, py0, x, y, w, c, a);
    px0 = x;
    py0 = y;
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function heart(cx: number, cy: number, s: number, c: RGB, a = 1): void {
  circle(cx - s * 0.45, cy - s * 0.25, s * 0.55, c, a);
  circle(cx + s * 0.45, cy - s * 0.25, s * 0.55, c, a);
  poly(
    [
      [cx - s * 0.95, cy - s * 0.05],
      [cx + s * 0.95, cy - s * 0.05],
      [cx, cy + s * 1.05],
    ],
    c,
    a,
  );
}

// ---- PNG writer (stdlib only) -------------------------------------------
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let v = n;
  for (let k = 0; k < 8; k++) v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1;
  CRC_TABLE[n] = v >>> 0;
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (const b of buf) crc = CRC_TABLE[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

function encodePNG(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0; // filter: none
    Buffer.from(px.buffer, y * W * 4, W * 4).copy(raw, y * (1 + W * 4) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- background: warm gradient, sun glow, wooden table -------------------
function drawBackground(): void {
  const top: RGB = [255, 233, 194];
  const bottom: RGB = [246, 201, 143];
  for (let y = 0; y < H; y++) {
    const t = y / (H - 1);
    const c: RGB = [lerp(top[0], bottom[0], t), lerp(top[1], bottom[1], t), lerp(top[2], bottom[2], t)];
    fillRect(0, y, W, y + 1, c);
  }
  // Soft sun glow behind the robot.
  for (let y = 60; y < 900; y++) {
    for (let x = 100; x < 924; x++) {
      const d = Math.hypot(x - 512, y - 470) / 400;
      if (d < 1) setPx(x, y, SUN, 0.28 * (1 - d) * (1 - d));
    }
  }
  // Faint floating hearts in the corners, for coziness without clutter.
  heart(150, 210, 22, BLUSH, 0.55);
  heart(880, 180, 18, BLUSH, 0.5);
  heart(905, 330, 13, CORAL, 0.45);
  heart(120, 380, 13, CORAL, 0.4);
  // Wooden table the buddy sits on.
  fillRect(0, 830, W, H, TABLE);
  fillRect(0, 830, W, 842, TABLE_DARK);
  for (const x of [180, 420, 660, 880]) {
    fillRect(x, 842, x + 4, H, TABLE_DARK, 0.5);
  }
  // Soft contact shadow under the robot.
  ellipse(512, 872, 250, 34, [90, 55, 30], 0.22);
}

// ---- the tiny robot buddy -------------------------------------------------
function drawRobot(): void {
  // Antenna: slim stem, coral ball, tiny star on top.
  thickLine(512, 196, 512, 128, 12, INK);
  thickLine(512, 196, 512, 128, 7, MINT);
  circleOutline(512, 108, 20, CORAL);
  circle(506, 102, 5, WHITE, 0.9);
  heart(512, 66, 11, CORAL);

  // Ear muffs (headphone-style side discs).
  circleOutline(322, 335, 34, TEAL_DARK);
  circle(322, 335, 15, CREAM);
  circleOutline(702, 335, 34, TEAL_DARK);
  circle(702, 335, 15, CREAM);

  // Head: big rounded square, mint with a lighter top sheen.
  rrectOutline(330, 190, 364, 292, 92, MINT);
  rrect(352, 206, 320, 74, 60, MINT_LIGHT, 0.75);

  // Face: big round eyes with glints, happy brows, open smile, blush.
  ellipseOutline(432, 352, 33, 43, [51, 36, 28], 5);
  ellipseOutline(592, 352, 33, 43, [51, 36, 28], 5);
  circle(421, 338, 11, WHITE);
  circle(581, 338, 11, WHITE);
  circle(443, 366, 5, WHITE, 0.85);
  circle(603, 366, 5, WHITE, 0.85);
  // Raised happy eyebrows.
  arcStroke(432, 306, 34, 200, 340, 9, INK);
  arcStroke(592, 306, 34, 200, 340, 9, INK);
  // Wide open smile.
  arcStroke(512, 408, 52, 15, 165, 10, INK);
  // Rosy cheeks.
  ellipse(388, 428, 30, 18, BLUSH, 0.85);
  ellipse(636, 428, 30, 18, BLUSH, 0.85);

  // Feet peeking out under the body.
  rrectOutline(388, 818, 104, 52, 24, TEAL_DARK);
  rrectOutline(532, 818, 104, 52, 24, TEAL_DARK);

  // Body: rounded mint torso with a cream belly panel.
  rrectOutline(372, 496, 280, 330, 72, MINT);
  rrect(392, 512, 240, 60, 44, MINT_LIGHT, 0.7);
  rrectOutline(412, 556, 200, 148, 40, CREAM);
  // A little coffee-bean heart on the belly: the buddy loves coffee.
  heart(512, 616, 34, COFFEE);
  heart(512, 612, 20, LATTE);

  // Arms reaching forward to hug the cup (outline, then mint, then hands).
  thickLine(388, 590, 448, 716, 54, INK);
  thickLine(388, 590, 448, 716, 42, MINT);
  thickLine(636, 590, 576, 716, 54, INK);
  thickLine(636, 590, 576, 716, 42, MINT);
  circleOutline(446, 724, 27, CREAM);
  circleOutline(578, 724, 27, CREAM);
}

// ---- the coffee cup, held front and centre --------------------------------
function drawCup(): void {
  // Saucer first, so the mug sits on it.
  ellipseOutline(512, 852, 158, 28, CREAM);
  ellipse(512, 848, 128, 18, [240, 214, 178], 0.9);

  // Handle on the right: dark ring behind, coral ring on top.
  // Sweep -90 -> 90 so the arc bulges out to the east (right) side.
  arcStroke(644, 748, 44, -90, 90, 36, INK);
  arcStroke(644, 748, 44, -90, 90, 24, CORAL);

  // Mug body with a cream band.
  rrectOutline(412, 664, 200, 176, 32, CORAL);
  rrect(412, 724, 200, 44, 8, CREAM);
  // Tiny heart stamped on the mug band.
  heart(512, 746, 15, CORAL);

  // Coffee surface: dark coffee ring, latte top, foam heart.
  ellipseOutline(512, 668, 94, 24, COFFEE, 5);
  ellipse(512, 668, 86, 19, LATTE);
  heart(512, 666, 12, CREAM);

  // Steam: three soft wavy ribbons rising from the cup.
  const steam = (x0: number, top: number, phase: number) => {
    let px0 = x0;
    let py0 = 656;
    for (let y = 656; y > top; y -= 8) {
      const t = (656 - y) / (656 - top);
      const x = x0 + Math.sin(t * Math.PI * 2 + phase) * 16;
      thickLine(px0, py0, x, y, 15, WHITE, 0.5 * (1 - t * 0.45));
      px0 = x;
      py0 = y;
    }
  };
  steam(468, 520, 0);
  steam(512, 496, 1.4);
  steam(556, 520, 2.8);
  // One little heart floating up in the steam.
  heart(560, 500, 10, BLUSH, 0.8);

  // Coffee beans resting on the table beside the buddy.
  ellipse(252, 918, 26, 18, BEAN);
  thickLine(240, 908, 264, 928, 5, [90, 58, 32]);
  ellipse(788, 902, 26, 18, BEAN);
  thickLine(776, 892, 800, 912, 5, [90, 58, 32]);
}

// ---- main -----------------------------------------------------------------
function main(): void {
  drawBackground();
  drawRobot();
  drawCup();
  mkdirSync("/output", { recursive: true });
  const png = encodePNG();
  writeFileSync(OUT, png);
  console.log(`wrote ${OUT}: ${png.length} bytes, 1024x1024`);
}

main();
