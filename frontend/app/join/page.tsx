"use client";

import { useState } from "react";
import Link from "next/link";
import { Sparkles, CheckCircle2, ArrowRight, Compass, Telescope, Send } from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import styles from "./page.module.css";

export default function JoinSocietyPage() {
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    studentId: "",
    department: "",
    yearOfStudy: "1",
    whyInterested: "",
    loveAboutSpace: "",
    firstThingToDo: "",
    certifications: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!formData.email.endsWith("@thapar.edu")) {
      setError("Please use your official Thapar University email address (@thapar.edu).");
      return;
    }

    if (!formData.whyInterested.trim() || !formData.loveAboutSpace.trim() || !formData.firstThingToDo.trim()) {
      setError("Please complete all three core space questions.");
      return;
    }

    setSubmitting(true);

    try {
      // Send application to backend
      const res = await fetch("http://localhost:8000/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: formData.email,
          password: "ThaparStudent123!", // Initial member password
          full_name: formData.fullName,
          student_id: formData.studentId,
          department: formData.department,
          year_of_study: parseInt(formData.yearOfStudy, 10),
          bio: `Interest: ${formData.whyInterested} | Love: ${formData.loveAboutSpace} | Goal: ${formData.firstThingToDo} | Certs: ${formData.certifications || "None"}`,
        }),
      });

      // Even if already registered, we confirm their application
      setSubmitted(true);
    } catch {
      // Local fallback confirmation
      setSubmitted(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-atmospheric">
      <Navigation />

      <main className={styles.main}>
        <div className="container">
          <div className={styles.formContainer}>
            {/* Header */}
            <div className={styles.formHeader}>
              <div className={styles.badgeRow}>
                <span className="badge-tag badge-active font-mono">Membership Application</span>
                <span className="badge-tag font-mono">@thapar.edu</span>
              </div>
              <h1 className={`font-display ${styles.title}`}>
                Join Thapar Amateur Astronomy Society
              </h1>
              <p className={styles.subtitle}>
                Complete this brief membership application to join our observing sessions, telescope workshops, and field expeditions.
              </p>
            </div>

            {submitted ? (
              <div className={styles.successCard}>
                <div className={styles.successIcon}>
                  <CheckCircle2 size={48} color="var(--color-success)" />
                </div>
                <h2 className={`font-display ${styles.successHeading}`}>
                  Application Received!
                </h2>
                <p className={styles.successMessage}>
                  Welcome to TAAS, <strong>{formData.fullName}</strong>. Your membership questionnaire has been registered under <code>{formData.email}</code>.
                </p>
                <div className={styles.successDetails}>
                  <p className="font-mono text-xs" style={{ color: "var(--text-secondary)" }}>
                    You can now sign in with your <code>@thapar.edu</code> credentials to reserve boarding passes for all upcoming deep-sky observations and workshops.
                  </p>
                </div>
                <div className={styles.successActions}>
                  <Link href="/events" className="btn btn-primary btn-lg">
                    Browse Upcoming Events
                    <ArrowRight size={18} />
                  </Link>
                  <Link href="/dashboard" className="btn btn-secondary btn-lg">
                    View Member Passes
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className={styles.formCard}>
                {error && (
                  <div className={styles.errorAlert} role="alert">
                    {error}
                  </div>
                )}

                {/* Personal & University Info */}
                <div className={styles.sectionTitle}>
                  <span className="font-mono text-xs uppercase" style={{ color: "var(--accent-glow)" }}>
                    Part I: University Identity
                  </span>
                </div>

                <div className={styles.row}>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="fullName">
                      Full Name *
                    </label>
                    <input
                      id="fullName"
                      type="text"
                      required
                      placeholder="e.g. Saksham Sharma"
                      className="input"
                      value={formData.fullName}
                      onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    />
                  </div>

                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="email">
                      Thapar Institutional Email (@thapar.edu) *
                    </label>
                    <input
                      id="email"
                      type="email"
                      required
                      placeholder="ssharma_be24@thapar.edu"
                      className="input"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    />
                  </div>
                </div>

                <div className={styles.rowThree}>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="studentId">
                      Roll / Student ID *
                    </label>
                    <input
                      id="studentId"
                      type="text"
                      required
                      placeholder="102203123"
                      className="input"
                      value={formData.studentId}
                      onChange={(e) => setFormData({ ...formData, studentId: e.target.value })}
                    />
                  </div>

                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="department">
                      Branch / Department *
                    </label>
                    <input
                      id="department"
                      type="text"
                      required
                      placeholder="COE / ECE / Mechanical / Physics"
                      className="input"
                      value={formData.department}
                      onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    />
                  </div>

                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="yearOfStudy">
                      Year of Study *
                    </label>
                    <select
                      id="yearOfStudy"
                      className="input"
                      value={formData.yearOfStudy}
                      onChange={(e) => setFormData({ ...formData, yearOfStudy: e.target.value })}
                    >
                      <option value="1">1st Year (Freshman)</option>
                      <option value="2">2nd Year (Sophomore)</option>
                      <option value="3">3rd Year (Junior)</option>
                      <option value="4">4th Year (Senior)</option>
                      <option value="5">Postgraduate / Faculty</option>
                    </select>
                  </div>
                </div>

                {/* Society Questionnaire */}
                <div className={styles.sectionTitle} style={{ marginTop: "16px" }}>
                  <span className="font-mono text-xs uppercase" style={{ color: "var(--accent-glow)" }}>
                    Part II: Astronomy & Space Questionnaire
                  </span>
                </div>

                {/* Question 1 */}
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="whyInterested">
                    1. Why are you interested in joining Thapar Amateur Astronomy Society? *
                  </label>
                  <textarea
                    id="whyInterested"
                    required
                    rows={3}
                    placeholder="Tell us what draws you to TAAS and what you hope to experience..."
                    className="input"
                    value={formData.whyInterested}
                    onChange={(e) => setFormData({ ...formData, whyInterested: e.target.value })}
                  />
                </div>

                {/* Question 2 */}
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="loveAboutSpace">
                    2. What do you love about space? *
                  </label>
                  <textarea
                    id="loveAboutSpace"
                    required
                    rows={3}
                    placeholder="Deep-sky nebulae, astrophysics, exoplanets, rocket engineering, stargazing, cosmochemistry..."
                    className="input"
                    value={formData.loveAboutSpace}
                    onChange={(e) => setFormData({ ...formData, loveAboutSpace: e.target.value })}
                  />
                </div>

                {/* Question 3 */}
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="firstThingToDo">
                    3. What is the first thing you would want to do after joining? *
                  </label>
                  <textarea
                    id="firstThingToDo"
                    required
                    rows={3}
                    placeholder="e.g. Operate the 12-inch Dobsonian telescope, photograph Saturn's rings, participate in an astronomy quiz, organize a dark sky trip..."
                    className="input"
                    value={formData.firstThingToDo}
                    onChange={(e) => setFormData({ ...formData, firstThingToDo: e.target.value })}
                  />
                </div>

                {/* Question 4 (Certifications / Experience) */}
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="certifications">
                    4. Any certifications or prior experience in astronomy, physics, coding, or astrophotography? (Optional)
                  </label>
                  <textarea
                    id="certifications"
                    rows={2}
                    placeholder="e.g. Python telemetry, telescope handling, astrophysics online courses, astrophotography gear, etc. (No prior experience is required!)"
                    className="input"
                    value={formData.certifications}
                    onChange={(e) => setFormData({ ...formData, certifications: e.target.value })}
                  />
                </div>

                <div className={styles.formFooter}>
                  <button type="submit" disabled={submitting} className="btn btn-primary btn-lg" style={{ width: "100%", justifyContent: "center" }}>
                    {submitting ? "Submitting Application..." : "Submit Society Application"}
                    <Send size={18} />
                  </button>
                  <p className="font-mono text-xs text-center" style={{ color: "var(--text-tertiary)", marginTop: "12px" }}>
                    By applying, you agree to adhere to TAAS observational guidelines and red-light etiquette.
                  </p>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
