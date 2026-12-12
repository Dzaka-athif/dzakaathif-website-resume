// The walk: step data and the signs along the street.
// Distances are metres along the footpath (the 3D scene uses the same units).

import { personal, projects, work } from "@/content";

/** Day 1 of the challenge, Sydney time. */
export const WALK_START = "2026-08-18";
export const GOAL = 15_000;
/** The series runs for a year. */
export const YEAR_DAYS = 365;

/**
 * Daily step totals from Day 1 (18 Aug 2026), Sydney days, from iPhone step records.
 * Totals only: no times, routes or places. Days after the end of this list are shown as "waiting for sync".
 */
export const steps: number[] = [
  15234, 19125, 15049, 17001, 15265, 16085, 15829, 15306, 16218, 10980, 20633, 15730, 16403, 15608, 15342, 15972, 15110,
  15663, 23208, 15379, 15284, 15277, 17224, 16911, 15106, 15413, 17732, 15022, 16361, 16279, 16084, 16162, 16886, 17211,
  16152, 16189, 16259, 16116, 16367, 18285, 16439, 16313, 17432, 16310, 16348, 16585, 12456, 20407, 20741, 11631, 16328,
  17213, 17162, 16287, 16323, 16490, 18618, 17451, 16891, 16907, 16986, 16751, 16643, 18165, 16693, 16664, 16509, 16529,
  17055, 16620, 17644, 16787, 16969, 16597, 16707, 16665, 16656, 17521, 16799, 16919, 14909, 16833, 16821, 16733, 16683,
  18447, 16639, 17014, 16765, 16812, 16563, 15368, 16587, 16818, 16570, 23214, 16500, 16664, 17478, 16756,
];

/** Running total up to and including each day. */
export const runningTotal: number[] = [];
steps.reduce((sum, s, i) => (runningTotal[i] = sum + s), 0);

export const syncedDays = steps.length;
export const syncedTotal = runningTotal[syncedDays - 1];
export const syncedAverage = Math.round(syncedTotal / syncedDays);

/* Street layout ------------------------------------------------------- */

/** Metres per footstep at a walk. */
export const STEP = 0.7;
/** Metres from one day's bar to the next on the challenge path. */
export const DAY_GAP = 2.2;
/**
 * How fast he goes, in metres a second. He walks so much that his walk is the speed of city traffic
 * (47 km/h, in a 50 zone); the run is faster again.
 */
export const WALK_SPEED = 13;
export const RUN_SPEED = 36;
/**
 * The career signs before the crossing: where the first stands, and how far apart they are. The first stands well
 * clear of the start, past where the intro has gone, so it is come up to and stopped at like every other board.
 */
const FIRST_SIGN = 22;
const SIGN_GAP = 34; // far enough apart that he is up to speed for a couple of seconds between two
/** Each block of the street after the first starts this much farther on, for the corner and its street sign. */
const BLOCK_GAP = 14;

/**
 * The street is in blocks, one for each part of the story, and each block starts at a corner with a street sign.
 * The work comes first; past the crossing, After hours runs on the career road beside the yellow challenge path.
 */
export type BlockId = "uni" | "lyra" | "chakra" | "after";
export const BLOCKS: { id: BlockId; name: string; street: string }[] = [
  { id: "uni", name: "University", street: "University Ave" },
  { id: "lyra", name: "Lyra", street: "Lyra St" },
  { id: "chakra", name: "Chakra Labs", street: "Chakra Labs Rd" },
  { id: "after", name: "After hours", street: "After Hours Ln" },
];
/** How many career signs stand before the crossing, and the block of each in order. */
const BEFORE: BlockId[] = ["uni", "uni", "lyra", "lyra", "chakra", "chakra", "chakra", "chakra", "chakra", "chakra", "chakra"];
const signX = (i: number) => FIRST_SIGN + i * SIGN_GAP + BLOCKS.findIndex((b) => b.id === BEFORE[i]) * BLOCK_GAP;
const LAST_SIGN = signX(BEFORE.length - 1);
/** The side street he crosses just before Day 1. */
/** The side street starts far enough past the last sign that its board can fall flat before the kerb. */
export const CROSSING = { from: LAST_SIGN + 8, to: LAST_SIGN + 11.6 };
/** Where the Day 1 bar sits. */
export const DAY1_X = CROSSING.to + 15;
export const dayX = (day: number) => DAY1_X + (day - 1) * DAY_GAP;
/**
 * Two paths. The career path runs straight on (z = 0) and he stays on it. Just after the crossing the
 * challenge path forks off it and runs LANE metres to its right, side by side; he can step across to it
 * and back whenever he likes.
 */
export const LANE = 2.3;
export const FORK = { from: CROSSING.to + 0.6, to: CROSSING.to + 13.6 };
/** How far to the right of the career path the challenge path is, x metres along. */
export const pathZ = (x: number) => {
  const t = Math.min(1, Math.max(0, (x - FORK.from) / (FORK.to - FORK.from)));
  return LANE * t * t * (3 - 2 * t);
};
/**
 * At the end the two paths come together and finish as one at the walking pad: over the last `len` metres
 * before `hold` metres short of the end, each curves in to the line halfway between them.
 */
export const MERGE = { len: 16, hold: 0.9 };
/** 0 while the paths run apart, 1 once they are one; `end` is where the walk ends. */
export const merged = (x: number, end: number) => {
  const t = Math.min(1, Math.max(0, (x - (end - MERGE.hold - MERGE.len)) / MERGE.len));
  return t * t * (3 - 2 * t);
};
/** Where the middle of each path is, x metres along. */
export const careerZ = (x: number, end: number) => (LANE / 2) * merged(x, end);
export const yellowZ = (x: number, end: number) => pathZ(x) + (LANE / 2 - pathZ(x)) * merged(x, end);
/** The team waits at the "Leading a team" sign and walks with him through the Chakra Labs block as far as the crossing. */
export const CREW = { from: signX(3) + 0.5, to: CROSSING.from - 1 };
/** The stretch around the thesis sign where it turns to night; the car draws level with him at carPass. */
/** The walk starts before sunrise and the day breaks over these metres. Cars going his way join after `traffic`. */
/** first: how dark the page opens; run: how dark the run's nights get, a little short of full dark so what is on the lanes can be seen. */
export const NIGHT = { first: 0.68, out0: 10, out1: 44, carPass: 7, traffic: 24, run: 0.9 };
/** Day of the Kamay walk, the biggest day. */
export const KAMAY_DAY = 96;

export type SignExtra = "chart" | "screen" | "mail" | "tally";
/** The pixel-art picture of the work on a board that has no chart of its own (components/walk/boardArt.ts). */
export type SignArt = "taillights" | "grid" | "team" | "lab" | "recorder" | "share" | "whatsapp" | "sites" | "walker" | "gym";

export type Sign = {
  kind: "work" | "walk";
  /** Metres along the path, where its signboard stands. */
  x: number;
  /** Which side of the path it stands on: 1 is his right. */
  side: 1 | -1;
  /** Which path it belongs to: 0 the career road, 1 the challenge path. */
  lane: 0 | 1;
  /** A career-road sign that stands out to the right of both paths. */
  far?: boolean;
  title: string;
  body: string;
  when: string;
  /** What the readout bar says while he walks up to it (work signs): its block, and which of the block's signs it is. */
  readout?: string;
  /** The block of the street it stands in (career-road signs). */
  block?: BlockId;
  extra?: SignExtra;
  art?: SignArt;
  /**
   * A real picture of the work, from /public, shown on the board in place of its pixel-art one: a screenshot or a
   * photo. Leave it out until there is one.
   */
  image?: string;
  /** What the picture shows, for screen readers and the page without 3D. */
  imageAlt?: string;
  /** Where to see the work itself: a live site, a repository, a video. Shown as links while the board is read (two at most). */
  links?: { label: string; href: string }[];
  /** Wider plate for signs with a small scene in them. */
  wide?: boolean;
  day?: number;
};

/**
 * Pull requests merged in the client's repositories, by year, counted on GitHub on 10 Dec 2026.
 * Reviews are pull requests by teammates that he reviewed.
 */
export const PULLS = { byYear: [["2024", 11], ["2025", 584], ["2026", 263]] as const, total: 858, reviews: 191, asOf: "10 Dec 2026" };


/** Pull requests merged in the data platform's repository each month, Dec 2024 to Sep 2025 (263 in all). */
export const PLATFORM_PULLS = [
  ["Dec", 11],
  ["Jan", 71],
  ["Feb", 42],
  ["Mar", 37],
  ["Apr", 30],
  ["May", 32],
  ["Jun", 13],
  ["Jul", 2],
  ["Aug", 12],
  ["Sep", 13],
] as const;

type Board = Omit<Sign, "side" | "lane" | "kind" | "x" | "block" | "readout">;

/** The career road before the crossing, block by block. */
const workSigns: Board[] = [
  // University: the thesis first, where the night and the car that passes go with it
  {
    title: "Honours thesis",
    art: "taillights",
    body: "My thesis could tell a car's make and model at night from its taillights. Simple models (KNN, SVM) matched ResNet50 and VGG16 with far less compute.",
    when: "Feb to Nov 2024",
    links: [{ label: "Read my thesis", href: personal.education.thesisPdf }],
  },
  {
    title: "First Class Honours",
    image: "/proof/usyd-testamur.jpg",
    imageAlt: "My testamur: Bachelor of Advanced Computing (Honours), Honours Class I, the University of Sydney",
    links: personal.education.proof,
    body: "I studied Advanced Computing at the University of Sydney, majoring in Software Development and Computer Science.",
    when: "2021 to Nov 2024",
  },
  // Lyra
  {
    title: "Joined Lyra",
    art: "grid",
    image: "/proof/lyra-landing.jpg",
    imageAlt: "Lyra's landing page: Work with top 1% FDEs, over a line drawing of the Sydney skyline",
    links: [{ label: "Lyra's website", href: work.find((e) => e.title === "Lyra")!.link! }],
    body: "Lyra places engineers inside startups. I got in after a three-week trial, where I built an Airtable clone.",
    when: "Dec 2024",
  },
  {
    title: "Leading a team",
    art: "team",
    body: "In Nov 2025 I started managing a team of five. It grew to 12 or 13 people. I plan our work, review their code and help when someone is stuck, and I still write code every day.",
    when: "Nov 2025 to now",
  },
  // Chakra Labs
  {
    title: "Chakra Labs",
    art: "lab",
    image: "/proof/chakra-landing.jpg",
    imageAlt: "Chakra's landing page: Task factories for useful intelligence",
    links: [{ label: "Chakra's website", href: work.find((e) => e.title === "Chakra Labs")!.link! }],
    body: "My client through Lyra since Dec 2024. They're a research lab building the environments, tasks and benchmarks that AI agents are trained and tested on.",
    when: "Dec 2024 to now",
  },
  {
    title: "Chakra Labs' data platform",
    body: "I started on their SQL workspace, a marketplace for datasets and database sync. Pull requests I merged each month:",
    when: "Dec 2024 to Sep 2025",
    extra: "chart",
  },
  {
    title: "Recorders for AI training data",
    art: "recorder",
    body: "I built browser extensions that record how people do tasks on screen, and the tools reviewers use to check each recording.",
    when: "2025",
  },
  {
    title: "Cloned apps for AI agents",
    body: "I rebuild everyday apps like mail, calendar and chat so AI agents can practise using a computer, and I write the tasks they are graded on. The latest are a hospital records system and an accounting app.",
    when: "Since late 2025",
    extra: "screen",
    wide: true,
  },
  {
    title: "Safety benchmarks",
    body: "I write tests that check whether an agent can be tricked by instructions hidden in the data it reads, or notices something dangerous left lying around, like a password in a log file.",
    when: "2026",
    extra: "mail",
    wide: true,
  },
  {
    title: "Chakra Labs' newest product",
    art: "share",
    body: "I built its sharing and permissions. I also made deploys wait for database migrations, and stopped pages failing when the database ran out of connections.",
    when: "Since Nov 2026",
  },
  {
    title: `${PULLS.total} pull requests merged`,
    body: `That's in Chakra Labs' codebases over two years. I also reviewed ${PULLS.reviews} of my teammates' pull requests.`,
    when: `Dec 2024 to ${PULLS.asOf}`,
    extra: "tally",
  },
];

/**
 * After hours: the career road goes on beside the challenge path with what I do outside work.
 * They stand between the challenge's own signs, so no two boards are read at once.
 */
const ALONG_AT = [2.4, 61.4, 153.4, 179.4];
const alongSigns: Board[] = [
  {
    title: "Rent tracker with a WhatsApp bot",
    art: "whatsapp",
    // The renters' names are covered in the picture; the live page is linked as it is, and the code (cleaned of real names)
    image: "/proof/rent-tracker.jpg",
    imageAlt: "The rent tracker's status page: money owed and collected this month, and each renter's room, status and last eight weeks, with the names covered",
    links: [
      { label: "The status page", href: projects.find((e) => e.title === "Rent tracker with a WhatsApp bot")!.link! },
      { label: "The code", href: projects.find((e) => e.title === "Rent tracker with a WhatsApp bot")!.code! },
    ],
    body: "Renters send a screenshot of their bank transfer on WhatsApp, and a bot reads it with Claude and records the payment.",
    when: "Side project, Nov 2026",
  },
  {
    title: "Sites for other people",
    art: "sites",
    body: "I built a site for hosting and reading web novels, and a product showcase for a built-in wardrobe company.",
    when: "Side projects, 2025 to 2026",
  },
  {
    title: "Walking Engineer",
    art: "walker",
    body: "I post my walks on TikTok as @walkingengineer354.",
    when: "The walking started 18 Aug 2026",
  },
  {
    title: "Gym",
    art: "gym",
    body: "I was obsessed with it right up until I got married in February. These days it's once a week. My proudest moment was 7 reps on the seated chest press machine with 100 kg.",
    when: "Once a week",
  },
];

/** "Chakra Labs · 3 of 7": which block a sign is in, and where in it. */
const readoutOf = (block: BlockId, list: BlockId[], i: number) => {
  const name = BLOCKS.find((b) => b.id === block)!.name;
  const mine = list.filter((b) => b === block);
  const n = list.slice(0, i + 1).filter((b) => b === block).length;
  return mine.length > 1 ? `${name} · ${n} of ${mine.length}` : name;
};

/** Where the challenge path comes out beside the career road: a sign on the road says what it is. */
const crossroads: Sign = {
  kind: "walk",
  x: FORK.from + 1,
  side: 1,
  lane: 0,
  far: true,
  title: "15,000 steps a day, for a year",
  body: "The yellow path is my step challenge. Each bar is a day, longer for more steps, and outlined if I fell short of 15,000. Press → or the “Walk the yellow path” button to walk it.",
  when: "Day 1 · 18 Aug 2026",
  readout: "18 Aug 2026 · The 15k challenge starts",
};

/** Along the challenge path: big days, days out and round numbers. */
const daySigns: Omit<Sign, "kind" | "x" | "side" | "lane">[] = [
  { day: 10, title: "First short day", body: "I only got 10,980 steps. I made up for it the next day with 20,633.", when: "Day 10 · 27 Aug" },
  { day: 19, title: "23,208 steps", body: "One of my two biggest days so far.", when: "Day 19 · 5 Sept" },
  { day: 49, title: "Two 20k days running", body: "I walked 20,407 and 20,741 steps, right between two short days.", when: "Days 48 and 49 · 4 and 5 Oct" },
  { day: 61, title: "One million steps", body: "It took two months.", when: "Day 61 · 17 Oct" },
  {
    day: KAMAY_DAY,
    title: "A day out at Kamay",
    body: "I left the walking pad at home and walked around Kamay. 23,214 steps, my biggest day yet.",
    when: "Day 96 · Sat 21 Nov · Kamay Botany Bay",
  },
];

/** The two University boards both stand on his right; from Lyra on the boards take turns, right then left. */
const sideOf = (i: number): 1 | -1 => (Math.max(0, i - 1) % 2 ? -1 : 1);

export const signs: Sign[] = [
  ...workSigns.map(
    (s, i): Sign => ({ ...s, kind: "work", lane: 0, side: sideOf(i), x: signX(i), block: BEFORE[i], readout: readoutOf(BEFORE[i], BEFORE, i) }),
  ),
  crossroads,
  // Beside the challenge path the career signs keep to the left of the road, and the challenge's to the right of its path
  ...alongSigns.map(
    (s, i): Sign => ({
      ...s,
      kind: "work",
      lane: 0,
      side: -1,
      x: DAY1_X + ALONG_AT[i],
      block: "after",
      readout: `After hours · ${i + 1} of ${alongSigns.length}`,
    }),
  ),
  ...daySigns.map((s): Sign => ({ ...s, kind: "walk", lane: 1, x: dayX(s.day!), side: 1 })),
];

/** The corner each block starts at, where its street sign stands: a little before its first board. */
export const blockStart = (id: BlockId) => {
  const first = signs.find((s) => s.block === id)!;
  return id === "after" ? CROSSING.to + 2 : id === "uni" ? 2.5 : first.x - 15;
};

/* Reading the billboards ------------------------------------------------ */

/**
 * Coming up to a billboard on his own path he looks across at it, its words sharpen and he eases off a little.
 * zone: the metres over which the board is read. in, out: the metres over which he turns to it and away again.
 * slow: how much of his walking pace he lets go.
 */
export const READ = { zone: 6, in: 5, out: 1.2, slow: 0.2 };

/* Things on the street between the signs ------------------------------- */

/** Roadside "your speed" signs: they read his speed as he comes up, and the camera on top flashes if he is over the limit. */
export const SPEED_LIMIT = 50;
/** Each stands where he is up to speed for the whole approach: the first right of the career road, the second right of the yellow path. */
export const RADARS = [signX(2) + 18, DAY1_X + 116.4];
