import type { Metadata } from "next";
import Navigation from "@/components/Navigation";
import styles from "./page.module.css";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Astronomy Society — Events & Stargazing",
  description:
    "Explore and register for astronomy society events. Talks, observations, workshops, and more. Join thousands of stargazers at your college.",
};

export default function HomePage() {
  return (
    <>
      <Navigation />
      <main>
        {/* ── Hero ───────────────────────────────────────────────────────── */}
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroGlow} aria-hidden="true" />
          <div className={styles.heroContent}>
            <div className={styles.heroBadge}>
              <span className="badge badge--accent">Registration Open</span>
              <span className={styles.heroBadgeText}>Winter Observation Night 2026</span>
            </div>

            <h1 id="hero-title" className={`${styles.heroTitle} text-display`}>
              Look up.<br />
              <em>Show up.</em>
            </h1>

            <p className={styles.heroSubtitle}>
              The astronomy society&apos;s official event platform. Talks, stargazing
              sessions, workshops — all in one place. Secure your seat before
              they&apos;re gone.
            </p>

            <div className={styles.heroCta}>
              <Link href="/events" className="btn btn--primary btn--lg">
                Browse Events
              </Link>
              <Link href="/about" className="btn btn--secondary btn--lg">
                About the Society
              </Link>
            </div>

            <div className={styles.heroStats} aria-label="Society statistics">
              <div className={styles.heroStat}>
                <span className={styles.heroStatValue}>10K+</span>
                <span className={styles.heroStatLabel}>Members</span>
              </div>
              <div className={styles.heroStatDivider} aria-hidden="true" />
              <div className={styles.heroStat}>
                <span className={styles.heroStatValue}>200+</span>
                <span className={styles.heroStatLabel}>Events</span>
              </div>
              <div className={styles.heroStatDivider} aria-hidden="true" />
              <div className={styles.heroStat}>
                <span className={styles.heroStatValue}>8</span>
                <span className={styles.heroStatLabel}>Years</span>
              </div>
            </div>
          </div>

          {/* Meridian circle decoration */}
          <div className={styles.heroVisual} aria-hidden="true">
            <div className={styles.meridianCircle}>
              <div className={styles.meridianRing} />
              <div className={styles.meridianRing} style={{ animationDelay: "0.4s", opacity: 0.5 }} />
              <div className={styles.meridianRing} style={{ animationDelay: "0.8s", opacity: 0.25 }} />
              <div className={styles.meridianCross} />
              <div className={styles.meridianDot} />
            </div>
          </div>
        </section>

        {/* ── Upcoming Events Preview ────────────────────────────────────── */}
        <section className={styles.section} aria-labelledby="events-title">
          <div className="container">
            <div className={styles.sectionHeader}>
              <h2 id="events-title" className={`${styles.sectionTitle} text-display`}>
                Upcoming Events
              </h2>
              <Link href="/events" className="btn btn--ghost btn--sm">
                View all →
              </Link>
            </div>

            {/* Event cards — populated in Phase 5 */}
            <div className={styles.eventGrid}>
              {[1, 2, 3].map((i) => (
                <div key={i} className={`card ${styles.eventCardSkeleton}`} aria-hidden="true">
                  <div className={`skeleton ${styles.skeletonImage}`} />
                  <div className={styles.skeletonContent}>
                    <div className={`skeleton ${styles.skeletonBadge}`} />
                    <div className={`skeleton ${styles.skeletonTitle}`} />
                    <div className={`skeleton ${styles.skeletonMeta}`} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
