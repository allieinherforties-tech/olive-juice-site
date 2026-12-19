import type { NextConfig } from "next";

// The ritual app needs a server runtime (magic-link auth, wish storage,
// cron-scheduled email deep links), so it must NOT use `output: "export"`
// like the root marketing site. This app deploys to Vercel, not GitHub Pages.
const nextConfig: NextConfig = {};

export default nextConfig;
