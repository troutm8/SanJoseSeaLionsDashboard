import type { NextConfig } from "next";

/**
 * Content security policy. Pages load only their own scripts, styles and data; images also come
 * from the league's asset host (logos, headshots). Next.js inlines small scripts and the pages
 * use inline styles, hence 'unsafe-inline' for both. The browser never talks to the feed
 * directly: live data comes through /api/live.
 */
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://assets.leaguestat.com",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  // Only the iPad wall dashboard may show this site inside a frame.
  "frame-ancestors https://ipad-dashboard-khaki.vercel.app",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  poweredByHeader: false,
  // No next/image anywhere: images are plain <img> tags, so the image optimizer is switched off.
  images: { unoptimized: true },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
