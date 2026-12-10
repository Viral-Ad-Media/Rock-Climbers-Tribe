import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Vercel bills each generated image variant. Keep a variant for 31 days once it has
    // been made. The default is far shorter, so the same images were regenerated all month.
    minimumCacheTTL: 2678400,
  },
  // WordPress URLs ended in a slash; keep them identical so search rankings carry over
  trailingSlash: true,
  experimental: {
    // Media uploads are sent in parts of up to 3 MB (Vercel caps a request at 4.5 MB)
    serverActions: { bodySizeLimit: "4mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [
      // Old date-based permalinks: /2023/01/17/some-post/ -> /some-post/
      {
        source: "/:year(\\d{4})/:month(\\d{2})/:day(\\d{2})/:slug/",
        destination: "/:slug/",
        permanent: true,
      },
      { source: "/category/:slug/", destination: "/:slug/", permanent: true },
      { source: "/feed/", destination: "/blog/", permanent: false },
      // Renamed slugs and other one-off redirects live in the database and are
      // managed in Admin > Rank Math SEO > Redirections (served by src/proxy.ts)
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

export default nextConfig;
