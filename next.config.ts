import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  compress: true,
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  // Local auth canonicalizes localhost → 127.0.0.1 (Supabase redirect allowlist).
  // Next 16 blocks dev assets for non-localhost origins unless allowed here,
  // which silently prevented hydration (dead buttons) in local dev.
  allowedDevOrigins: ['127.0.0.1'],
  async redirects() {
    return [
      {
        source: '/index.html',
        destination: '/',
        permanent: true,
      },
      {
        source: '/home',
        destination: '/',
        permanent: true,
      },
      {
        source: '/index',
        destination: '/',
        permanent: true,
      },
      {
        source: '/marketplace',
        destination: '/marketplace.html',
        permanent: false,
      },
      {
        source: '/property',
        destination: '/search',
        permanent: false,
      },
      {
        source: '/dashboard',
        destination: '/profile',
        permanent: false,
      },
      {
        source: '/search.html',
        destination: '/search',
        permanent: true,
      },
      {
        source: '/agents.html',
        destination: '/agents',
        permanent: true,
      },
    ];
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '50mb',
    },
    proxyClientMaxBodySize: '50mb',
    // Prevent Next.js Client Router Cache from serving stale page snapshots
    // when navigating back/forward between Home, Properties, and Marketplace.
    // dynamic: 0 → always re-fetch dynamic pages on navigation; static: 180 → cache static pages 3 min
    staleTimes: { dynamic: 0, static: 180 },
  },
};

export default nextConfig;
