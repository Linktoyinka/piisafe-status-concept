import { Inter_Tight } from "next/font/google";
import { STATUS_URL } from "@/lib/site";
import type { Metadata, Viewport } from "next";
import "./globals.css";

const interTight = Inter_Tight({ subsets: ["latin"], variable: "--font-inter-tight", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(STATUS_URL),
  title: { default: "PIIsafe status", template: "%s | PIIsafe status" },
  description: "Live status, uptime and incident history for the PIIsafe API, vaults and audit pipeline in every region.",
  robots: { index: false, follow: false },
  alternates: {
    types: { "application/atom+xml": "/feed/all.atom", "application/json": "/api/status.json" },
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

/** Public pages (app/(public)) and the console (app/console) each bring their own header and footer. */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={interTight.variable}>
      <body className="flex min-h-screen flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:bg-card focus:px-4 focus:py-2"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
