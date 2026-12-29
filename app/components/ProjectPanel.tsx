"use client";

import { memo, useState } from "react";
import type { Figure } from "../data/projects";
import type { DatedProject } from "../lib/projects";
import Shot from "./Shot";
import styles from "./ProjectPanel.module.css";

const monthFormat = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

function lifespan(created: string, pushed: string) {
  const from = monthFormat.format(Date.parse(created));
  const to = monthFormat.format(Date.parse(pushed));
  if (from === to) return from;
  const sameYear = created.slice(0, 4) === pushed.slice(0, 4);
  return `${sameYear ? from.slice(0, -5) : from} – ${to}`;
}

function Exhibit({ figure, shown, from }: { figure: Figure; shown: boolean; from: number }) {
  return (
    <figure className={styles.exhibit} data-shown={shown || undefined}>
      {/* The first child is what the beacon throws its light at. */}
      {"src" in figure && <Shot picture={figure} shown={shown} from={from} />}
      {"terminal" in figure && <pre className={styles.terminal}>{figure.terminal}</pre>}
      {"chat" in figure && (
        <dl className={styles.chat}>
          {figure.chat.map(({ from: sender, text }) => (
            <div key={text}>
              <dt>{sender}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      )}
      {figure.note && <figcaption>{figure.note}</figcaption>}
    </figure>
  );
}

/**
 * How much of a project fits on the screen: all of it, the pictures and one
 * part of the text, or only one thing at a time.
 */
export type Room = "all" | "part" | "one";

const PARTS = [
  { id: "look", label: "Pictures" },
  { id: "what", label: "What it is" },
  { id: "why", label: "The idea" },
  { id: "tech", label: "Built with" },
] as const;
type Part = (typeof PARTS)[number]["id"];

interface ProjectPanelProps {
  project: DatedProject;
  id: string;
  /** The tab that opens it. */
  labelledBy: string;
  active: boolean;
  /** Whether to load the pictures yet. */
  loaded: boolean;
  room: Room;
  /** When the camera arrives, in `performance.now()` time. */
  arrival: number;
}

function ProjectPanel({ project, id, labelledBy, active, loaded, room, arrival }: ProjectPanelProps) {
  const { name, line, what, why, tech, site, sources, team, prototype, created, pushed, figures } = project;
  const links = [...(site ? [site] : []), ...sources];
  const [picture, setPicture] = useState(0);
  const [chosen, setChosen] = useState<Part>("look");

  const parts = PARTS.filter(({ id }) =>
    id === "look" ? room === "one" && figures.length > 0 : id !== "why" || why);
  const part = parts.some(({ id }) => id === chosen) ? chosen : parts[0].id;
  const visible = (id: Part) => room === "all" || id === part || undefined;
  const figure = figures[picture];
  const aspect = figure && "src" in figure ? figure.width / figure.height : undefined;
  const looking = room !== "one" || part === "look";

  return (
    <div
      id={id}
      role="tabpanel"
      aria-labelledby={labelledBy}
      className={styles.panel}
      data-active={active || undefined}
      data-room={room}
      data-plain={figures.length === 0 || undefined}
    >
      <div className={styles.text} data-solid>
        <header>
          <h3>{name}</h3>
          <p className={styles.line}>{line}</p>
          <p className={styles.facts}>
            {links.map(({ label, href }) => (
              <a key={href} href={href} target="_blank" rel="noopener noreferrer">{label}</a>
            ))}
            {created && pushed && <span>{lifespan(created, pushed)}</span>}
            {prototype && <span>Prototype</span>}
            {team && <span>Team project</span>}
            {sources.length === 0 && <span>Private code</span>}
          </p>
        </header>
        {room !== "all" && (
          <div className={styles.choices} role="group" aria-label={`About ${name}`}>
            {parts.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={id === part} onClick={() => setChosen(id)}>{label}</button>
            ))}
          </div>
        )}
        <div className={styles.parts}>
          <div data-visible={visible("what")}><p>{what}</p></div>
          {why && (
            <div data-visible={visible("why")}>
              <h4>The idea</h4>
              <p>{why}</p>
            </div>
          )}
          <div data-visible={visible("tech")}>
            <h4>Built with</h4>
            <p>{tech.join(", ")}</p>
          </div>
        </div>
      </div>
      {figures.length > 0 && (
        <div
          className={styles.slot}
          style={aspect ? { "--aspect": aspect } as React.CSSProperties : undefined}
          data-slot
          data-looking={looking || undefined}
        >
          {loaded && figures.map((figure, i) => (
            <Exhibit key={i} figure={figure} shown={active && looking && i === picture} from={arrival} />
          ))}
          {figures.length > 1 && (
            <div className={styles.choices} role="group" aria-label={`Pictures of ${name}`}>
              {figures.map((figure, i) => (
                <button key={i} type="button" aria-pressed={i === picture} onClick={() => setPicture(i)}>
                  {("label" in figure && figure.label) || i + 1}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Only two of them change when another project opens.
export default memo(ProjectPanel);
