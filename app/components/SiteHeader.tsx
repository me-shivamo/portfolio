"use client";

import { useEffect, useRef } from "react";
import ThemeToggle from "./ThemeToggle";
import styles from "./SiteHeader.module.css";

/** The name shows up once the big one of the opening screen is gone. */
export default function SiteHeader() {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const update = () =>
      ref.current?.toggleAttribute("data-scrolled", window.scrollY > window.innerHeight * 0.6);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return (
    <header ref={ref} className={styles.header}>
      <a href="#top">Shivam</a>
      <ThemeToggle />
    </header>
  );
}
