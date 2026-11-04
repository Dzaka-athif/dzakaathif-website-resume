// All site text lives here. Anything marked TODO is a placeholder to replace.

export const profile = {
  name: "Dzaka Athif",
  title: "Forward Deployed Engineer",
  company: "Lyra",
  location: "Sydney",
  email: "dzaka.athif@gmail.com",
  links: {
    github: "https://github.com/Dzaka-athif",
    linkedin: "https://www.linkedin.com/in/dzaka-athif-a06334205/",
    tiktok: "https://www.tiktok.com/@randomlife1804",
  },
  tiktokName: "Walking Engineer",
};

export type Entry = {
  title: string;
  role?: string;
  period: string;
  tags?: string[];
  points: string[];
  link?: string;
  /** Live day count (both ends included) from this date, e.g. a daily habit. */
  streakSince?: string;
  streakLabel?: string;
  /** Shown before the browser works out today's count (the page is pre-rendered). */
  streakFallback?: number;
};

export type SectionId = "work" | "projects" | "personal" | "contact" | "hobby";

export type Section = {
  id: SectionId;
  key: string; // keyboard shortcut / card number
  object: string; // where it lives in the house
  title: string;
  blurb: string;
  chips: string[];
  color: string; // accent colour for the card
};

export const sections: Section[] = [
  {
    id: "work",
    key: "1",
    object: "The Office",
    title: "Main work",
    blurb: "What I ship at work",
    chips: ["Lyra", "Chakra Labs", "Led up to 13"],
    color: "#f2c94c",
  },
  {
    id: "projects",
    key: "2",
    object: "The Garage",
    title: "Side projects",
    blurb: "Things I build after hours",
    chips: ["This site", "Walking Engineer"],
    color: "#eb7a5a",
  },
  {
    id: "personal",
    key: "3",
    object: "The Bedroom",
    title: "About me",
    blurb: "Who I am",
    chips: ["USYD", "1st Class Honours"],
    color: "#7fd1f0",
  },
  {
    id: "contact",
    key: "4",
    object: "The Radio",
    title: "Say hello",
    blurb: "Talk to me",
    chips: ["Email", "LinkedIn", "TikTok"],
    color: "#8fe388",
  },
  {
    id: "hobby",
    key: "5",
    object: "The Home Gym",
    title: "Hobbies",
    blurb: "Off the clock",
    chips: ["15k steps a day", "Gym", "Running"],
    color: "#c79bf2",
  },
];

export const work: Entry[] = [
  {
    title: "Lyra",
    role: "Forward Deployed Engineer · Manager",
    period: "Dec 2024 → now",
    tags: ["Leadership", "TypeScript", "Python", "Next.js"],
    points: [
      "Lyra places engineers inside fast-moving startups. As a Forward Deployed Engineer I join a client's team, ship in their codebase and own features end to end.",
      "Joined as a Junior Forward Deployed Engineer in Dec 2024 and was promoted to manager in Nov 2025, starting with a team of 5 and leading 12–13 people at the peak.",
      "I still ship every day while managing: planning the work, reviewing code and keeping the team unblocked.",
    ],
  },
  {
    title: "Chakra Labs",
    role: "Software Engineer (contract, via Lyra)",
    period: "Dec 2024 → now",
    tags: ["Next.js", "TypeScript", "Python", "Playwright", "AI agents"],
    points: [
      "A research lab building the environments, tasks and benchmarks that AI agents are trained and tested on. 1,300+ commits across nine of their codebases.",
      "Started on their data platform: a SQL workspace with charts, a marketplace for sharing datasets, and database sync, plus a full design refresh.",
      "Built browser extensions and the web apps behind them for collecting AI training data: screen and page recording for contributors, and the review tools that check every submission.",
      "Since late 2025, building high-fidelity clones of everyday apps (email, calendar, chat, CRM, code hosting, social and e-commerce) for agents to practise computer use in, along with hundreds of graded tasks and the reward functions that score them.",
      "Also writing safety benchmarks that check whether agents can be tricked into risky actions, such as following instructions hidden in the data they read.",
    ],
  },
];

export const projects: Entry[] = [
  {
    title: "This site",
    period: "Nov 2026",
    tags: ["Next.js", "three.js", "Tailwind"],
    points: [
      "A four-room house you can walk around, rendered with three.js at low resolution with edge outlines and an ordered dither so it reads as pixel art.",
      "Furniture from Kenney's CC0 Furniture Kit; the car, gym gear and the little guy are hand-built from blocks.",
    ],
    link: "https://github.com/Dzaka-athif/dzakaathif-website-resume",
  },
  {
    title: "Walking Engineer",
    role: "TikTok · @randomlife1804",
    period: "Since Aug 2026",
    tags: ["TikTok", "Walking"],
    streakSince: "2026-08-18",
    streakLabel: "days of 15,000+ steps and counting",
    streakFallback: 79,
    points: ["Short videos about walking every day: the routes, the step counts and keeping the streak alive."],
    link: "https://www.tiktok.com/@randomlife1804",
  },
];

export const personal = {
  about: [
    "I'm a software engineer in Sydney who likes solving real-world problems with code. I mostly work in Next.js and TypeScript, and I enjoy building efficient, scalable things with good people.",
    "TODO: anything else you'd like people to know (where you're from, what you're into).",
  ],
  education: {
    school: "University of Sydney",
    degree: "Bachelor of Advanced Computing (Honours), Software Development and Computer Science",
    period: "Feb 2021 → Nov 2024",
    notes: ["First Class Honours", "Sydney Computing Society (SYNCS)", "Sydney Run Club"],
    thesis:
      "Honours thesis: recognising a car's make and model at night from its taillight outline. A lightweight classical-ML approach (KNN, SVM) that matched ResNet50 and VGG16 accuracy at a fraction of the compute.",
  },
  skills: ["Next.js", "TypeScript", "Python", "C", "Java", "PostgreSQL", "Machine learning", "OOP & SOLID", "Data structures"],
};

export const hobbies: Entry[] = [
  {
    title: "Walking",
    period: "Every day since 18 Aug 2026",
    tags: ["15k steps a day"],
    streakSince: "2026-08-18",
    streakLabel: "days in a row of 15,000+ steps",
    streakFallback: 79,
    points: [
      "At least 15,000 steps every single day.",
      "I post the walks on TikTok as Walking Engineer.",
    ],
    link: "https://www.tiktok.com/@randomlife1804",
  },
  {
    title: "Gym",
    period: "Once a week",
    tags: ["Strength"],
    points: [
      "I was obsessed with it right up until I got married in February. These days it's once a week.",
      "Proudest moment: 7 reps on the seated chest press machine.",
    ],
  },
  {
    title: "Running",
    role: "Sydney Run Club",
    period: "During uni",
    tags: ["Running"],
    points: ["Joined the society's monthly sessions while I was at uni."],
  },
];
