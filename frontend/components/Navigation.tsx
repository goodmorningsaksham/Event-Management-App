"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import { Compass, Menu, X, Ticket, Calendar, ShieldCheck, User } from "lucide-react";
import styles from "./Navigation.module.css";

export default function Navigation() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const navLinks = [
    { href: "/events", label: "Events", icon: Calendar },
    { href: "/about", label: "About Us", icon: Compass },
    { href: "/dashboard", label: "My Passes", icon: Ticket },
    { href: "/admin", label: "Staff Portal", icon: ShieldCheck },
  ];

  return (
    <header className={`${styles.header} ${scrolled ? styles.headerScrolled : ""}`}>
      <div className={styles.navInner}>
        {/* Logo */}
        <Link href="/" className={styles.logo} aria-label="Thapar Amateur Astronomy Society Home">
          <div className={styles.logoIcon}>
            <Compass className={styles.compassIcon} />
            <span className={styles.coordinatePing} />
          </div>
          <div className={styles.logoTextGroup}>
            <span className={`font-display ${styles.brandName}`}>TAAS</span>
            <span className={`font-mono ${styles.brandSub}`}>THAPAR ASTRONOMY</span>
          </div>
        </Link>

        {/* Desktop Navigation Links */}
        <nav className={styles.desktopNav} aria-label="Main navigation">
          {navLinks.map((link) => {
            const Icon = link.icon;
            const isActive = pathname === link.href || pathname.startsWith(link.href + "/");
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`${styles.navLink} ${isActive ? styles.navLinkActive : ""}`}
              >
                <Icon className={styles.linkIcon} />
                <span>{link.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Action Controls */}
        <div className={styles.actions}>
          <Link href="/login" className="btn btn-ghost btn-sm">
            Sign In
          </Link>
          <Link href="/join" className="btn btn-primary btn-sm">
            Join Society
          </Link>
          <button
            className={styles.mobileToggle}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className={styles.mobileDrawer} role="dialog" aria-modal="true">
          <nav className={styles.mobileNavLinks}>
            {navLinks.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={styles.mobileLink}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <Icon size={18} />
                  <span>{link.label}</span>
                </Link>
              );
            })}
            <div className={styles.mobileActionGroup}>
              <Link
                href="/login"
                className="btn btn-secondary btn-lg"
                style={{ width: "100%" }}
                onClick={() => setMobileMenuOpen(false)}
              >
                Sign In
              </Link>
              <Link
                href="/join"
                className="btn btn-primary btn-lg"
                style={{ width: "100%" }}
                onClick={() => setMobileMenuOpen(false)}
              >
                Join Society (@thapar.edu)
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
