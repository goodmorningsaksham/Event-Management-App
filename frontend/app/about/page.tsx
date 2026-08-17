import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Compass, Sparkles, BookOpen, Globe2, Telescope, Users, ArrowUpRight, Award, Video } from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "About Us — Thapar Amateur Astronomy Society",
  description:
    "Explore The Cosmos with Science and Engineering. Learn about Thapar Amateur Astronomy Society (TAAS) at TIET Patiala.",
};

export default function AboutPage() {
  return (
    <div className="bg-atmospheric">
      <Navigation />

      <main className={styles.main}>
        {/* ── Editorial Header ── */}
        <section className={styles.heroSection}>
          <div className="container">
            <div className={styles.heroContent}>
              <div className={styles.badgeRow}>
                <span className="badge-tag badge-active font-mono">
                  TIET Patiala • Established Student Chapter
                </span>
                <span className="badge-tag font-mono">
                  30.3544° N, 76.3629° E
                </span>
              </div>

              <h1 className={`font-display ${styles.pageTitle}`}>
                Thapar Amateur Astronomy Society
              </h1>

              <div className={styles.visionCard}>
                <div className={styles.visionHeader}>
                  <Sparkles size={20} className={styles.visionIcon} />
                  <span className="font-mono text-xs uppercase" style={{ color: "var(--accent-glow)", letterSpacing: "0.1em" }}>
                    Our Vision
                  </span>
                </div>
                <h2 className={`font-display ${styles.visionHeading}`}>
                  Explore The Cosmos with Science and Engineering
                </h2>
                <p className={styles.visionLead}>
                  We are a group of Amateur Astronomers majorly consisting of students and faculty of Thapar Institute of Engineering and Technology (TIET), Patiala.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ── Main Heritage & Philosophy Narrative ── */}
        <section className={styles.narrativeSection}>
          <div className="container">
            <div className={styles.narrativeGrid}>
              <div className={styles.narrativeTextCol}>
                <h3 className={`font-display ${styles.sectionHeading}`}>
                  Cultivating Scientific Curiosity Across Society
                </h3>
                <p className={styles.paragraph}>
                  The main motive is to cultivate an environment where not only each group member is closely learning about the cosmos where we live in but also works towards spreading the gathered knowledge among the broader sections of society around us.
                </p>
                <p className={styles.paragraph}>
                  The working of the society is divided into two broad areas, namely the <strong>&lsquo;in-house learning&rsquo;</strong> and <strong>&lsquo;spreading scientific knowledge&rsquo;</strong>.
                </p>
                <p className={styles.paragraph}>
                  These two objectives are accomplished by organizing both private and public meetings and events like workshops, quiz, expert lectures, trips for sky gazing, movie showcases and much more.
                </p>

                <div className={styles.actionButtons}>
                  <Link href="/join" className="btn btn-primary btn-lg">
                    Join Our Society
                    <ArrowUpRight size={18} />
                  </Link>
                  <Link href="/events" className="btn btn-secondary btn-lg">
                    View Upcoming Events
                  </Link>
                </div>
              </div>

              <div className={styles.imageCol}>
                <div className={styles.featuredImageCard}>
                  <div className={styles.imageWrapper}>
                    <Image
                      src="/images/stargazing_night.jpg"
                      alt="Thapar Amateur Astronomy Society stargazing expedition"
                      width={1200}
                      height={675}
                      className={styles.realPhoto}
                      priority
                    />
                  </div>
                  <div className={styles.imageCaption}>
                    <span className="font-mono text-xs" style={{ color: "var(--accent-starlight)" }}>
                      All-Night Deep Sky Observation • TIET Dark Site Field Expedition
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Two Broad Pillars Grid ── */}
        <section className={styles.pillarsSection}>
          <div className="container">
            <div className={styles.sectionHeaderCentered}>
              <span className="font-mono text-xs uppercase" style={{ color: "var(--accent-glow)", letterSpacing: "0.12em" }}>
                Core Working Methodology
              </span>
              <h2 className={`font-display ${styles.pillarsTitle}`}>
                Two Pillars of Our Society
              </h2>
            </div>

            <div className={styles.pillarsGrid}>
              {/* Pillar 1 */}
              <div className={styles.pillarCard}>
                <div className={styles.pillarIconBox}>
                  <Telescope size={24} className={styles.pillarIcon} />
                </div>
                <div className={styles.pillarNumber}>Pillar I</div>
                <h3 className={`font-display ${styles.pillarHeading}`}>In-House Learning</h3>
                <p className={styles.pillarDescription}>
                  Rigorous hands-on technical skill building for active society members covering modern observational astronomy, hardware, and data science.
                </p>
                <ul className={styles.pillarList}>
                  <li>
                    <span className={styles.bulletDot} />
                    <span><strong>Optical Instrumentation:</strong> Mirror collimation, mount alignment, and Dobsonian/refractor maintenance.</span>
                  </li>
                  <li>
                    <span className={styles.bulletDot} />
                    <span><strong>Astrophotography Workflows:</strong> Narrowband mono sensor acquisition, stacking, plate solving, and PixInsight processing.</span>
                  </li>
                  <li>
                    <span className={styles.bulletDot} />
                    <span><strong>Theoretical Astrophysics:</strong> Student-led seminars on stellar evolution, black hole thermodynamics, and cosmological models.</span>
                  </li>
                  <li>
                    <span className={styles.bulletDot} />
                    <span><strong>Sky Navigation:</strong> Naked-eye constellation identification and precision celestial coordinates tracking.</span>
                  </li>
                </ul>
              </div>

              {/* Pillar 2 */}
              <div className={styles.pillarCard}>
                <div className={styles.pillarIconBox}>
                  <Globe2 size={24} className={styles.pillarIcon} />
                </div>
                <div className={styles.pillarNumber}>Pillar II</div>
                <h3 className={`font-display ${styles.pillarHeading}`}>Spreading Scientific Knowledge</h3>
                <p className={styles.pillarDescription}>
                  Extending astronomical literacy, wonder, and scientific inquiry to the entire TIET campus community and schools across Punjab.
                </p>
                <ul className={styles.pillarList}>
                  <li>
                    <span className={styles.bulletDot} />
                    <span><strong>Public Sky Gazing Nights:</strong> Campus telescope open sessions observing Lunar craters, Saturnian rings, and Jovian moons.</span>
                  </li>
                  <li>
                    <span className={styles.bulletDot} />
                    <span><strong>Expert Guest Lectures:</strong> Interactive sessions hosted with astrophysicists, research scholars, and space scientists.</span>
                  </li>
                  <li>
                    <span className={styles.bulletDot} />
                    <span><strong>Astronomy Quizzes & Workshops:</strong> Annual competitive astrophysics quizzes and hands-on rocketry/optics workshops.</span>
                  </li>
                  <li>
                    <span className={styles.bulletDot} />
                    <span><strong>Movie Showcases & Discussions:</strong> Curated sci-fi screenings dissecting real physics behind cinematic space epics.</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ── Workshop & Laboratory Gallery Section ── */}
        <section className={styles.gallerySection}>
          <div className="container">
            <div className={styles.galleryGrid}>
              <div className={styles.workshopImageCard}>
                <div className={styles.imageWrapper}>
                  <Image
                    src="/images/astronomy_workshop.jpg"
                    alt="TAAS engineering lab optics workshop"
                    width={1200}
                    height={675}
                    className={styles.realPhoto}
                  />
                </div>
                <div className={styles.imageCaption}>
                  <span className="font-mono text-xs" style={{ color: "var(--accent-starlight)" }}>
                    Optics & Planetary Imaging Laboratory • In-House Technical Training
                  </span>
                </div>
              </div>

              <div className={styles.membershipCallout}>
                <span className="font-mono text-xs uppercase" style={{ color: "var(--accent-glow)", letterSpacing: "0.1em" }}>
                  Join Our Community
                </span>
                <h3 className={`font-display ${styles.calloutTitle}`}>
                  Ready to look through the eyepiece?
                </h3>
                <p className={styles.calloutText}>
                  Whether you are an experienced astrophotographer, an engineering student building telemetry software, or a freshman captivated by the night sky — there is a place for you at TAAS.
                </p>
                <div className={styles.statsRow}>
                  <div className={styles.statBox}>
                    <span className={`font-display ${styles.statNumber}`}>500+</span>
                    <span className={styles.statLabel}>Active Stargazers</span>
                  </div>
                  <div className={styles.statBox}>
                    <span className={`font-display ${styles.statNumber}`}>30+</span>
                    <span className={styles.statLabel}>Annual Expeditions</span>
                  </div>
                </div>
                <Link href="/join" className="btn btn-primary btn-lg" style={{ width: "100%", justifyContent: "center" }}>
                  Fill Society Application Form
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
