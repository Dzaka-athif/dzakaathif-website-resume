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
  },
};

export type Entry = {
  title: string;
  role?: string;
  period: string;
  tags?: string[];
  points: string[];
  link?: string;
};

export type SectionId = "work" | "projects" | "personal" | "contact";

export type Section = {
  id: SectionId;
  key: string; // keyboard shortcut / card number
  object: string; // the thing in the room
  title: string;
  blurb: string;
  chips: string[];
  color: string; // accent colour for the card
};

export const sections: Section[] = [
  {
    id: "work",
    key: "1",
    object: "The Desk",
    title: "Main work",
    blurb: "What I ship at work",
    chips: ["Lyra", "Chakra Labs"],
    color: "#f2c94c",
  },
  {
    id: "projects",
    key: "2",
    object: "The Bookshelf",
    title: "Side projects",
    blurb: "Things I build after hours",
    chips: ["TODO: project A", "TODO: project B"],
    color: "#eb7a5a",
  },
  {
    id: "personal",
    key: "3",
    object: "The Bed",
    title: "Personal",
    blurb: "Who I am",
    chips: ["USYD", "Sydney"],
    color: "#7fd1f0",
  },
  {
    id: "contact",
    key: "4",
    object: "The Radio",
    title: "Say hello",
    blurb: "Talk to me",
    chips: ["Email", "GitHub", "LinkedIn"],
    color: "#8fe388",
  },
];

export const work: Entry[] = [
  {
    title: "Lyra",
    role: "Forward Deployed Engineer",
    period: "Nov 2025 → now",
    tags: ["TypeScript", "Python", "Next.js"],
    points: [
      "Lyra places engineers inside fast-moving startups. As a Forward Deployed Engineer I join a client's team, ship in their codebase and own features end to end.",
      "Joined as a Junior Forward Deployed Engineer in Dec 2024 and was promoted in Nov 2025.",
      "TODO: one line on the impact you're proudest of.",
    ],
  },
  {
    title: "Chakra Labs",
    role: "Software Engineer (contract, via Lyra)",
    period: "Dec 2024 → now",
    tags: ["Next.js", "TypeScript", "Full-stack"],
    points: [
      "Full-stack web development, remote.",
      "TODO: what you build there, in one or two lines.",
      "TODO: a result or number (users, tasks, time saved).",
    ],
  },
];

export const projects: Entry[] = [
  {
    title: "TODO: Project name",
    period: "TODO: 2026",
    tags: ["Next.js", "TODO"],
    points: ["TODO: what it does, in one line.", "TODO: what was hard or interesting."],
    link: "https://github.com/Dzaka-athif",
  },
  {
    title: "TODO: Project name",
    period: "TODO: 2025",
    tags: ["TODO"],
    points: ["TODO: what it does, in one line."],
  },
  {
    title: "This room",
    period: "Nov 2026",
    tags: ["Next.js", "three.js", "Tailwind"],
    points: [
      "The site you're on: a one-room diorama rendered with three.js at low resolution, with edge outlines and an ordered dither so it reads as pixel art.",
      "Furniture from Kenney's CC0 Furniture Kit.",
    ],
  },
];

export const personal = {
  about: [
    "I'm a software engineer in Sydney who likes solving real-world problems with code. I mostly work in Next.js and TypeScript, and I enjoy building efficient, scalable things with good people.",
    "TODO: a line about what you do outside work (hobbies, sport, games, food…).",
  ],
  education: {
    school: "University of Sydney",
    degree: "TODO: your degree",
    period: "TODO: years",
  },
  skills: ["Next.js", "TypeScript", "Python", "Object-Oriented Programming", "Data Structures"],
};
