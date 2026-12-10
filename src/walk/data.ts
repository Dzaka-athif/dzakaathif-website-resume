// The walk: step data and the signs along the street.
// Distances are metres along the footpath (the 3D scene uses the same units).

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
/** The career signs before the crossing: where the first stands, and how far apart they are. */
const FIRST_SIGN = 8;
const SIGN_GAP = 34; // far enough apart that he is up to speed for a couple of seconds between two
const LAST_SIGN = FIRST_SIGN + 7 * SIGN_GAP;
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
/** The team waits at the "Took on a team" sign and walks with him as far as the crossing. */
export const CREW = { from: FIRST_SIGN + 4 * SIGN_GAP + 0.5, to: CROSSING.from - 1 };
/** The stretch around the thesis sign where it turns to night; the car draws level with him at carPass. */
/** The walk starts before sunrise and the day breaks over these metres. Cars going his way join after `traffic`. */
/** first: how dark the page opens; run: how dark the run's nights get, a little short of full dark so what is on the lanes can be seen. */
export const NIGHT = { first: 0.68, out0: 10, out1: 44, carPass: 7, traffic: 24, run: 0.9 };
/** Day of the Kamay walk, the biggest day. */
export const KAMAY_DAY = 96;

export type SignExtra = "chart" | "screen" | "mail" | "tally";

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
  /** What the readout bar says while he walks up to it (work signs). */
  readout?: string;
  extra?: SignExtra;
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

const workSigns: Omit<Sign, "side" | "lane">[] = (
  [
    {
      title: "First Class Honours",
      body: "I studied Advanced Computing at the University of Sydney. My thesis could tell a car's make and model at night from its taillights.",
      when: "2021 to Nov 2024",
      readout: "2021 to 2024 · University of Sydney",
    },
    {
      title: "Joined Lyra",
      body: "Lyra places engineers inside startups. I got in after a three-week trial, where I built an Airtable clone.",
      when: "Dec 2024",
      readout: "Dec 2024 · Lyra",
    },
    {
      title: "Chakra Labs' data platform",
      body: "My first client. I worked on their SQL workspace, a marketplace for datasets and database sync. Pull requests I merged each month:",
      when: "Dec 2024 to Sep 2025",
      readout: "2025 · Chakra Labs, data platform",
      extra: "chart",
    },
    {
      title: "Recorders for AI training data",
      body: "I built browser extensions that record how people do tasks on screen, and the tools reviewers use to check each recording.",
      when: "2025",
      readout: "2025 · Collecting AI training data",
    },
    {
      title: "Took on a team",
      body: "I started managing a team of five. It grew to 12 or 13 people, and I still write code every day.",
      when: "Nov 2025",
      readout: "Nov 2025 · Managing at Lyra",
    },
    {
      title: "Cloned apps for AI agents",
      body: "I rebuild everyday apps like mail, calendar and chat so AI agents can practise using a computer, and I write the tasks they are graded on.",
      when: "Since late 2025",
      readout: "Late 2025 · Environments for AI agents",
      extra: "screen",
      wide: true,
    },
    {
      title: "Safety benchmarks",
      body: "I write tests that check whether an agent can be tricked by instructions hidden in the data it reads.",
      when: "2026",
      readout: "2026 · Agent safety benchmarks",
      extra: "mail",
      wide: true,
    },
    {
      title: "Walking Engineer",
      body: "I'm walking 15,000 steps a day for a year. I post about it on TikTok as @walkingengineer354.",
      when: "The walking started 18 Aug 2026",
      readout: "Aug 2026 · The 15k challenge",
    },
  ] satisfies Omit<Sign, "side" | "lane" | "kind" | "x">[]
).map((s, i) => ({ ...s, kind: "work" as const, x: FIRST_SIGN + i * SIGN_GAP }));

/**
 * The career road goes on beside the challenge path: what he did while walking it.
 * From the pull requests he merged between 18 Aug and 10 Dec 2026, described without the client's names.
 * They stand between the challenge's own signs, so no two boards are read at once.
 */
const ALONG_AT = [2.4, 61.4, 86.4, 153.4, 179.4, 225.4];
const alongSigns: Omit<Sign, "side" | "lane">[] = (
  [
    {
      title: "Safety tasks for AI agents",
      body: "I wrote tests of whether an agent notices something dangerous left in its workspace, like a password in a log file.",
      when: "Aug to Oct 2026",
      readout: "Aug 2026 · Safety tasks for agents",
    },
    {
      title: "Two more apps to practise on",
      body: "I added a hospital records system and an accounting app. I also fixed the grading so the same run always gets the same score.",
      when: "Sep to Nov 2026",
      readout: "Autumn 2026 · Cloned apps and grading",
    },
    {
      title: "A year of managing",
      body: "I plan the team's work, review their code and help when someone is stuck.",
      when: "Nov 2025 to now",
      readout: "A year in · Managing at Lyra",
    },
    {
      title: "The client's newest product",
      body: "I built its sharing and permissions. I also made deploys wait for database migrations, and stopped pages failing when the database ran out of connections.",
      when: "Since 6 Nov 2026",
      readout: "Nov 2026 · A new product",
    },
    {
      title: "After hours",
      body: "On the side I built a rent tracker with a WhatsApp bot that reads bank-transfer screenshots, a web-novel site and a website for a wardrobe maker.",
      when: "Side projects, 2025 to 2026",
      readout: "After hours · Side projects",
    },
    {
      title: `${PULLS.total} pull requests merged`,
      body: `That's in the client's codebases over two years. I also reviewed ${PULLS.reviews} of my teammates' pull requests.`,
      when: `Dec 2024 to ${PULLS.asOf}`,
      readout: "Two years · Pull requests merged",
      extra: "tally",
    },
  ] satisfies Omit<Sign, "side" | "lane" | "kind" | "x">[]
).map((s, i) => ({ ...s, kind: "work" as const, x: DAY1_X + ALONG_AT[i] }));

/** Where the challenge path comes out beside the career road: a sign on the road says what it is. */
const crossroads: Sign = {
  kind: "walk",
  x: FORK.from + 1,
  side: 1,
  lane: 0,
  far: true,
  title: "15,000 steps a day, for a year",
  body: "The yellow path is my step challenge. Each bar is a day, longer for more steps, and outlined if I fell short of 15,000. Press → or the yellow button to walk it.",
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

export const signs: Sign[] = [
  ...workSigns.map((s, i): Sign => ({ ...s, lane: 0, side: i % 2 ? -1 : 1 })),
  crossroads,
  // Beside the challenge path the career signs keep to the left of the road, and the challenge's to the right of its path
  ...alongSigns.map((s): Sign => ({ ...s, lane: 0, side: -1 })),
  ...daySigns.map((s): Sign => ({ ...s, kind: "walk", lane: 1, x: dayX(s.day!), side: 1 })),
];

/* Reading the billboards ------------------------------------------------ */

/**
 * Coming up to a billboard on his own path he looks across at it, its words sharpen and he eases off a little; the
 * street around him slows right down while he reads. zone: the metres over which the board is read. in, out: the
 * metres over which he turns to it and away again. slow: how much of his walking pace he lets go. world: how much
 * of the street's own pace it loses, cars, birds and all.
 */
export const READ = { zone: 6, in: 5, out: 1.2, slow: 0.2, world: 0.7 };

/* Things on the street between the signs ------------------------------- */

/** Roadside "your speed" signs: they read his speed as he comes up, and the camera on top flashes if he is over the limit. */
export const SPEED_LIMIT = 50;
/** Each stands where he is up to speed for the whole approach: the first right of the career road, the second right of the yellow path. */
export const RADARS = [FIRST_SIGN + SIGN_GAP + 18, DAY1_X + 116.4];
/** Puddles on the career road: jump them, or splash through. */
/** Parked while the first stretch is finished: puddles to jump. */
export const PUDDLES: number[] = [];
/** A coffee cart on the footpath, and someone out with a dog. */
export const COFFEE_X = FIRST_SIGN + SIGN_GAP * 4.5;
export const DOG_X = FIRST_SIGN + SIGN_GAP * 2.45;
