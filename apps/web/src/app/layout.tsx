import type { Metadata } from 'next';
import { Bricolage_Grotesque, Hanken_Grotesk, JetBrains_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';
import './globals.css';

const display = Bricolage_Grotesque({ subsets: ['latin'], variable: '--ff-display', display: 'swap' });
const body = Hanken_Grotesk({ subsets: ['latin'], variable: '--ff-body', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--ff-mono', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Design Studio', template: '%s | Design Studio' },
  description: 'Create, edit, inspect and export designs produced by the Agentic Design Infrastructure API.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
