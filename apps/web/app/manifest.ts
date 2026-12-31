import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'SpecForge',
    short_name: 'SpecForge',
    description: '設計書を試運転して、書かれていないことを見つける',
    lang: 'ja',
    start_url: '/',
    display: 'standalone',
    background_color: '#eceff1',
    theme_color: '#0b655e',
    icons: [
      { src: '/app-icon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/app-icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/app-icon-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/app-icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
