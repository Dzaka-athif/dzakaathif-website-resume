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
    chips: ["Honours thesis", "7 builds"],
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
    chips: ["Email", "GitHub", "LinkedIn"],
    color: "#8fe388",
  },
  {
    id: "hobby",
    key: "5",
    object: "The Home Gym",
    title: "Hobbies",
    blurb: "Off the clock",
    chips: ["Sydney Run Club", "Gym"],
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

const gh = (repo: string) => `https://github.com/Dzaka-athif/${repo}`;

export const projects: Entry[] = [
  {
    title: "Car model recognition from taillights",
    role: "Honours thesis · University of Sydney",
    period: "Feb → Nov 2024",
    tags: ["Python", "Machine learning", "Computer vision"],
    points: [
      "Recognising a car's make and model at night from the outline of its taillights, which stay visible and distinctive in low light.",
      "Built a lightweight classifier on binary taillight images using classical methods (KNN, SVM) with feature extraction and dimensionality reduction.",
      "On two datasets it matched the accuracy of deep models like ResNet50 and VGG16 while being far cheaper to run.",
    ],
  },
  {
    title: "This room",
    period: "Nov 2026",
    tags: ["Next.js", "three.js", "Tailwind"],
    points: [
      "The site you're on: a four-room house diorama rendered with three.js at low resolution, with edge outlines and an ordered dither so it reads as pixel art.",
      "Walk around the house with the arrow keys and press Enter to open things. Furniture from Kenney's CC0 Furniture Kit; the car and gym gear are hand-built.",
    ],
  },
  {
    title: "Messaging app",
    period: "Uni project",
    tags: ["Python", "Databases", "Security"],
    points: [
      "Register, log in, add friends and message them, backed by a local database of users, friend lists and messages.",
      "Salted password hashing and end-to-end message encryption.",
    ],
    link: gh("messaging-website"),
  },
  {
    title: "Artificial university database",
    period: "Uni project",
    tags: ["PostgreSQL", "Python", "Web"],
    points: [
      "A mock university portal: log in with a fake student ID to see your classrooms, staff, units of study, textbooks and how they depend on each other.",
    ],
    link: gh("fake-uni-db-web"),
  },
  {
    title: "Simple market exchange",
    period: "Uni project",
    tags: ["C", "Systems", "IPC"],
    points: [
      "An exchange and auto-trader that talk over signals and pipes, match orders automatically and settle each trader's money and items.",
      "A circular queue of trader signals cut the chance of race conditions between traders.",
    ],
    link: gh("programmer-exchange-program"),
  },
  {
    title: "RV32I virtual machine",
    period: "Uni project",
    tags: ["C", "Bit manipulation"],
    points: [
      "Executes binary instructions from a simplified RISC-V ISA with registers, memory load/store and stdout, all decoded with bit masks and shifts.",
      "Heap banks backed by malloc and free for dynamic memory.",
    ],
    link: gh("vm-simple-rv321"),
  },
  {
    title: "Pool game",
    period: "Uni project",
    tags: ["Java", "OOP", "Design patterns"],
    points: [
      "Undo via the memento pattern, live scoring via the observer pattern, and difficulty levels by separating config from construction.",
    ],
    link: gh("game-pool"),
  },
  {
    title: "Naive Bayes & KNN classifiers",
    period: "Uni project",
    tags: ["Python", "Machine learning"],
    points: ["Both classifiers from scratch, evaluated with stratified 10-fold cross-validation."],
    link: gh("classifiers-nb-knn"),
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
  },
  skills: ["Next.js", "TypeScript", "Python", "C", "Java", "PostgreSQL", "Machine learning", "OOP & SOLID", "Data structures"],
};

export const hobbies: Entry[] = [
  {
    title: "Running",
    role: "Sydney Run Club",
    period: "TODO: since…",
    tags: ["Running"],
    points: ["Regular with the Sydney Run Club.", "TODO: favourite route, a race you've done, or a PB."],
  },
  {
    title: "Lifting",
    period: "TODO",
    tags: ["Gym", "Strength"],
    points: ["TODO: what you train and a lift you're proud of."],
  },
];
