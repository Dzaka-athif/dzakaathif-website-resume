/*
 * A small pixel-art picture of the work on each board that has no chart of its own: the thesis's taillights, the
 * Airtable clone, the team, a task in one of the lab's environments, a recording, the sharing dialog, the WhatsApp
 * bot, the sites, the walks and the gym. They hold the place of real screenshots until there are some; a board with
 * an image of its own shows that instead (see plateTexture).
 *
 * Everything is drawn on a grid of 4 canvas pixels, so it reads as pixel art once the street's render has
 * pixelated it again, and in colours that sit on the dither's steps.
 */

import type { SignArt } from "@/walk/data";

export const ART_H = 132;

const U = 4;
const INK = "#202020";
const WHITE = "#ffffff";
const PAPER = "#dfdfdf";
const RULE = "#bfbfbf";
const SOFT = "#606060";
const NIGHT = "#202040";
const RED = "#df2020";
const GLOW = "#ff9f9f";
const GREEN = "#209f40";
const MINT = "#bfffbf";
const YELLOW = "#ffdf20";
const SKY = "#9fdfff";
const PINK = "#ffbfbf";
const WOOD = "#9f6040";

type Draw = (c: CanvasRenderingContext2D, w: number, mono: string, sans: string) => void;

/** A rectangle snapped to the grid, in grid units. */
const r = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) => {
  c.fillStyle = color;
  c.fillRect(x * U, y * U, w * U, h * U);
};
const label = (c: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, font: string) => {
  c.font = font;
  c.fillStyle = color;
  c.fillText(text, x * U, y * U);
};
/** A window: a frame, a title bar with three dots, and a white inside. */
const win = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
  r(c, x, y, w, h, INK);
  r(c, x + 1, y + 1, w - 2, 4, PAPER);
  [RED, YELLOW, GREEN].forEach((col, i) => r(c, x + 2 + i * 3, y + 2, 2, 2, col));
  r(c, x + 1, y + 6, w - 2, h - 7, WHITE);
};
/** A little person, standing: head, shirt, legs. */
const person = (c: CanvasRenderingContext2D, x: number, y: number, shirt: string) => {
  r(c, x + 1, y, 3, 3, "#bf8060");
  r(c, x, y + 3, 5, 5, shirt);
  r(c, x + 1, y + 8, 1, 4, INK);
  r(c, x + 3, y + 8, 1, 4, INK);
};
const tick = (c: CanvasRenderingContext2D, x: number, y: number, color = GREEN) => {
  r(c, x, y + 2, 1, 1, color);
  r(c, x + 1, y + 3, 1, 1, color);
  r(c, x + 2, y + 2, 1, 1, color);
  r(c, x + 3, y + 1, 1, 1, color);
  r(c, x + 4, y, 1, 1, color);
};

const ART: Record<SignArt, Draw> = {
  // The thesis: a car from behind at night, found by its taillights, boxed and named
  taillights: (c, w, mono) => {
    const g = w / U;
    r(c, 0, 0, g, 33, NIGHT);
    r(c, 0, 24, g, 9, "#404060");
    for (let x = 2; x < g; x += 10) r(c, x, 28, 5, 1, "#9f9fbf");
    const cx = Math.round(g / 2) - 20;
    r(c, cx, 9, 40, 15, "#606080");
    r(c, cx + 6, 4, 28, 6, "#404060");
    r(c, cx + 8, 5, 24, 4, "#202040");
    r(c, cx + 1, 12, 8, 4, RED);
    r(c, cx + 31, 12, 8, 4, RED);
    r(c, cx + 2, 13, 6, 2, GLOW);
    r(c, cx + 32, 13, 6, 2, GLOW);
    r(c, cx + 16, 17, 8, 3, WHITE);
    r(c, cx + 2, 24, 6, 3, INK);
    r(c, cx + 32, 24, 6, 3, INK);
    // The box the model drew, and what it said
    const bx = cx - 3;
    for (let x = bx; x < bx + 46; x += 3) {
      r(c, x, 2, 2, 1, "#40df60");
      r(c, x, 28, 2, 1, "#40df60");
    }
    for (let y = 2; y < 29; y += 3) {
      r(c, bx, y, 1, 2, "#40df60");
      r(c, bx + 45, y, 1, 2, "#40df60");
    }
    // The name it gave, on a tag hung from the box's corner
    r(c, bx, 0, 38, 5, "#40df60");
    label(c, "Toyota Corolla", bx + 1, 4, INK, `500 17px ${mono}`);
  },
  // The trial: a grid of records with coloured tags, as in Airtable
  grid: (c, w, mono) => {
    const g = Math.floor(w / U);
    win(c, 0, 0, g, 33);
    label(c, "Grid view", 12, 5.2, INK, `500 17px ${mono}`);
    const cols = [2, Math.round(g * 0.42), Math.round(g * 0.68)];
    r(c, 1, 6, g - 2, 5, PAPER);
    ["Name", "Status", "Owner"].forEach((t, i) => label(c, t, cols[i] + 1, 10, SOFT, `500 17px ${mono}`));
    const tags = [YELLOW, SKY, PINK, MINT];
    for (let row = 0; row < 4; row++) {
      const y = 12 + row * 5;
      r(c, 1, y + 4, g - 2, 1, RULE);
      r(c, cols[0] + 1, y + 1, 14 + ((row * 7) % 9), 2, SOFT);
      r(c, cols[1] + 1, y + 1, 12, 3, tags[row]);
      r(c, cols[2] + 1, y + 1, 3, 3, ["#9f6040", "#40609f", "#9f4080", "#409f60"][row]);
      r(c, cols[2] + 5, y + 2, 10, 1, RULE);
    }
    for (const x of cols.slice(1)) r(c, x, 6, 1, 26, RULE);
  },
  // Five people when I started managing, and the dozen or so it grew to
  team: (c, w, mono) => {
    const g = Math.floor(w / U);
    const gap = Math.min(8, Math.floor((g - 4) / 13));
    for (let i = 0; i < 13; i++) person(c, 2 + i * gap, 6, i < 5 ? INK : i === 12 ? RULE : "#6080bf");
    r(c, 1, 20, 5 * gap - 2, 1, INK);
    label(c, "Nov 2025: 5", 1, 26, INK, `500 20px ${mono}`);
    label(c, "now: 12 or 13", 5 * gap + 2, 26, "#40609f", `500 20px ${mono}`);
  },
  // A task in one of the lab's environments: the agent at work on one side, its checklist graded on the other
  lab: (c, w, mono) => {
    const g = Math.floor(w / U);
    const half = Math.floor(g * 0.56);
    win(c, 0, 0, half, 33);
    r(c, 3, 9, half - 6, 3, PAPER);
    r(c, 3, 14, Math.round(half * 0.5), 2, RULE);
    r(c, 3, 18, Math.round(half * 0.7), 2, RULE);
    r(c, 3, 24, 16, 5, "#40609f");
    label(c, "Send", 5, 28, WHITE, `500 17px ${mono}`);
    // The agent's cursor, over the button
    const ax = 14;
    [[0, 0, 1, 7], [1, 1, 1, 5], [2, 2, 1, 4], [3, 3, 1, 3], [4, 4, 1, 1]].forEach(([dx, dy, ww, hh]) => r(c, ax + dx, 23 + dy, ww, hh, INK));
    const lx = half + 3;
    label(c, "Task", lx, 6, INK, `800 17px ${mono}`);
    ["open inbox", "find invoice", "reply"].forEach((t, i) => {
      const y = 9 + i * 6;
      r(c, lx, y, 4, 4, i < 2 ? GREEN : PAPER);
      if (i < 2) tick(c, lx, y, WHITE);
      label(c, t, lx + 6, y + 3.6, i < 2 ? INK : SOFT, `500 17px ${mono}`);
    });
    r(c, lx, 28, 14, 5, GREEN);
    label(c, "2/3", lx + 3, 32, WHITE, `800 15px ${mono}`);
  },
  // A recording of someone doing a task: its steps along a timeline, and a reviewer's tick
  recorder: (c, w, mono) => {
    const g = Math.floor(w / U);
    win(c, 0, 0, g, 33);
    r(c, g - 22, 1, 3, 3, RED);
    label(c, "REC 00:42", g - 18, 4.4, RED, `500 14px ${mono}`);
    const steps = ["click", "type", "scroll", "submit"];
    const sw = Math.floor((g - 6) / steps.length);
    r(c, 3, 15, g - 6, 1, RULE);
    steps.forEach((t, i) => {
      const x = 3 + i * sw;
      r(c, x, 9, sw - 3, 11, i === 3 ? MINT : PAPER);
      r(c, x, 9, 1, 11, i === 3 ? GREEN : SOFT);
      label(c, t, x + 2, 14, INK, `500 17px ${mono}`);
      r(c, x + 2, 16, sw - 8, 1, RULE);
    });
    r(c, 3, 24, 3, 3, GREEN);
    tick(c, 3, 24, WHITE);
    label(c, "reviewed: steps match the task", 8, 27, INK, `500 17px ${mono}`);
  },
  // Sharing and permissions: who can see a project, and what each person can do
  share: (c, w, mono) => {
    const g = Math.floor(w / U);
    win(c, 0, 0, g, 33);
    label(c, "Share", 3, 11, INK, `800 17px ${mono}`);
    const people: [string, string][] = [
      ["#9f6040", "Can edit"],
      ["#40609f", "Can view"],
      ["#409f60", "Can view"],
    ];
    people.forEach(([col, role], i) => {
      const y = 13 + i * 6;
      r(c, 3, y, 4, 4, col);
      r(c, 9, y + 1, 18 + i * 3, 2, RULE);
      r(c, g - 24, y, 21, 5, PAPER);
      label(c, `${role} ▾`, g - 23, y + 3.8, INK, `500 14px ${mono}`);
    });
  },
  // The rent bot: a renter sends a screenshot of the transfer, the bot reads it and says it is recorded
  whatsapp: (c, w, mono) => {
    const g = Math.floor(w / U);
    r(c, 0, 0, g, 33, "#dfdfbf");
    r(c, 2, 2, 22, 13, WHITE);
    r(c, 3, 3, 20, 9, PAPER);
    r(c, 5, 5, 10, 1, SOFT);
    r(c, 5, 7, 14, 2, INK);
    label(c, "transfer.png", 3, 14.4, SOFT, `500 12px ${mono}`);
    const bw = Math.min(g - 4, 76);
    r(c, g - bw - 2, 18, bw, 13, "#bfffbf");
    label(c, "✓ Rent recorded", g - bw, 23, INK, `500 17px ${mono}`);
    label(c, "Unit 2 · paid in full", g - bw, 28.5, SOFT, `500 14px ${mono}`);
  },
  // Two sites: a reader for web novels, and a showcase of built-in wardrobes
  sites: (c, w) => {
    const g = Math.floor(w / U);
    const half = Math.floor(g / 2) - 2;
    win(c, 0, 0, half, 33);
    r(c, 1, 6, half - 2, 26, "#202020");
    for (let i = 0; i < 6; i++) r(c, 4, 9 + i * 4, half - 8 - ((i * 5) % 9), 1, "#bfbfbf");
    win(c, half + 4, 0, half, 33);
    const wx = half + 8;
    r(c, wx, 9, half - 8, 21, WOOD);
    for (let d = 0; d < 3; d++) {
      r(c, wx + 1 + d * Math.floor((half - 8) / 3), 10, Math.floor((half - 8) / 3) - 2, 19, "#bf8060");
      r(c, wx + Math.floor((half - 8) / 3) * (d + 1) - 3, 18, 1, 3, INK);
    }
  },
  // The walks, on a phone: a walker and the day's count
  walker: (c, w, mono) => {
    const g = Math.floor(w / U);
    const px = 2;
    r(c, px, 0, 18, 33, INK);
    r(c, px + 1, 2, 16, 29, "#40406f");
    person(c, px + 6, 12, YELLOW);
    r(c, px + 13, 9, 3, 3, PINK);
    r(c, px + 13, 15, 3, 3, WHITE);
    label(c, "@walkingengineer354", px + 21, 12, INK, `500 16px ${mono}`);
    label(c, "15,000 steps a day", px + 21, 19, SOFT, `500 16px ${mono}`);
    const bars = [11, 20, 23, 13, 20, 21, 16];
    bars.forEach((h, i) => r(c, px + 21 + i * 5, 32 - h / 2, 3, h / 2, h >= 15 ? GREEN : RULE));
    r(c, px + 20, 24, Math.min(g - px - 22, 36), 1, INK);
  },
  // 100 kg on the seated chest press, seven times
  gym: (c, w, mono) => {
    const g = Math.floor(w / U);
    r(c, 2, 1, 2, 31, SOFT);
    r(c, 18, 1, 2, 31, SOFT);
    for (let i = 0; i < 10; i++) r(c, 5, 3 + i * 3, 12, 2, i < 7 ? INK : RULE);
    r(c, 3, 23, 16, 1, RED);
    r(c, 19, 22, 4, 3, RED);
    label(c, "100 kg", 26, 14, INK, `800 26px ${mono}`);
    label(c, "× 7 reps", 26, 25, RED, `800 26px ${mono}`);
    void g;
  },
};

/** Draws a board's picture into a band ART_H tall and w wide, from (x, y). */
export function drawArt(c: CanvasRenderingContext2D, art: SignArt, x: number, y: number, w: number, fonts: { mono: string; sans: string }) {
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.rect(0, 0, w, ART_H);
  c.clip();
  ART[art](c, w, fonts.mono, fonts.sans);
  c.restore();
}

/** Draws an image of the work into a band w wide, keeping its shape; returns its height. */
export function imageHeight(img: HTMLImageElement, w: number) {
  return Math.round((img.naturalHeight / img.naturalWidth) * w);
}
