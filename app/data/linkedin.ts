// What the LinkedIn profile says, as of 29 December 2026. LinkedIn has no
// public API for it, so this is kept by hand. Roles without a description there
// have none here either.

export const LINKEDIN_PROFILE = "https://www.linkedin.com/in/me-shivamo/";

export interface Post {
  /** The last part of its address on LinkedIn. */
  urn: string;
  title: string;
  date: string; // YYYY-MM-DD
  reactions: number;
  /** The slug of the role it is about. */
  about?: string;
}

export interface Role {
  /** The anchor on the page, after "linkedin-". */
  slug: string;
  /** For the row of names at the bottom of the screen. */
  short: string;
  title: string;
  org: string;
  /** First and last month, or no last month while it goes on. */
  from: string; // YYYY-MM
  to?: string;
  facts: string[];
  text?: string;
  quote?: { text: string; from: string };
}

/** Newest first. */
export const roles: Role[] = [
  {
    slug: "ztal",
    short: "Ztal",
    title: "Agentic AI developer",
    org: "Ztal",
    from: "2025-10",
    to: "2026-01",
    facts: ["Internship", "Chennai"],
  },
  {
    slug: "neurons",
    short: "Neurons School",
    title: "Co-founder",
    org: "Neurons School",
    from: "2023-03",
    to: "2025-04",
    facts: ["Indore"],
    text: "With the team, I ran a three-day deep learning bootcamp at IPS Academy in Indore, from the first lines of Python to computer vision. The students handed in more than 50 projects.",
  },
  {
    slug: "teacheron",
    short: "TeacherOn",
    title: "Data science freelancer and tutor",
    org: "TeacherOn.com",
    from: "2022-10",
    to: "2025-02",
    facts: ["Freelance", "Remote"],
    text: "I led client projects in machine learning and data science, and helped students build their own in computer vision and natural language processing.",
    quote: {
      text: "He simplifies complex concepts, making learning engaging and practical.",
      from: "Dannana Adithya Vara Kumar, client",
    },
  },
  {
    slug: "peninsular",
    short: "Peninsular Research",
    title: "AI payload engineer",
    org: "Peninsular Research Operation",
    from: "2023-09",
    to: "2024-09",
    facts: ["Remote"],
    text: "I built the pipelines that find features in images from satellites in low Earth orbit, from cleaning the images to training and running the models. Researchers from IIT Madras and scientists from ISRO helped fit the results to real missions.",
  },
  {
    slug: "no-borders",
    short: "NO BORDERS",
    title: "AI intern",
    org: "NO BORDERS Corporation",
    from: "2023-04",
    to: "2023-05",
    facts: ["Internship", "Indore"],
    text: "I worked on natural language processing with FastAPI and Flask, and met reinforcement learning for the first time while building a game in Unity.",
  },
  {
    slug: "robotronix",
    short: "ROBOTRONiX",
    title: "Machine learning engineer",
    org: "ROBOTRONiX INDIA",
    from: "2021-09",
    to: "2022-04",
    facts: ["Internship"],
  },
  {
    slug: "datacode",
    short: "Datacode",
    title: "Crew member",
    org: "Datacode.in",
    from: "2022-11",
    facts: ["Volunteer"],
    text: "I help run this developer community in Indore and its hackathon, Wittyhacks. I was a technical lead there, and explained the problem statements to everyone taking part.",
  },
];

/** The profile gives no dates for it, so it is the star all others turn around. */
export const degree = {
  slug: "iit-madras",
  short: "IIT Madras",
  title: "Data science and artificial intelligence",
  org: "IIT Madras",
  facts: ["Bachelor’s degree"],
  text: "At DataHacks, the institute’s hackathon, I came third on my own with a project that optimises traffic lights. The next time I came first with a team, with a model that recognises what people are doing in real time.",
};

/** Own posts, without job ads and reposts of others. Oldest first. */
export const posts: Post[] = [
  { urn: "activity:6987479425743237120", title: "Third place at DataHacks, on my own", date: "2022-10-16", reactions: 112, about: "iit-madras" },
  { urn: "activity:7043953569896529921", title: "First place at DataHacks 2.0", date: "2023-03-21", reactions: 65, about: "iit-madras" },
  { urn: "ugcPost:7070461784326832128", title: "Thank you, Wittyhacks 3.0", date: "2023-06-02", reactions: 21, about: "datacode" },
  { urn: "activity:7170938647360233473", title: "The AI workshop or the exam?", date: "2024-03-06", reactions: 149, about: "datacode" },
  { urn: "activity:7176093563884060672", title: "Wittyhacks is more than a hackathon", date: "2024-03-20", reactions: 700, about: "datacode" },
  { urn: "activity:7223107397949509632", title: "From zero to a deep learning project in three days", date: "2024-07-27", reactions: 322, about: "neurons" },
  { urn: "activity:7383232795571159040", title: "From spreadsheets to an automated system", date: "2025-10-12", reactions: 22 },
  { urn: "activity:7436037827135438848", title: "Can you really ship an app in 12 hours?", date: "2026-03-07", reactions: 10 },
  { urn: "activity:7436614276083130368", title: "I was using AI agents all wrong", date: "2026-03-09", reactions: 10 },
  { urn: "activity:7441160020441858048", title: "A four-week roadmap, done in 19 minutes", date: "2026-03-21", reactions: 13 },
  { urn: "activity:7460109430722904064", title: "Your personal brand is basically RAG", date: "2026-05-12", reactions: 15 },
  { urn: "activity:7460207166046511106", title: "We sent a song instead of a cold message", date: "2026-05-13", reactions: 10 },
];
