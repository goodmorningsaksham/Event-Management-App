import type { Metadata } from "next";
import Link from "next/link";
import { Ticket, Calendar, MapPin, QrCode, ArrowUpRight, CheckCircle2, Clock } from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import styles from "./dashboard.module.css";

export const metadata: Metadata = {
  title: "Member Passes & Itinerary | PARALLAX",
  description: "View confirmed society passes, QR admission codes, and observation history.",
};

const USER_BOOKINGS = [
  {
    id: "bkg-01",
    ticketNumber: "AST-2026-01042",
    eventTitle: "Messier Marathon: All-Night Deep Sky Survey",
    slug: "messier-marathon-2026",
    category: "Observation",
    date: "Mar 20, 2026",
    time: "20:00 IST",
    location: "Kasauli Dark-Sky Field Station",
    status: "confirmed",
    bookedAt: "Mar 15, 2026",
  },
  {
    id: "bkg-02",
    ticketNumber: "AST-2026-00891",
    eventTitle: "High-Redshift Galaxies & JWST Early Universe Data",
    slug: "james-webb-cosmology-colloquium",
    category: "Talk",
    date: "Mar 27, 2026",
    time: "17:30 IST",
    location: "Main Auditorium (Audi-C)",
    status: "confirmed",
    bookedAt: "Mar 10, 2026",
  },
];

export default function DashboardPage() {
  return (
    <div className="bg-atmospheric">
      <Navigation />

      <main className={styles.main}>
        <div className="container">
          {/* Header */}
          <div className={styles.header}>
            <div>
              <span className="font-mono text-xs uppercase" style={{ color: "var(--accent-violet-bright)", letterSpacing: "0.1em" }}>
                Member Observation Deck
              </span>
              <h1 className={`font-display ${styles.title}`}>Saksham Aggarwal</h1>
              <p className="font-mono text-xs" style={{ color: "var(--text-secondary)" }}>
                Roll No: 102203042 • Department of Computer Science & Engineering • @thapar.edu
              </p>
            </div>
            <div className={styles.statusBadge}>
              <span className="badge-tag badge-active font-mono">Active Society Member</span>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className={styles.metricsRow}>
            <div className={styles.metricCard}>
              <span className={styles.metricLabel}>Active Passes</span>
              <span className={`font-display ${styles.metricVal}`}>2</span>
            </div>
            <div className={styles.metricCard}>
              <span className={styles.metricLabel}>Observations Attended</span>
              <span className={`font-display ${styles.metricVal}`}>7</span>
            </div>
            <div className={styles.metricCard}>
              <span className={styles.metricLabel}>Telescope Certified</span>
              <span className={`font-display ${styles.metricVal}`}>Level 2 (8" Dob)</span>
            </div>
          </div>

          {/* Active Bookings Section */}
          <section className={styles.section}>
            <div className={styles.sectionHeader}>
              <h2 className={`font-display ${styles.sectionTitle}`}>Upcoming Confirmed Passes</h2>
              <Link href="/events" className="btn btn-ghost btn-sm">
                Browse More Sessions →
              </Link>
            </div>

            <div className={styles.passesList}>
              {USER_BOOKINGS.map((booking) => (
                <div key={booking.id} className={`card-parallax ${styles.passCard}`}>
                  <div className={styles.passLeft}>
                    <div className={styles.passBadges}>
                      <span className="badge-tag">{booking.category}</span>
                      <span className="badge-tag badge-active font-mono">
                        <CheckCircle2 size={12} /> Confirmed
                      </span>
                    </div>
                    <h3 className={`font-display ${styles.passTitle}`}>
                      <Link href={`/events/${booking.slug}`}>{booking.eventTitle}</Link>
                    </h3>
                    <div className={styles.passMeta}>
                      <span className="font-mono text-xs">{booking.date} • {booking.time}</span>
                      <span className={styles.metaDot}>•</span>
                      <span className="text-xs">{booking.location}</span>
                    </div>
                  </div>

                  <div className={styles.passRight}>
                    <div className={styles.ticketCodeBlock}>
                      <span className={styles.ticketCodeLabel}>Admission Pass ID</span>
                      <span className={`font-mono ${styles.ticketCode}`}>{booking.ticketNumber}</span>
                    </div>
                    <Link
                      href={`/tickets/${booking.ticketNumber}`}
                      className="btn btn-primary btn-sm"
                    >
                      <QrCode size={16} />
                      <span>Launch QR Pass</span>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
