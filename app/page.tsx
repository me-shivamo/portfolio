import Hero from "./components/Hero";
import Landscape from "./components/Landscape";
import Projects from "./components/Projects";
import SiteHeader from "./components/SiteHeader";
import snapshot from "./data/github-snapshot.json";
import privateRepos from "./data/private-repos.json";
import { getGitHubData, mergeRepos } from "./lib/github";
import { joinProjects } from "./lib/projects";

export default async function Home() {
  const { start, counts, repos } = await getGitHubData(snapshot);
  const { projects, others, milestones } = joinProjects(mergeRepos(repos, privateRepos));
  return (
    <>
      <SiteHeader />
      <main style={{ flexShrink: 0 }}>
        <Landscape start={start} counts={counts} milestones={milestones}>
          <Hero />
        </Landscape>
        <Projects projects={projects} others={others} />
      </main>
    </>
  );
}
