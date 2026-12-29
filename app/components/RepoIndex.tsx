import { SINCE, type Repo } from "../lib/github";
import FlyButton from "./FlyButton";
import styles from "./RepoIndex.module.css";

const TRACK_LENGTH = 60; // characters
const LABEL_LENGTH = 4;

const shortMonth = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

function lifespan({ created, pushed }: Repo) {
  const from = monthFormat.format(Date.parse(created));
  const to = monthFormat.format(Date.parse(pushed));
  if (from === to) return from;
  const sameYear = created.slice(0, 4) === pushed.slice(0, 4);
  return `${sameYear ? from.slice(0, -5) : from} – ${to}`;
}

export default function RepoIndex({ repos }: { repos: Repo[] }) {
  const own = repos.filter(repo => !repo.fork);
  const forks = repos.filter(repo => repo.fork);

  // One time axis for all rows, from the first month to the current one.
  const [firstYear, firstMonth] = SINCE.split("-").map(Number);
  const newest = own.map(repo => repo.pushed).reduce((a, b) => (a > b ? a : b), SINCE);
  const months = (Number(newest.slice(0, 4)) - firstYear) * 12 + Number(newest.slice(5, 7)) - firstMonth + 1;
  const monthStart = (i: number) => Date.UTC(firstYear, firstMonth - 1 + i);
  // Skip months where there is no room to name them all.
  const step = Math.ceil((months * LABEL_LENGTH) / TRACK_LENGTH);
  const axis = Array.from({ length: Math.ceil(months / step) }, (_, i) => i * step);
  const position = (day: string) => {
    const from = monthStart(0), to = monthStart(months);
    const at = Math.floor(((Date.parse(day) - from) / (to - from)) * TRACK_LENGTH);
    return Math.min(TRACK_LENGTH - 1, Math.max(0, at));
  };

  return (
    <section id="repositories" className={styles.section}>
      <h2>Repositories</h2>
      <div className={styles.axis} aria-hidden="true">
        <div>
          {axis.map(i => (
            <span key={i} style={{ left: `${(i / months) * 100}%` }}>{shortMonth.format(monthStart(i))}</span>
          ))}
        </div>
      </div>
      <ul className={styles.list}>
        {own.map(repo => {
          const from = position(repo.created);
          const length = Math.max(1, position(repo.pushed) - from + 1);
          return (
            <li key={repo.name}>
              <div className={styles.about}>
                <h3>
                  {repo.url
                    ? <a href={repo.url} target="_blank" rel="noopener noreferrer">{repo.name}</a>
                    : repo.name}
                </h3>
                {repo.description && <p>{repo.description}</p>}
              </div>
              <div className={styles.life}>
                <div className={styles.track} aria-hidden="true">
                  {"·".repeat(from)}
                  <b>{"#".repeat(length)}</b>
                  {"·".repeat(Math.max(0, TRACK_LENGTH - from - length))}
                </div>
                <p className={styles.facts}>
                  <span>{lifespan(repo)}</span>
                  {repo.language && <span>{repo.language}</span>}
                  {!repo.url && <span>Private</span>}
                  {repo.team && <span>Team project</span>}
                  {repo.stars > 0 && <span>{repo.stars} {repo.stars === 1 ? "star" : "stars"}</span>}
                  <FlyButton repo={repo.name} />
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      {forks.length > 0 && (
        <p className={styles.forks}>
          Forks of other people’s work:{" "}
          {forks.map((repo, i) => (
            <span key={repo.name}>
              {i > 0 && ", "}
              <a href={repo.url ?? undefined} target="_blank" rel="noopener noreferrer">{repo.name}</a>
            </span>
          ))}
        </p>
      )}
    </section>
  );
}
