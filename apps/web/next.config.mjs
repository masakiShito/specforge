/** @type {import('next').NextConfig} */
const nextConfig = {
  // Vercel packs the app in its own way, and serves the API at the same address.
  ...(process.env.VERCEL ? { env: { NEXT_PUBLIC_API_URL: '' } } : { output: 'standalone' }),
  transpilePackages: [
    '@specforge/document-schema',
    '@specforge/lint-rules',
    '@specforge/spec-runtime',
  ],
  // `next dev` only trusts localhost by default, and the API allows both addresses.
  allowedDevOrigins: ['127.0.0.1'],
  // Keep `next dev` from writing an AGENTS.md into the repository.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
