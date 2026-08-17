import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Calendar, MapPin, Users, Sparkles, Compass, ShieldAlert } from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Thapar Amateur Astronomy Society (TAAS) — TIET Patiala",
  description:
    "Official event registration, member signups, and ticket management for Thapar Amateur Astronomy Society (TAAS) at Thapar Institute of Engineering and Technology, Patiala.",
};

const FEATURED_EVENTS = [
  {
    id: "evt-01",
    slug: "messier-marathon-2026",
    title: "Messier Marathon: All-Night Deep Sky Survey",
    category: "Observation",
    date: "Mar 20, 2026",
    time: "20:00 – 05:30 IST",
    location: "Kasauli Dark-Sky Field Station",
    capacity: 120,
    registered: 94,
    status: "Registration Open",
    description: "An intensive observational campaign targeting 110 deep-sky objects using 8\" and 12\" Dobsonian optical assemblies.",
  },
  {
    id: "evt-02",
    slug: "james-webb-cosmology-colloquium",
    title: "High-Redshift Galaxies & JWST Early Universe Data",
    category: "Talk",
    date: "Mar 27, 2026",
    time: "17:30 – 19:30 IST",
    location: "Main Auditorium (Audi-C)",
    capacity: 250,
    registered: 218,
    status: "Registration Open",
    description: "Guest symposium examining spectroscopic findings from deep fields and gravitational lensing clusters.",
  },
  {
    id: "evt-03",
    slug: "narrowband-astrophotography-workshop",
    title: "Narrowband & Mono CMOS Astrophotography",
    category: "Workshop",
    date: "Apr 04, 2026",
    time: "18:00 – 21:30 IST",
    location: "Physics Optics Lab 3",
    capacity: 40,
    registered: 40,
    status: "Waitlist Only",
    description: "Hands-on calibration, plate-solving, and PixInsight narrowband processing workflows with cooled sensors.",
  },
];

export default function HomePage() {
  return (
    <div className="bg-atmospheric">
      <Navigation />

      <main className={styles.main}>
        {/* ── Editorial Hero Section ── */}
        <section className={styles.heroSection}>
          <div className="container">
            <div className={styles.heroHeader}>
              <div className={styles.metaBadgeGroup}>
                <span className="badge-tag badge-active badge-live font-mono">
                  TIET Patiala • Student Chapter
                </span>
                <span className="badge-tag font-mono">
                  Patiala Sky SQM: 19.82 mag/arcsec²
                </span>
              </div>

              <h1 className={`font-display ${styles.heroTitle}`}>
                Explore The Cosmos with Science and Engineering
              </h1>

              <p className={styles.heroLead}>
                Thapar Amateur Astronomy Society (TAAS) is the official astronomy and space science club of Thapar Institute of Engineering and Technology (TIET), Patiala. Join our dark-sky expeditions, telescope workshops, expert lectures, and astronomical events.
              </p>

              <div className={styles.heroActionRow}>
                <Link href="/events" className="btn btn-primary btn-lg">
                  Explore Events & Passes
                  <ArrowUpRight size={18} />
                </Link>
                <Link href="/join" className="btn btn-secondary btn-lg">
                  Join Society
                </Link>
                <Link href="/about" className="btn btn-ghost btn-lg">
                  About Our Vision
                </Link>
              </div>
            </div>

            {/* Quick Metrics Strip */}
            <div className={styles.metricsStrip}>
              <div className={styles.metricItem}>
                <span className={`font-display ${styles.metricValue}`}>14</span>
                <span className={styles.metricLabel}>Active Optical Telescopes</span>
              </div>
              <div className={styles.metricDivider} />
              <div className={styles.metricItem}>
                <span className={`font-display ${styles.metricValue}`}>3,400+</span>
                <span className={styles.metricLabel}>Verified Society Members</span>
              </div>
              <div className={styles.metricDivider} />
              <div className={styles.metricItem}>
                <span className={`font-display ${styles.metricValue}`}>100%</span>
                <span className={styles.metricLabel}>Institutional Access (@thapar.edu)</span>
              </div>
            </div>
          </div>
        </section>

        {/* ── Featured Events Showcase ── */}
        <section className={styles.featuredSection}>
          <div className="container">
            <div className={styles.sectionHeadingRow}>
              <div>
                <span className="font-mono text-xs" style={{ color: "var(--accent-violet-bright)", textTransform: "uppercase", letterSpacing: "0.1em" }}>
                  Upcoming Expeditions & Colloquiums
                </span>
                <h2 className={`font-display ${styles.sectionTitle}`}>
                  Selected Society Sessions
                </h2>
              </div>
              <Link href="/events" className="btn btn-ghost btn-sm">
                View All Sessions →
              </Link>
            </div>

            <div className={styles.eventsGrid}>
              {FEATURED_EVENTS.map((event) => {
                const percentFull = Math.round((event.registered / event.capacity) * 100);
                const isWaitlist = event.status === "Waitlist Only";

                return (
                  <article key={event.id} className={`card-parallax ${styles.eventCard}`}>
                    <div className={styles.cardHeader}>
                      <span className="badge-tag">{event.category}</span>
                      <span
                        className={`badge-tag font-mono ${
                          isWaitlist ? styles.badgeWaitlist : "badge-active"
                        }`}
                      >
                        {event.status}
                      </span>
                    </div>

                    <h3 className={`font-display ${styles.cardTitle}`}>
                      <Link href={`/events/${event.slug}`}>{event.title}</Link>
                    </h3>

                    <p className={styles.cardDesc}>{event.description}</p>

                    <div className={styles.eventMeta}>
                      <div className={styles.metaRow}>
                        <Calendar size={14} className={styles.metaIcon} />
                        <span className="font-mono">{event.date} • {event.time}</span>
                      </div>
                      <div className={styles.metaRow}>
                        <MapPin size={14} className={styles.metaIcon} />
                        <span>{event.location}</span>
                      </div>
                    </div>

                    {/* Capacity Indicator */}
                    <div className={styles.capacityBlock}>
                      <div className={styles.capacityHeader}>
                        <span className="font-mono text-xs">
                          {event.registered} of {event.capacity} seats confirmed
                        </span>
                        <span className="font-mono text-xs" style={{ color: isWaitlist ? "var(--color-warning)" : "var(--accent-violet-bright)" }}>
                          {percentFull}% Full
                        </span>
                      </div>
                      <div className={styles.capacityTrack}>
                        <div
                          className={styles.capacityFill}
                          style={{
                            width: `${percentFull}%`,
                            background: isWaitlist ? "var(--color-warning)" : "var(--accent-violet)",
                          }}
                        />
                      </div>
                    </div>

                    <div className={styles.cardFooter}>
                      <Link href={`/events/${event.slug}`} className="btn btn-primary" style={{ width: "100%" }}>
                        {isWaitlist ? "Join Priority Waitlist" : "Reserve Single Seat"}
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* ── Security & Institutional Mandate ── */}
        <section className={styles.securitySection}>
          <div className="container">
            <div className={styles.securityBox}>
              <div className={styles.securityIconBox}>
                <ShieldAlert size={28} className={styles.securityIcon} />
              </div>
              <div className={styles.securityContent}>
                <h3 className={`font-display ${styles.securityTitle}`}>
                  Institutional Access & Concurrency Safety
                </h3>
                <p className={styles.securityText}>
                  Registration is protected by multi-layer atomic transactions and exclusive to active <code>@thapar.edu</code> credentials. Passes are generated with HMAC-SHA256 cryptographically signed QR codes and validated in real time by observatory staff.
                </p>
              </div>
              <div className={styles.securityAction}>
                <Link href="/join" className="btn btn-secondary btn-sm">
                  Apply for Membership
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
