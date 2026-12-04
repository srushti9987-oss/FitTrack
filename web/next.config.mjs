const API_URL = process.env.API_URL || "http://localhost:4000";

/** @type {import('next').NextConfig} */
export default {
  output: "standalone",
  poweredByHeader: false,
  // The browser only talks to this origin; Next forwards /api/* to the API.
  // That keeps the HTTP-only auth cookie same-origin (no CORS, no third-party cookie problems).
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Frame-Options", value: "DENY" }, { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }, { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ] }];
  },
  async rewrites() { return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }]; },
};
