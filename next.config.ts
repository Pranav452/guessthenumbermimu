import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Let a friend on the same Wi-Fi open the dev server by IP (e.g. http://192.168.1.20:3000).
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
  devIndicators: false, // the corner badge sits on top of the keypad on phones
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
