import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [
      { source: "/calendar", destination: "/", permanent: true },
      { source: "/search", destination: "/", permanent: true },
    ];
  },
  // Vercel Hobby allows 5,000 image transformations a month, and a stale
  // cache entry costs a new one. These settings bound usage to roughly
  // (distinct covers on the schedule, ~75-150) × (3 widths) × (1 format)
  // per month. See AnimeCardMediumResizable for the `sizes` that pick them.
  images: {
    // AniList cover URLs are content-hashed, so a long TTL never serves a
    // stale cover. Next 16 defaults to 4 hours.
    minimumCacheTTL: 2678400, // 31 days
    formats: ["image/webp"],
    qualities: [75],
    // Card covers render ~150-330 CSS px wide; 640 covers 2-3x screens and
    // is already above AniList's ~460px source width.
    imageSizes: [256, 384],
    deviceSizes: [640],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 's4.anilist.co',
        pathname: '/file/anilistcdn/**',
      },
    ],
  },
};

export default nextConfig;
