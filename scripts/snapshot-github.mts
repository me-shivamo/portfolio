// Refreshes the saved GitHub data: npm run snapshot
//
// - github-snapshot.json is what the page falls back to when GitHub is down.
// - private-repos.json holds the private repositories to show. They are read
//   with the GitHub CLI's login, so the site itself never needs a token.
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { GITHUB_USER, getGitHubData, toRepo, type ApiRepo } from "../app/lib/github.ts";

// Only these are published. A new private repository stays off the page until
// it is added here.
const PRIVATE_REPOS: { repo: string; description?: string }[] = [
  { repo: `${GITHUB_USER}/finance` },
  { repo: `${GITHUB_USER}/StudyTracker` },
  { repo: `${GITHUB_USER}/RAW-Tokenization` },
  { repo: `${GITHUB_USER}/ment-launchpad-social` },
  // Team projects that other accounts own.
  { repo: "s-intelligence-ai/Silver-Intelligence", description: "The main web app" },
  { repo: "Shashank3366999/ekatmya-yatra" },
];

const save = (name: string, data: unknown) =>
  writeFile(new URL(`../app/data/${name}`, import.meta.url), JSON.stringify(data, null, 1) + "\n");

const data = await getGitHubData();
await save("github-snapshot.json", data);

const repos = PRIVATE_REPOS.map(({ repo, description }) => {
  const answer = execFileSync("gh", ["api", `repos/${repo}`], { encoding: "utf8" });
  const details = toRepo(JSON.parse(answer) as ApiRepo);
  return { ...details, description: description ?? details.description };
});
await save("private-repos.json", repos.filter(repo => !repo.url));

console.log(`Saved ${data.counts.length} days, ${data.repos.length} public and ${repos.length} private repositories.`);
