import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter-next",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Astronomy Society — Events",
    template: "%s | Astronomy Society",
  },
  description:
    "The official event platform for the college astronomy society. Explore observations, talks, workshops, and stargazing events.",
  keywords: ["astronomy", "events", "stargazing", "college", "society", "tickets"],
  authors: [{ name: "Astronomy Society" }],
  openGraph: {
    type: "website",
    siteName: "Astronomy Society",
    title: "Astronomy Society — Events",
    description: "Explore and register for astronomy society events.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0e0d0b",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="grain">{children}</body>
    </html>
  );
}
