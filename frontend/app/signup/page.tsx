"use client";

import { useState } from "react";
import Link from "next/link";
import { Compass, ShieldCheck, ArrowRight, AlertCircle } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import styles from "../login/auth.module.css";

export default function SignUpPage() {
  const { signUp } = useAuth();

  const [fullName, setFullName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [department, setDepartment] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isThaparDomain = email.trim().toLowerCase().endsWith("@thapar.edu");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isThaparDomain) {
      setError("Registration requires an official @thapar.edu email address.");
      return;
    }

    setLoading(true);
    setError(null);

    const res = await signUp({
      email,
      password,
      fullName,
      studentId,
      department: department || undefined,
    });

    setLoading(false);

    if (res.error) {
      setError(res.error);
    } else {
      setSuccessMessage(res.message || "Registration successful. Please verify your email.");
    }
  };

  return (
    <div className="bg-atmospheric">
      <Navigation />

      <main className={styles.main}>
        <div className="container">
          <div className={styles.authBox}>
            <div className={styles.authHeader}>
              <div className={styles.iconCircle}>
                <Compass size={24} />
              </div>
              <h1 className={`font-display ${styles.title}`}>Join the Society</h1>
              <p className={styles.subtitle}>
                Register with your Thapar Institute credentials to access telescope observations and passes.
              </p>
            </div>

            {error && (
              <div className={styles.errorAlert}>
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            {successMessage ? (
              <div className={styles.successBox}>
                <ShieldCheck size={36} style={{ color: "var(--color-success)" }} />
                <h3 className="font-display text-lg">Verification Email Dispatched</h3>
                <p className="text-sm" style={{ color: "var(--text-secondary)", lineHeight: 1.5 }}>
                  {successMessage}
                </p>
                <Link href="/login" className="btn btn-primary btn-sm" style={{ marginTop: "var(--space-4)" }}>
                  Proceed to Sign In
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className={styles.form}>
                <div className="form-field">
                  <label className="form-label" htmlFor="fullName">
                    Full Name
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    required
                    placeholder="Saksham Aggarwal"
                    className="form-input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="studentId">
                    Roll Number / Employee ID
                  </label>
                  <input
                    id="studentId"
                    type="text"
                    required
                    placeholder="102203042"
                    className="form-input font-mono"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                  />
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="department">
                    Department / School (Optional)
                  </label>
                  <input
                    id="department"
                    type="text"
                    placeholder="Computer Science & Engineering"
                    className="form-input"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                  />
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="email">
                    Institutional Email (@thapar.edu)
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    placeholder="saggarwal_be22@thapar.edu"
                    className="form-input font-mono"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                  />
                  {email && (
                    <span
                      className={`font-mono text-xs ${
                        isThaparDomain ? styles.domainValid : styles.domainInvalid
                      }`}
                    >
                      {isThaparDomain
                        ? "✓ Verified @thapar.edu domain"
                        : "⚠ Must be a valid @thapar.edu address"}
                    </span>
                  )}
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="password">
                    Password (Min. 8 characters)
                  </label>
                  <input
                    id="password"
                    type="password"
                    required
                    minLength={8}
                    placeholder="••••••••••••"
                    className="form-input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary btn-lg"
                  style={{ width: "100%", marginTop: "var(--space-2)" }}
                  disabled={loading}
                >
                  {loading ? "Registering..." : "Create Society Account"}
                  <ArrowRight size={16} />
                </button>
              </form>
            )}

            <div className={styles.authFooter}>
              <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                Already registered?{" "}
                <Link href="/login" style={{ color: "var(--accent-violet-bright)", fontWeight: 500 }}>
                  Sign in
                </Link>
              </p>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
