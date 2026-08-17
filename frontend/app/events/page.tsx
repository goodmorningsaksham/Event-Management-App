import type { Metadata } from "next";
import Link from "next/link";
import { Calendar, MapPin, Search, Filter, ArrowUpRight } from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import styles from "./events.module.css";

export const metadata: Metadata = {
  title: "Astronomical Expeditions & Sessions | PARALLAX",
  description: "Browse upcoming deep-sky observations, astrophysics colloquiums, and planetary workshops at Thapar Institute.",
};

const ALL_EVENTS = [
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
  {
    id: "evt-04",
    slug: "solar-h-alpha-prominence-observation",
    title: "Solar H-Alpha & Chromosphere Daytime Survey",
    category: "Observation",
    date: "Apr 12, 2026",
    time: "11:00 – 14:00 IST",
    location: "Library Rooftop Deck",
    capacity: 80,
    registered: 42,
    status: "Registration Open",
    description: "Daytime chromospheric observation utilizing 0.5Å bandwidth Hydrogen-alpha etalons and solar wedge optics.",
  },
  {
    id: "evt-05",
    slug: "radio-astronomy-pulsar-detection",
    title: "Small-Aperture Radio Astronomy & 21cm Hydrogen Line",
    category: "Workshop",
    date: "Apr 19, 2026",
    time: "16:00 – 19:00 IST",
    location: "ECE RF Telecommunications Lab",
    capacity: 35,
    registered: 18,
    status: "Registration Open",
    description: "SDR-based Doppler velocity mapping of galactic spiral arms and radio pulsar timing analysis.",
  },
  {
    id: "evt-06",
    slug: "spiti-dark-sky-expedition-2026",
    title: "Spiti Valley High-Altitude Dark-Sky Expedition",
    category: "Trip",
    date: "May 10 – 15, 2026",
    time: "Multi-Day Expedition",
    location: "Kaza & Kibber Sanctuary, HP (4,200m MSL)",
    capacity: 25,
    registered: 25,
    status: "Waitlist Only",
    description: "Bortle Class 1 observational research expedition with portable apochromatic refractors and tracking mounts.",
  },
];

export default function EventsPage() {
  return (
    <div className="bg-atmospheric">
      <Navigation />

      <main className={styles.main}>
        <div className="container">
          {/* Header */}
          <div className={styles.header}>
            <span className="font-mono text-xs" style={{ color: "var(--accent-violet-bright)", textTransform: "uppercase", letterSpacing: "0.1em" }}>
              Society Itinerary 2026
            </span>
            <h1 className={`font-display ${styles.pageTitle}`}>
              Observational & Academic Schedule
            </h1>
            <p className={styles.pageSubtitle}>
              Reserve individual seats for scheduled telescope observations, technical lab sessions, and research colloquiums.
            </p>
          </div>

          {/* Filter Bar */}
          <div className={styles.filterBar}>
            <div className={styles.categories}>
              <button className={`${styles.catBtn} ${styles.catBtnActive}`}>All Sessions</button>
              <button className={styles.catBtn}>Observations</button>
              <button className={styles.catBtn}>Colloquiums</button>
              <button className={styles.catBtn}>Workshops</button>
              <button className={styles.catBtn}>Expeditions</button>
            </div>
            <div className={styles.searchBox}>
              <Search size={16} className={styles.searchIcon} />
              <input
                type="text"
                placeholder="Search sessions, equipment, topics..."
                className={styles.searchInput}
              />
            </div>
          </div>

          {/* Events Grid */}
          <div className={styles.grid}>
            {ALL_EVENTS.map((event) => {
              const percentFull = Math.round((event.registered / event.capacity) * 100);
              const isWaitlist = event.status === "Waitlist Only";

              return (
                <article key={event.id} className={`card-parallax ${styles.card}`}>
                  <div className={styles.cardTop}>
                    <span className="badge-tag">{event.category}</span>
                    <span
                      className={`badge-tag font-mono ${
                        isWaitlist ? styles.badgeWaitlist : "badge-active"
                      }`}
                    >
                      {event.status}
                    </span>
                  </div>

                  <h2 className={`font-display ${styles.cardHeading}`}>
                    <Link href={`/events/${event.slug}`}>{event.title}</Link>
                  </h2>

                  <p className={styles.cardDesc}>{event.description}</p>

                  <div className={styles.metaGroup}>
                    <div className={styles.metaItem}>
                      <Calendar size={14} className={styles.metaIcon} />
                      <span className="font-mono">{event.date} • {event.time}</span>
                    </div>
                    <div className={styles.metaItem}>
                      <MapPin size={14} className={styles.metaIcon} />
                      <span>{event.location}</span>
                    </div>
                  </div>

                  <div className={styles.capacityWrapper}>
                    <div className={styles.capacityText}>
                      <span className="font-mono text-xs">
                        {event.registered}/{event.capacity} seats filled
                      </span>
                      <span className="font-mono text-xs" style={{ color: isWaitlist ? "var(--color-warning)" : "var(--accent-violet-bright)" }}>
                        {percentFull}%
                      </span>
                    </div>
                    <div className={styles.progressTrack}>
                      <div
                        className={styles.progressFill}
                        style={{
                          width: `${percentFull}%`,
                          background: isWaitlist ? "var(--color-warning)" : "var(--accent-violet)",
                        }}
                      />
                    </div>
                  </div>

                  <Link href={`/events/${event.slug}`} className="btn btn-primary" style={{ width: "100%", marginTop: "auto" }}>
                    {isWaitlist ? "Join Waitlist" : "View Session & Register"}
                    <ArrowUpRight size={16} />
                  </Link>
                </article>
              );
            })}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
