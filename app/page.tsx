import Hero from "./components/Hero";
import Landscape from "./components/Landscape";
import SiteHeader from "./components/SiteHeader";
import snapshot from "./data/github-snapshot.json";
import privateRepos from "./data/private-repos.json";
import { getGitHubData, mergeRepos } from "./lib/github";
import { joinProjects } from "./lib/projects";

export default async function Home() {
  const { start, counts, repos } = await getGitHubData(snapshot);
  return (
    <>
      <SiteHeader />
      <main style={{ flexShrink: 0 }}>
        <Landscape start={start} counts={counts} projects={joinProjects(mergeRepos(repos, privateRepos))}>
          <Hero />
        </Landscape>
      </main>
    </>
  );
}
