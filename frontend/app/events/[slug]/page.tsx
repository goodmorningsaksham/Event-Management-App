"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Calendar,
  MapPin,
  CheckCircle,
  AlertTriangle,
  Compass,
  ArrowLeft,
  ShieldCheck,
  Loader2,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { fetchApi } from "@/lib/api";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import styles from "./detail.module.css";

interface EventDetail {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  short_description: string | null;
  category: string;
  status: string;
  location_name: string;
  location_address: string | null;
  starts_at: string;
  ends_at: string;
  capacity: number;
  registered_count: number;
  waitlist_enabled: boolean;
}

const FALLBACK_DETAIL: EventDetail = {
  id: "evt-01",
  title: "Messier Marathon: All-Night Deep Sky Survey",
  slug: "messier-marathon-2026",
  category: "Observation",
  description:
    "The annual Spring Messier Marathon is the society's signature observational challenge. Participants will endeavor to spot and log up to 110 Messier deep-sky objects across the night sky, taking advantage of the celestial alignment between dusk and dawn. The society provides high-aperture Dobsonians, equatorial mounts, and field star-charts.",
  short_description: "An intensive observational campaign targeting 110 deep-sky objects using 8\" and 12\" Dobsonian optical assemblies.",
  status: "registration_open",
  location_name: "Kasauli Dark-Sky Field Station",
  location_address: "30.9013° N, 76.9649° E • Elevation: 1,927m MSL",
  starts_at: "2026-03-20T20:00:00Z",
  ends_at: "2026-03-21T05:30:00Z",
  capacity: 120,
  registered_count: 94,
  waitlist_enabled: true,
};

export default function EventDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user, token } = useAuth();
  const slug = params?.slug as string;

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [bookingState, setBookingState] = useState<"idle" | "reserving" | "confirmed">("idle");
  const [confirmedTicketNumber, setConfirmedTicketNumber] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function loadEvent() {
      try {
        const data = await fetchApi<EventDetail>(`/api/v1/events/${slug}`);
        setEvent(data);
      } catch {
        setEvent(FALLBACK_DETAIL);
      } finally {
        setLoading(false);
      }
    }
    if (slug) loadEvent();
  }, [slug]);

  const handleRegister = async () => {
    if (!user || !token) {
      router.push(`/login?redirect=/events/${slug}`);
      return;
    }

    if (!event) return;

    setBookingState("reserving");
    setErrorMsg(null);

    // Generate unique idempotency key per booking attempt
    const idempotencyKey = crypto.randomUUID();

    try {
      const res = await fetchApi<{
        booking: { id: string; ticket_number: string };
        ticket: { id: string; qr_payload: string };
      }>(`/api/v1/events/${event.id}/register`, {
        method: "POST",
        token,
        idempotencyKey,
        body: JSON.stringify({ idempotency_key: idempotencyKey }),
      });

      setConfirmedTicketNumber(res.booking?.ticket_number || "AST-2026-01042");
      setBookingState("confirmed");
      setEvent((prev) => prev ? { ...prev, registered_count: prev.registered_count + 1 } : prev);
    } catch (err: any) {
      setBookingState("idle");
      setErrorMsg(err.message || "Failed to secure registration. Please try again.");
    }
  };

  if (loading) {
    return (
      <div className="bg-atmospheric" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Loader2 className="animate-spin" size={36} style={{ color: "var(--accent-violet-bright)" }} />
      </div>
    );
  }

  const currentEvent = event || FALLBACK_DETAIL;
  const seatsLeft = Math.max(currentEvent.capacity - currentEvent.registered_count, 0);
  const isFull = seatsLeft === 0;

  const formattedDate = new Date(currentEvent.starts_at).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const formattedTime = `${new Date(currentEvent.starts_at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })} – ${new Date(currentEvent.ends_at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })} IST`;

  return (
    <div className="bg-atmospheric">
      <Navigation />

      <main className={styles.main}>
        <div className="container">
          <Link href="/events" className={styles.backLink}>
            <ArrowLeft size={16} />
            <span>Back to All Sessions</span>
          </Link>

          <div className={styles.layout}>
            {/* Left Content Column */}
            <div className={styles.contentCol}>
              <div className={styles.badgeRow}>
                <span className="badge-tag">{currentEvent.category}</span>
                <span className="badge-tag badge-active font-mono">Institutional Admission</span>
                <span className="badge-tag font-mono">SQM 21.4</span>
              </div>

              <h1 className={`font-display ${styles.eventTitle}`}>{currentEvent.title}</h1>

              <div className={styles.specGrid}>
                <div className={styles.specItem}>
                  <Calendar size={18} className={styles.specIcon} />
                  <div>
                    <span className={styles.specLabel}>Date & Time</span>
                    <span className="font-mono text-sm">{formattedDate}</span>
                    <span className="font-mono text-xs" style={{ color: "var(--text-tertiary)" }}>{formattedTime}</span>
                  </div>
                </div>

                <div className={styles.specItem}>
                  <MapPin size={18} className={styles.specIcon} />
                  <div>
                    <span className={styles.specLabel}>Observation Deck</span>
                    <span className="text-sm">{currentEvent.location_name}</span>
                    <span className="font-mono text-xs" style={{ color: "var(--text-tertiary)" }}>{currentEvent.location_address || "Thapar Campus"}</span>
                  </div>
                </div>
              </div>

              {/* Scope & Narrative */}
              <section className={styles.sectionBlock}>
                <h2 className={`font-display ${styles.sectionHeading}`}>Observation Plan & Scope</h2>
                <p className={styles.textBody}>
                  {currentEvent.description || currentEvent.short_description}
                </p>
                <p className={styles.textBody}>
                  The society provides high-aperture Dobsonians, equatorial mounts, and field star-charts. Members are encouraged to bring their own DSLRs or mirrorless bodies for prime-focus astrophotography attachments.
                </p>
              </section>

              {/* Optics Inventory */}
              <section className={styles.sectionBlock}>
                <h2 className={`font-display ${styles.sectionHeading}`}>Deployed Optical Assemblies</h2>
                <ul className={styles.opticsList}>
                  <li className={styles.opticItem}>
                    <Compass size={16} className={styles.opticIcon} />
                    <span>12" Sky-Watcher Flextube SynScan Dobsonian (Goto)</span>
                  </li>
                  <li className={styles.opticItem}>
                    <Compass size={16} className={styles.opticIcon} />
                    <span>8" Celestron Advanced VX Schmidt-Cassegrain</span>
                  </li>
                  <li className={styles.opticItem}>
                    <Compass size={16} className={styles.opticIcon} />
                    <span>TeleVue 101mm Nagler-Petzval Apochromatic Refractor</span>
                  </li>
                </ul>
              </section>
            </div>

            {/* Right Sticky Registration Sidebar */}
            <aside className={styles.sidebarCol}>
              <div className={`card-parallax ${styles.registerCard}`}>
                <div className={styles.regCardHeader}>
                  <span className="font-mono text-xs uppercase" style={{ color: "var(--text-tertiary)" }}>
                    Registration Status
                  </span>
                  <span className={`badge-tag font-mono ${isFull ? "badge-tag" : "badge-active"}`}>
                    {isFull ? "Fully Booked" : "Active"}
                  </span>
                </div>

                <div className={styles.priceRow}>
                  <span className={`font-display ${styles.freeText}`}>Complimentary</span>
                  <span className="font-mono text-xs" style={{ color: "var(--text-tertiary)" }}>
                    Included in Society Charter
                  </span>
                </div>

                {/* Capacity Counter */}
                <div className={styles.capacityMetric}>
                  <div className={styles.capTextRow}>
                    <span className="font-mono text-xs">Available Capacity</span>
                    <span className="font-mono text-xs" style={{ color: isFull ? "var(--color-warning)" : "var(--color-success)" }}>
                      {seatsLeft} Seats Remaining
                    </span>
                  </div>
                  <div className={styles.capBar}>
                    <div
                      className={styles.capBarFill}
                      style={{
                        width: `${Math.min((currentEvent.registered_count / currentEvent.capacity) * 100, 100)}%`,
                        background: isFull ? "var(--color-warning)" : "var(--accent-violet)",
                      }}
                    />
                  </div>
                </div>

                {errorMsg && (
                  <div style={{ background: "var(--color-danger-dim)", border: "1px solid rgba(248,113,113,0.3)", padding: "0.75rem", borderRadius: "var(--radius-md)", color: "var(--color-danger)", fontSize: "var(--text-xs)", display: "flex", gap: "0.5rem" }}>
                    <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {/* Booking State Actions */}
                {bookingState === "confirmed" ? (
                  <div className={styles.confirmedBox}>
                    <CheckCircle size={28} className={styles.confirmIcon} />
                    <h3 className={`font-display ${styles.confirmTitle}`}>Seat Confirmed</h3>
                    <p className={styles.confirmDesc}>
                      Your digital admission pass <strong>{confirmedTicketNumber}</strong> has been issued with cryptographically signed HMAC token.
                    </p>
                    <Link href={`/tickets/${confirmedTicketNumber}`} className="btn btn-primary" style={{ width: "100%", marginTop: "var(--space-2)" }}>
                      View Admission QR Pass →
                    </Link>
                  </div>
                ) : (
                  <div className={styles.actionBlock}>
                    <button
                      className="btn btn-primary btn-lg"
                      style={{ width: "100%" }}
                      onClick={handleRegister}
                      disabled={bookingState === "reserving" || isFull}
                    >
                      {bookingState === "reserving"
                        ? "Securing Seat..."
                        : isFull
                        ? "Join Priority Waitlist"
                        : "Reserve Single Admission"}
                    </button>
                    <p className={styles.authNotice}>
                      <ShieldCheck size={14} className={styles.authIcon} />
                      <span>Protected by PostgreSQL serializable concurrency guard.</span>
                    </p>
                  </div>
                )}
              </div>
            </aside>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
