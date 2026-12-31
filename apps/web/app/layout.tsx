import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { Providers } from '../components/providers';

/** No title here: each page names the tab with PageTitle. */
export const metadata: Metadata = {
  applicationName: 'SpecForge',
  description: '設計書を試運転して、書かれていないことを見つける',
};

/** The colour of the header, which the browser carries on into its own bar. */
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#17222a' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
