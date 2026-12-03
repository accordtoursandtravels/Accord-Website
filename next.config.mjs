/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return [{ source: "/images/:folder/:file.webp", headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }] }];
  },
};

export default nextConfig;
