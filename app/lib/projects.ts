import { projects, type Project } from "../data/projects";
import type { Repo } from "./github";

export interface DatedProject extends Project {
  /** First day and last push, over all its repositories. */
  created?: string;
  pushed?: string;
  /** Where the code is public. */
  sources: { label: string; href: string }[];
}

/** Put the stories and the facts from GitHub together. */
export function joinProjects(repos: Repo[]): DatedProject[] {
  const byName = new Map(repos.map(repo => [repo.name, repo]));
  return projects.map(project => {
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
}
