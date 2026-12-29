// Live data comes from what GitHub shows to everyone: no token is used, so a
// private repository can never slip onto the page by itself. The private ones
// on it are listed by hand in scripts/snapshot-github.mts. The contribution calendar has no public API, so it is
// read from the same HTML fragment that the GitHub profile page loads.

export const GITHUB_USER = "me-shivamo";
export const GITHUB_PROFILE = `https://github.com/${GITHUB_USER}`;

/** Where the story starts. Nothing from before this day is loaded or shown. */
export const SINCE = "2025-10-01";

export const DAY_MS = 86_400_000;
const REVALIDATE_SECONDS = 6 * 60 * 60;

export interface Repo {
  name: string;
  /** Null for private repositories, which visitors cannot open. */
  url: string | null;
  description: string | null;
  language: string | null;
  stars: number;
  fork: boolean;
  /** Owned by another account, so not the work of one person. */
  team: boolean;
  created: string; // YYYY-MM-DD
  pushed: string;
}

export interface GitHubData {
  /** The Sunday that `counts` starts on: the one before SINCE, or SINCE itself. */
  start: string;
  /** Contributions per day, up to today. */
  counts: number[];
  /** Newest first. */
  repos: Repo[];
}

export interface ApiRepo {
  name: string;
  owner: { login: string };
  html_url: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  fork: boolean;
  private: boolean;
  size: number;
  created_at: string;
  pushed_at: string;
}

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

async function get(url: string) {
  const response = await fetch(url, {
    next: { revalidate: REVALIDATE_SECONDS },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
}

function parseCalendar(html: string) {
  const labels = new Map<string, string>();
  for (const [, id, label] of html.matchAll(/<tool-tip[^>]*\bfor="([^"]+)"[^>]*>([^<]*)/g)) {
    labels.set(id, label);
  }
  const days = new Map<string, number>();
  for (const [cell] of html.matchAll(/<td[^>]*\bdata-date="[^>]*>/g)) {
    const date = cell.match(/data-date="([^"]+)"/)![1];
    const label = labels.get(cell.match(/\bid="([^"]+)"/)?.[1] ?? "");
    const count = label?.match(/^([\d,]+|No) contribution/)?.[1];
    if (!count) throw new Error("GitHub changed the markup of its contribution calendar");
    days.set(date, count === "No" ? 0 : Number(count.replaceAll(",", "")));
  }
  if (days.size < 28) throw new Error("GitHub returned an empty contribution calendar");
  return days;
}

async function fetchCalendar(): Promise<Pick<GitHubData, "start" | "counts">> {
  const today = isoDay(Date.now());
  const firstYear = Number(SINCE.slice(0, 4));
  const years = Array.from(
    { length: Number(today.slice(0, 4)) - firstYear + 1 },
    (_, i) => firstYear + i,
  );
  const calendars = await Promise.all(
    years.map(async year => {
      const url = `https://github.com/users/${GITHUB_USER}/contributions?from=${year}-01-01&to=${year}-12-31`;
      return parseCalendar(await (await get(url)).text());
    }),
  );
  const days = new Map(calendars.flatMap(calendar => [...calendar]));

  const first = Date.parse(SINCE);
  const start = first - new Date(first).getUTCDay() * DAY_MS;
  const counts: number[] = [];
  for (let day = start; day <= Date.parse(today); day += DAY_MS) {
    counts.push(day < first ? 0 : days.get(isoDay(day)) ?? 0);
  }
  return { start: isoDay(start), counts };
}

async function fetchRepos(): Promise<Repo[]> {
  const url = `https://api.github.com/users/${GITHUB_USER}/repos?per_page=100&sort=created`;
  const repos: ApiRepo[] = await (await get(url)).json();
  return repos
    .filter(repo => repo.size > 0 || repo.language) // the rest are empty placeholders
    .filter(repo => repo.created_at >= SINCE)
    .map(toRepo);
}

export function toRepo(repo: ApiRepo): Repo {
  return {
    name: repo.name,
    url: repo.private ? null : repo.html_url,
    description: repo.description?.trim() || null,
    language: repo.language,
    stars: repo.stargazers_count,
    fork: repo.fork,
    team: repo.owner.login !== GITHUB_USER,
    created: repo.created_at.slice(0, 10),
    pushed: repo.pushed_at.slice(0, 10),
  };
}

/** Newest first. A private repository that has since gone public is not repeated. */
export function mergeRepos(open: Repo[], closed: Repo[]) {
  const names = new Set(open.map(repo => repo.name));
  return [...open, ...closed.filter(repo => !names.has(repo.name))]
    .sort((a, b) => b.created.localeCompare(a.created));
}

/** Live data; each half falls back to the snapshot when GitHub cannot be read. */
export async function getGitHubData(snapshot?: GitHubData): Promise<GitHubData> {
  const orSnapshot = (error: unknown) => {
    if (!snapshot) throw error;
    console.error("Using the GitHub snapshot:", error);
    return snapshot;
  };
  const [calendar, repos] = await Promise.all([
    fetchCalendar().catch(orSnapshot),
    fetchRepos().catch(error => orSnapshot(error).repos),
  ]);
  return { start: calendar.start, counts: calendar.counts, repos };
}
