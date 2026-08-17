"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, MapPin, Search, ArrowUpRight, Loader2 } from "lucide-react";
import { fetchApi } from "@/lib/api";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import styles from "./events.module.css";

interface EventItem {
  id: string;
  title: string;
  slug: string;
  short_description: string | null;
  category: string;
  status: string;
  location_name: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  registered_count: number;
  is_featured: boolean;
}

const FALLBACK_EVENTS: EventItem[] = [
  {
    id: "evt-01",
    slug: "messier-marathon-2026",
    title: "Messier Marathon: All-Night Deep Sky Survey",
    short_description: "An intensive observational campaign targeting 110 deep-sky objects using 8\" and 12\" Dobsonian optical assemblies.",
    category: "Observation",
    status: "published",
    location_name: "Kasauli Dark-Sky Field Station",
    starts_at: "2026-03-20T20:00:00Z",
    ends_at: "2026-03-21T05:30:00Z",
    capacity: 120,
    registered_count: 94,
    is_featured: true,
  },
  {
    id: "evt-02",
    slug: "james-webb-cosmology-colloquium",
    title: "High-Redshift Galaxies & JWST Early Universe Data",
    short_description: "Guest symposium examining spectroscopic findings from deep fields and gravitational lensing clusters.",
    category: "Talk",
    status: "published",
    location_name: "Main Auditorium (Audi-C)",
    starts_at: "2026-03-27T17:30:00Z",
    ends_at: "2026-03-27T19:30:00Z",
    capacity: 250,
    registered_count: 218,
    is_featured: true,
  },
  {
    id: "evt-03",
    slug: "narrowband-astrophotography-workshop",
    title: "Narrowband & Mono CMOS Astrophotography",
    short_description: "Hands-on calibration, plate-solving, and PixInsight narrowband processing workflows with cooled sensors.",
    category: "Workshop",
    status: "published",
    location_name: "Physics Optics Lab 3",
    starts_at: "2026-04-04T18:00:00Z",
    ends_at: "2026-04-04T21:30:00Z",
    capacity: 40,
    registered_count: 40,
    is_featured: false,
  },
  {
    id: "evt-04",
    slug: "solar-h-alpha-prominence-observation",
    title: "Solar H-Alpha & Chromosphere Daytime Survey",
    short_description: "Daytime chromospheric observation utilizing 0.5Å bandwidth Hydrogen-alpha etalons and solar wedge optics.",
    category: "Observation",
    status: "published",
    location_name: "Library Rooftop Deck",
    starts_at: "2026-04-12T11:00:00Z",
    ends_at: "2026-04-12T14:00:00Z",
    capacity: 80,
    registered_count: 42,
    is_featured: false,
  },
  {
    id: "evt-05",
    slug: "radio-astronomy-pulsar-detection",
    title: "Small-Aperture Radio Astronomy & 21cm Hydrogen Line",
    short_description: "SDR-based Doppler velocity mapping of galactic spiral arms and radio pulsar timing analysis.",
    category: "Workshop",
    status: "published",
    location_name: "ECE RF Telecommunications Lab",
    starts_at: "2026-04-19T16:00:00Z",
    ends_at: "2026-04-19T19:00:00Z",
    capacity: 35,
    registered_count: 18,
    is_featured: false,
  },
];

export default function EventsPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    async function loadEvents() {
      try {
        const data = await fetchApi<{ items: EventItem[] }>("/api/v1/events");
        if (data && data.items && data.items.length > 0) {
          setEvents(data.items);
        } else {
          setEvents(FALLBACK_EVENTS);
        }
      } catch (err) {
        // Use initial dataset if backend is in cold start
        setEvents(FALLBACK_EVENTS);
      } finally {
        setLoading(false);
      }
    }
    loadEvents();
  }, []);

  const filteredEvents = events.filter((evt) => {
    const matchesCat =
      selectedCategory === "All" ||
      evt.category.toLowerCase() === selectedCategory.toLowerCase();
    const matchesSearch =
      !searchQuery ||
      evt.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (evt.short_description &&
        evt.short_description.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCat && matchesSearch;
  });

  return (
    <div className="bg-atmospheric">
      <Navigation />

      <main className={styles.main}>
        <div className="container">
          {/* Header */}
          <div className={styles.header}>
            <span className="font-mono text-xs uppercase" style={{ color: "var(--accent-violet-bright)", letterSpacing: "0.1em" }}>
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
              {["All", "Observation", "Talk", "Workshop", "Trip"].map((cat) => (
                <button
                  key={cat}
                  className={`${styles.catBtn} ${selectedCategory === cat ? styles.catBtnActive : ""}`}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat === "All" ? "All Sessions" : `${cat}s`}
                </button>
              ))}
            </div>
            <div className={styles.searchBox}>
              <Search size={16} className={styles.searchIcon} />
              <input
                type="text"
                placeholder="Search sessions, equipment, topics..."
                className={styles.searchInput}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {/* Events Grid */}
          {loading ? (
            <div style={{ display: "flex", justifyContent: "center", padding: "4rem 0" }}>
              <Loader2 className="animate-spin" size={32} style={{ color: "var(--accent-violet-bright)" }} />
            </div>
          ) : (
            <div className={styles.grid}>
              {filteredEvents.map((event) => {
                const percentFull = Math.round((event.registered_count / event.capacity) * 100);
                const isFull = event.registered_count >= event.capacity;
                const formattedDate = new Date(event.starts_at).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                });
                const formattedTime = new Date(event.starts_at).toLocaleTimeString("en-US", {
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false,
                });

                return (
                  <article key={event.id} className={`card-parallax ${styles.card}`}>
                    <div className={styles.cardTop}>
                      <span className="badge-tag">{event.category}</span>
                      <span
                        className={`badge-tag font-mono ${
                          isFull ? styles.badgeWaitlist : "badge-active"
                        }`}
                      >
                        {isFull ? "Waitlist Only" : "Registration Open"}
                      </span>
                    </div>

                    <h2 className={`font-display ${styles.cardHeading}`}>
                      <Link href={`/events/${event.slug}`}>{event.title}</Link>
                    </h2>

                    <p className={styles.cardDesc}>{event.short_description}</p>

                    <div className={styles.metaGroup}>
                      <div className={styles.metaItem}>
                        <Calendar size={14} className={styles.metaIcon} />
                        <span className="font-mono">{formattedDate} • {formattedTime} IST</span>
                      </div>
                      <div className={styles.metaItem}>
                        <MapPin size={14} className={styles.metaIcon} />
                        <span>{event.location_name}</span>
                      </div>
                    </div>

                    <div className={styles.capacityWrapper}>
                      <div className={styles.capacityText}>
                        <span className="font-mono text-xs">
                          {event.registered_count}/{event.capacity} seats confirmed
                        </span>
                        <span className="font-mono text-xs" style={{ color: isFull ? "var(--color-warning)" : "var(--accent-violet-bright)" }}>
                          {percentFull}% Full
                        </span>
                      </div>
                      <div className={styles.progressTrack}>
                        <div
                          className={styles.progressFill}
                          style={{
                            width: `${Math.min(percentFull, 100)}%`,
                            background: isFull ? "var(--color-warning)" : "var(--accent-violet)",
                          }}
                        />
                      </div>
                    </div>

                    <Link href={`/events/${event.slug}`} className="btn btn-primary" style={{ width: "100%", marginTop: "auto" }}>
                      {isFull ? "Join Waitlist" : "View Session & Register"}
                      <ArrowUpRight size={16} />
                    </Link>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
