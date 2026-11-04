import type { SectionId } from "@/content";

// Tiny hand-drawn pixel art. Each character is one pixel; "." is transparent.
const art: Record<SectionId, { rows: string[]; palette: Record<string, string> }> = {
  work: {
    rows: [
      "....##########..",
      "....#oooooooo#..",
      "....#o==o=ooo#..",
      "....#oooooooo#..",
      "....#o===oooo#..",
      "....##########..",
      "........##......",
      "..l...######....",
      ".lLl............",
      "################",
      "#..............#",
      "#..............#",
    ],
    palette: { "#": "$c", o: "#7fd1f0", "=": "#0b1020", l: "#ffb46b", L: "#fff1c4" },
  },
  projects: {
    rows: [
      ".....#######....",
      "....#oo#ooo##...",
      "...#ooo#oooo##..",
      ".##############.",
      "#L#############r",
      "################",
      "#####kkk###kkk##",
      ".....kwk...kwk..",
      "......k.....k...",
    ],
    palette: { "#": "$c", o: "#7fd1f0", L: "#fff1c4", r: "#ff4d4d", k: "#1a1a24", w: "#a9b0c9" },
  },
  personal: {
    rows: [
      "##..............",
      "##..............",
      "##.ww...........",
      "##wwww..........",
      "##wwwwbbbbbbbbbb",
      "##bbbbbbbbbbbbbb",
      "################",
      "##............##",
      "##............##",
    ],
    palette: { "#": "$c", w: "#efe9dc", b: "#5b7bd6" },
  },
  hobby: {
    rows: [
      ".##..........##.",
      "###..........###",
      "####========####",
      "####========####",
      "###..........###",
      ".##..........##.",
    ],
    palette: { "#": "$c", "=": "#a9b0c9" },
  },
  contact: {
    rows: [
      "..........#.....",
      "...........#....",
      "............#...",
      ".##############.",
      "#ooooo#########.",
      "#o=o=o#ddddddd#.",
      "#ooooo#d.....d#.",
      "#o=o=o#ddddddd#.",
      "#ooooo#########.",
      ".##############.",
      "..##........##..",
    ],
    palette: { "#": "$c", o: "#2c3866", "=": "#efe9dc", d: "#8fe388" },
  },
};

export function PixelIcon({ id, color, scale = 4 }: { id: SectionId; color: string; scale?: number }) {
  const { rows, palette } = art[id];
  const w = Math.max(...rows.map((r) => r.length));
  const h = rows.length;
  return (
    <svg
      width={w * scale}
      height={h * scale}
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      aria-hidden
      className="drop-shadow-[3px_3px_0_rgba(0,0,0,0.6)]"
    >
      {rows.flatMap((row, y) =>
        [...row].map((ch, x) => {
          const fill = palette[ch];
          if (!fill) return null;
          return <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={fill === "$c" ? color : fill} />;
        }),
      )}
    </svg>
  );
}
