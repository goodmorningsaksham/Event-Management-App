"use client";

import { useState } from "react";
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
} from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import styles from "./admin.module.css";

const ATTENDEES = [
  {
    id: "bkg-01",
    ticketNumber: "AST-2026-01042",
    name: "Saksham Aggarwal",
    rollNo: "102203042",
    department: "Computer Science",
    status: "checked_in",
    checkInTime: "20:04:12 IST",
  },
  {
    id: "bkg-02",
    ticketNumber: "AST-2026-01043",
    name: "Aanya Sharma",
    rollNo: "102208119",
    department: "Electronics & Comm.",
    status: "confirmed",
    checkInTime: null,
  },
  {
    id: "bkg-03",
    ticketNumber: "AST-2026-01044",
    name: "Rohan Verma",
    rollNo: "102315022",
    department: "Mechanical Eng.",
    status: "confirmed",
    checkInTime: null,
  },
  {
    id: "bkg-04",
    ticketNumber: "AST-2026-01045",
    name: "Divya Patel",
    rollNo: "102201450",
    department: "Biotechnology",
    status: "checked_in",
    checkInTime: "19:58:30 IST",
  },
];

export default function AdminDashboardPage() {
  const [scanCode, setScanCode] = useState("");
  const [scanResult, setScanResult] = useState<{
    status: "success" | "error" | "duplicate";
    message: string;
    attendee?: string;
  } | null>(null);
  const [attendeeList, setAttendeeList] = useState(ATTENDEES);

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanCode.trim()) return;

    const trimmed = scanCode.trim();

    // Check against attendees
    const match = attendeeList.find((a) => a.ticketNumber === trimmed || trimmed.includes(a.ticketNumber));

    if (!match) {
      setScanResult({
        status: "error",
        message: "Invalid or unrecognized ticket code.",
      });
      return;
    }

    if (match.status === "checked_in") {
      setScanResult({
        status: "duplicate",
        message: `ALREADY CHECKED IN at ${match.checkInTime}. Duplicate scan rejected.`,
        attendee: match.name,
      });
      return;
    }

    // Success check-in
    const updated = attendeeList.map((a) =>
      a.id === match.id
        ? { ...a, status: "checked_in", checkInTime: new Date().toLocaleTimeString() }
        : a
    );
    setAttendeeList(updated);
    setScanResult({
      status: "success",
      message: "Check-in Confirmed. Admission Granted.",
      attendee: `${match.name} (${match.rollNo})`,
    });
    setScanCode("");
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
                Active Event: Messier Marathon 2026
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
                  />
                  <button type="submit" className="btn btn-primary" style={{ width: "100%" }}>
                    Validate & Admit Attendee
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
                          <td className="font-mono text-xs">{a.ticketNumber}</td>
                          <td className="font-medium text-sm">{a.name}</td>
                          <td className="font-mono text-xs" style={{ color: "var(--text-secondary)" }}>{a.rollNo}</td>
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
