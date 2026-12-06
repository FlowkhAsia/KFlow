import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'KFLOW — Curated Cinema Streaming',
  description:
    'Server-rendered cinema streaming platform built with React, Node.js SSR, GraphQL, and TMDB real-time streaming availability.',
  openGraph: {
    title: 'KFLOW — Curated Cinema Streaming',
    description:
      'Server-rendered cinema streaming platform built with React, Node.js SSR, GraphQL, and TMDB real-time streaming availability.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'KFLOW — Curated Cinema Streaming',
    description:
      'Server-rendered cinema streaming platform built with React, Node.js SSR, GraphQL, and TMDB real-time streaming availability.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} dark`}
    >
      <body className="min-h-screen bg-[#050505] text-zinc-100 antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
