import Hero from "./components/Hero";
import Landscape from "./components/Landscape";
import RepoIndex from "./components/RepoIndex";
import SiteHeader from "./components/SiteHeader";
import snapshot from "./data/github-snapshot.json";
import privateRepos from "./data/private-repos.json";
import { getGitHubData, mergeRepos } from "./lib/github";

export default async function Home() {
  const live = await getGitHubData(snapshot);
  const data = { ...live, repos: mergeRepos(live.repos, privateRepos) };
  return (
    <>
      <SiteHeader />
      <main style={{ flexShrink: 0 }}>
        <Landscape data={data}>
          <Hero />
        </Landscape>
        <RepoIndex repos={data.repos} />
      </main>
    </>
  );
}
