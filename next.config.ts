import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The GitHub page is part of the landing page now.
  redirects: async () => [{ source: "/github", destination: "/#github", permanent: false }],
};

export default nextConfig;
