"use client";

import { FLY_EVENT } from "./Landscape";
import styles from "./RepoIndex.module.css";

export default function FlyButton({ repo }: { repo: string }) {
  return (
    <button
      type="button"
      className={styles.fly}
      onClick={() => window.dispatchEvent(new CustomEvent(FLY_EVENT, { detail: repo }))}
      aria-label={`Fly to the beacon of ${repo}`}
    >
      Fly there
    </button>
  );
}
