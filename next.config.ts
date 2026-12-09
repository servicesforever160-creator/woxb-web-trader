import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    if (process.env.NEXT_PUBLIC_ENV !== "development") {
      return [];
    }

    return {
      beforeFiles: [
        {
          source: "/",
          destination: "/coming-soon",
        },
        {
          source: "/:path((?!(?:api|_next|assets|coming-soon)(?:/|$))(?!.*\\.[^/]+$).+)",
          destination: "/coming-soon",
        },
      ],
    };
  },
};

export default nextConfig;
