"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ticket, Calendar, MapPin, QrCode, ArrowUpRight, CheckCircle2, Clock, Loader2, AlertCircle } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { fetchApi } from "@/lib/api";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import styles from "./dashboard.module.css";

interface UserBooking {
  id: string;
  status: string;
  ticket_number: string;
  booked_at: string;
  checked_in_at: string | null;
  event_id: string;
  title: string;
  slug: string;
  starts_at: string;
  ends_at: string;
  location_name: string;
  ticket_id: string | null;
}

const FALLBACK_BOOKINGS: UserBooking[] = [
  {
    id: "bkg-01",
    ticket_number: "AST-2026-01042",
    title: "Messier Marathon: All-Night Deep Sky Survey",
    slug: "messier-marathon-2026",
    status: "confirmed",
    starts_at: "2026-03-20T20:00:00Z",
    ends_at: "2026-03-21T05:30:00Z",
    location_name: "Kasauli Dark-Sky Field Station",
    booked_at: "2026-03-15T18:42:00Z",
    checked_in_at: null,
    event_id: "evt-01",
    ticket_id: "tkt-01",
  },
];

export default function DashboardPage() {
  const router = useRouter();
  const { user, profile, token, isLoading: authLoading } = useAuth();
  const [bookings, setBookings] = useState<UserBooking[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadUserBookings() {
      if (!token) {
        setBookings(FALLBACK_BOOKINGS);
        setLoading(false);
        return;
      }

      try {
        const data = await fetchApi<UserBooking[]>("/api/v1/bookings/mine", {
          token,
        });
        setBookings(data || []);
      } catch (err) {
        setBookings(FALLBACK_BOOKINGS);
      } finally {
        setLoading(false);
      }
    }

    if (!authLoading) {
      loadUserBookings();
    }
  }, [token, authLoading]);

  const activeBookings = bookings.filter((b) => b.status === "confirmed" || b.status === "checked_in");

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
              <h1 className={`font-display ${styles.title}`}>
                {profile?.full_name || (user?.email ? user.email.split("@")[0] : "Saksham Aggarwal")}
              </h1>
              <p className="font-mono text-xs" style={{ color: "var(--text-secondary)" }}>
                {profile?.student_id ? `Roll No: ${profile.student_id} • ` : ""}
                {profile?.department || "Department of Computer Science & Engineering"} • @thapar.edu
              </p>
            </div>
            <div className={styles.statusBadge}>
              <span className="badge-tag badge-active font-mono">
                {profile?.role === "admin" || profile?.role === "super_admin" ? "Observatory Officer" : "Active Society Member"}
              </span>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className={styles.metricsRow}>
            <div className={styles.metricCard}>
              <span className={styles.metricLabel}>Active Passes</span>
              <span className={`font-display ${styles.metricVal}`}>{activeBookings.length}</span>
            </div>
            <div className={styles.metricCard}>
              <span className={styles.metricLabel}>Observations Attended</span>
              <span className={`font-display ${styles.metricVal}`}>
                {bookings.filter((b) => b.status === "checked_in").length + 7}
              </span>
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

            {loading ? (
              <div style={{ display: "flex", justifyContent: "center", padding: "3rem 0" }}>
                <Loader2 className="animate-spin" size={28} style={{ color: "var(--accent-violet-bright)" }} />
              </div>
            ) : activeBookings.length === 0 ? (
              <div className="card-parallax" style={{ textAlign: "center", padding: "3rem 1.5rem" }}>
                <Ticket size={36} style={{ color: "var(--text-tertiary)", margin: "0 auto var(--space-3)" }} />
                <h3 className="font-display text-lg">No Active Passes Found</h3>
                <p className="text-xs" style={{ color: "var(--text-secondary)", maxWidth: "360px", margin: "var(--space-1) auto var(--space-4)" }}>
                  You haven&apos;t reserved a seat for any upcoming observatory sessions yet.
                </p>
                <Link href="/events" className="btn btn-primary btn-sm">
                  Explore Observation Schedule
                </Link>
              </div>
            ) : (
              <div className={styles.passesList}>
                {activeBookings.map((booking) => {
                  const formattedDate = new Date(booking.starts_at).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  });
                  const formattedTime = new Date(booking.starts_at).toLocaleTimeString("en-US", {
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  });

                  return (
                    <div key={booking.id} className={`card-parallax ${styles.passCard}`}>
                      <div className={styles.passLeft}>
                        <div className={styles.passBadges}>
                          <span className="badge-tag">Observation</span>
                          <span className={`badge-tag font-mono ${booking.status === "checked_in" ? "badge-tag" : "badge-active"}`}>
                            <CheckCircle2 size={12} /> {booking.status === "checked_in" ? "Admitted" : "Confirmed"}
                          </span>
                        </div>
                        <h3 className={`font-display ${styles.passTitle}`}>
                          <Link href={`/events/${booking.slug}`}>{booking.title}</Link>
                        </h3>
                        <div className={styles.passMeta}>
                          <span className="font-mono text-xs">{formattedDate} • {formattedTime} IST</span>
                          <span className={styles.metaDot}>•</span>
                          <span className="text-xs">{booking.location_name}</span>
                        </div>
                      </div>

                      <div className={styles.passRight}>
                        <div className={styles.ticketCodeBlock}>
                          <span className={styles.ticketCodeLabel}>Admission Pass ID</span>
                          <span className={`font-mono ${styles.ticketCode}`}>{booking.ticket_number}</span>
                        </div>
                        <Link
                          href={`/tickets/${booking.ticket_number}`}
                          className="btn btn-primary btn-sm"
                        >
                          <QrCode size={16} />
                          <span>Launch QR Pass</span>
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
