/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  transpilePackages: [
    '@haltrail/document-schema',
    '@haltrail/lint-rules',
    '@haltrail/spec-runtime',
  ],
  // `next dev` only trusts localhost by default, and the API allows both addresses.
  allowedDevOrigins: ['127.0.0.1'],
  // Keep `next dev` from writing an AGENTS.md into the repository.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
