/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  transpilePackages: [
    '@specforge/document-schema',
    '@specforge/lint-rules',
    '@specforge/spec-runtime',
  ],
};

export default nextConfig;
