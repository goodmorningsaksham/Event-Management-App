import styles from "./Navigation.module.css";
import Link from "next/link";

export default function Navigation() {
  return (
    <header className={styles.header}>
      <nav className={styles.nav} aria-label="Main navigation">
        <Link href="/" className={styles.logo} aria-label="Astronomy Society Home">
          <span className={styles.logoMark}>⊙</span>
          <span className={styles.logoText}>Meridian</span>
        </Link>

        <ul className={styles.links} role="list">
          <li><Link href="/events" className={styles.link}>Events</Link></li>
          <li><Link href="/about" className={styles.link}>About</Link></li>
          <li><Link href="/contact" className={styles.link}>Contact</Link></li>
        </ul>

        <div className={styles.actions}>
          <Link href="/login" className="btn btn--ghost btn--sm">Sign in</Link>
          <Link href="/signup" className="btn btn--primary btn--sm">Join</Link>
        </div>
      </nav>
    </header>
  );
}
