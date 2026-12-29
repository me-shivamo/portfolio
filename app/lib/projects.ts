import { projects, type Project } from "../data/projects";
import type { Repo } from "./github";

/** A point in time that gets a beacon in the landscape. */
export interface Milestone {
  name: string;
  /** What it is, for projects that have a story on this page. */
  line?: string;
  href: string;
  created: string;
}

export interface DatedProject extends Project {
  /** First day and last push, over all its repositories. */
  created?: string;
  pushed?: string;
  /** Where the code is public. */
  sources: { label: string; href: string }[];
}

/** Put the stories and the facts from GitHub together. */
export function joinProjects(repos: Repo[]) {
  const byName = new Map(repos.map(repo => [repo.name, repo]));
  const dated: DatedProject[] = projects.map(project => {
    const own = project.repos.flatMap(({ name }) => byName.get(name) ?? []);
    return {
      ...project,
      created: own.map(repo => repo.created).sort()[0],
      pushed: own.map(repo => repo.pushed).sort().at(-1),
      sources: project.repos.flatMap(({ name, label }) => {
        const href = byName.get(name)?.url;
        return label && href ? [{ label, href }] : [];
      }),
    };
  });

  const told = new Set(projects.flatMap(project => project.repos.map(({ name }) => name)));
  const others = repos.filter(repo => !told.has(repo.name) && repo.url);

  const milestones: Milestone[] = [
    ...dated.flatMap(({ name, line, slug, created }) =>
      created ? [{ name, line, href: `#${slug}`, created }] : []),
    ...others.filter(repo => !repo.fork).map(({ name, url, created }) => ({ name, href: url!, created })),
  ].sort((a, b) => a.created.localeCompare(b.created));

  return { projects: dated, others, milestones };
}
