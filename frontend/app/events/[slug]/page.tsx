"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Calendar,
  MapPin,
  Users,
  CheckCircle,
  AlertTriangle,
  Clock,
  Compass,
  ArrowLeft,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import styles from "./detail.module.css";

export default function EventDetailPage({ params }: { params: { slug: string } }) {
  const [bookingState, setBookingState] = useState<"idle" | "reserving" | "confirmed">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const event = {
    title: "Messier Marathon: All-Night Deep Sky Survey",
    category: "Observation",
    date: "Friday, March 20, 2026",
    time: "20:00 – 05:30 IST",
    location: "Kasauli Dark-Sky Field Station (Patiala Transport Departure)",
    coordinates: "30.9013° N, 76.9649° E • Elevation: 1,927m MSL",
    bortleRating: "Class 3 (Rural/Suburban Transition)",
    capacity: 120,
    registered: 94,
    leadAstronomer: "Dr. Arvind Varma & Student Council Observers",
    prerequisites: "Dark-adapted red flashlights only. Warm layered thermal gear mandatory.",
    schedule: [
      { time: "20:00", title: "Arrival & Polar Alignment Calibration" },
      { time: "21:30", title: "Early Evening Targets: M31 Andromeda, M42 Orion Nebula" },
      { time: "00:00", title: "Midnight Zenith Survey: Virgo Cluster Galaxies (M84, M86, M87)" },
      { time: "03:30", title: "Pre-Dawn Rising: M13 Hercules Globular Cluster & Sagittarius arm" },
      { time: "05:00", title: "Field Pack-Down & Solar Morning Observation" },
    ],
    optics: [
      "12\" Sky-Watcher Flextube SynScan Dobsonian (Goto)",
      "8\" Celestron Advanced VX Schmidt-Cassegrain",
      "TeleVue 101mm Nagler-Petzval Apochromatic Refractor",
      "Coronado SolarMax III 70mm H-Alpha Etalon",
    ],
  };

  const handleRegister = async () => {
    setBookingState("reserving");
    setErrorMsg(null);

    // Simulate multi-layer registration roundtrip
    setTimeout(() => {
      setBookingState("confirmed");
    }, 1200);
  };

  const seatsLeft = event.capacity - event.registered;

  return (
    <div className="bg-atmospheric">
      <Navigation />

      <main className={styles.main}>
        <div className="container">
          {/* Breadcrumb / Back */}
          <Link href="/events" className={styles.backLink}>
            <ArrowLeft size={16} />
            <span>Back to All Sessions</span>
          </Link>

          <div className={styles.layout}>
            {/* Left Content Column */}
            <div className={styles.contentCol}>
              <div className={styles.badgeRow}>
                <span className="badge-tag">{event.category}</span>
                <span className="badge-tag badge-active font-mono">Institutional Admission</span>
                <span className="badge-tag font-mono">SQM 21.4</span>
              </div>

              <h1 className={`font-display ${styles.eventTitle}`}>{event.title}</h1>

              <div className={styles.specGrid}>
                <div className={styles.specItem}>
                  <Calendar size={18} className={styles.specIcon} />
                  <div>
                    <span className={styles.specLabel}>Date & Time</span>
                    <span className="font-mono text-sm">{event.date}</span>
                    <span className="font-mono text-xs" style={{ color: "var(--text-tertiary)" }}>{event.time}</span>
                  </div>
                </div>

                <div className={styles.specItem}>
                  <MapPin size={18} className={styles.specIcon} />
                  <div>
                    <span className={styles.specLabel}>Observation Deck</span>
                    <span className="text-sm">{event.location}</span>
                    <span className="font-mono text-xs" style={{ color: "var(--text-tertiary)" }}>{event.coordinates}</span>
                  </div>
                </div>
              </div>

              {/* Narrative & Field Plan */}
              <section className={styles.sectionBlock}>
                <h2 className={`font-display ${styles.sectionHeading}`}>Observation Plan & Scope</h2>
                <p className={styles.textBody}>
                  The annual Spring Messier Marathon is the society&apos;s signature observational challenge. Participants will endeavor to spot and log up to 110 Messier deep-sky objects across the night sky, taking advantage of the celestial alignment between dusk and dawn.
                </p>
                <p className={styles.textBody}>
                  The society provides high-aperture Dobsonians, equatorial mounts, and field star-charts. Members are encouraged to bring their own DSLRs or mirrorless bodies for prime-focus astrophotography attachments.
                </p>
              </section>

              {/* Optics Inventory */}
              <section className={styles.sectionBlock}>
                <h2 className={`font-display ${styles.sectionHeading}`}>Deployed Optical Assemblies</h2>
                <ul className={styles.opticsList}>
                  {event.optics.map((item, idx) => (
                    <li key={idx} className={styles.opticItem}>
                      <Compass size={16} className={styles.opticIcon} />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Timeline */}
              <section className={styles.sectionBlock}>
                <h2 className={`font-display ${styles.sectionHeading}`}>Observing Timeline</h2>
                <div className={styles.timeline}>
                  {event.schedule.map((item, idx) => (
                    <div key={idx} className={styles.timelineRow}>
                      <div className={`font-mono ${styles.timelineTime}`}>{item.time}</div>
                      <div className={styles.timelineMarker} />
                      <div className={styles.timelineText}>{item.title}</div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Right Sticky Registration Sidebar */}
            <aside className={styles.sidebarCol}>
              <div className={`card-parallax ${styles.registerCard}`}>
                <div className={styles.regCardHeader}>
                  <span className="font-mono text-xs uppercase" style={{ color: "var(--text-tertiary)" }}>
                    Registration Status
                  </span>
                  <span className="badge-tag badge-active font-mono">Active</span>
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
                    <span className="font-mono text-xs" style={{ color: "var(--color-success)" }}>
                      {seatsLeft} Seats Remaining
                    </span>
                  </div>
                  <div className={styles.capBar}>
                    <div
                      className={styles.capBarFill}
                      style={{ width: `${(event.registered / event.capacity) * 100}%` }}
                    />
                  </div>
                </div>

                {/* Booking State Actions */}
                {bookingState === "confirmed" ? (
                  <div className={styles.confirmedBox}>
                    <CheckCircle size={28} className={styles.confirmIcon} />
                    <h3 className={`font-display ${styles.confirmTitle}`}>Seat Confirmed</h3>
                    <p className={styles.confirmDesc}>
                      Your digital admission pass has been issued with cryptographically signed HMAC token.
                    </p>
                    <Link href="/tickets/AST-2026-01042" className="btn btn-primary" style={{ width: "100%", marginTop: "var(--space-2)" }}>
                      View Admission QR Pass →
                    </Link>
                  </div>
                ) : (
                  <div className={styles.actionBlock}>
                    <button
                      className="btn btn-primary btn-lg"
                      style={{ width: "100%" }}
                      onClick={handleRegister}
                      disabled={bookingState === "reserving"}
                    >
                      {bookingState === "reserving" ? "Securing Seat..." : "Reserve Single Admission"}
                    </button>
                    <p className={styles.authNotice}>
                      <ShieldCheck size={14} className={styles.authIcon} />
                      <span>Requires verified <code>@thapar.edu</code> credentials.</span>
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
