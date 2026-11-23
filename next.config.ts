import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

/**
 * Policy for the prerendered public pages. They are static HTML, so a per-request
 * nonce is not possible without giving up static rendering; Next.js inlines its
 * RSC payload as small scripts, which is why script-src allows 'unsafe-inline'
 * here. Everything else is locked to this origin. The console, which is rendered
 * per request, gets a strict nonce-based policy from proxy.ts instead.
 */
const publicCsp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Frame-Options", value: "DENY" },
];

// Public pages are prerendered from the sample data and never touch the database.
// The console (/console, /api/console) runs on the Node runtime against MongoDB.
const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Loaded from node_modules at runtime rather than bundled; the in-memory server is for dev and tests only.
  serverExternalPackages: ["mongodb", "mongodb-memory-server"],
  headers() {
    return Promise.resolve([
      { source: "/:path*", headers: securityHeaders },
      // Everything except /console, which proxy.ts covers with a nonce.
      { source: "/((?!console).*)", headers: [{ key: "Content-Security-Policy", value: publicCsp }] },
    ]);
  },
};

export default nextConfig;
