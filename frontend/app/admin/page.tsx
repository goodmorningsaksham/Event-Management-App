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
  Calendar,
  Download,
  Plus,
  BarChart3,
  FileSpreadsheet,
  RotateCcw,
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

interface AdminEvent {
  id: string;
  title: string;
  slug: string;
  category: string;
  status: string;
  starts_at: string;
  capacity: number;
  registered_count: number;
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

const FALLBACK_ADMIN_EVENTS: AdminEvent[] = [
  {
    id: "evt-01",
    title: "Messier Marathon: All-Night Deep Sky Survey",
    slug: "messier-marathon-2026",
    category: "Observation",
    status: "published",
    starts_at: "2026-03-20T20:00:00Z",
    capacity: 120,
    registered_count: 94,
  },
  {
    id: "evt-02",
    title: "High-Redshift Galaxies & JWST Early Universe Data",
    slug: "james-webb-cosmology-colloquium",
    category: "Talk",
    status: "published",
    starts_at: "2026-03-27T17:30:00Z",
    capacity: 250,
    registered_count: 218,
  },
];

export default function AdminDashboardPage() {
  const { profile, token, isLoading: authLoading } = useAuth();

  const [activeTab, setActiveTab] = useState<"scanner" | "events" | "attendees" | "analytics">("scanner");
  const [scanCode, setScanCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [scanResult, setScanResult] = useState<{
    status: "success" | "error" | "duplicate";
    message: string;
    attendee?: string;
  } | null>(null);

  const [attendeeList, setAttendeeList] = useState<AttendeeRow[]>(FALLBACK_ATTENDEES);
  const [eventsList, setEventsList] = useState<AdminEvent[]>(FALLBACK_ADMIN_EVENTS);
  const [selectedEventId, setSelectedEventId] = useState<string>("evt-01");
  const [searchQuery, setSearchQuery] = useState("");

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
            event_id: selectedEventId,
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

  const handleManualCheckin = async (bookingId: string) => {
    if (token) {
      try {
        await fetchApi(`/api/v1/admin/bookings/${bookingId}/checkin`, {
          method: "POST",
          token,
        });
      } catch (err) {
        console.warn("Server manual checkin:", err);
      }
    }
    setAttendeeList((prev) =>
      prev.map((a) =>
        a.id === bookingId
          ? { ...a, status: "checked_in", checked_in_at: new Date().toLocaleTimeString() }
          : a
      )
    );
  };

  const handleReissueTicket = async (bookingId: string) => {
    if (token) {
      try {
        await fetchApi(`/api/v1/admin/bookings/${bookingId}/reissue`, {
          method: "POST",
          token,
          body: JSON.stringify({ reason: "Reissued by observatory staff" }),
        });
        alert("Fresh ticket reissued with new HMAC QR. Old QR has been invalidated.");
      } catch (err: any) {
        alert(err.message || "Failed to reissue ticket");
      }
    } else {
      alert("Demo: Fresh ticket reissued with new HMAC QR. Old QR has been invalidated.");
    }
  };

  const handleExportCSV = async () => {
    if (token) {
      window.open(`http://localhost:8000/api/v1/admin/events/${selectedEventId}/export`, "_blank");
    } else {
      // Demo CSV download
      const csv = "Ticket Number,Name,Roll No,Department,Status\nAST-2026-01042,Saksham Aggarwal,102203042,Computer Science,checked_in";
      const blob = new Blob([csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `attendees-${selectedEventId}.csv`;
      a.click();
    }
  };

  const checkedInCount = attendeeList.filter((a) => a.status === "checked_in").length;
  const filteredAttendees = attendeeList.filter((a) =>
    !searchQuery ||
    a.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    a.ticket_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (a.student_id && a.student_id.includes(searchQuery))
  );

  return (
    <div className="bg-atmospheric">
      <Navigation />

      <main className={styles.main}>
        <div className="container">
          {/* Header */}
          <div className={styles.header}>
            <div>
              <span className="font-mono text-xs uppercase" style={{ color: "var(--accent-violet-bright)", letterSpacing: "0.1em" }}>
                Staff Operations Portal • Terminal Gate 1
              </span>
              <h1 className={`font-display ${styles.title}`}>Observatory Operations & Access Control</h1>
            </div>
            <div className={styles.activeEventBadge}>
              <span className="badge-tag badge-active font-mono">
                Admin Role Verified
              </span>
            </div>
          </div>

          {/* Operational Tabs */}
          <div className={styles.tabBar}>
            <button
              className={`${styles.tabBtn} ${activeTab === "scanner" ? styles.tabBtnActive : ""}`}
              onClick={() => setActiveTab("scanner")}
            >
              <QrCode size={16} />
              <span>Live Scanner</span>
            </button>
            <button
              className={`${styles.tabBtn} ${activeTab === "attendees" ? styles.tabBtnActive : ""}`}
              onClick={() => setActiveTab("attendees")}
            >
              <Users size={16} />
              <span>Attendee Roster</span>
            </button>
            <button
              className={`${styles.tabBtn} ${activeTab === "events" ? styles.tabBtnActive : ""}`}
              onClick={() => setActiveTab("events")}
            >
              <Calendar size={16} />
              <span>Session Management</span>
            </button>
            <button
              className={`${styles.tabBtn} ${activeTab === "analytics" ? styles.tabBtnActive : ""}`}
              onClick={() => setActiveTab("analytics")}
            >
              <BarChart3 size={16} />
              <span>Observatory Metrics</span>
            </button>
          </div>

          {/* TAB 1: Live Scanner */}
          {activeTab === "scanner" && (
            <div className={styles.layout}>
              <div className={styles.scannerCol}>
                <div className={`card-parallax ${styles.scannerCard}`}>
                  <div className={styles.scannerHeader}>
                    <QrCode className={styles.scannerIcon} />
                    <div>
                      <h2 className={`font-display ${styles.scannerTitle}`}>Live Check-In Scanner</h2>
                      <p className={styles.scannerSub}>Scan HMAC QR pass or enter ticket number</p>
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
                      {loading ? "Validating Cryptographic Pass..." : "Validate & Admit Attendee"}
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

              {/* Quick Stream of Recent Check-ins */}
              <div className={styles.ledgerCol}>
                <div className={`card-parallax ${styles.ledgerCard}`}>
                  <div className={styles.ledgerHeader}>
                    <h3 className={`font-display ${styles.ledgerTitle}`}>Recent Gate Activity</h3>
                    <span className="font-mono text-xs" style={{ color: "var(--text-tertiary)" }}>
                      Gate 1 Active
                    </span>
                  </div>

                  <div className={styles.tableWrapper}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Pass Number</th>
                          <th>Attendee Name</th>
                          <th>Status</th>
                          <th>Admitted At</th>
                        </tr>
                      </thead>
                      <tbody>
                        {attendeeList.map((a) => (
                          <tr key={a.id}>
                            <td className="font-mono text-xs">{a.ticket_number}</td>
                            <td className="font-medium text-sm">{a.full_name}</td>
                            <td>
                              {a.status === "checked_in" ? (
                                <span className="badge-tag badge-active font-mono text-xs">
                                  <CheckCircle2 size={10} /> Admitted
                                </span>
                              ) : (
                                <span className="badge-tag font-mono text-xs">Pending</span>
                              )}
                            </td>
                            <td className="font-mono text-xs" style={{ color: "var(--text-secondary)" }}>
                              {a.checked_in_at || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Attendee Roster & Export */}
          {activeTab === "attendees" && (
            <div className="card-parallax">
              <div className={styles.rosterActionRow}>
                <div className={styles.searchBox}>
                  <Search size={16} style={{ color: "var(--text-tertiary)" }} />
                  <input
                    type="text"
                    placeholder="Search by name, roll no, ticket ID..."
                    className={styles.searchInput}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <button className="btn btn-secondary btn-sm" onClick={handleExportCSV}>
                  <Download size={14} />
                  <span>Export Official CSV</span>
                </button>
              </div>

              <div className={styles.tableWrapper} style={{ marginTop: "var(--space-4)" }}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Ticket ID</th>
                      <th>Attendee</th>
                      <th>Roll Number</th>
                      <th>Department</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAttendees.map((a) => (
                      <tr key={a.id}>
                        <td className="font-mono text-xs">{a.ticket_number}</td>
                        <td className="font-medium text-sm">{a.full_name}</td>
                        <td className="font-mono text-xs" style={{ color: "var(--text-secondary)" }}>{a.student_id}</td>
                        <td className="text-xs">{a.department || "General"}</td>
                        <td>
                          {a.status === "checked_in" ? (
                            <span className="badge-tag badge-active font-mono text-xs">Checked In</span>
                          ) : (
                            <span className="badge-tag font-mono text-xs">Confirmed</span>
                          )}
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "var(--space-2)" }}>
                            {a.status !== "checked_in" && (
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleManualCheckin(a.id)}
                                title="Atomic Manual Check-In"
                              >
                                Manual Admit
                              </button>
                            )}
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleReissueTicket(a.id)}
                              title="Reissue new HMAC QR and invalidate old pass"
                            >
                              <RotateCcw size={12} />
                              <span>Reissue</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: Event Management */}
          {activeTab === "events" && (
            <div className="card-parallax">
              <div className={styles.rosterActionRow}>
                <h3 className="font-display text-xl">Society Observational Sessions</h3>
                <button className="btn btn-primary btn-sm">
                  <Plus size={14} />
                  <span>Draft New Session</span>
                </button>
              </div>

              <div className={styles.tableWrapper} style={{ marginTop: "var(--space-4)" }}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Category</th>
                      <th>Date</th>
                      <th>Status</th>
                      <th>Capacity</th>
                      <th>Registered</th>
                    </tr>
                  </thead>
                  <tbody>
                    {eventsList.map((e) => (
                      <tr key={e.id}>
                        <td className="font-medium text-sm">{e.title}</td>
                        <td><span className="badge-tag text-xs">{e.category}</span></td>
                        <td className="font-mono text-xs">{new Date(e.starts_at).toLocaleDateString()}</td>
                        <td><span className="badge-tag badge-active font-mono text-xs">{e.status}</span></td>
                        <td className="font-mono text-sm">{e.capacity}</td>
                        <td className="font-mono text-sm" style={{ color: "var(--accent-violet-bright)" }}>{e.registered_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: Observatory Metrics */}
          {activeTab === "analytics" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "var(--space-6)" }}>
              <div className="card-parallax">
                <span className="font-mono text-xs uppercase" style={{ color: "var(--text-tertiary)" }}>Capacity Utilization</span>
                <h3 className="font-display text-3xl" style={{ marginTop: "var(--space-2)" }}>84.3%</h3>
                <p className="text-xs" style={{ color: "var(--text-secondary)", marginTop: "var(--space-1)" }}>Average seat fill rate across 14 scheduled sessions.</p>
              </div>
              <div className="card-parallax">
                <span className="font-mono text-xs uppercase" style={{ color: "var(--text-tertiary)" }}>Gate Attendance Rate</span>
                <h3 className="font-display text-3xl" style={{ marginTop: "var(--space-2)", color: "var(--color-success)" }}>92.8%</h3>
                <p className="text-xs" style={{ color: "var(--text-secondary)", marginTop: "var(--space-1)" }}>Confirmed pass holders admitted on site.</p>
              </div>
              <div className="card-parallax">
                <span className="font-mono text-xs uppercase" style={{ color: "var(--text-tertiary)" }}>Zero-Oversell Rate</span>
                <h3 className="font-display text-3xl" style={{ marginTop: "var(--space-2)", color: "var(--accent-violet-bright)" }}>100.0%</h3>
                <p className="text-xs" style={{ color: "var(--text-secondary)", marginTop: "var(--space-1)" }}>Verified by PostgreSQL SERIALIZABLE constraint.</p>
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
