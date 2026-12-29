import AsciiPortrait from "./AsciiPortrait";
import ThemeToggle from "./ThemeToggle";
import styles from "./Hero.module.css";

const LINKS = [
  { label: "GitHub", href: "https://github.com" },
  { label: "LinkedIn", href: "https://linkedin.com" },
  { label: "Contact", href: "mailto:shivambhawsar.next@gmail.com" },
];

export default function Hero() {
  return (
    <main className={styles.hero}>
      <ThemeToggle />

      <div className={styles.text}>
        <h1>
          <span className={styles.greeting}>Hi, I’m</span>
          <span className={styles.name}>Shivam</span>
        </h1>
        <p className={styles.tagline}>Designer, developer and builder.</p>
        <nav className={styles.links} aria-label="Profiles and contact">
          {LINKS.map(({ label, href }) => (
            <a
              key={label}
              href={href}
              {...(href.startsWith("http") && { target: "_blank", rel: "noopener noreferrer" })}
            >
              {label}
            </a>
          ))}
        </nav>
      </div>

      <AsciiPortrait
        imageSrc="/me-cutout.webp"
        alt="Portrait of Shivam drawn in ASCII characters"
      />
    </main>
  );
}
