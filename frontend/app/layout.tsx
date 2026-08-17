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
    default: "Thapar Amateur Astronomy Society — TIET Patiala",
    template: "%s | Thapar Amateur Astronomy Society",
  },
  description:
    "Official events registration, signups, and ticket management platform for the Thapar Amateur Astronomy Society (TAAS) at Thapar Institute of Engineering & Technology, Patiala.",
  keywords: ["astronomy", "events", "stargazing", "thapar", "society", "tickets", "observations", "tiet", "patiala", "taas"],
  authors: [{ name: "Thapar Amateur Astronomy Society" }],
  openGraph: {
    type: "website",
    siteName: "Thapar Amateur Astronomy Society",
    title: "Thapar Amateur Astronomy Society — TIET Patiala",
    description: "Explore The Cosmos with Science and Engineering. Register for society observations and workshops.",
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
