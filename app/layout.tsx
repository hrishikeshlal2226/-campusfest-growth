import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Growth Center – CampusFest Sponsorship',
  description: 'Sponsorship pipeline and AI analyst for CampusFest',
};

export const viewport: Viewport = {
  themeColor: '#171B1A',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-ivory text-obsidian antialiased">
        {children}
      </body>
    </html>
  );
}
