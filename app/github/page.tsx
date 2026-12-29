import type { Metadata } from "next";
import Link from "next/link";
import Landscape from "../components/Landscape";
import RepoIndex from "../components/RepoIndex";
import ThemeToggle from "../components/ThemeToggle";
import snapshot from "../data/github-snapshot.json";
import privateRepos from "../data/private-repos.json";
import { getGitHubData, mergeRepos } from "../lib/github";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "GitHub — Shivam",
  description: "Shivam’s GitHub history as a landscape of characters you can fly through.",
};

export default async function GitHubPage() {
  const live = await getGitHubData(snapshot);
  const data = { ...live, repos: mergeRepos(live.repos, privateRepos) };
  return (
    <>
      <header className={styles.header}>
        <Link href="/">Shivam</Link>
        <ThemeToggle />
      </header>
      <main className={styles.main}>
        <Landscape data={data} />
        <RepoIndex repos={data.repos} />
      </main>
    </>
  );
}
