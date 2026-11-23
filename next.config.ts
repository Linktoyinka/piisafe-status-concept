import type { NextConfig } from "next";

// Every route is prerendered at build time (SSG); there is no server-side data.
const nextConfig: NextConfig = {
  poweredByHeader: false,
};

export default nextConfig;
