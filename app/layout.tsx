import type { Metadata } from 'next';
import { IBM_Plex_Mono, Special_Elite } from 'next/font/google';
import './globals.css';

const specialElite = Special_Elite({
  weight: '400',
  variable: '--font-special-elite',
  subsets: ['latin'],
});

const ibmPlexMono = IBM_Plex_Mono({
  weight: ['400', '500', '600'],
  variable: '--font-ibm-plex-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'TYPO — Vintage Typewriter Desk',
  description:
    'A tactile 3D vintage typewriter workspace for dispatches, drafts, and archival notes.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${specialElite.variable} ${ibmPlexMono.variable} h-full antialiased`}
    >
      <body className="min-h-full overflow-hidden bg-[#0c0a08] text-[#ebe0c8]">
        {children}
      </body>
    </html>
  );
}
