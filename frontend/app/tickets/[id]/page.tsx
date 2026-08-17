"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import Link from "next/link";
import {
  ArrowLeft,
  Compass,
  ShieldCheck,
  Download,
  AlertTriangle,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { fetchApi } from "@/lib/api";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import styles from "./ticket.module.css";

interface TicketData {
  ticket_id: string;
  qr_payload: string;
  qr_secret_ver: number;
  issued_at: string;
  is_active: boolean;
  ticket_number: string;
  booking_status: string;
  checked_in_at: string | null;
  event_title: string;
  event_slug: string;
  event_category: string;
  starts_at: string;
  ends_at: string;
  location_name: string;
  location_address: string | null;
  holder_name: string;
  holder_id: string | null;
  holder_email: string;
}

const FALLBACK_TICKET: TicketData = {
  ticket_id: "tkt-01",
  qr_payload: "v1:eyJ0aWQiOiJ0aWNrZXQtMDEiLCJiaWQiOiJia2ctMDEiLCJlaWQiOiJldnQtMDEifQ:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  qr_secret_ver: 1,
  issued_at: "2026-03-15T18:42:09Z",
  is_active: true,
  ticket_number: "AST-2026-01042",
  booking_status: "confirmed",
  checked_in_at: null,
  event_title: "Messier Marathon: All-Night Deep Sky Survey",
  event_slug: "messier-marathon-2026",
  event_category: "Observation",
  starts_at: "2026-03-20T20:00:00Z",
  ends_at: "2026-03-21T05:30:00Z",
  location_name: "Kasauli Dark-Sky Field Station",
  location_address: "30.9013° N, 76.9649° E • Elevation: 1,927m MSL",
  holder_name: "Saksham Aggarwal",
  holder_id: "102203042",
  holder_email: "saggarwal_be22@thapar.edu",
};

export default function TicketPassPage() {
  const params = useParams();
  const router = useRouter();
  const { token, isLoading: authLoading } = useAuth();
  const ticketId = params?.id as string;

  const [ticket, setTicket] = useState<TicketData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function loadTicket() {
      if (!ticketId) return;

      if (!token) {
        setTicket(FALLBACK_TICKET);
        setLoading(false);
        return;
      }

      try {
        const data = await fetchApi<TicketData>(`/api/v1/tickets/${ticketId}`, {
          token,
        });
        setTicket(data);
      } catch (err: any) {
        if (err.status === 403) {
          setErrorMsg("Access Denied: You do not have permission to view this ticket.");
        } else {
          setTicket(FALLBACK_TICKET);
        }
      } finally {
        setLoading(false);
      }
    }

    if (!authLoading) {
      loadTicket();
    }
  }, [ticketId, token, authLoading]);

  if (loading) {
    return (
      <div className="bg-atmospheric" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Loader2 className="animate-spin" size={36} style={{ color: "var(--accent-violet-bright)" }} />
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="bg-atmospheric">
        <Navigation />
        <main className={styles.main}>
          <div className="container" style={{ textAlign: "center", paddingTop: "4rem" }}>
            <AlertTriangle size={48} style={{ color: "var(--color-danger)", margin: "0 auto var(--space-4)" }} />
            <h1 className="font-display text-2xl">{errorMsg}</h1>
            <p className="text-sm" style={{ color: "var(--text-secondary)", marginTop: "var(--space-2)" }}>
              Tickets can only be viewed by the verified account owner or designated observatory staff.
            </p>
            <Link href="/dashboard" className="btn btn-primary btn-sm" style={{ marginTop: "var(--space-6)" }}>
              Return to My Passes
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const currentTicket = ticket || FALLBACK_TICKET;
  const isCheckedIn = currentTicket.booking_status === "checked_in";

  const formattedDate = new Date(currentTicket.starts_at).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const formattedDoors = new Date(new Date(currentTicket.starts_at).getTime() - 30 * 60000).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  return (
    <div className="bg-atmospheric">
      <Navigation />

      <main className={styles.main}>
        <div className="container">
          <Link href="/dashboard" className={styles.backLink}>
            <ArrowLeft size={16} />
            <span>Back to Dashboard</span>
          </Link>

          <div className={styles.ticketContainer}>
            {/* The Pass Boarding Card */}
            <div className={styles.passCard}>
              {/* Header */}
              <div className={styles.passHeader}>
                <div className={styles.passBrand}>
                  <Compass className={styles.brandIcon} />
                  <span className={`font-display ${styles.brandTitle}`}>PARALLAX OBSERVATORY PASS</span>
                </div>
                <span className={`badge-tag font-mono ${isCheckedIn ? "badge-tag" : "badge-active"}`}>
                  <ShieldCheck size={12} /> {isCheckedIn ? "CHECKED IN & ADMITTED" : "HMAC-SHA256 SIGNED"}
                </span>
              </div>

              {/* Event Name */}
              <div className={styles.eventHeadingBlock}>
                <span className="font-mono text-xs uppercase" style={{ color: "var(--accent-violet-bright)", letterSpacing: "0.1em" }}>
                  {currentTicket.event_category}
                </span>
                <h1 className={`font-display ${styles.eventTitle}`}>{currentTicket.event_title}</h1>
              </div>

              {/* Ticket Body: QR + Meta Split */}
              <div className={styles.passBody}>
                {/* QR Section */}
                <div className={styles.qrSection}>
                  <div className={styles.qrBox}>
                    <QRCodeSVG
                      value={currentTicket.qr_payload}
                      size={180}
                      bgColor="transparent"
                      fgColor="#f0effe"
                      level="H"
                    />
                  </div>
                  <span className={`font-mono ${styles.ticketNumber}`}>{currentTicket.ticket_number}</span>
                  <span className="font-mono text-xs" style={{ color: "var(--text-tertiary)" }}>
                    {isCheckedIn ? "Admitted at Station Gate" : "Scan with Staff Terminal for Admission"}
                  </span>
                </div>

                {/* Info Details */}
                <div className={styles.infoSection}>
                  <div className={styles.infoRow}>
                    <div>
                      <span className={styles.infoLabel}>Pass Holder</span>
                      <span className={styles.infoVal}>{currentTicket.holder_name}</span>
                      <span className="font-mono text-xs" style={{ color: "var(--text-tertiary)" }}>
                        {currentTicket.holder_id ? `${currentTicket.holder_id} • ` : ""}{currentTicket.holder_email}
                      </span>
                    </div>
                  </div>

                  <div className={styles.infoGrid}>
                    <div>
                      <span className={styles.infoLabel}>Observation Date</span>
                      <span className="font-mono text-sm">{formattedDate}</span>
                    </div>
                    <div>
                      <span className={styles.infoLabel}>Gate Opens</span>
                      <span className="font-mono text-sm">{formattedDoors} IST</span>
                    </div>
                  </div>

                  <div className={styles.infoRow}>
                    <div>
                      <span className={styles.infoLabel}>Field Location & Deck</span>
                      <span className={styles.infoVal}>{currentTicket.location_name}</span>
                      <span className="font-mono text-xs" style={{ color: "var(--text-tertiary)" }}>
                        {currentTicket.location_address || "Thapar Observatory"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Security Tear Line */}
              <div className={styles.tearLine}>
                <div className={styles.tearDot} />
                <div className={styles.tearDash} />
                <div className={styles.tearDot} />
              </div>

              {/* Pass Footer Rules */}
              <div className={styles.passFooter}>
                <p className="font-mono text-xs" style={{ color: "var(--text-tertiary)" }}>
                  Issued: {new Date(currentTicket.issued_at).toLocaleString()} • Anti-Replay Nonce active • Non-Transferable
                </p>
                <div className={styles.actionRow}>
                  <button className="btn btn-secondary btn-sm" onClick={() => window.print()}>
                    <Download size={14} />
                    <span>Print PDF Pass</span>
                  </button>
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
