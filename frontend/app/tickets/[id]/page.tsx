"use client";

import { QRCodeSVG } from "qrcode.react";
import Link from "next/link";
import { ArrowLeft, Compass, ShieldCheck, Download, Share2, AlertCircle } from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import styles from "./ticket.module.css";

export default function TicketPassPage({ params }: { params: { id: string } }) {
  const ticket = {
    ticketNumber: params.id || "AST-2026-01042",
    qrSignature: "v1:eyJ0aWQiOiJ0aWNrZXQtMDEiLCJiaWQiOiJia2ctMDEiLCJlaWQiOiJldnQtMDEifQ:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    eventTitle: "Messier Marathon: All-Night Deep Sky Survey",
    category: "Deep-Sky Observation",
    holderName: "Saksham Aggarwal",
    holderId: "102203042",
    holderEmail: "saggarwal_be22@thapar.edu",
    date: "March 20, 2026",
    doorsOpen: "19:30 IST",
    observationWindow: "20:00 – 05:30 IST",
    location: "Kasauli Dark-Sky Field Station",
    deckCoordinates: "30.9013° N, 76.9649° E",
    status: "CONFIRMED & ACTIVE",
    issuedAt: "2026-03-15 18:42:09 UTC",
  };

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
                <span className="badge-tag badge-active font-mono">
                  <ShieldCheck size={12} /> HMAC-SHA256 SIGNED
                </span>
              </div>

              {/* Event Name */}
              <div className={styles.eventHeadingBlock}>
                <span className="font-mono text-xs uppercase" style={{ color: "var(--accent-violet-bright)", letterSpacing: "0.1em" }}>
                  {ticket.category}
                </span>
                <h1 className={`font-display ${styles.eventTitle}`}>{ticket.eventTitle}</h1>
              </div>

              {/* Ticket Body: QR + Meta Split */}
              <div className={styles.passBody}>
                {/* QR Section */}
                <div className={styles.qrSection}>
                  <div className={styles.qrBox}>
                    <QRCodeSVG
                      value={ticket.qrSignature}
                      size={180}
                      bgColor="transparent"
                      fgColor="#f0effe"
                      level="H"
                    />
                  </div>
                  <span className={`font-mono ${styles.ticketNumber}`}>{ticket.ticketNumber}</span>
                  <span className="font-mono text-xs" style={{ color: "var(--text-tertiary)" }}>
                    Scan with Staff Terminal for Check-In
                  </span>
                </div>

                {/* Info Details */}
                <div className={styles.infoSection}>
                  <div className={styles.infoRow}>
                    <div>
                      <span className={styles.infoLabel}>Pass Holder</span>
                      <span className={styles.infoVal}>{ticket.holderName}</span>
                      <span className="font-mono text-xs" style={{ color: "var(--text-tertiary)" }}>
                        {ticket.holderId} • {ticket.holderEmail}
                      </span>
                    </div>
                  </div>

                  <div className={styles.infoGrid}>
                    <div>
                      <span className={styles.infoLabel}>Observation Date</span>
                      <span className="font-mono text-sm">{ticket.date}</span>
                    </div>
                    <div>
                      <span className={styles.infoLabel}>Gate Window</span>
                      <span className="font-mono text-sm">{ticket.doorsOpen}</span>
                    </div>
                  </div>

                  <div className={styles.infoRow}>
                    <div>
                      <span className={styles.infoLabel}>Field Location & Deck</span>
                      <span className={styles.infoVal}>{ticket.location}</span>
                      <span className="font-mono text-xs" style={{ color: "var(--text-tertiary)" }}>
                        {ticket.deckCoordinates}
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
                  Issued: {ticket.issuedAt} • Anti-Replay Nonce active • Non-Transferable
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
