import type { Figure } from "../data/projects";
import type { Repo } from "../lib/github";
import type { DatedProject } from "../lib/projects";
import Shot from "./Shot";
import styles from "./Projects.module.css";

const monthFormat = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

function lifespan(created: string, pushed: string) {
  const from = monthFormat.format(Date.parse(created));
  const to = monthFormat.format(Date.parse(pushed));
  if (from === to) return from;
  const sameYear = created.slice(0, 4) === pushed.slice(0, 4);
  return `${sameYear ? from.slice(0, -5) : from} – ${to}`;
}

function Exhibit({ figure }: { figure: Figure }) {
  return (
    <figure>
      {"src" in figure && <Shot picture={figure} />}
      {"terminal" in figure && <pre className={styles.terminal}>{figure.terminal}</pre>}
      {"chat" in figure && (
        <dl className={styles.chat}>
          {figure.chat.map(({ from, text }) => (
            <div key={text}>
              <dt>{from}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      )}
      {figure.note && <figcaption>{figure.note}</figcaption>}
    </figure>
  );
}

function ProjectStory({ project }: { project: DatedProject }) {
  const { slug, name, line, what, why, tech, site, sources, team, prototype, created, pushed, figures } = project;
  const links = [...(site ? [site] : []), ...sources];
  return (
    <article id={slug} className={styles.project} data-plain={figures.length === 0 || undefined}>
      <div className={styles.text}>
        <header>
          <h3>{name}</h3>
          <p className={styles.line}>{line}</p>
        </header>
        <div className={styles.body}>
          <p>{what}</p>
          {why && (
            <>
              <h4>The idea</h4>
              <p>{why}</p>
            </>
          )}
          <h4>Built with</h4>
          <p>{tech.join(", ")}</p>
          {links.length > 0 && (
            <ul className={styles.links}>
              {links.map(({ label, href }) => (
                <li key={href}>
                  <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`${label}: ${name}`}>{label}</a>
                </li>
              ))}
            </ul>
          )}
          <p className={styles.facts}>
            {created && pushed && <span>{lifespan(created, pushed)}</span>}
            {prototype && <span>Prototype</span>}
            {team && <span>Team project</span>}
            {sources.length === 0 && <span>Private code</span>}
          </p>
        </div>
      </div>
      {figures.length > 0 && (
        <div className={styles.figures}>
          {figures.map((figure, i) => <Exhibit key={i} figure={figure} />)}
        </div>
      )}
    </article>
  );
}

function RepoLinks({ repos }: { repos: Repo[] }) {
  return repos.map((repo, i) => (
    <span key={repo.name}>
      {i > 0 && ", "}
      <a href={repo.url!} target="_blank" rel="noopener noreferrer">{repo.name}</a>
    </span>
  ));
}

interface ProjectsProps {
  projects: DatedProject[];
  /** Public repositories that are not part of a project. */
  others: Repo[];
}

export default function Projects({ projects, others }: ProjectsProps) {
  const own = others.filter(repo => !repo.fork);
  const forks = others.filter(repo => repo.fork);
  return (
    <section id="projects" className={styles.section}>
      <h2>Projects</h2>
      <ul className={styles.index}>
        {projects.map(({ slug, name }) => (
          <li key={slug}><a href={`#${slug}`}>{name}</a></li>
        ))}
      </ul>
      {projects.map(project => <ProjectStory key={project.slug} project={project} />)}
      <div className={styles.others}>
        {own.length > 0 && <p>Also on GitHub: <RepoLinks repos={own} /></p>}
        {forks.length > 0 && <p>Forks of other people’s work: <RepoLinks repos={forks} /></p>}
      </div>
    </section>
  );
}
