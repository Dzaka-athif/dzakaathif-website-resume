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
    tiktok: "https://www.tiktok.com/@walkingengineer354",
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
  /** The code, when the link above is the thing itself rather than its repo. */
  code?: string;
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
    link: "https://lyratechnologies.com.au/",
    role: "Forward Deployed Engineer",
    period: "Dec 2024 to now",
    tags: ["Leadership", "TypeScript", "Python", "Next.js"],
    points: [
      "Lyra places engineers inside startups. I join a client's team, work in their codebase and take features from start to finish.",
      "I joined as a Junior Forward Deployed Engineer in Dec 2024. In Nov 2025 I started managing as well. The team was 5 people at first and grew to 12 or 13.",
      "I plan the team's work, review their code and help when someone is stuck, and I still write code every day.",
    ],
  },
  {
    title: "Chakra Labs",
    link: "https://www.chakra.dev/",
    role: "Software Engineer (contract, via Lyra)",
    period: "Dec 2024 to now",
    tags: ["Next.js", "TypeScript", "Python", "Playwright", "AI agents"],
    points: [
      "A research lab building the environments, tasks and benchmarks that AI agents are trained and tested on. 1,300+ commits across nine of their codebases, and 858 pull requests merged plus 191 reviews of teammates' work as of 10 Dec 2026.",
      "Started on their data platform: a SQL workspace with charts, a marketplace for sharing datasets, and database sync, plus a full design refresh.",
      "Built browser extensions and the web apps behind them for collecting AI training data: screen and page recording for contributors, and the review tools that check every submission.",
      "Since late 2025, building close copies of everyday apps (email, calendar, chat, CRM, code hosting, social and e-commerce) for agents to practise computer use in, along with hundreds of graded tasks and the reward functions that score them.",
      "Since Nov 2026, on their newest product: sharing and permissions, safer deploys and its look.",
      "Also writing safety benchmarks that check whether agents can be tricked into risky actions, such as following instructions hidden in the data they read.",
    ],
  },
];

export const projects: Entry[] = [
  {
    title: "This site",
    period: "Since Nov 2026",
    tags: ["Next.js", "three.js", "Tailwind"],
    points: [
      "Two paths you walk up by scrolling, seen from behind me. The white one is my career, with the work on signs either side. The yellow one runs beside it, a step across: my 15,000-steps-a-day challenge, with one bar across the path for each day, as long as that day's steps.",
      "3D pixel art in three.js: a low-resolution render with outlines and dithering. The buildings, trees, cars and cones are free models from Kenney and KayKit (CC0), and the Opera House is Nick Reinhardt's (CC BY 4.0). The walker is a voxel model I sculpted in code, modelled on me, and my team is the same model in other clothes. Their walk, run, jump and roll come from Quaternius' free animation library.",
      "The first version, a pixel-art house with furniture from Kenney's CC0 Furniture Kit, is still at dzakaathif.com/house.",
    ],
    link: "https://github.com/Dzaka-athif/dzakaathif-website-resume",
  },
  {
    title: "Rent tracker with a WhatsApp bot",
    link: "https://www.aidasydney.com.au/sb-management",
    code: "https://github.com/Dzaka-athif/sb-management-app",
    period: "Nov 2026",
    tags: ["Next.js", "TypeScript", "WhatsApp", "Claude"],
    points: [
      "Rent tracking for two rental houses: a public status page in Bahasa Indonesia, an admin area, and polite automatic reminders.",
      "Renters send a screenshot of their bank transfer on WhatsApp, and a bot reads it with Claude and records the payment.",
    ],
  },
  {
    title: "Web-novel site",
    period: "2025 to 2026",
    tags: ["Next.js", "tRPC", "Prisma"],
    points: ["A site for hosting and reading novels, built on the T3 stack."],
  },
  {
    title: "Wardrobe maker's website",
    period: "2025",
    tags: ["Next.js", "TypeScript"],
    points: ["A product showcase for a built-in wardrobe company."],
  },
  {
    title: "Walking Engineer",
    role: "TikTok · @walkingengineer354",
    period: "2026",
    tags: ["TikTok", "Walking"],
    streakSince: "2026-08-18",
    streakLabel: "days into walking 15,000 steps a day for a year",
    streakFallback: 115,
    points: ["Short videos about each day's walk and how many steps I got."],
    link: "https://www.tiktok.com/@walkingengineer354",
  },
];

export const personal = {
  about: [
    "I'm a software engineer in Sydney. I mostly work in Next.js and TypeScript, and I walk 15,000 steps a day.",
  ],
  education: {
    school: "University of Sydney",
    degree: "Bachelor of Advanced Computing (Honours), Software Development and Computer Science",
    period: "Feb 2021 to Nov 2024",
    /** My eQuals share links: the university's own copies, open to anyone with the link and revocable from My eQuals. */
    proof: [
      { label: "Testamur", href: "https://www.myequals.net/sharelink/6d22b54b-a97b-4f65-9518-8bf75dad6564/960dadb7-164d-4ae5-84cb-b36e6fc660ec" },
      { label: "Transcript", href: "https://www.myequals.net/sharelink/c14993cf-dd93-4b72-8483-0dd1bcbfa4e1/6c6aba88-6c7c-4cc1-9271-4fbdb6ef0a7b" },
    ],
    notes: ["First Class Honours", "Sydney Computing Society (SYNCS)", "Sydney Run Club"],
    /** The thesis, with my student ID and signature blanked out. */
    thesisPdf: "/proof/dzaka-athif-honours-thesis.pdf",
    thesis:
      "Honours thesis: recognising a car's make and model at night from its taillight outline. It used simple classical models (KNN, SVM) and matched the accuracy of ResNet50 and VGG16 with far less compute.",
  },
  skills: ["Next.js", "TypeScript", "Python", "C", "Java", "PostgreSQL", "Machine learning", "OOP & SOLID", "Data structures"],
};

export const hobbies: Entry[] = [
  {
    title: "Walking",
    period: "Every day since 18 Aug 2026",
    tags: ["15k steps a day"],
    streakSince: "2026-08-18",
    streakLabel: "days into the 15k-a-day challenge",
    streakFallback: 115,
    points: [
      "Aiming for 15,000 steps a day for a year. Four short days so far, each made up the day before or after.",
      "I post the walks on TikTok as Walking Engineer.",
    ],
    link: "https://www.tiktok.com/@walkingengineer354",
  },
  {
    title: "Gym",
    period: "Once a week",
    tags: ["Strength"],
    points: [
      "I was obsessed with it right up until I got married in February. These days it's once a week.",
      "My proudest moment was 7 reps on the seated chest press machine with 100 kg.",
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
