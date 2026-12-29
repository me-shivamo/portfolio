import { useEffect, useRef } from "react";
import styles from "./Dock.module.css";

export interface Stop {
  /** The anchor on the page, and part of the ids of its tab and panel. */
  id: string;
  label: string;
}

/** What ties a panel to its tab in the dock. */
export const panelProps = ({ id }: Stop) => ({
  id: `panel-${id}`,
  role: "tabpanel",
  "aria-labelledby": `tab-${id}`,
});

interface DockProps {
  label: string;
  stops: Stop[];
  stop: number;
  go: (index: number) => void;
  /** Called when a visitor is likely to open one. */
  want?: (index: number) => void;
}

/** The row of names at the bottom of the screen. */
export default function Dock({ label, stops, stop, go, want }: DockProps) {
  const tabsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tabs = tabsRef.current!;
    const tab = tabs.children[stop] as HTMLElement;
    if (tabs.contains(document.activeElement)) tab.focus({ preventScroll: true });
    tabs.scrollLeft = tab.offsetLeft + tab.offsetWidth / 2 - tabs.clientWidth / 2;
  }, [stop]);

  return (
    <div className={styles.dock} data-dock>
      <button type="button" aria-label="Previous" disabled={stop === 0} onClick={() => go(stop - 1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      </button>
      <div ref={tabsRef} className={styles.tabs} role="tablist" aria-label={label}>
        {stops.map(({ id, label }, i) => (
          <button
            key={id}
            id={`tab-${id}`}
            type="button"
            role="tab"
            aria-selected={i === stop}
            aria-controls={`panel-${id}`}
            tabIndex={i === stop ? 0 : -1}
            onClick={() => go(i)}
            onPointerEnter={want && (() => want(i))}
          >
            {label}
          </button>
        ))}
      </div>
      <button type="button" aria-label="Next" disabled={stop === stops.length - 1} onClick={() => go(stop + 1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
      </button>
    </div>
  );
}
