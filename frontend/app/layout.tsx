import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { AuthProvider } from "@/lib/auth-context";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter-next",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "PARALLAX — Thapar Astronomy Society",
    template: "%s | PARALLAX Astronomy Society",
  },
  description:
    "The official observation, astrophysics colloquium, and event booking platform of the Thapar Astronomy Society. High-precision astronomical events.",
  keywords: ["astronomy", "events", "stargazing", "thapar", "society", "tickets", "observations"],
  authors: [{ name: "Thapar Astronomy Society" }],
  openGraph: {
    type: "website",
    siteName: "PARALLAX",
    title: "PARALLAX — Thapar Astronomy Society",
    description: "Explore and register for society observations and academic symposiums.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#070709",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
