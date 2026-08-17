"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  QrCode,
  CheckCircle2,
  XCircle,
  Users,
  Search,
  RefreshCw,
  Compass,
  AlertTriangle,
  Lock,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { fetchApi } from "@/lib/api";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import styles from "./admin.module.css";

interface AttendeeRow {
  id: string;
  ticket_number: string;
  full_name: string;
  student_id: string | null;
  department: string | null;
  status: string;
  checked_in_at: string | null;
}

const FALLBACK_ATTENDEES: AttendeeRow[] = [
  {
    id: "bkg-01",
    ticket_number: "AST-2026-01042",
    full_name: "Saksham Aggarwal",
    student_id: "102203042",
    department: "Computer Science",
    status: "checked_in",
    checked_in_at: "20:04:12 IST",
  },
  {
    id: "bkg-02",
    ticket_number: "AST-2026-01043",
    full_name: "Aanya Sharma",
    student_id: "102208119",
    department: "Electronics & Comm.",
    status: "confirmed",
    checked_in_at: null,
  },
  {
    id: "bkg-03",
    ticket_number: "AST-2026-01044",
    full_name: "Rohan Verma",
    student_id: "102315022",
    department: "Mechanical Eng.",
    status: "confirmed",
    checked_in_at: null,
  },
  {
    id: "bkg-04",
    ticket_number: "AST-2026-01045",
    full_name: "Divya Patel",
    student_id: "102201450",
    department: "Biotechnology",
    status: "checked_in",
    checked_in_at: "19:58:30 IST",
  },
];

export default function AdminDashboardPage() {
  const { profile, token, isLoading: authLoading } = useAuth();

  const [scanCode, setScanCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [scanResult, setScanResult] = useState<{
    status: "success" | "error" | "duplicate";
    message: string;
    attendee?: string;
  } | null>(null);
  const [attendeeList, setAttendeeList] = useState<AttendeeRow[]>(FALLBACK_ATTENDEES);

  // Active event for terminal session
  const activeEventId = "evt-01";

  const handleScanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanCode.trim()) return;

    setLoading(true);
    setScanResult(null);

    const trimmed = scanCode.trim();

    if (token) {
      try {
        const res = await fetchApi<{
          success: boolean;
          ticket_number: string;
          attendee_name: string;
          reason?: string;
          message?: string;
        }>("/api/v1/admin/bookings/scan", {
          method: "POST",
          token,
          body: JSON.stringify({
            qr_string: trimmed,
            event_id: activeEventId,
          }),
        });

        if (res.success) {
          setScanResult({
            status: "success",
            message: "Check-in Confirmed. Admission Granted.",
            attendee: `${res.attendee_name} (${res.ticket_number})`,
          });
          setScanCode("");
        } else if (res.reason === "already_checked_in") {
          setScanResult({
            status: "duplicate",
            message: "DUPLICATE SCAN: Attendee already admitted. Replay rejected.",
          });
        } else {
          setScanResult({
            status: "error",
            message: res.message || "Invalid QR signature or event mismatch.",
          });
        }
      } catch (err: any) {
        setScanResult({
          status: "error",
          message: err.message || "Server check-in error.",
        });
      } finally {
        setLoading(false);
      }
      return;
    }

    // Local simulation fallback
    const match = attendeeList.find((a) => a.ticket_number === trimmed || trimmed.includes(a.ticket_number));

    if (!match) {
      setScanResult({
        status: "error",
        message: "Invalid or unrecognized ticket code.",
      });
      setLoading(false);
      return;
    }

    if (match.status === "checked_in") {
      setScanResult({
        status: "duplicate",
        message: `ALREADY CHECKED IN at ${match.checked_in_at}. Duplicate scan rejected.`,
        attendee: match.full_name,
      });
      setLoading(false);
      return;
    }

    const updated = attendeeList.map((a) =>
      a.id === match.id
        ? { ...a, status: "checked_in", checked_in_at: new Date().toLocaleTimeString() }
        : a
    );
    setAttendeeList(updated);
    setScanResult({
      status: "success",
      message: "Check-in Confirmed. Admission Granted.",
      attendee: `${match.full_name} (${match.student_id})`,
    });
    setScanCode("");
    setLoading(false);
  };

  const checkedInCount = attendeeList.filter((a) => a.status === "checked_in").length;

  return (
    <div className="bg-atmospheric">
      <Navigation />

      <main className={styles.main}>
        <div className="container">
          {/* Header */}
          <div className={styles.header}>
            <div>
              <span className="font-mono text-xs uppercase" style={{ color: "var(--accent-violet-bright)", letterSpacing: "0.1em" }}>
                Staff Terminal • Gate 1 Kasauli Station
              </span>
              <h1 className={`font-display ${styles.title}`}>Observatory Scanner & Access Control</h1>
            </div>
            <div className={styles.activeEventBadge}>
              <span className="badge-tag badge-active font-mono">
                Active Session: Messier Marathon 2026
              </span>
            </div>
          </div>

          <div className={styles.layout}>
            {/* Left Column: Fast Check-In Scanner Tool */}
            <div className={styles.scannerCol}>
              <div className={`card-parallax ${styles.scannerCard}`}>
                <div className={styles.scannerHeader}>
                  <QrCode className={styles.scannerIcon} />
                  <div>
                    <h2 className={`font-display ${styles.scannerTitle}`}>Live Check-In Scanner</h2>
                    <p className={styles.scannerSub}>Scan QR pass or manually input ticket number</p>
                  </div>
                </div>

                <form onSubmit={handleScanSubmit} className={styles.scanForm}>
                  <input
                    type="text"
                    placeholder="Enter AST-2026-XXXXX or scan QR..."
                    className="form-input font-mono"
                    value={scanCode}
                    onChange={(e) => setScanCode(e.target.value)}
                    autoFocus
                    disabled={loading}
                  />
                  <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={loading}>
                    {loading ? "Verifying..." : "Validate & Admit Attendee"}
                  </button>
                </form>

                {/* Scan Result Feedback Banner */}
                {scanResult && (
                  <div
                    className={`${styles.resultBanner} ${
                      scanResult.status === "success"
                        ? styles.resSuccess
                        : scanResult.status === "duplicate"
                        ? styles.resDuplicate
                        : styles.resError
                    }`}
                  >
                    {scanResult.status === "success" && <CheckCircle2 size={24} />}
                    {scanResult.status === "duplicate" && <AlertTriangle size={24} />}
                    {scanResult.status === "error" && <XCircle size={24} />}

                    <div>
                      <h4 className={styles.resTitle}>{scanResult.message}</h4>
                      {scanResult.attendee && (
                        <p className="font-mono text-xs" style={{ marginTop: "2px" }}>
                          Attendee: {scanResult.attendee}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Real-time stats */}
              <div className={styles.statsCard}>
                <div className={styles.statBox}>
                  <span className={styles.statLabel}>Checked In</span>
                  <span className={`font-display ${styles.statVal}`} style={{ color: "var(--color-success)" }}>
                    {checkedInCount}
                  </span>
                </div>
                <div className={styles.statDivider} />
                <div className={styles.statBox}>
                  <span className={styles.statLabel}>Total Reserved</span>
                  <span className={`font-display ${styles.statVal}`}>
                    {attendeeList.length}
                  </span>
                </div>
                <div className={styles.statDivider} />
                <div className={styles.statBox}>
                  <span className={styles.statLabel}>Capacity</span>
                  <span className={`font-display ${styles.statVal}`}>120</span>
                </div>
              </div>
            </div>

            {/* Right Column: Live Attendee Ledger */}
            <div className={styles.ledgerCol}>
              <div className={`card-parallax ${styles.ledgerCard}`}>
                <div className={styles.ledgerHeader}>
                  <h3 className={`font-display ${styles.ledgerTitle}`}>Admitted & Confirmed Roster</h3>
                  <span className="font-mono text-xs" style={{ color: "var(--text-tertiary)" }}>
                    Live Synchronized
                  </span>
                </div>

                <div className={styles.tableWrapper}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Pass Number</th>
                        <th>Attendee Name</th>
                        <th>Roll No.</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {attendeeList.map((a) => (
                        <tr key={a.id}>
                          <td className="font-mono text-xs">{a.ticket_number}</td>
                          <td className="font-medium text-sm">{a.full_name}</td>
                          <td className="font-mono text-xs" style={{ color: "var(--text-secondary)" }}>{a.student_id}</td>
                          <td>
                            {a.status === "checked_in" ? (
                              <span className="badge-tag badge-active font-mono text-xs">
                                <CheckCircle2 size={10} /> Admitted
                              </span>
                            ) : (
                              <span className="badge-tag font-mono text-xs">
                                Pending
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
