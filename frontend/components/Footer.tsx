import Link from "next/link";
import { Compass, Sparkles, MapPin } from "lucide-react";
import styles from "./Footer.module.css";

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className="container">
        <div className={styles.grid}>
          {/* Brand Info */}
          <div className={styles.brandCol}>
            <div className={styles.brandLogo}>
              <Compass className={styles.icon} />
              <span className={`font-display ${styles.name}`}>PARALLAX</span>
            </div>
            <p className={styles.description}>
              The premier observation & astrophysics platform for Thapar Institute. Curating dark-sky expeditions, solar observations, and academic symposiums.
            </p>
            <div className={styles.coordinates}>
              <MapPin size={14} className={styles.pin} />
              <span className="font-mono">30.3544° N, 76.3629° E • Patiala, Punjab</span>
            </div>
          </div>

          {/* Directory Links */}
          <div className={styles.linkGroup}>
            <h4 className={styles.groupHeading}>Program</h4>
            <ul className={styles.links}>
              <li><Link href="/events?category=observation">Deep-Sky Observations</Link></li>
              <li><Link href="/events?category=talk">Astrophysics Colloquiums</Link></li>
              <li><Link href="/events?category=workshop">Telescope Workshops</Link></li>
              <li><Link href="/events?category=trip">Dark-Sky Expeditions</Link></li>
            </ul>
          </div>

          <div className={styles.linkGroup}>
            <h4 className={styles.groupHeading}>Society</h4>
            <ul className={styles.links}>
              <li><Link href="/about">Charter & Heritage</Link></li>
              <li><Link href="/observatory">Equipment & Optics</Link></li>
              <li><Link href="/contact">Council Officers</Link></li>
              <li><Link href="/admin">Staff & Scanner Portal</Link></li>
            </ul>
          </div>

          <div className={styles.linkGroup}>
            <h4 className={styles.groupHeading}>Identity & Access</h4>
            <div className={styles.domainNotice}>
              <span className="badge-tag badge-active font-mono">@thapar.edu Only</span>
              <p className={styles.domainText}>
                Registration is cryptographically bound to institutional student & faculty credentials.
              </p>
            </div>
          </div>
        </div>

        <div className={styles.bottomBar}>
          <p className="font-mono text-xs" style={{ color: "var(--text-tertiary)" }}>
            © {new Date().getFullYear()} Thapar Astronomy Society. All rights reserved.
          </p>
          <div className={styles.legalLinks}>
            <Link href="/privacy" className={styles.legalLink}>Security & RLS Model</Link>
            <span className={styles.dot}>•</span>
            <Link href="/terms" className={styles.legalLink}>Constitution</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
