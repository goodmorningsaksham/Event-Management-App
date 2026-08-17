"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Compass, ArrowRight, AlertCircle } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import styles from "./auth.module.css";

export default function LoginPage() {
  const router = useRouter();
  const { signIn } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isThaparDomain = email.trim().toLowerCase().endsWith("@thapar.edu");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isThaparDomain) {
      setError("Only official @thapar.edu credentials are authorized.");
      return;
    }

    setLoading(true);
    setError(null);

    const result = await signIn(email, password);
    setLoading(false);

    if (result.error) {
      setError(result.error);
    } else {
      router.push("/dashboard");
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
              <h1 className={`font-display ${styles.title}`}>Sign In to TAAS</h1>
              <p className={styles.subtitle}>
                Official identity portal for Thapar Amateur Astronomy Society members.
              </p>
            </div>

            {error && (
              <div className={styles.errorAlert}>
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className={styles.form}>
              <div className="form-field">
                <label className="form-label" htmlFor="email">
                  Institutional Email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  placeholder="rollnumber@thapar.edu"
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
                <div className={styles.passwordRow}>
                  <label className="form-label" htmlFor="password">
                    Account Password
                  </label>
                  <Link href="/forgot" className={styles.forgotLink}>
                    Forgot?
                  </Link>
                </div>
                <input
                  id="password"
                  type="password"
                  required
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
                {loading ? "Authenticating..." : "Access Society Portal"}
                <ArrowRight size={16} />
              </button>
            </form>

            <div className={styles.authFooter}>
              <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                New student or faculty member?{" "}
                <Link href="/join" style={{ color: "var(--accent-violet-bright)", fontWeight: 500 }}>
                  Join the society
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
