// What each project is, why it is built the way it is, and what it is built
// with. The reasons come from the projects' own notes, not from this site.
// Dates, and whether the code is public, come from GitHub.

export interface Picture {
  /** A path in public/, or one for each theme of this site. */
  src: string | { dark: string; light: string };
  width: number;
  height: number;
  alt: string;
  /** What to call it where a project has several. */
  label?: string;
  note?: string;
}

export interface Terminal {
  terminal: string;
  note?: string;
}

export interface Chat {
  chat: { from: string; text: string }[];
  note?: string;
}

export type Figure = Picture | Terminal | Chat;

export interface Project {
  /** The anchor on the page. */
  slug: string;
  name: string;
  /** For the row of names at the bottom of the screen. */
  short?: string;
  /** One line on what it is. */
  line: string;
  what: string;
  /** The idea behind it. */
  why?: string;
  tech: string[];
  /** Repositories on GitHub. Public ones with a label are linked. */
  repos: { name: string; label?: string }[];
  site?: { label: string; href: string };
  team?: boolean;
  prototype?: boolean;
  figures: Figure[];
}

const CODE = "Code on GitHub";
const wide = { width: 1800, height: 1125 };
const guide = { width: 1440, height: 900 };

export const projects: Project[] = [
  {
    slug: "silver-intelligence",
    name: "Silver Intelligence",
    line: "One place to write, publish, read and study books.",
    what: "Writers plan a book chapter by chapter and draft it with an AI that works from each section’s brief, sources and length. Finished books go on a public shelf to buy, rent or read free. Readers open them in the browser and study with an AI mentor that turns pages into notes, flashcards, quizzes and mind maps.",
    why: "The writer stays the author. Every change the AI makes shows up as a suggestion to accept or reject, never as a silent rewrite. And what you learn is made to be revisited, so your notes open with what to go back to first.",
    tech: ["Next.js", "React", "TypeScript", "Supabase", "Tiptap", "Framer Motion", "KaTeX", "PDF.js", "Playwright"],
    repos: [{ name: "Silver-Intelligence" }],
    team: true,
    figures: [
      {
        src: { dark: "/projects/silver-writer-dark.webp", light: "/projects/silver-writer-light.webp" },
        ...guide,
        label: "Writing",
        alt: "The writing workspace of Silver Intelligence: the book’s chapters on the left, a section in the editor, and the settings for drafting it on the right.",
      },
      {
        src: { dark: "/projects/silver-home-dark.webp", light: "/projects/silver-home-light.webp" },
        ...guide,
        label: "Home",
        alt: "The home page of Silver Intelligence, with today’s plan and a wooden shelf of books to start.",
      },
    ],
  },
  {
    slug: "ekatma-yatra",
    name: "Ekatma Yatra",
    line: "The website and field app for a seven-month journey across India.",
    what: "The Yatra follows Adi Shankaracharya’s path from Kalady to Kedarnath, from October 2027 to May 2028. Pilgrims see the route, its stops and their own journey. The organising team surveys places from the road, and an admin panel turns approved surveys into the map, the route, stays, vehicles and events. All of it works in English and Hindi.",
    why: "Field teams judge an app by what happens when they press a button. So every save says it worked, and a form that is refused keeps what you typed. Nothing reaches the route until a person has checked and approved it.",
    tech: ["Next.js", "React", "TypeScript", "PostgreSQL", "Drizzle ORM", "HeroUI", "D3", "Google Maps", "Playwright"],
    repos: [{ name: "ekatmya-yatra" }],
    site: { label: "Visit the website", href: "https://ekatmayatra.xoidlabs.com" },
    team: true,
    figures: [
      {
        src: "/projects/yatra-home.webp",
        ...wide,
        label: "Home page",
        alt: "The home page of the Ekatma Yatra: a statue of Adi Shankaracharya next to the words Journey of Oneness, with photos of the stops below.",
      },
      {
        src: "/projects/yatra-route.webp",
        ...wide,
        label: "The path",
        alt: "A map of India with the path from Kalady to Kedarnath, a card about Kalady, and eight moments of Adi Shankaracharya’s life.",
      },
    ],
  },
  {
    slug: "steady",
    name: "STEADY",
    line: "Calorie tracking from a photo or a sentence.",
    what: "Take a photo of a meal or type what you ate. STEADY works out the food, the portion and the macros, and logs it in seconds. It learns from your corrections, has its own data for Indian dishes, and also keeps track of water, weight and medicine reminders. Groups keep friends accountable.",
    why: "Most calorie trackers fail because logging a meal feels like filing an expense report. STEADY has one principle: the fastest log is the one you’ll actually do. The AI doesn’t replace thinking about food. It takes away the boring parts.",
    tech: ["React Native", "Expo", "TypeScript", "Supabase", "PostgreSQL", "Deno", "Zustand", "OpenAI", "PostHog"],
    repos: [{ name: "STEADY", label: CODE }, { name: "steady-legal" }],
    figures: [
      {
        src: "/projects/steady-screens.webp",
        ...wide,
        alt: "Three screens of STEADY: the day with its rings for calories, protein and meals, a lunch being logged by saying “3 roti, dal, rice”, and the numbers for today.",
        note: "The design of version 2, which is being built. It also lets you say what you ate.",
      },
    ],
  },
  {
    slug: "clipcraft",
    name: "ClipCraft",
    line: "Video editing by describing the scene.",
    what: "Give it a link or a file and one sentence: “Trim the part where he talks about India and dub it in Hindi.” The agent reads the transcript, finds the moment, cuts it, dubs it into an Indian language and tells you why it picked that part. It works as a web editor, a Telegram bot and a command.",
    why: "Every editing tool asks the same question: where? But you already know the moment you want. The timestamps were never the point. They were just the price of admission.",
    tech: ["Python", "FastAPI", "ffmpeg", "Sarvam AI", "React", "Vite", "Tailwind CSS", "wavesurfer.js", "Docker"],
    repos: [{ name: "thinklater", label: CODE }],
    team: true,
    figures: [
      {
        src: "/projects/clipcraft.webp",
        ...wide,
        alt: "The ClipCraft editor after a request in plain words: the matching line in the transcript, the agent’s steps, and the cut marked on the timeline.",
        note: "Demo mode, with the trailer of Sintel (© Blender Foundation, CC BY 3.0).",
      },
    ],
  },
  {
    slug: "veda-script",
    name: "Veda Script Automation",
    short: "Veda Script",
    line: "Scanned Sanskrit books, turned into clean data.",
    what: "When a printed book is scanned, the root text, commentary, headings and footnotes all come out mixed together. Say in plain words what you want from it. Three AI agents work out how the book is built and show you the plan first. Once you approve it, you get one row per shloka, as a table, a list or a tree.",
    why: "The AI never writes any of the output. It only decides what each line is, and code copies the original across, character by character. Nothing is translated, summarised or corrected along the way, and every line that was left out is listed.",
    tech: ["Python", "Claude Agent SDK", "Pydantic AI", "FastAPI", "PostgreSQL", "Docker"],
    repos: [{ name: "veda-script-automation", label: CODE }],
    figures: [
      {
        src: "/projects/veda-output.webp",
        width: 1280,
        height: 880,
        label: "Result",
        alt: "A finished run: a table with one mantra per row, its number, the root text and the commentary in Devanagari.",
      },
      {
        src: "/projects/veda-plan.webp",
        width: 1280,
        height: 880,
        label: "Plan",
        alt: "The plan before anything runs: what the AI found in the book, its structure, and a preview of the output file.",
      },
    ],
  },
  {
    slug: "triplescore",
    name: "TripleScore",
    line: "A study companion for India’s JEE entrance exam.",
    what: "Nova, an AI companion, gets to know a student by talking instead of handing them a form, then plans four weeks of study. Behind it, a pipeline turns past papers from PDFs into a question bank. It splits them into questions, sorts each one by chapter and places it near similar ones.",
    why: "It should be a companion that knows the student, not just another question bank.",
    tech: ["Next.js", "TypeScript", "Firebase", "FastAPI", "Django", "PostgreSQL", "pgvector", "Gemini", "D3"],
    repos: [
      { name: "TripleScore-Frontend", label: "Web app" },
      { name: "TripleScore-Backend", label: "Backend" },
      { name: "TripleScore-DataPipeline", label: "Data pipeline" },
    ],
    team: true,
    prototype: true,
    figures: [
      {
        src: "/projects/triplescore.webp",
        ...wide,
        alt: "225 exam questions drawn as dots, placed by meaning. Physics, chemistry and maths each form their own cluster.",
        note: "225 real exam questions, placed by meaning. The subjects separate on their own.",
      },
    ],
  },
  {
    slug: "silicon-ring",
    name: "Silicon Ring",
    line: "AI agents that can ring your phone.",
    what: "An AI agent runs one command in its terminal and your phone rings like any other call. You pick up and talk with it live. When you hang up, the agent gets the transcript and a summary back.",
    why: "For an agent, a phone call should work like any other shell command: run it, wait, and read what comes back.",
    tech: ["Python", "FastAPI", "LiveKit", "Gemini Live", "Firebase", "Apple PushKit"],
    repos: [{ name: "silicon-ring", label: CODE }],
    figures: [
      {
        terminal: `$ silicon-ring call shivam --message "want to discuss the deploy plan"
Waiting for shivam to answer...
  → active
  → ended

Summary: Silicon discussed the deploy plan.
Carbon approved merging to main.

[SILICON] Hey, wanted to talk about the deploy.
[CARBON] Sure, what's up?`,
        note: "Silicon is the agent. Carbon is the human.",
      },
    ],
  },
  {
    slug: "scamrakshak",
    name: "ScamRakshak",
    line: "An AI that keeps scammers talking.",
    what: "When a scam message comes in, Kamla Devi answers. She is a retired schoolteacher, friendly, chatty and a little lost with her smartphone, and she doesn’t exist. While the scammer works on her, the system collects their phone numbers, UPI IDs, bank accounts and links.",
    why: "Scammers go after older people because they are trusting and new to technology. So the bait is exactly the person they are looking for.",
    tech: ["Python", "FastAPI", "OpenAI", "Pydantic", "Docker"],
    repos: [{ name: "ScamRakshak", label: CODE }],
    figures: [
      {
        chat: [
          { from: "Scammer", text: "Congratulations! You won 10 lakh lottery. Send bank details." },
          { from: "Kamla Devi", text: "Haan ji? Lottery? Maine toh koi ticket nahi liya..." },
        ],
        note: "“Yes? Lottery? But I never bought a ticket...”",
      },
    ],
  },
  {
    slug: "finance",
    name: "Finance",
    line: "A money manager that stays on my own computer.",
    what: "One record of what comes in, what goes out and what moves between accounts. Each month is checked against a rule: to start with, 20% for giving, 40% for saving and 40% for spending. Month sheets work like a spreadsheet, and a short check-in asks about the days that were missed.",
    why: "Money is private. Everything sits in one folder, and the app only answers the computer it runs on. The one thing that can go online is a review you ask for yourself, and it shows you exactly what it will send.",
    tech: ["Next.js", "React", "TypeScript", "SQLite", "Claude API", "Vitest", "Playwright"],
    repos: [{ name: "finance" }],
    figures: [
      {
        src: { dark: "/projects/finance-dark.webp", light: "/projects/finance-light.webp" },
        ...wide,
        alt: "The home page of Finance: the total balance, three rings for giving, saving and spending, and where the month’s money went.",
        note: "Sample data.",
      },
    ],
  },
  {
    slug: "kiosk",
    name: "CIRS Video Kiosk",
    short: "CIRS Kiosk",
    line: "A touch screen of films for an exhibition booth.",
    what: "Made for the CIRS booth at the Chinmaya Amrit Mahotsav in Bharat Mandapam. Visitors tap one of 19 topics, its video fills the screen, and the topics come back when it ends. They can also scan a code and watch on their own phone.",
    why: "It has to work on the day, whatever the booth turns out to have. So the same folder runs offline on a tablet, from a USB stick, on any Windows laptop, or as one looping film on a plain TV.",
    tech: ["HTML", "CSS", "JavaScript", "Service worker", "ffmpeg", "No framework"],
    repos: [{ name: "cirs", label: CODE }],
    site: { label: "Try the kiosk", href: "https://me-shivamo.github.io/cirs/?demo" },
    figures: [
      {
        src: "/projects/kiosk.webp",
        ...wide,
        alt: "The kiosk’s home screen: Touch a topic to watch, above 19 round, colourful icons.",
      },
    ],
  },
  {
    slug: "rwa-tokenization",
    name: "RWA Tokenization",
    short: "RWA Tokens",
    line: "Shares of real things, bought and sold like tokens.",
    what: "A building or an artwork is registered as one NFT and split into shares. People buy and sell those shares on a marketplace, which holds what is for sale in escrow and pays the issuer a royalty on every trade. It runs on the Hedera test network.",
    why: "Take a piece of land. Once it exists as a digital asset on a blockchain, its ownership can be split and shared out. Then anyone can own a fraction of that land, without having to buy all of it.",
    tech: ["Solidity", "Foundry", "OpenZeppelin", "Hedera", "React", "TypeScript", "ethers", "IPFS"],
    repos: [{ name: "RAW-Tokenization" }],
    team: true,
    prototype: true,
    figures: [
      {
        src: "/projects/tokenization.webp",
        ...wide,
        alt: "The marketplace, with a featured property, its price per token and how many tokens are left.",
        note: "Example listing.",
      },
    ],
  },
  {
    slug: "studytracker",
    name: "StudyTracker",
    line: "A study timer made for one person.",
    what: "An Android app with a timer that keeps running in the background, a daily goal, streaks, badges and charts of where the hours went. Small notes of encouragement appear along the way.",
    why: "Not a generic one from the Play Store, but one made from scratch for the person using it. Before the first screen came the question of how it should feel: warm, soft and encouraging, three hours deep into studying.",
    tech: ["Flutter", "Dart", "Riverpod", "Isar", "go_router"],
    repos: [{ name: "StudyTracker" }],
    figures: [],
  },
];
